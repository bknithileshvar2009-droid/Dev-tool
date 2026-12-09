/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import * as THREE from 'three';
import { PoseLandmark, RealisticBoyRig } from './realisticBoyRig';

export type PostureStatus = 'standing' | 'sitting' | 'leaning';

export interface TrackingTelemetry {
  personDetected: boolean;
  confidence: number;
  posture: PostureStatus;
  sitRatio: number; // 0 = standing, 1 = seated
  bodyYawDeg: number;
  headYawDeg: number;
  headPitchDeg?: number;
  headRollDeg?: number;
}

export interface RetargetOptions {
  mirrorMode: boolean;
  /** Additional user smoothing override (0.2 = snappy, 0.8 = ultra-smooth) */
  smoothness: number;
  /** 'auto' detects sit/stand from live pose; 'standing' or 'sitting' locks lower-body framing */
  postureMode: 'auto' | 'standing' | 'sitting';
}

// ---------- LOW-LATENCY ONE-EURO FILTER FOR JITTER-FREE 3D POSE ----------

class LowPassFilter {
  private initialized = false;
  private prev = 0;

  filter(value: number, alpha: number): number {
    if (!this.initialized) {
      this.initialized = true;
      this.prev = value;
      return value;
    }
    const next = alpha * value + (1 - alpha) * this.prev;
    this.prev = next;
    return next;
  }

  reset() {
    this.initialized = false;
    this.prev = 0;
  }
}

class OneEuroFilter1D {
  private xFilter = new LowPassFilter();
  private dxFilter = new LowPassFilter();
  private prevTime: number | null = null;
  private prevRaw = 0;

  constructor(
    private minCutoff = 1.65,
    private beta = 0.055,
    private dCutoff = 1.0
  ) {}

  private alpha(cutoff: number, dt: number): number {
    const tau = 1.0 / (2 * Math.PI * Math.max(0.001, cutoff));
    return 1.0 / (1.0 + tau / Math.max(0.001, dt));
  }

  filter(value: number, timestampSec: number, minCutoffOverride?: number): number {
    if (this.prevTime === null) {
      this.prevTime = timestampSec;
      this.prevRaw = value;
      this.xFilter.filter(value, 1);
      this.dxFilter.filter(0, 1);
      return value;
    }
    const dt = Math.max(1 / 120, Math.min(0.2, timestampSec - this.prevTime));
    this.prevTime = timestampSec;

    const dx = (value - this.prevRaw) / dt;
    this.prevRaw = value;
    const edx = this.dxFilter.filter(dx, this.alpha(this.dCutoff, dt));
    const cutoff = (minCutoffOverride ?? this.minCutoff) + this.beta * Math.abs(edx);
    return this.xFilter.filter(value, this.alpha(cutoff, dt));
  }

  reset() {
    this.prevTime = null;
    this.prevRaw = 0;
    this.xFilter.reset();
    this.dxFilter.reset();
  }
}

export class PoseLandmarkSmoother {
  private filters: { x: OneEuroFilter1D; y: OneEuroFilter1D; z: OneEuroFilter1D }[] = [];

  constructor(landmarkCount = 33) {
    for (let i = 0; i < landmarkCount; i++) {
      this.filters.push({
        x: new OneEuroFilter1D(1.7, 0.06, 1.0),
        y: new OneEuroFilter1D(1.7, 0.06, 1.0),
        z: new OneEuroFilter1D(1.4, 0.045, 1.0),
      });
    }
  }

  filter(landmarks: PoseLandmark[], timestampSec: number, smoothness: number): PoseLandmark[] {
    // Higher smoothness -> lower minCutoff for steadier stillness
    const minCutoff = THREE.MathUtils.lerp(2.6, 0.85, THREE.MathUtils.clamp(smoothness, 0, 1));
    const out: PoseLandmark[] = new Array(landmarks.length);
    for (let i = 0; i < landmarks.length; i++) {
      const lm = landmarks[i];
      const f = this.filters[i];
      if (!f) {
        out[i] = lm;
        continue;
      }
      out[i] = {
        x: f.x.filter(lm.x, timestampSec, minCutoff),
        y: f.y.filter(lm.y, timestampSec, minCutoff),
        z: f.z.filter(lm.z, timestampSec, minCutoff * 0.9),
        visibility: lm.visibility,
      };
    }
    return out;
  }

  reset() {
    for (const f of this.filters) {
      f.x.reset();
      f.y.reset();
      f.z.reset();
    }
  }
}

// ---------- PRE-ALLOCATED SCRATCH VECTORS / QUATERNIONS (ZERO PER-FRAME GC) ----------

const _vA = new THREE.Vector3();
const _vB = new THREE.Vector3();
const _vC = new THREE.Vector3();
const _leftAxis = new THREE.Vector3();
const _upAxis = new THREE.Vector3();
const _fwdAxis = new THREE.Vector3();
const _targetDir = new THREE.Vector3();
const _localDir = new THREE.Vector3();
const _mat4 = new THREE.Matrix4();
const _invParentQuat = new THREE.Quaternion();
const _targetWorldQuat = new THREE.Quaternion();
const _targetLocalQuat = new THREE.Quaternion();
const _swingQuat = new THREE.Quaternion();
const _twistQuat = new THREE.Quaternion();
const _qUpperParent = new THREE.Quaternion();
const _qTempWorld = new THREE.Quaternion();
const _vWorldBoneAxis = new THREE.Vector3();
const _vCurLowerWorld = new THREE.Vector3();
const _vDesiredLowerProj = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

// Landmark scratch buffers (33 points)
const _worldPts: THREE.Vector3[] = Array.from({ length: 33 }, () => new THREE.Vector3());

function clampEuler(
  q: THREE.Quaternion,
  minX: number,
  maxX: number,
  minY: number,
  maxY: number,
  minZ: number,
  maxZ: number
): THREE.Quaternion {
  _euler.setFromQuaternion(q, 'YXZ');
  _euler.x = THREE.MathUtils.clamp(_euler.x, minX, maxX);
  _euler.y = THREE.MathUtils.clamp(_euler.y, minY, maxY);
  _euler.z = THREE.MathUtils.clamp(_euler.z, minZ, maxZ);
  q.setFromEuler(_euler);
  return q;
}

function getVis(lm: PoseLandmark | undefined): number {
  if (!lm) return 0;
  return lm.visibility ?? 0.85;
}

function setBasisQuaternion(
  left: THREE.Vector3,
  up: THREE.Vector3,
  fwd: THREE.Vector3,
  outQuat: THREE.Quaternion
) {
  _mat4.makeBasis(left, up, fwd);
  outQuat.setFromRotationMatrix(_mat4);
}

/**
 * Real-time pose retargeting engine transforming MediaPipe 3D PoseWorldLandmarks
 * + NormalizedLandmarks into smooth anatomical rotations on `RealisticBoyRig`.
 */
export class PoseRetargetingSolver {
  private worldSmoother = new PoseLandmarkSmoother(33);
  private normSmoother = new PoseLandmarkSmoother(33);
  private sitRatioSmoothed = 0;
  private blinkTimer = 2.1;
  private blinkProgress = 0;

  reset() {
    this.worldSmoother.reset();
    this.normSmoother.reset();
    this.sitRatioSmoothed = 0;
  }

  solveAndApply(
    rig: RealisticBoyRig,
    rawWorldLandmarks: PoseLandmark[],
    rawNormLandmarks: PoseLandmark[],
    timestampMs: number,
    dtSec: number,
    options: RetargetOptions
  ): TrackingTelemetry {
    const tSec = timestampMs / 1000;
    const worldLm = this.worldSmoother.filter(rawWorldLandmarks, tSec, options.smoothness);
    const normLm = this.normSmoother.filter(rawNormLandmarks, tSec, options.smoothness);

    const { bones, restBoneDirs } = rig;
    const mirror = options.mirrorMode;

    // 1. Convert MediaPipe world coordinates into Three.js character space:
    // Mirror Mode: (-x, -y, -z) + map viewer-right landmarks (#12 right side) to avatar +X bones.
    // Anatomical Mode: (x, -y, -z) + map user #12 right side to avatar -X bones.
    for (let i = 0; i < Math.min(33, worldLm.length); i++) {
      const p = worldLm[i];
      _worldPts[i].set(mirror ? -p.x : p.x, -p.y, -p.z);
    }

    // Landmark index mapping based on Mirror vs Anatomical mode
    // In Mirror Mode, viewer's screen-right (+X) corresponds to avatar.bones.left* (+X).
    // Landmark #12 (user's real right shoulder) becomes +X when negated, so it maps to avatarLeft!
    const IDX = mirror
      ? {
          lShoulder: 12,
          rShoulder: 11,
          lElbow: 14,
          rElbow: 13,
          lWrist: 16,
          rWrist: 15,
          lPinky: 18,
          rPinky: 17,
          lIndex: 20,
          rIndex: 19,
          lHip: 24,
          rHip: 23,
          lKnee: 26,
          rKnee: 25,
          lAnkle: 28,
          rAnkle: 27,
          lEar: 8,
          rEar: 7,
          lEye: 5,
          rEye: 2,
        }
      : {
          lShoulder: 11,
          rShoulder: 12,
          lElbow: 13,
          rElbow: 14,
          lWrist: 15,
          rWrist: 16,
          lPinky: 17,
          rPinky: 18,
          lIndex: 19,
          rIndex: 20,
          lHip: 23,
          rHip: 24,
          lKnee: 25,
          rKnee: 26,
          lAnkle: 27,
          rAnkle: 28,
          lEar: 7,
          rEar: 8,
          lEye: 2,
          rEye: 5,
        };

    // Confidence estimation from core upper-body joints
    const coreIndices = [0, 11, 12, 13, 14, 23, 24];
    let confSum = 0;
    for (const ci of coreIndices) {
      confSum += getVis(normLm[ci]);
    }
    const confidence = THREE.MathUtils.clamp(confSum / coreIndices.length, 0, 1);

    // Exponential damping alpha based on dt and smoothness
    const rotSpeed = THREE.MathUtils.lerp(22, 9.5, THREE.MathUtils.clamp(options.smoothness, 0, 1));
    const damp = 1 - Math.exp(-rotSpeed * Math.min(0.08, Math.max(0.004, dtSec)));

    // Key midpoints
    const midHip = _vA.addVectors(_worldPts[IDX.lHip], _worldPts[IDX.rHip]).multiplyScalar(0.5).clone();
    const midShoulder = _vB
      .addVectors(_worldPts[IDX.lShoulder], _worldPts[IDX.rShoulder])
      .multiplyScalar(0.5)
      .clone();
    const torsoSpineVec = _vC.subVectors(midShoulder, midHip).clone();
    if (torsoSpineVec.lengthSq() < 1e-4) torsoSpineVec.set(0, 1, 0);
    torsoSpineVec.normalize();

    // ---------- 2. SIT / STAND POSTURE DETECTION ----------
    const kneesVisible =
      getVis(normLm[25]) > 0.45 &&
      getVis(normLm[26]) > 0.45 &&
      getVis(normLm[27]) > 0.42 &&
      getVis(normLm[28]) > 0.42;

    let targetSitRatio = 0;
    if (options.postureMode === 'sitting') {
      targetSitRatio = 1;
    } else if (options.postureMode === 'standing') {
      targetSitRatio = 0;
    } else if (kneesVisible) {
      // Measure knee flexion from thigh & shin vectors
      const lThigh = _vA.subVectors(_worldPts[IDX.lKnee], _worldPts[IDX.lHip]).normalize();
      const lShin = _vB.subVectors(_worldPts[IDX.lAnkle], _worldPts[IDX.lKnee]).normalize();
      const lKneeDot = THREE.MathUtils.clamp(lThigh.dot(lShin), -1, 1);

      const rThigh = _targetDir.subVectors(_worldPts[IDX.rKnee], _worldPts[IDX.rHip]).normalize();
      const rShin = _localDir.subVectors(_worldPts[IDX.rAnkle], _worldPts[IDX.rKnee]).normalize();
      const rKneeDot = THREE.MathUtils.clamp(rThigh.dot(rShin), -1, 1);

      // Straight leg -> dot ≈ 1.0 (cos 0°); seated 90° bend -> dot ≈ 0.0..0.35
      const avgDot = (lKneeDot + rKneeDot) * 0.5;
      // Also check thigh horizontal component (in sitting, thigh points forward +Z rather than -Y)
      const thighHoriz = (Math.abs(lThigh.z) + Math.abs(rThigh.z)) * 0.5;
      const sitFromKnee = THREE.MathUtils.smoothstep(avgDot, 0.85, 0.25);
      const sitFromThigh = THREE.MathUtils.smoothstep(thighHoriz, 0.28, 0.68);
      targetSitRatio = Math.max(sitFromKnee, sitFromThigh);
    } else {
      // Upper-body desk webcam fallback: infer posture from hip height in normalized frame
      const normMidHipY = ((normLm[23]?.y ?? 0.9) + (normLm[24]?.y ?? 0.9)) * 0.5;
      const normMidShoulderY = ((normLm[11]?.y ?? 0.35) + (normLm[12]?.y ?? 0.35)) * 0.5;
      const torsoSpan = Math.max(0.1, normMidHipY - normMidShoulderY);
      // Standing full-frame usually has torsoSpan < 0.30 and hip higher in frame (< 0.58)
      // Sitting close at desk has hips low (>= 0.82) & large upper-body span
      if (normMidHipY < 0.62 && torsoSpan < 0.30) {
        targetSitRatio = 0;
      } else if (normMidHipY > 0.86) {
        targetSitRatio = 0.65;
      } else {
        targetSitRatio = 0.15;
      }
    }

    this.sitRatioSmoothed = THREE.MathUtils.lerp(
      this.sitRatioSmoothed,
      targetSitRatio,
      Math.min(1, damp * 0.65)
    );

    const posture: PostureStatus =
      this.sitRatioSmoothed > 0.52
        ? 'sitting'
        : Math.abs(torsoSpineVec.z) > 0.28
          ? 'leaning'
          : 'standing';

    // ---------- 3. HIPS (ROOT TRANSLATION, BODY YAW, PELVIS TILT) ----------
    // Compute hip horizontal axis (+X)
    _leftAxis.subVectors(_worldPts[IDX.lHip], _worldPts[IDX.rHip]);
    if (_leftAxis.lengthSq() < 1e-4) _leftAxis.set(1, 0, 0);
    _leftAxis.normalize();

    // Blend shoulder yaw gently with hip yaw because upper-body cameras track shoulders far more reliably than hips
    const shoulderLeft = _vA.subVectors(_worldPts[IDX.lShoulder], _worldPts[IDX.rShoulder]);
    if (shoulderLeft.lengthSq() > 1e-4) {
      shoulderLeft.normalize();
      _leftAxis.lerp(shoulderLeft, 0.45).normalize();
    }

    // Forward = left (+X) × torsoUp (+Y) = +Z
    _fwdAxis.crossVectors(_leftAxis, torsoSpineVec);
    if (_fwdAxis.lengthSq() < 1e-4) _fwdAxis.set(0, 0, 1);
    _fwdAxis.normalize();
    _upAxis.crossVectors(_fwdAxis, _leftAxis).normalize();
    // Re-orthogonalize left
    _leftAxis.crossVectors(_upAxis, _fwdAxis).normalize();

    setBasisQuaternion(_leftAxis, _upAxis, _fwdAxis, _targetWorldQuat);
    // Split pelvis orientation vs spine/chest so hips don't overly lean on waist-up shots
    _euler.setFromQuaternion(_targetWorldQuat, 'YXZ');
    const bodyYawRad = THREE.MathUtils.clamp(_euler.y, -1.25, 1.25);
    const leanPitchRad = THREE.MathUtils.clamp(_euler.x, -0.58, 0.72);
    const leanRollRad = THREE.MathUtils.clamp(_euler.z, -0.45, 0.45);

    _targetLocalQuat.setFromEuler(
      new THREE.Euler(leanPitchRad * 0.28, bodyYawRad * 0.65, leanRollRad * 0.28, 'YXZ')
    );
    bones.hips.quaternion.slerp(_targetLocalQuat, damp);

    // Subtle horizontal body sway + vertical sit/stand drop
    const targetHipY = THREE.MathUtils.lerp(0.94, 0.56, this.sitRatioSmoothed);
    // Also mirror lateral screen shift slightly when standing/leaning across frame
    const normCenterX = ((normLm[23]?.x ?? 0.5) + (normLm[24]?.x ?? 0.5)) * 0.5;
    const screenShiftX = (mirror ? 0.5 - normCenterX : normCenterX - 0.5) * 0.52;
    bones.hips.position.x = THREE.MathUtils.lerp(
      bones.hips.position.x,
      THREE.MathUtils.clamp(screenShiftX, -0.32, 0.32),
      damp * 0.55
    );
    bones.hips.position.y = THREE.MathUtils.lerp(bones.hips.position.y, targetHipY, damp * 0.55);

    // ---------- 4. SPINE & CHEST (UPPER-BODY TWIST, FORWARD/SIDE LEAN) ----------
    // Compute remaining shoulder yaw beyond hips
    const shoulderYawApprox = Math.atan2(-shoulderLeft.z, shoulderLeft.x);
    const upperTwist = THREE.MathUtils.clamp(shoulderYawApprox - bodyYawRad * 0.65, -0.55, 0.55);

    _targetLocalQuat.setFromEuler(
      new THREE.Euler(leanPitchRad * 0.36, upperTwist * 0.45, leanRollRad * 0.36, 'YXZ')
    );
    bones.spine.quaternion.slerp(_targetLocalQuat, damp);

    _targetLocalQuat.setFromEuler(
      new THREE.Euler(leanPitchRad * 0.36, upperTwist * 0.55, leanRollRad * 0.36, 'YXZ')
    );
    bones.chest.quaternion.slerp(_targetLocalQuat, damp);

    // Compute Chest world quaternion cleanly for child neck/arm solving
    rig.root.updateMatrixWorld(true);
    const chestWorldQuat = new THREE.Quaternion();
    bones.chest.getWorldQuaternion(chestWorldQuat);

    // ---------- 5. NECK & HEAD (YAW, PITCH, ROLL + BLINKING) ----------
    const nose = _worldPts[0];
    const lEar = _worldPts[IDX.lEar];
    const rEar = _worldPts[IDX.rEar];
    const earMid = _vA.addVectors(lEar, rEar).multiplyScalar(0.5);

    _leftAxis.subVectors(lEar, rEar);
    if (_leftAxis.lengthSq() < 1e-4) _leftAxis.copy(shoulderLeft);
    _leftAxis.normalize();

    _fwdAxis.subVectors(nose, earMid);
    // Fallback toward chest forward if face landmarks low visibility
    if (_fwdAxis.lengthSq() < 1e-4 || getVis(normLm[0]) < 0.35) {
      _fwdAxis.set(0, 0, 1).applyQuaternion(chestWorldQuat);
    }
    // Orthogonalize forward against leftAxis
    _fwdAxis.addScaledVector(_leftAxis, -_fwdAxis.dot(_leftAxis));
    if (_fwdAxis.lengthSq() < 1e-4) _fwdAxis.set(0, 0, 1);
    _fwdAxis.normalize();

    // Right-handed: Up = Forward (+Z) × Left (+X) = +Y
    _upAxis.crossVectors(_fwdAxis, _leftAxis).normalize();
    _leftAxis.crossVectors(_upAxis, _fwdAxis).normalize();

    setBasisQuaternion(_leftAxis, _upAxis, _fwdAxis, _targetWorldQuat);
    _invParentQuat.copy(chestWorldQuat).invert();
    _targetLocalQuat.multiplyQuaternions(_invParentQuat, _targetWorldQuat);
    clampEuler(_targetLocalQuat, -0.68, 0.72, -1.08, 1.08, -0.58, 0.58);

    // Split 35% to Neck, 65% to Head
    const neckQuat = new THREE.Quaternion().slerpQuaternions(
      new THREE.Quaternion(),
      _targetLocalQuat,
      0.35
    );
    bones.neck.quaternion.slerp(neckQuat, damp);
    bones.neck.updateMatrixWorld(true);

    const neckWorldQuat = new THREE.Quaternion();
    bones.neck.getWorldQuaternion(neckWorldQuat);
    _invParentQuat.copy(neckWorldQuat).invert();
    _targetLocalQuat.multiplyQuaternions(_invParentQuat, _targetWorldQuat);
    clampEuler(_targetLocalQuat, -0.52, 0.55, -0.82, 0.82, -0.45, 0.45);
    bones.head.quaternion.slerp(_targetLocalQuat, damp);

    _euler.setFromQuaternion(_targetLocalQuat, 'YXZ');
    const headYawDeg = Math.round(THREE.MathUtils.radToDeg(_euler.y));
    const headPitchDeg = Math.round(THREE.MathUtils.radToDeg(_euler.x));
    const headRollDeg = Math.round(THREE.MathUtils.radToDeg(_euler.z));

    // Natural subtle eye blink so avatar feels alive even during live tracking
    if (tSec >= this.blinkTimer) {
      this.blinkProgress = 1.0;
      this.blinkTimer = tSec + 2.5 + Math.random() * 2.8;
    }
    this.blinkProgress = Math.max(0, this.blinkProgress - dtSec * 6.5);
    if (rig.eyelids.left && rig.eyelids.right) {
      const lidPitch = THREE.MathUtils.lerp(-0.35, 0.55, Math.sin(this.blinkProgress * Math.PI));
      rig.eyelids.left.rotation.x = lidPitch;
      rig.eyelids.right.rotation.x = lidPitch;
    }

    // ---------- 6. LEFT & RIGHT SHOULDERS, UPPER ARMS, FOREARMS & HANDS ----------
    const solveLimbChain = (
      shoulderBone: THREE.Bone | null,
      upperBone: THREE.Bone,
      lowerBone: THREE.Bone,
      endBone: THREE.Bone | null,
      upperRestDir: THREE.Vector3,
      lowerRestDir: THREE.Vector3,
      endRestDir: THREE.Vector3 | null,
      pStart: THREE.Vector3,
      pMid: THREE.Vector3,
      pEnd: THREE.Vector3,
      pHandTip: THREE.Vector3 | null,
      visMid: number,
      visEnd: number,
      side: 1 | -1
    ) => {
      // Subtle clavicle / shoulder shrug based on shoulder height relative to opposite shoulder
      if (shoulderBone) {
        const dy = pStart.y - midShoulder.y;
        const shrugZ = THREE.MathUtils.clamp(side * (dy * 1.4), -0.18, 0.34);
        _targetLocalQuat.setFromEuler(new THREE.Euler(0, 0, shrugZ, 'YXZ'));
        shoulderBone.quaternion.slerp(_targetLocalQuat, damp * 0.7);
        shoulderBone.updateMatrixWorld(true);
      }

      if (visMid < 0.25) return;

      // Upper limb segment vector (shoulder -> elbow OR hip -> knee)
      upperBone.parent!.getWorldQuaternion(_qUpperParent);
      _invParentQuat.copy(_qUpperParent).invert();

      _targetDir.subVectors(pMid, pStart);
      if (_targetDir.lengthSq() < 1e-4) return;
      _targetDir.normalize();

      _localDir.copy(_targetDir).applyQuaternion(_invParentQuat).normalize();
      _swingQuat.setFromUnitVectors(upperRestDir, _localDir);

      // Pole-vector twist alignment if forearm/shin is bent (prevents arm roll flip!)
      if (visEnd >= 0.3) {
        const lowerVecWorld = _vB.subVectors(pEnd, pMid);
        if (lowerVecWorld.lengthSq() > 1e-4) {
          lowerVecWorld.normalize();
          const bendDot = THREE.MathUtils.clamp(_targetDir.dot(lowerVecWorld), -1, 1);
          // Only apply twist alignment when joint bend > ~18 deg
          if (bendDot < 0.94) {
            _vWorldBoneAxis.copy(_targetDir);
            _qTempWorld.multiplyQuaternions(_qUpperParent, _swingQuat);
            _vCurLowerWorld.copy(lowerRestDir).applyQuaternion(_qTempWorld);
            // Project both current lower direction & target lower direction onto plane perp to bone
            _vCurLowerWorld.addScaledVector(_vWorldBoneAxis, -_vCurLowerWorld.dot(_vWorldBoneAxis));
            _vDesiredLowerProj
              .copy(lowerVecWorld)
              .addScaledVector(_vWorldBoneAxis, -lowerVecWorld.dot(_vWorldBoneAxis));
            if (_vCurLowerWorld.lengthSq() > 1e-3 && _vDesiredLowerProj.lengthSq() > 1e-3) {
              _vCurLowerWorld.normalize();
              _vDesiredLowerProj.normalize();
              const twistDot = THREE.MathUtils.clamp(
                _vCurLowerWorld.dot(_vDesiredLowerProj),
                -1,
                1
              );
              const cross = _vC.crossVectors(_vCurLowerWorld, _vDesiredLowerProj);
              const sinSign = cross.dot(_vWorldBoneAxis) >= 0 ? 1 : -1;
              const twistAngle = Math.acos(twistDot) * sinSign;
              // Apply partial local twist around bone axis
              _twistQuat.setFromAxisAngle(
                _localDir,
                THREE.MathUtils.clamp(twistAngle, -1.65, 1.65)
              );
              _swingQuat.premultiply(_twistQuat);
            }
          }
        }
      }

      upperBone.quaternion.slerp(_swingQuat, damp);
      upperBone.updateMatrixWorld(true);

      if (visEnd < 0.25) return;

      // Lower limb segment (elbow -> wrist OR knee -> ankle)
      const lowerParentQuat = new THREE.Quaternion();
      lowerBone.parent!.getWorldQuaternion(lowerParentQuat);
      _invParentQuat.copy(lowerParentQuat).invert();

      _targetDir.subVectors(pEnd, pMid);
      if (_targetDir.lengthSq() < 1e-4) return;
      _targetDir.normalize();

      _localDir.copy(_targetDir).applyQuaternion(_invParentQuat).normalize();
      _swingQuat.setFromUnitVectors(lowerRestDir, _localDir);
      lowerBone.quaternion.slerp(_swingQuat, damp);
      lowerBone.updateMatrixWorld(true);

      // Hand / wrist tracking if available
      if (endBone && endRestDir && pHandTip) {
        const handParentQuat = new THREE.Quaternion();
        endBone.parent!.getWorldQuaternion(handParentQuat);
        _invParentQuat.copy(handParentQuat).invert();
        _targetDir.subVectors(pHandTip, pEnd);
        if (_targetDir.lengthSq() > 1e-5) {
          _targetDir.normalize();
          _localDir.copy(_targetDir).applyQuaternion(_invParentQuat).normalize();
          _swingQuat.setFromUnitVectors(endRestDir, _localDir);
          clampEuler(_swingQuat, -0.85, 0.85, -1.1, 1.1, -0.9, 0.9);
          endBone.quaternion.slerp(_swingQuat, damp * 0.9);
        }
      }
    };

    const lHandMid = _vA.addVectors(_worldPts[IDX.lIndex], _worldPts[IDX.lPinky]).multiplyScalar(0.5).clone();
    const rHandMid = _vB.addVectors(_worldPts[IDX.rIndex], _worldPts[IDX.rPinky]).multiplyScalar(0.5).clone();

    solveLimbChain(
      bones.leftShoulder,
      bones.leftUpperArm,
      bones.leftForearm,
      bones.leftHand,
      restBoneDirs.leftUpperArm!,
      restBoneDirs.leftForearm!,
      restBoneDirs.leftHand!,
      _worldPts[IDX.lShoulder],
      _worldPts[IDX.lElbow],
      _worldPts[IDX.lWrist],
      getVis(normLm[IDX.lIndex]) > 0.25 ? lHandMid : null,
      getVis(normLm[IDX.lElbow]),
      getVis(normLm[IDX.lWrist]),
      1
    );

    solveLimbChain(
      bones.rightShoulder,
      bones.rightUpperArm,
      bones.rightForearm,
      bones.rightHand,
      restBoneDirs.rightUpperArm!,
      restBoneDirs.rightForearm!,
      restBoneDirs.rightHand!,
      _worldPts[IDX.rShoulder],
      _worldPts[IDX.rElbow],
      _worldPts[IDX.rWrist],
      getVis(normLm[IDX.rIndex]) > 0.25 ? rHandMid : null,
      getVis(normLm[IDX.rElbow]),
      getVis(normLm[IDX.rWrist]),
      -1
    );

    // ---------- 7. LEGS (LIVE TRACKING WHEN IN FRAME, SMOOTH SIT/STAND BLEND WHEN CROPPED) ----------
    if (kneesVisible && options.postureMode === 'auto') {
      solveLimbChain(
        null,
        bones.leftThigh,
        bones.leftShin,
        null,
        restBoneDirs.leftThigh!,
        restBoneDirs.leftShin!,
        null,
        _worldPts[IDX.lHip],
        _worldPts[IDX.lKnee],
        _worldPts[IDX.lAnkle],
        null,
        getVis(normLm[IDX.lKnee]),
        getVis(normLm[IDX.lAnkle]),
        1
      );
      solveLimbChain(
        null,
        bones.rightThigh,
        bones.rightShin,
        null,
        restBoneDirs.rightThigh!,
        restBoneDirs.rightShin!,
        null,
        _worldPts[IDX.rHip],
        _worldPts[IDX.rKnee],
        _worldPts[IDX.rAnkle],
        null,
        getVis(normLm[IDX.rKnee]),
        getVis(normLm[IDX.rAnkle]),
        -1
      );
    } else {
      // Smooth standing <-> sitting lower body from sitRatioSmoothed
      const sitAngle = THREE.MathUtils.lerp(0, -1.42, this.sitRatioSmoothed);
      const kneeBend = THREE.MathUtils.lerp(0.03, 1.42, this.sitRatioSmoothed);

      _targetLocalQuat.setFromEuler(new THREE.Euler(sitAngle, 0.03, 0.02, 'YXZ'));
      bones.leftThigh.quaternion.slerp(_targetLocalQuat, damp * 0.65);

      _targetLocalQuat.setFromEuler(new THREE.Euler(sitAngle, -0.03, -0.02, 'YXZ'));
      bones.rightThigh.quaternion.slerp(_targetLocalQuat, damp * 0.65);

      _targetLocalQuat.setFromEuler(new THREE.Euler(kneeBend, 0, 0, 'YXZ'));
      bones.leftShin.quaternion.slerp(_targetLocalQuat, damp * 0.65);
      bones.rightShin.quaternion.slerp(_targetLocalQuat, damp * 0.65);
    }

    // Keep feet planted parallel to ground based on sit ratio
    const footPitch = THREE.MathUtils.lerp(0, -0.05, this.sitRatioSmoothed);
    bones.leftFoot.rotation.x = THREE.MathUtils.lerp(bones.leftFoot.rotation.x, footPitch, damp * 0.6);
    bones.rightFoot.rotation.x = THREE.MathUtils.lerp(bones.rightFoot.rotation.x, footPitch, damp * 0.6);

    return {
      personDetected: confidence > 0.35,
      confidence,
      posture,
      sitRatio: this.sitRatioSmoothed,
      bodyYawDeg: Math.round(THREE.MathUtils.radToDeg(bodyYawRad)),
      headYawDeg,
      headPitchDeg,
      headRollDeg,
    };
  }
}

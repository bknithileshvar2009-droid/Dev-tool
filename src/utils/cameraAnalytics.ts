/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { PoseLandmark } from './realisticBoyRig';

export interface HandLandmarkPoint {
  x: number;
  y: number;
  z: number;
}

export interface AutoLightingMetrics {
  meanLuma: number;         // 0..255 perceived brightness
  contrastSpan: number;     // dynamic spread
  isLowLight: boolean;
  brightnessFactor: number; // 1.0..1.92
  contrastFactor: number;   // 1.0..1.34
  filterCss: string;        // CSS filter string for <video>
}

export type DistractionReason =
  | 'mobile_phone'
  | 'looking_away'
  | 'away_from_desk';

export interface NormalizedBox {
  x: number; // center x (0..1)
  y: number; // center y (0..1)
  w: number; // width (0..1)
  h: number; // height (0..1)
  label: string;
}

export interface PostureFocusTrackerState {
  slouchEma: number;
  slouchStartMs: number | null;
  lastEvalMs: number;
  mobileConfidenceEma: number;
  gazeAwayScoreEma: number;
  mobileHoldAccumMs: number;
  lookAwayAccumMs: number;
  awayDeskAccumMs: number;
  activeAlertReason: DistractionReason | null;
  alertActiveSinceMs: number | null;
  refocusAccumMs: number;
  prevPalmX: number | null;
  prevPalmMs: number;
  lastSwipeMs: number;
  wasPinching: boolean;
  lastPinchMs: number;
  tipRotationIdx: number;
}

export interface PostureFocusResult {
  slouchScore: number;
  isProlongedSlouching: boolean;
  slouchDurationMs: number;
  postureTip: string | null;
  isDistracted: boolean;
  distractionReason: DistractionReason | null;
  distractionDurationMs: number;
  distractionHeadline: string | null;
  distractionDetail: string | null;
  distractionSubMetrics: string | null;
  /** 0..1 pre-trigger buildup toward full distraction alert */
  warningBuildupRatio: number;
  warningReason: DistractionReason | null;
  /** 0..1 recovery progress while user refocuses to auto-clear active alert */
  refocusRecoveryRatio: number;
  mobileConfidence: number;
  gazeOffScore: number;
  detectedPhoneBox: NormalizedBox | null;
}

export type DetectedHandGesture = 'pinch' | 'swipe_left' | 'swipe_right' | null;

const POSTURE_CORRECTION_TIPS: string[] = [
  'Roll your shoulders gently back and un-hunch your upper spine.',
  'Bring your chin slightly back so your ears stack cleanly above your shoulders.',
  'Lift your study material or raise your gaze slightly to relieve neck strain.',
  'Sit upright with both shoulders level and take one slow, deep breath.',
];

export function createInitialTrackerState(): PostureFocusTrackerState {
  return {
    slouchEma: 0,
    slouchStartMs: null,
    lastEvalMs: 0,
    mobileConfidenceEma: 0,
    gazeAwayScoreEma: 0,
    mobileHoldAccumMs: 0,
    lookAwayAccumMs: 0,
    awayDeskAccumMs: 0,
    activeAlertReason: null,
    alertActiveSinceMs: null,
    refocusAccumMs: 0,
    prevPalmX: null,
    prevPalmMs: 0,
    lastSwipeMs: 0,
    wasPinching: false,
    lastPinchMs: 0,
    tipRotationIdx: 0,
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

/**
 * Analyzes frame brightness & contrast on a small 48x36 offscreen sample canvas,
 * smoothing brightness/contrast filters to avoid visible flicker.
 */
export function analyzeCameraLighting(
  video: HTMLVideoElement,
  sampleCanvas: HTMLCanvasElement,
  prev: AutoLightingMetrics | null,
  enabled: boolean
): AutoLightingMetrics {
  if (!enabled || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
    return {
      meanLuma: prev?.meanLuma ?? 128,
      contrastSpan: prev?.contrastSpan ?? 100,
      isLowLight: false,
      brightnessFactor: 1,
      contrastFactor: 1,
      filterCss: 'none',
    };
  }

  const w = sampleCanvas.width;
  const h = sampleCanvas.height;
  const ctx = sampleCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    return (
      prev ?? {
        meanLuma: 128,
        contrastSpan: 100,
        isLowLight: false,
        brightnessFactor: 1,
        contrastFactor: 1,
        filterCss: 'none',
      }
    );
  }

  ctx.drawImage(video, 0, 0, w, h);
  const { data } = ctx.getImageData(0, 0, w, h);

  let sum = 0;
  let minL = 255;
  let maxL = 0;
  const pxCount = data.length / 4;

  for (let i = 0; i < data.length; i += 4) {
    const luma = 0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2];
    sum += luma;
    if (luma < minL) minL = luma;
    if (luma > maxL) maxL = luma;
  }

  const meanLuma = sum / Math.max(1, pxCount);
  const contrastSpan = Math.max(0, maxL - minL);
  const isLowLight = meanLuma < 96;

  let targetBrightness = 1.0;
  if (meanLuma < 105) {
    const darkness = Math.min(1, Math.max(0, (105 - meanLuma) / 78));
    targetBrightness = 1.0 + darkness * 0.88;
  } else if (meanLuma > 215) {
    targetBrightness = 0.92;
  }

  let targetContrast = 1.0;
  if (contrastSpan < 110 || meanLuma < 96) {
    const flatRatio = Math.min(1, Math.max(0, (115 - contrastSpan) / 80));
    const darkLift = meanLuma < 96 ? 0.14 : 0;
    targetContrast = Math.min(1.36, 1.0 + flatRatio * 0.24 + darkLift);
  }

  const alpha = 0.2;
  const smoothBrightness = prev
    ? prev.brightnessFactor + (targetBrightness - prev.brightnessFactor) * alpha
    : targetBrightness;
  const smoothContrast = prev
    ? prev.contrastFactor + (targetContrast - prev.contrastFactor) * alpha
    : targetContrast;

  const bRounded = Math.round(smoothBrightness * 100) / 100;
  const cRounded = Math.round(smoothContrast * 100) / 100;

  return {
    meanLuma: Math.round(meanLuma),
    contrastSpan: Math.round(contrastSpan),
    isLowLight,
    brightnessFactor: bRounded,
    contrastFactor: cRounded,
    filterCss:
      Math.abs(bRounded - 1) < 0.02 && Math.abs(cRounded - 1) < 0.02
        ? 'none'
        : `brightness(${bRounded.toFixed(2)}) contrast(${cRounded.toFixed(2)})`,
  };
}

/**
 * Multi-signal Mobile Device Grip & Handheld Screen Classifier:
 * Combines 21-point HandLandmarker finger-curl / thumb-opposition kinematics
 * with 33-point Pose forearm flexion, medial wrist position, and head-to-hand gaze alignment.
 */
function detectMobileDeviceHold(params: {
  normPose: PoseLandmark[];
  worldPose: PoseLandmark[] | null;
  handLandmarks: HandLandmarkPoint[][] | null;
  shoulderWidth: number;
  midShX: number;
  midShY: number;
  eyeMidY: number;
  nose: PoseLandmark;
  lEar?: PoseLandmark;
  rEar?: PoseLandmark;
  headPitchedDown: boolean;
}): {
  instantMobileScore: number;
  phoneBox: NormalizedBox | null;
  gripSummary: string | null;
} {
  const {
    normPose,
    worldPose,
    handLandmarks,
    shoulderWidth,
    midShX,
    midShY,
    eyeMidY,
    nose,
    lEar,
    rEar,
    headPitchedDown,
  } = params;

  let bestScore = 0;
  let bestBox: NormalizedBox | null = null;
  let gripSummary: string | null = null;

  // 1. Two-handed phone texting / landscape holding check (when 2 hands are visible)
  if (handLandmarks && handLandmarks.length >= 2) {
    const h0 = handLandmarks[0];
    const h1 = handLandmarks[1];
    if (h0?.length >= 21 && h1?.length >= 21) {
      const p0 = h0[9];
      const p1 = h1[9];
      const palmDist = Math.hypot(p0.x - p1.x, p0.y - p1.y);
      const avgX = (p0.x + p1.x) * 0.5;
      const avgY = (p0.y + p1.y) * 0.5;
      const inTorsoCorridor =
        Math.abs(avgX - midShX) < shoulderWidth * 0.95 &&
        avgY > eyeMidY - 0.06 &&
        avgY < midShY + shoulderWidth * 1.05;

      if (inTorsoCorridor && palmDist < shoulderWidth * 0.95 && palmDist > 0.03) {
        bestScore = 0.92;
        bestBox = {
          x: avgX,
          y: avgY,
          w: Math.max(0.14, palmDist + 0.08),
          h: 0.16,
          label: '2-Hand Mobile Grip',
        };
        gripSummary = 'Two-handed mobile device texting/viewing grip detected';
      }
    }
  }

  // 2. Single-hand 21-point HandLandmarker mobile chassis cradle / scrolling posture
  if (handLandmarks && handLandmarks.length > 0) {
    for (const hand of handLandmarks) {
      if (!hand || hand.length < 21) continue;

      const wrist = hand[0];
      const thumbCmc = hand[1];
      const thumbTip = hand[4];
      const indexMcp = hand[5];
      const indexTip = hand[8];
      const middleMcp = hand[9];
      const middleTip = hand[12];
      const ringMcp = hand[13];
      const ringTip = hand[16];
      const pinkyMcp = hand[17];
      const pinkyTip = hand[20];

      const palmLen = Math.max(0.035, Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y));

      // Measure finger curl of index, middle, ring, pinky (curled around phone edges/back vs wide flat open palm)
      const dIndex = Math.hypot(indexTip.x - indexMcp.x, indexTip.y - indexMcp.y) / palmLen;
      const dMiddle = Math.hypot(middleTip.x - middleMcp.x, middleTip.y - middleMcp.y) / palmLen;
      const dRing = Math.hypot(ringTip.x - ringMcp.x, ringTip.y - ringMcp.y) / palmLen;
      const dPinky = Math.hypot(pinkyTip.x - pinkyMcp.x, pinkyTip.y - pinkyMcp.y) / palmLen;
      const avgFingerExtension = (dIndex + dMiddle + dRing + dPinky) * 0.25;

      // In a phone cradle grip, fingers wrap around the device back/side (extension ~ 0.32..0.95)
      // while the thumb opposes across the screen (thumbTip separated from thumbCmc & hovering near index/middle)
      const isPhoneCurlRange = avgFingerExtension >= 0.28 && avgFingerExtension <= 1.05;
      const thumbSpan = Math.hypot(thumbTip.x - indexMcp.x, thumbTip.y - indexMcp.y) / palmLen;
      const isThumbScrollingPose = thumbSpan >= 0.35 && thumbSpan <= 1.35;

      // Vertical or diagonal hand orientation (wrist below or level with middle MCP, not hanging limp downward)
      const isCradleOrientation = wrist.y >= middleMcp.y - palmLen * 0.35;

      // Location zones:
      // Zone A: Near ear (phone call)
      const distToLEar = lEar ? Math.hypot(middleMcp.x - lEar.x, middleMcp.y - lEar.y) : 9;
      const distToREar = rEar ? Math.hypot(middleMcp.x - rEar.x, middleMcp.y - rEar.y) : 9;
      const isNearEar = Math.min(distToLEar, distToREar) < shoulderWidth * 0.58;

      // Zone B: Viewing corridor in front of chest, chin, or upper lap
      const inViewingCorridorX = Math.abs(middleMcp.x - midShX) < shoulderWidth * 1.18;
      const inViewingCorridorY =
        middleMcp.y > eyeMidY - 0.08 && middleMcp.y < midShY + shoulderWidth * 0.98;

      // Gaze coupling: user's nose/face is angled toward this hand or pitched down toward it
      const noseToHandX = Math.abs(nose.x - middleMcp.x);
      const isGazeCoupled =
        headPitchedDown ||
        noseToHandX < shoulderWidth * 0.65 ||
        middleMcp.y < midShY + shoulderWidth * 0.35;

      let handScore = 0;
      let handLabel = 'Mobile Device Grip';

      if (isNearEar && isCradleOrientation) {
        handScore = 0.9;
        handLabel = 'Phone at Ear';
      } else if (
        inViewingCorridorX &&
        inViewingCorridorY &&
        isCradleOrientation &&
        isPhoneCurlRange &&
        isThumbScrollingPose
      ) {
        handScore = isGazeCoupled ? 0.88 : 0.72;
        handLabel = 'Handheld Mobile Grip';
      } else if (
        inViewingCorridorX &&
        inViewingCorridorY &&
        isCradleOrientation &&
        headPitchedDown
      ) {
        handScore = 0.76;
        handLabel = 'Phone Viewing Pose';
      }

      if (handScore > bestScore) {
        bestScore = handScore;
        bestBox = {
          x: (middleMcp.x + thumbTip.x) * 0.5,
          y: (middleMcp.y + wrist.y) * 0.5,
          w: clamp(palmLen * 1.45, 0.1, 0.22),
          h: clamp(palmLen * 1.85, 0.12, 0.26),
          label: handLabel,
        };
        gripSummary =
          handLabel === 'Phone at Ear'
            ? 'Hand holding mobile device to ear detected'
            : 'Hand finger-cradle & thumb scrolling posture detected';
      }
    }
  }

  // 3. Pose-landmark 2D + 3D forearm flexion & wrist/index/thumb phone cradle detector
  // (Works even if fingers are partially occluded by the back of the phone or before HandLandmarker finishes loading)
  const checkPoseArmPhoneCradle = (
    sh: PoseLandmark,
    el: PoseLandmark,
    wr: PoseLandmark,
    idx: PoseLandmark | undefined,
    thb: PoseLandmark | undefined,
    wSh: PoseLandmark | undefined,
    wWr: PoseLandmark | undefined,
    sideLabel: string
  ) => {
    if ((wr.visibility ?? 0) < 0.38 || (el.visibility ?? 0) < 0.38) return;

    // Forearm vector (elbow -> wrist) and upper-arm vector (shoulder -> elbow)
    const uX = el.x - sh.x;
    const uY = el.y - sh.y;
    const fX = wr.x - el.x;
    const fY = wr.y - el.y;
    const uLen = Math.hypot(uX, uY);
    const fLen = Math.hypot(fX, fY);
    if (uLen < 0.03 || fLen < 0.03) return;

    // Cosine of elbow bend angle: dot(upperArm, forearm) < 0.25 means elbow is flexed (< ~75-100 deg)
    const elbowCos = (uX * fX + uY * fY) / (uLen * fLen);
    const isElbowFlexed = elbowCos < 0.35 && wr.y < el.y + 0.04;

    // Medial inward bring: wrist is brought closer to torso center X than elbow, or sits inside chest corridor
    const wrDistToMid = Math.abs(wr.x - midShX);
    const elDistToMid = Math.abs(el.x - midShX);
    const isMedialInward =
      wrDistToMid < shoulderWidth * 0.82 && (wrDistToMid <= elDistToMid + 0.04 || wrDistToMid < shoulderWidth * 0.48);

    // Elevation check: wrist is in upper-lap / chest / chin / ear zone
    const isElevated = wr.y > eyeMidY - 0.08 && wr.y < midShY + shoulderWidth * 0.78;

    // 3D depth forward check if available
    const isForwardIn3D =
      wSh && wWr ? wSh.z - wWr.z > 0.07 : true;

    // Hand tip point (average of index #19/20 and thumb #21/22 if visible)
    const tipX = idx && thb ? (idx.x + thb.x) * 0.5 : idx ? idx.x : wr.x;
    const tipY = idx && thb ? (idx.y + thb.y) * 0.5 : idx ? idx.y : wr.y - 0.05;
    const handPointingUpOrIn = tipY <= wr.y + 0.03;

    if (isElbowFlexed && isMedialInward && isElevated && isForwardIn3D && handPointingUpOrIn) {
      const score = headPitchedDown ? 0.84 : 0.68;
      if (score > bestScore) {
        bestScore = score;
        bestBox = {
          x: (wr.x + tipX) * 0.5,
          y: (wr.y + tipY) * 0.5,
          w: 0.13,
          h: 0.17,
          label: `${sideLabel} Hand Phone Hold`,
        };
        gripSummary = `${sideLabel} forearm flexed inward in mobile-holding posture`;
      }
    }
  };

  checkPoseArmPhoneCradle(
    normPose[11],
    normPose[13],
    normPose[15],
    normPose[19],
    normPose[21],
    worldPose?.[11],
    worldPose?.[15],
    'Left'
  );
  checkPoseArmPhoneCradle(
    normPose[12],
    normPose[14],
    normPose[16],
    normPose[20],
    normPose[22],
    worldPose?.[12],
    worldPose?.[16],
    'Right'
  );

  return {
    instantMobileScore: bestScore,
    phoneBox: bestBox,
    gripSummary,
  };
}

/**
 * Evaluates sustained slouching, mobile device holding, and extended looking-away from book/screen.
 */
export function evaluatePostureAndFocus(params: {
  normPose: PoseLandmark[] | null;
  worldPose: PoseLandmark[] | null;
  handLandmarks: HandLandmarkPoint[][] | null;
  headYawDeg: number;
  headPitchDeg?: number;
  bodyYawDeg?: number;
  personDetected: boolean;
  mirrorMode: boolean;
  focusGuardEnabled: boolean;
  triggerThresholdMs?: number;
  nowMs: number;
  state: PostureFocusTrackerState;
}): PostureFocusResult {
  const {
    normPose,
    worldPose,
    handLandmarks,
    headYawDeg,
    headPitchDeg = 0,
    bodyYawDeg = 0,
    personDetected,
    focusGuardEnabled,
    triggerThresholdMs = 2600,
    nowMs,
    state,
  } = params;

  const dtMs = state.lastEvalMs > 0 ? clamp(nowMs - state.lastEvalMs, 16, 450) : 200;
  state.lastEvalMs = nowMs;

  const SLOUCH_TRIGGER_MS = 4500;
  const DISTRACTION_TRIGGER_MS = clamp(triggerThresholdMs, 1500, 8000);
  const AWAY_TRIGGER_MS = Math.max(3200, DISTRACTION_TRIGGER_MS + 600);
  const REFOCUS_CLEAR_MS = 1100;

  // 0. Handle user stepped away from desk frame while Study Focus Guard is ON
  if (!personDetected || !normPose || normPose.length < 25) {
    state.slouchEma = Math.max(0, state.slouchEma * 0.85);
    state.slouchStartMs = null;
    state.mobileConfidenceEma *= 0.75;
    state.gazeAwayScoreEma *= 0.75;

    if (focusGuardEnabled) {
      state.awayDeskAccumMs = Math.min(60000, state.awayDeskAccumMs + dtMs);
      const isAwayDistracted = state.awayDeskAccumMs >= AWAY_TRIGGER_MS;
      if (isAwayDistracted) {
        if (state.activeAlertReason !== 'away_from_desk') {
          state.activeAlertReason = 'away_from_desk';
          state.alertActiveSinceMs = nowMs - state.awayDeskAccumMs;
        }
        state.refocusAccumMs = 0;
      }

      const activeReason = state.activeAlertReason;
      const isAlertShowing = activeReason !== null;
      const alertElapsed =
        state.alertActiveSinceMs !== null ? Math.max(dtMs, nowMs - state.alertActiveSinceMs) : state.awayDeskAccumMs;

      return {
        slouchScore: 0,
        isProlongedSlouching: false,
        slouchDurationMs: 0,
        postureTip: null,
        isDistracted: isAlertShowing,
        distractionReason: activeReason,
        distractionDurationMs: isAlertShowing ? alertElapsed : 0,
        distractionHeadline:
          activeReason === 'away_from_desk'
            ? 'Stepped Away From Study Desk'
            : activeReason === 'mobile_phone'
              ? 'Mobile Device Detected in Hand'
              : activeReason === 'looking_away'
                ? 'Looking Away From Your Book / Screen'
                : null,
        distractionDetail:
          activeReason === 'away_from_desk'
            ? 'You stepped out of the camera study zone for an extended period. Return to your desk to keep your study session on track.'
            : 'Return to your study position in front of your book or screen.',
        distractionSubMetrics: 'No study posture detected in camera frame',
        warningBuildupRatio: clamp(state.awayDeskAccumMs / AWAY_TRIGGER_MS, 0, 1),
        warningReason: state.awayDeskAccumMs > 600 ? 'away_from_desk' : null,
        refocusRecoveryRatio: 0,
        mobileConfidence: 0,
        gazeOffScore: 0,
        detectedPhoneBox: null,
      };
    }

    state.awayDeskAccumMs = 0;
    state.mobileHoldAccumMs = 0;
    state.lookAwayAccumMs = 0;
    state.activeAlertReason = null;
    state.alertActiveSinceMs = null;
    return {
      slouchScore: 0,
      isProlongedSlouching: false,
      slouchDurationMs: 0,
      postureTip: null,
      isDistracted: false,
      distractionReason: null,
      distractionDurationMs: 0,
      distractionHeadline: null,
      distractionDetail: null,
      distractionSubMetrics: null,
      warningBuildupRatio: 0,
      warningReason: null,
      refocusRecoveryRatio: 0,
      mobileConfidence: 0,
      gazeOffScore: 0,
      detectedPhoneBox: null,
    };
  }

  // Decay away-from-desk accumulator rapidly once person is detected
  state.awayDeskAccumMs = Math.max(0, state.awayDeskAccumMs - dtMs * 2.5);

  const nose = normPose[0];
  const lEye = normPose[2];
  const rEye = normPose[5];
  const lEar = normPose[7];
  const rEar = normPose[8];
  const lSh = normPose[11];
  const rSh = normPose[12];

  const shoulderWidth = Math.max(0.08, Math.hypot(lSh.x - rSh.x, lSh.y - rSh.y));
  const midShX = (lSh.x + rSh.x) * 0.5;
  const midShY = (lSh.y + rSh.y) * 0.5;
  const earMidY = ((lEar?.y ?? nose.y) + (rEar?.y ?? nose.y)) * 0.5;
  const eyeMidY = ((lEye?.y ?? nose.y) + (rEye?.y ?? nose.y)) * 0.5;

  // 1. Slouch analysis: cervical head drop + forward hunch relative to shoulder width
  const headAboveShoulderRatio = (midShY - nose.y) / shoulderWidth;
  const earAboveShoulderRatio = (midShY - earMidY) / shoulderWidth;

  let worldForwardHead = 0;
  if (worldPose && worldPose.length > 12) {
    const wNose = worldPose[0];
    const wMidShZ = (worldPose[11].z + worldPose[12].z) * 0.5;
    worldForwardHead = Math.max(0, wMidShZ - wNose.z);
  }

  const noseCollapse = clamp((0.50 - headAboveShoulderRatio) / 0.19, 0, 1);
  const earCollapse = clamp((0.52 - earAboveShoulderRatio) / 0.18, 0, 1);
  const fwdOverhang = clamp((worldForwardHead - 0.12) / 0.12, 0, 1);
  const shoulderAsymmetry = clamp((Math.abs(lSh.y - rSh.y) / shoulderWidth - 0.14) * 3, 0, 1);

  const instantSlouch = Math.min(
    1,
    noseCollapse * 0.44 + earCollapse * 0.31 + fwdOverhang * 0.25 + shoulderAsymmetry * 0.15
  );
  state.slouchEma = state.slouchEma * 0.82 + instantSlouch * 0.18;

  // 2. Extended Looking-Away / Gaze Off-Book Analysis
  const absYaw = Math.abs(headYawDeg);
  const headOffCenterX = Math.abs(nose.x - midShX) / shoulderWidth;

  // Facial profile asymmetry: distance from nose to left eye/ear vs right eye/ear
  let facialYawAsymmetry = 0;
  if (lEye && rEye && (lEye.visibility ?? 1) > 0.35 && (rEye.visibility ?? 1) > 0.35) {
    const dLeft = Math.hypot(nose.x - lEye.x, nose.y - lEye.y);
    const dRight = Math.hypot(nose.x - rEye.x, nose.y - rEye.y);
    const eyeSpan = Math.max(0.015, dLeft + dRight);
    facialYawAsymmetry = Math.abs(dLeft - dRight) / eyeSpan; // 0 when centered, > 0.34 when turned sideways
  }

  // Pitch checks: downward toward phone/lap OR upward staring at ceiling/wall away from desk
  const headPitchedDown =
    nose.y > earMidY + 0.018 || nose.y > eyeMidY + 0.038 || headPitchDeg > 16;
  const headPitchedUpAway =
    nose.y < earMidY - 0.046 || headPitchDeg < -20;

  const yawScore = clamp(Math.max((absYaw - 17) / 14, (headOffCenterX - 0.28) / 0.22, (facialYawAsymmetry - 0.26) / 0.18), 0, 1);
  const pitchUpScore = headPitchedUpAway ? 0.85 : 0;
  const bodyTurnScore = Math.abs(bodyYawDeg) > 28 && absYaw > 15 ? 0.82 : 0;
  const instantGazeAwayScore = Math.max(yawScore, pitchUpScore, bodyTurnScore);
  state.gazeAwayScoreEma = state.gazeAwayScoreEma * 0.72 + instantGazeAwayScore * 0.28;

  // 3. Mobile Device Holding Detection (HandLandmarker 21pt + Pose 33pt Forearm/Wrist Kinematics)
  const mobileCheck = detectMobileDeviceHold({
    normPose,
    worldPose,
    handLandmarks,
    shoulderWidth,
    midShX,
    midShY,
    eyeMidY,
    nose,
    lEar,
    rEar,
    headPitchedDown,
  });

  state.mobileConfidenceEma =
    state.mobileConfidenceEma * 0.68 + mobileCheck.instantMobileScore * 0.32;

  const isFrameHoldingMobile =
    focusGuardEnabled &&
    (mobileCheck.instantMobileScore >= 0.65 || state.mobileConfidenceEma >= 0.56);
  const isFrameLookingAway =
    focusGuardEnabled &&
    (instantGazeAwayScore >= 0.62 || state.gazeAwayScoreEma >= 0.54);

  // 4. Temporal hysteresis accumulators (resistant to 1-2 frame landmark flickers)
  if (isFrameHoldingMobile) {
    state.mobileHoldAccumMs = Math.min(60000, state.mobileHoldAccumMs + dtMs);
  } else {
    state.mobileHoldAccumMs = Math.max(0, state.mobileHoldAccumMs - dtMs * 1.65);
  }

  if (isFrameLookingAway) {
    state.lookAwayAccumMs = Math.min(60000, state.lookAwayAccumMs + dtMs);
  } else {
    state.lookAwayAccumMs = Math.max(0, state.lookAwayAccumMs - dtMs * 1.65);
  }

  // Trigger or maintain active distraction alert
  if (!focusGuardEnabled) {
    state.activeAlertReason = null;
    state.alertActiveSinceMs = null;
    state.refocusAccumMs = 0;
  } else {
    if (state.mobileHoldAccumMs >= DISTRACTION_TRIGGER_MS) {
      if (state.activeAlertReason !== 'mobile_phone') {
        state.activeAlertReason = 'mobile_phone';
        if (state.alertActiveSinceMs === null) {
          state.alertActiveSinceMs = nowMs - state.mobileHoldAccumMs;
        }
      }
      state.refocusAccumMs = 0;
    } else if (state.lookAwayAccumMs >= DISTRACTION_TRIGGER_MS) {
      if (state.activeAlertReason === null) {
        state.activeAlertReason = 'looking_away';
        state.alertActiveSinceMs = nowMs - state.lookAwayAccumMs;
      }
      state.refocusAccumMs = 0;
    } else if (state.activeAlertReason !== null) {
      // User is currently in an active alert state; check if they have put the phone down & refocused
      if (!isFrameHoldingMobile && !isFrameLookingAway) {
        state.refocusAccumMs += dtMs;
        if (state.refocusAccumMs >= REFOCUS_CLEAR_MS) {
          state.activeAlertReason = null;
          state.alertActiveSinceMs = null;
          state.mobileHoldAccumMs = 0;
          state.lookAwayAccumMs = 0;
          state.refocusAccumMs = 0;
        }
      } else {
        state.refocusAccumMs = Math.max(0, state.refocusAccumMs - dtMs);
      }
    }
  }

  const isDistracted = state.activeAlertReason !== null;
  const activeReason = state.activeAlertReason;
  const distractionElapsed =
    isDistracted && state.alertActiveSinceMs !== null
      ? Math.max(DISTRACTION_TRIGGER_MS, nowMs - state.alertActiveSinceMs)
      : Math.max(state.mobileHoldAccumMs, state.lookAwayAccumMs);

  // Pre-trigger buildup bar (0..1) so user gets live visual feedback before full overlay triggers
  const maxAccum = Math.max(state.mobileHoldAccumMs, state.lookAwayAccumMs);
  const warningBuildupRatio = isDistracted
    ? 1
    : clamp(maxAccum / DISTRACTION_TRIGGER_MS, 0, 1);
  const warningReason: DistractionReason | null =
    maxAccum < 350
      ? null
      : state.mobileHoldAccumMs >= state.lookAwayAccumMs
        ? 'mobile_phone'
        : 'looking_away';

  // Slouch evaluation (paused while distraction alert is active)
  let isProlongedSlouching = false;
  let slouchDurationMs = 0;
  if (!isDistracted && state.slouchEma >= 0.56) {
    if (state.slouchStartMs === null) {
      state.slouchStartMs = nowMs;
      state.tipRotationIdx = (state.tipRotationIdx + 1) % POSTURE_CORRECTION_TIPS.length;
    }
    slouchDurationMs = nowMs - state.slouchStartMs;
    isProlongedSlouching = slouchDurationMs >= SLOUCH_TRIGGER_MS;
  } else {
    state.slouchStartMs = null;
  }

  let distractionHeadline: string | null = null;
  let distractionDetail: string | null = null;
  let distractionSubMetrics: string | null = null;

  if (isDistracted && activeReason === 'mobile_phone') {
    distractionHeadline = 'Mobile Device Detected in Your Hand';
    distractionDetail =
      'Camera pose tracking detected a handheld phone posture while studying. Set your mobile device aside and bring your eyes back to your book or study screen.';
    distractionSubMetrics = `${
      mobileCheck.gripSummary || 'Handheld phone posture active'
    } · Grip Confidence ${Math.round(Math.max(0.74, state.mobileConfidenceEma) * 100)}%`;
  } else if (isDistracted && activeReason === 'looking_away') {
    distractionHeadline = 'You Have Looked Away From Your Study Task';
    distractionDetail =
      'Your head and gaze have been turned away from your book or screen for an extended period. Center your gaze back on your study material to stay in deep focus.';
    distractionSubMetrics = `Head Yaw ${Math.abs(headYawDeg)}° · Gaze Deviation ${Math.round(
      Math.max(0.7, state.gazeAwayScoreEma) * 100
    )}%`;
  } else if (isDistracted && activeReason === 'away_from_desk') {
    distractionHeadline = 'Stepped Away From Study Desk';
    distractionDetail =
      'You left your study frame while Focus Guard was active. Return to your desk and book to resume your session.';
    distractionSubMetrics = 'Subject absent from study camera zone';
  }

  return {
    slouchScore: Math.round(state.slouchEma * 100) / 100,
    isProlongedSlouching,
    slouchDurationMs,
    postureTip: isProlongedSlouching
      ? POSTURE_CORRECTION_TIPS[state.tipRotationIdx % POSTURE_CORRECTION_TIPS.length]
      : null,
    isDistracted,
    distractionReason: activeReason,
    distractionDurationMs: isDistracted ? distractionElapsed : 0,
    distractionHeadline,
    distractionDetail,
    distractionSubMetrics,
    warningBuildupRatio,
    warningReason,
    refocusRecoveryRatio: isDistracted ? clamp(state.refocusAccumMs / REFOCUS_CLEAR_MS, 0, 1) : 0,
    mobileConfidence: Math.round(state.mobileConfidenceEma * 100) / 100,
    gazeOffScore: Math.round(state.gazeAwayScoreEma * 100) / 100,
    detectedPhoneBox: mobileCheck.phoneBox,
  };
}

/**
 * Recognizes pinch (thumb #4 + index #8) and horizontal swipe gestures from HandLandmarker 21-point landmarks.
 */
export function detectHandGestures(
  handLandmarks: HandLandmarkPoint[][] | null,
  mirrorMode: boolean,
  nowMs: number,
  state: PostureFocusTrackerState
): DetectedHandGesture {
  if (!handLandmarks || handLandmarks.length === 0) {
    state.wasPinching = false;
    state.prevPalmX = null;
    return null;
  }

  const hand = handLandmarks[0];
  if (!hand || hand.length < 21) return null;

  const wrist = hand[0];
  const thumbTip = hand[4];
  const indexTip = hand[8];
  const middleMcp = hand[9];

  const palmScale = Math.max(0.04, Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y));
  const pinchDistRatio = Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y) / palmScale;

  if (pinchDistRatio < 0.34) {
    if (!state.wasPinching && nowMs - state.lastPinchMs > 900) {
      state.wasPinching = true;
      state.lastPinchMs = nowMs;
      return 'pinch';
    }
    state.wasPinching = true;
  } else if (pinchDistRatio > 0.48) {
    state.wasPinching = false;
  }

  const palmX = mirrorMode ? 1 - middleMcp.x : middleMcp.x;
  if (state.prevPalmX !== null && nowMs - state.prevPalmMs < 350) {
    const dx = palmX - state.prevPalmX;
    const dtSec = Math.max(0.02, (nowMs - state.prevPalmMs) / 1000);
    const velX = dx / dtSec;
    if (Math.abs(velX) > 0.68 && Math.abs(dx) > 0.08 && nowMs - state.lastSwipeMs > 1100) {
      state.lastSwipeMs = nowMs;
      state.prevPalmX = palmX;
      state.prevPalmMs = nowMs;
      return velX > 0 ? 'swipe_right' : 'swipe_left';
    }
  }

  state.prevPalmX = palmX;
  state.prevPalmMs = nowMs;
  return null;
}

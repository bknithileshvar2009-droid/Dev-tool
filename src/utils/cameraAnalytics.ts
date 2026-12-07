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

export interface PostureFocusTrackerState {
  slouchEma: number;
  slouchStartMs: number | null;
  awayStartMs: number | null;
  distractionStartMs: number | null;
  distractionCandidate: DistractionReason | null;
  prevPalmX: number | null;
  prevPalmMs: number;
  lastSwipeMs: number;
  wasPinching: boolean;
  lastPinchMs: number;
  tipRotationIdx: number;
}

export type DistractionReason =
  | 'mobile_phone'
  | 'looking_away'
  | 'away_from_desk';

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
    awayStartMs: null,
    distractionStartMs: null,
    distractionCandidate: null,
    prevPalmX: null,
    prevPalmMs: 0,
    lastSwipeMs: 0,
    wasPinching: false,
    lastPinchMs: 0,
    tipRotationIdx: 0,
  };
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

  // Target gain curves calibrated for indoor low-light webcams without clipping bright scenes
  let targetBrightness = 1.0;
  if (meanLuma < 105) {
    const darkness = Math.min(1, Math.max(0, (105 - meanLuma) / 78));
    targetBrightness = 1.0 + darkness * 0.88; // Up to 1.88x brightness in very dark rooms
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
 * Evaluates sustained slouching (prolonged poor posture) and mobile/off-book distraction
 * using Pose landmarks, world geometry, head yaw, and optional HandLandmarker landmarks.
 */
export function evaluatePostureAndFocus(params: {
  normPose: PoseLandmark[] | null;
  worldPose: PoseLandmark[] | null;
  handLandmarks: HandLandmarkPoint[][] | null;
  headYawDeg: number;
  personDetected: boolean;
  mirrorMode: boolean;
  focusGuardEnabled: boolean;
  nowMs: number;
  state: PostureFocusTrackerState;
}): PostureFocusResult {
  const {
    normPose,
    worldPose,
    handLandmarks,
    headYawDeg,
    personDetected,
    focusGuardEnabled,
    nowMs,
    state,
  } = params;

  const SLOUCH_TRIGGER_MS = 4500;
  const DISTRACTION_TRIGGER_MS = 3000;
  const AWAY_TRIGGER_MS = 4200;

  // Handle user missing / stepped away from desk while Study Focus Guard is ON
  if (!personDetected || !normPose || normPose.length < 25) {
    state.slouchEma = Math.max(0, state.slouchEma * 0.85);
    state.slouchStartMs = null;

    if (focusGuardEnabled) {
      if (state.awayStartMs === null) state.awayStartMs = nowMs;
      const awayElapsed = nowMs - state.awayStartMs;
      const isAwayDistracted = awayElapsed >= AWAY_TRIGGER_MS;
      return {
        slouchScore: 0,
        isProlongedSlouching: false,
        slouchDurationMs: 0,
        postureTip: null,
        isDistracted: isAwayDistracted,
        distractionReason: isAwayDistracted ? 'away_from_desk' : null,
        distractionDurationMs: isAwayDistracted ? awayElapsed : 0,
        distractionHeadline: isAwayDistracted ? 'Stepped Away From Study Desk' : null,
        distractionDetail: isAwayDistracted
          ? 'You left your study frame while Focus Guard was active. Return to your desk & book to resume deep focus.'
          : null,
      };
    }

    state.awayStartMs = null;
    state.distractionStartMs = null;
    state.distractionCandidate = null;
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
    };
  }

  state.awayStartMs = null;

  const nose = normPose[0];
  const lEye = normPose[2];
  const rEye = normPose[5];
  const lEar = normPose[7];
  const rEar = normPose[8];
  const lSh = normPose[11];
  const rSh = normPose[12];
  const lEl = normPose[13];
  const rEl = normPose[14];
  const lWr = normPose[15];
  const rWr = normPose[16];

  const shoulderWidth = Math.max(0.08, Math.hypot(lSh.x - rSh.x, lSh.y - rSh.y));
  const midShX = (lSh.x + rSh.x) * 0.5;
  const midShY = (lSh.y + rSh.y) * 0.5;
  const earMidY = ((lEar?.y ?? nose.y) + (rEar?.y ?? nose.y)) * 0.5;
  const eyeMidY = ((lEye?.y ?? nose.y) + (rEye?.y ?? nose.y)) * 0.5;

  // 1. Slouch analysis: cervical head drop + forward hunch relative to shoulder width
  // Healthy upright sitting typically puts (midShY - nose.y)/shoulderWidth ~ 0.58 - 0.85
  // Slouching / collapsing neck & spine drops that ratio below ~0.46 and rounds shoulders forward
  const headAboveShoulderRatio = (midShY - nose.y) / shoulderWidth;
  const earAboveShoulderRatio = (midShY - earMidY) / shoulderWidth;

  let worldForwardHead = 0;
  if (worldPose && worldPose.length > 12) {
    const wNose = worldPose[0];
    const wMidShZ = (worldPose[11].z + worldPose[12].z) * 0.5;
    // In MediaPipe world coordinates, closer to camera is more negative Z
    worldForwardHead = Math.max(0, wMidShZ - wNose.z);
  }

  const noseCollapse = Math.max(0, Math.min(1, (0.50 - headAboveShoulderRatio) / 0.19));
  const earCollapse = Math.max(0, Math.min(1, (0.52 - earAboveShoulderRatio) / 0.18));
  const fwdOverhang = Math.max(0, Math.min(1, (worldForwardHead - 0.12) / 0.12));
  const shoulderAsymmetry = Math.max(0, Math.min(1, Math.abs(lSh.y - rSh.y) / shoulderWidth - 0.14) * 3);

  const instantSlouch = Math.min(
    1,
    noseCollapse * 0.44 + earCollapse * 0.31 + fwdOverhang * 0.25 + shoulderAsymmetry * 0.15
  );
  state.slouchEma = state.slouchEma * 0.82 + instantSlouch * 0.18;

  // 2. Distraction analysis (Phone viewing / Turning head away / Non-book work)
  // A) Turning head strongly away from desk/book/monitor
  const absYaw = Math.abs(headYawDeg);
  const headOffCenterX = Math.abs(nose.x - midShX) / shoulderWidth;
  const isLookingSideways = absYaw > 27 || headOffCenterX > 0.42;

  // B) Downward phone-check / mobile scrolling detection:
  // Either hand landmarks detected elevated in central torso/face band while nose pitches downward toward hand,
  // OR Pose wrist(s) raised cleanly near chest/chin while head drops steeply without reading-desk posture.
  const headPitchedDown = nose.y > earMidY + 0.022 || nose.y > eyeMidY + 0.042;
  let handRaisedInPhoneZone = false;

  if (handLandmarks && handLandmarks.length > 0) {
    for (const hand of handLandmarks) {
      if (!hand || hand.length < 13) continue;
      const palm = hand[9];
      const wrist = hand[0];
      // Vertical phone grip in upper frame / in front of chest-chin rather than resting flat on desk
      const isInCentralX = Math.abs(palm.x - midShX) < shoulderWidth * 1.15;
      const isElevatedNearFaceOrChest = palm.y < midShY + shoulderWidth * 0.52 && palm.y > eyeMidY - 0.05;
      const wristBelowTips = wrist.y > palm.y + 0.02; // upright phone-holding grip angle
      if (isInCentralX && isElevatedNearFaceOrChest && wristBelowTips) {
        handRaisedInPhoneZone = true;
        break;
      }
    }
  } else {
    // Pose-only fallback for mobile/handheld distraction near face/chest
    const checkPosePhoneArm = (wr: PoseLandmark, el: PoseLandmark) => {
      if ((wr.visibility ?? 0) < 0.45) return false;
      const wrCentral = Math.abs(wr.x - midShX) < shoulderWidth * 0.72;
      const wrNearChestOrChin = wr.y < midShY + 0.08 && wr.y > eyeMidY - 0.06;
      const elbowBentUp = (el.visibility ?? 0) > 0.4 && el.y > wr.y + 0.05;
      return wrCentral && wrNearChestOrChin && elbowBentUp;
    };
    handRaisedInPhoneZone = checkPosePhoneArm(lWr, lEl) || checkPosePhoneArm(rWr, rEl);
  }

  let candidateReason: DistractionReason | null = null;
  if (focusGuardEnabled) {
    if (handRaisedInPhoneZone && (headPitchedDown || absYaw > 14)) {
      candidateReason = 'mobile_phone';
    } else if (isLookingSideways) {
      candidateReason = 'looking_away';
    }
  }

  if (candidateReason) {
    if (state.distractionCandidate !== candidateReason) {
      state.distractionCandidate = candidateReason;
      if (state.distractionStartMs === null) {
        state.distractionStartMs = nowMs;
      }
    }
  } else {
    state.distractionCandidate = null;
    state.distractionStartMs = null;
  }

  const distractionElapsed =
    state.distractionStartMs !== null ? nowMs - state.distractionStartMs : 0;
  const isDistracted = candidateReason !== null && distractionElapsed >= DISTRACTION_TRIGGER_MS;

  // Don't double-nag slouch tip while a major distraction alert is active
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
  if (isDistracted && candidateReason === 'mobile_phone') {
    distractionHeadline = 'Mobile Phone / Screen Distraction Detected';
    distractionDetail =
      'It looks like you picked up your phone or shifted attention away from your book. Put the device down and lock back onto your study material.';
  } else if (isDistracted && candidateReason === 'looking_away') {
    distractionHeadline = 'Attention Drifted Away From Your Book';
    distractionDetail =
      'Your head has been turned away from your desk for several seconds. Refocus on your book or notes to protect your study streak.';
  }

  return {
    slouchScore: Math.round(state.slouchEma * 100) / 100,
    isProlongedSlouching,
    slouchDurationMs,
    postureTip: isProlongedSlouching
      ? POSTURE_CORRECTION_TIPS[state.tipRotationIdx % POSTURE_CORRECTION_TIPS.length]
      : null,
    isDistracted,
    distractionReason: isDistracted ? candidateReason : null,
    distractionDurationMs: isDistracted ? distractionElapsed : 0,
    distractionHeadline,
    distractionDetail,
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

  // Scale-invariant palm size reference
  const palmScale = Math.max(0.04, Math.hypot(middleMcp.x - wrist.x, middleMcp.y - wrist.y));
  const pinchDistRatio = Math.hypot(thumbTip.x - indexTip.x, thumbTip.y - indexTip.y) / palmScale;

  // 1. Pinch detection with release hysteresis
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

  // 2. Open-hand horizontal swipe detection
  const palmX = mirrorMode ? 1 - middleMcp.x : middleMcp.x;
  if (state.prevPalmX !== null && nowMs - state.prevPalmMs < 350) {
    const dx = palmX - state.prevPalmX;
    const dtSec = Math.max(0.02, (nowMs - state.prevPalmMs) / 1000);
    const velX = dx / dtSec;
    // Fast lateral swipe (> 0.65 normalized frame width/sec, minimum move 0.085)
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

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  FilesetResolver,
  HandLandmarker,
  PoseLandmarker,
  PoseLandmarkerResult,
} from '@mediapipe/tasks-vision';
import {
  AlertTriangle,
  BookOpen,
  Camera,
  CameraOff,
  Eye,
  EyeOff,
  FlipHorizontal,
  Glasses,
  HelpCircle,
  Layers,
  Maximize2,
  Minimize2,
  Pause,
  Play,
  RotateCcw,
  ShieldAlert,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { createRealisticBoyRig, PoseLandmark, RealisticBoyRig } from '../utils/realisticBoyRig';
import {
  PoseRetargetingSolver,
  RetargetOptions,
  TrackingTelemetry,
} from '../utils/poseRetargeting';
import { loadCustomGlbBoyRig } from '../utils/gltfAvatarLoader';
import {
  computeSolarJourneyAstronomy,
  getFallbackCoordinates,
} from '../utils/solarJourneyEngine';
import {
  analyzeCameraLighting,
  AutoLightingMetrics,
  createInitialTrackerState,
  DetectedHandGesture,
  DistractionReason,
  evaluatePostureAndFocus,
  HandLandmarkPoint,
  detectHandGestures,
  NormalizedBox,
  PostureFocusTrackerState,
} from '../utils/cameraAnalytics';
import GestureTutorialOverlay from './GestureTutorialOverlay';

export type LightingThemeMode = 'solar-24h' | 'studio' | 'oled-black';
export type TrackingLifecycleState =
  | 'off'
  | 'initializing'
  | 'live'
  | 'paused'
  | 'error';

export interface RealisticBoyMotionMirrorProps {
  /** 'modal' = Dedicated large interactive 3D studio; 'wallpaper' = Fullscreen live 3D background behind dashboard widgets */
  mode: 'modal' | 'wallpaper';
  isOpen: boolean;
  onClose?: () => void;
  onToggleWallpaperMode?: (active: boolean) => void;
  isWallpaperModeActive?: boolean;
}

const MEDIAPIPE_WASM_PATHS = [
  '/mediapipe/wasm',
  'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.34/wasm',
];

const POSE_MODEL_PATHS = [
  '/mediapipe/models/pose_landmarker_lite.task',
  'https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task',
];

const HAND_MODEL_PATHS = [
  'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/latest/hand_landmarker.task',
];

const GESTURE_TUTORIAL_SEEN_KEY = 'apes_camera_gesture_tutorial_v1';

// MediaPipe Pose Skeleton connections for clean PiP overlay feedback
const POSE_CONNECTIONS: [number, number][] = [
  [11, 12],
  [11, 13],
  [13, 15],
  [12, 14],
  [14, 16],
  [11, 23],
  [12, 24],
  [23, 24],
  [23, 25],
  [25, 27],
  [24, 26],
  [26, 28],
  [7, 0],
  [8, 0],
];

const TFLITE_BENIGN_PATTERN =
  /^\s*(?:INFO:|WARNING:|[IW]\d{4}\s)|Created TensorFlow Lite XNNPACK delegate|gl_context\.cc|landmark_projection_calculator|inference_feedback_manager/i;

let originalConsoleError: typeof console.error | null = null;
let tfliteFilterUsers = 0;

function acquireTfliteConsoleFilter() {
  if (typeof console === 'undefined') return;
  if (tfliteFilterUsers === 0) {
    originalConsoleError = console.error;
    const orig = originalConsoleError;
    console.error = (...args: unknown[]) => {
      const joined = args
        .filter((a): a is string => typeof a === 'string')
        .join(' ');
      if (TFLITE_BENIGN_PATTERN.test(joined)) {
        return;
      }
      orig.apply(console, args);
    };
  }
  tfliteFilterUsers += 1;
}

function releaseTfliteConsoleFilter() {
  if (tfliteFilterUsers <= 0) return;
  tfliteFilterUsers -= 1;
  if (tfliteFilterUsers === 0 && originalConsoleError) {
    console.error = originalConsoleError;
    originalConsoleError = null;
  }
}

function detectSoftwareWebGL(): boolean {
  try {
    const probe = document.createElement('canvas');
    const gl = probe.getContext('webgl2') || probe.getContext('webgl');
    if (!gl) return true;
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = dbg
      ? String(gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '')
      : '';
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /swiftshader|llvmpipe|softpipe|mesa|software/i.test(rendererStr);
  } catch {
    return false;
  }
}

function get24HSolarLightingParams(date: Date): {
  skyTop: THREE.Color;
  skyHorizon: THREE.Color;
  fogColor: THREE.Color;
  keyColor: THREE.Color;
  keyIntensity: number;
  fillColor: THREE.Color;
  fillIntensity: number;
  rimColor: THREE.Color;
  sunPos: THREE.Vector3;
  phaseLabel: string;
} {
  const hours = date.getHours() + date.getMinutes() / 60 + date.getSeconds() / 3600;
  const coords = getFallbackCoordinates();
  const astro = computeSolarJourneyAstronomy(date, hours, coords);
  const altDeg = astro.solarAltitudeDeg;

  // Sun 3D directional angle synced with real local time trajectory
  const azRad = THREE.MathUtils.degToRad(astro.solarAzimuthDeg - 180);
  const elevRad = THREE.MathUtils.degToRad(THREE.MathUtils.clamp(altDeg, 6, 75));
  const sunPos = new THREE.Vector3(
    Math.sin(azRad) * Math.cos(elevRad) * 6,
    Math.sin(elevRad) * 6 + 1.2,
    Math.cos(azRad) * Math.cos(elevRad) * 4 + 2.2
  );

  // Night / Midnight OLED
  if (altDeg < -6) {
    return {
      skyTop: new THREE.Color('#02040a'),
      skyHorizon: new THREE.Color('#0b1326'),
      fogColor: new THREE.Color('#050814'),
      keyColor: new THREE.Color('#9db9ff'),
      keyIntensity: 1.55,
      fillColor: new THREE.Color('#1d2a4d'),
      fillIntensity: 0.75,
      rimColor: new THREE.Color('#38bdf8'),
      sunPos: new THREE.Vector3(-2.5, 4.2, 2.5),
      phaseLabel: 'Night Moonlight',
    };
  }

  // Sunrise / Sunset / Twilight golden-violet
  if (altDeg < 14) {
    const isMorning = hours < 12;
    return {
      skyTop: new THREE.Color(isMorning ? '#182449' : '#26153c'),
      skyHorizon: new THREE.Color(isMorning ? '#ea8b49' : '#e0533c'),
      fogColor: new THREE.Color(isMorning ? '#2b1f33' : '#2a162e'),
      keyColor: new THREE.Color(isMorning ? '#ffb875' : '#ff8c59'),
      keyIntensity: 2.35,
      fillColor: new THREE.Color('#51669e'),
      fillIntensity: 0.95,
      rimColor: new THREE.Color(isMorning ? '#ffd9a3' : '#c084fc'),
      sunPos,
      phaseLabel: isMorning ? 'Golden Sunrise' : 'Sunset Glow',
    };
  }

  // Daylight / Midday
  return {
    skyTop: new THREE.Color('#0e233e'),
    skyHorizon: new THREE.Color('#325b88'),
    fogColor: new THREE.Color('#14253d'),
    keyColor: new THREE.Color('#fff4e6'),
    keyIntensity: 2.6,
    fillColor: new THREE.Color('#8ec5ff'),
    fillIntensity: 1.1,
    rimColor: new THREE.Color('#67e8f9'),
    sunPos,
    phaseLabel: 'Daylight Sun',
  };
}

export default function RealisticBoyMotionMirror({
  mode,
  isOpen,
  onClose,
  onToggleWallpaperMode,
  isWallpaperModeActive = false,
}: RealisticBoyMotionMirrorProps) {
  const rootContainerRef = useRef<HTMLDivElement>(null);
  const mountRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const overlayCanvasRef = useRef<HTMLCanvasElement>(null);
  const glbInputRef = useRef<HTMLInputElement>(null);

  // Lifecycle & Tracking States
  const [trackingState, setTrackingState] = useState<TrackingLifecycleState>('off');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [fpsDisplay, setFpsDisplay] = useState<number>(0);
  const [telemetry, setTelemetry] = useState<TrackingTelemetry>({
    personDetected: false,
    confidence: 0,
    posture: 'standing',
    sitRatio: 0,
    bodyYawDeg: 0,
    headYawDeg: 0,
  });

  // UI & Visual Controls
  const [showCameraPip, setShowCameraPip] = useState<boolean>(true);
  const [mirrorMode, setMirrorMode] = useState<boolean>(true);
  const [sunglassesOn, setSunglassesOn] = useState<boolean>(false);
  const [lightingMode, setLightingMode] = useState<LightingThemeMode>('solar-24h');
  const [smoothness, setSmoothness] = useState<number>(0.42);
  const [postureMode, setPostureMode] = useState<'auto' | 'standing' | 'sitting'>('auto');
  const [isFullscreenAvatar, setIsFullscreenAvatar] = useState<boolean>(false);
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [solarPhaseLabel, setSolarPhaseLabel] = useState<string>('24H Solar Sync');
  const [customGlbName, setCustomGlbName] = useState<string | null>(null);

  // Study Focus Guard, Subtle Slouch Tips, Auto-Adjust Lighting & Interactive Gesture Tutorial
  const [autoAdjustLighting, setAutoAdjustLighting] = useState<boolean>(true);
  const [lightingMetrics, setLightingMetrics] = useState<AutoLightingMetrics>({
    meanLuma: 128,
    contrastSpan: 100,
    isLowLight: false,
    brightnessFactor: 1,
    contrastFactor: 1,
    filterCss: 'none',
  });
  const [focusGuardEnabled, setFocusGuardEnabled] = useState<boolean>(true);
  const [focusGuardDelaySec, setFocusGuardDelaySec] = useState<number>(2.6);
  const [activePostureTip, setActivePostureTip] = useState<string | null>(null);
  const [distractionWarning, setDistractionWarning] = useState<{
    reason: DistractionReason;
    ratio: number;
  } | null>(null);
  const [distractionAlert, setDistractionAlert] = useState<{
    reason: DistractionReason;
    headline: string;
    detail: string;
    subMetrics?: string | null;
    durationSec: number;
    refocusRatio?: number;
  } | null>(null);
  const [tutorialOpen, setTutorialOpen] = useState<boolean>(false);
  const [handTrackingReady, setHandTrackingReady] = useState<boolean>(false);
  const [lastGestureState, setLastGestureState] = useState<{
    gesture: DetectedHandGesture;
    timestamp: number;
  }>({ gesture: null, timestamp: 0 });
  const [gestureFeedbackBanner, setGestureFeedbackBanner] = useState<string | null>(null);

  // Refs synced into animation loop without re-initializing WebGL scene
  const trackingStateRef = useRef<TrackingLifecycleState>('off');
  trackingStateRef.current = trackingState;

  const retargetOptsRef = useRef<RetargetOptions>({
    mirrorMode,
    smoothness,
    postureMode,
  });
  retargetOptsRef.current = { mirrorMode, smoothness, postureMode };

  const lightingModeRef = useRef<LightingThemeMode>(lightingMode);
  lightingModeRef.current = lightingMode;

  const autoLightingEnabledRef = useRef<boolean>(autoAdjustLighting);
  autoLightingEnabledRef.current = autoAdjustLighting;

  const focusGuardEnabledRef = useRef<boolean>(focusGuardEnabled);
  focusGuardEnabledRef.current = focusGuardEnabled;

  const focusGuardDelaySecRef = useRef<number>(focusGuardDelaySec);
  focusGuardDelaySecRef.current = focusGuardDelaySec;

  const tutorialOpenRef = useRef<boolean>(tutorialOpen);
  tutorialOpenRef.current = tutorialOpen;

  const rigRef = useRef<RealisticBoyRig | null>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const poseLandmarkerRef = useRef<PoseLandmarker | null>(null);
  const handLandmarkerRef = useRef<HandLandmarker | null>(null);
  const visionFilesetRef = useRef<Awaited<ReturnType<typeof FilesetResolver.forVisionTasks>> | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const solverRef = useRef<PoseRetargetingSolver>(new PoseRetargetingSolver());
  const latestPoseRef = useRef<{
    world: PoseLandmark[];
    norm: PoseLandmark[];
    timestamp: number;
  } | null>(null);
  const latestHandsRef = useRef<HandLandmarkPoint[][] | null>(null);
  const lastVideoTimeRef = useRef<number>(-1);
  const fpsCounterRef = useRef<{ frames: number; lastStamp: number }>({
    frames: 0,
    lastStamp: performance.now(),
  });
  const telemetryThrottleRef = useRef<number>(0);

  // Analytics & Cooldown Refs
  const lightSampleCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const brightenedInferCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const lightingMetricsRef = useRef<AutoLightingMetrics | null>(null);
  const lastLightEvalRef = useRef<number>(0);
  const postureFocusStateRef = useRef<PostureFocusTrackerState>(createInitialTrackerState());
  const slouchSnoozeUntilRef = useRef<number>(0);
  const distractionSnoozeUntilRef = useRef<number>(0);
  const lastDistractionClearRef = useRef<number>(0);
  const latestDetectedPhoneBoxRef = useRef<NormalizedBox | null>(null);

  // Stop webcam stream immediately (privacy guarantee)
  const stopCameraTracks = useCallback(() => {
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    if (overlayCanvasRef.current) {
      const ctx = overlayCanvasRef.current.getContext('2d');
      ctx?.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height);
    }
    latestPoseRef.current = null;
    latestHandsRef.current = null;
    latestDetectedPhoneBoxRef.current = null;
    lastVideoTimeRef.current = -1;
    solverRef.current.reset();
    postureFocusStateRef.current = createInitialTrackerState();
    setActivePostureTip(null);
    setDistractionWarning(null);
    setDistractionAlert(null);
    setFpsDisplay(0);
    setTelemetry({
      personDetected: false,
      confidence: 0,
      posture: 'standing',
      sitRatio: 0,
      bodyYawDeg: 0,
      headYawDeg: 0,
    });
  }, []);

  // Load MediaPipe Pose Landmarker (local WASM + model first, CDN fallback if needed)
  const ensurePoseLandmarker = useCallback(async (): Promise<PoseLandmarker> => {
    if (poseLandmarkerRef.current) return poseLandmarkerRef.current;

    // Acquire BEFORE FilesetResolver loads WASM because Emscripten caches console.error.bind(console) at bootstrap
    acquireTfliteConsoleFilter();

    let visionFileset = visionFilesetRef.current;
    if (!visionFileset) {
      for (const wasmBase of MEDIAPIPE_WASM_PATHS) {
        try {
          visionFileset = await FilesetResolver.forVisionTasks(wasmBase);
          visionFilesetRef.current = visionFileset;
          break;
        } catch {
          // try next source
        }
      }
    }
    if (!visionFileset) {
      releaseTfliteConsoleFilter();
      throw new Error('Could not load MediaPipe Vision WASM runtime.');
    }

    const isMobileOrLowMem =
      typeof navigator !== 'undefined' &&
      (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) ||
        (navigator as unknown as { deviceMemory?: number }).deviceMemory !== undefined &&
          ((navigator as unknown as { deviceMemory?: number }).deviceMemory ?? 8) <= 4);

    const delegates: ('GPU' | 'CPU')[] = isMobileOrLowMem ? ['CPU', 'GPU'] : ['GPU', 'CPU'];

    for (const modelPath of POSE_MODEL_PATHS) {
      for (const delegate of delegates) {
        try {
          const landmarker = await PoseLandmarker.createFromOptions(visionFileset, {
            baseOptions: {
              modelAssetPath: modelPath,
              delegate,
            },
            runningMode: 'VIDEO',
            numPoses: 1,
            minPoseDetectionConfidence: 0.48,
            minPosePresenceConfidence: 0.48,
            minTrackingConfidence: 0.52,
          });
          poseLandmarkerRef.current = landmarker;
          return landmarker;
        } catch {
          // try fallback delegate / model path
        }
      }
    }

    releaseTfliteConsoleFilter();
    throw new Error('Unable to initialize MediaPipe Pose Landmarker model.');
  }, []);

  // Optional HandLandmarker loader for Pinch/Swipe gestures & mobile-phone distraction grip
  const ensureHandLandmarker = useCallback(async () => {
    if (handLandmarkerRef.current) {
      setHandTrackingReady(true);
      return handLandmarkerRef.current;
    }
    const fileset = visionFilesetRef.current;
    if (!fileset) return null;

    for (const modelPath of HAND_MODEL_PATHS) {
      for (const delegate of ['GPU', 'CPU'] as const) {
        try {
          const hl = await HandLandmarker.createFromOptions(fileset, {
            baseOptions: {
              modelAssetPath: modelPath,
              delegate,
            },
            runningMode: 'VIDEO',
            numHands: 2,
            minHandDetectionConfidence: 0.48,
            minHandPresenceConfidence: 0.48,
            minTrackingConfidence: 0.5,
          });
          handLandmarkerRef.current = hl;
          setHandTrackingReady(true);
          return hl;
        } catch {
          // try next delegate gracefully
        }
      }
    }
    return null;
  }, []);

  // Start Camera + AI Pose Tracking + Optional Hand Gestures + First-Time Tutorial
  const handleStartTracking = useCallback(async () => {
    setErrorMsg(null);
    setTrackingState('initializing');

    try {
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        throw new Error('Camera access is not supported by this browser.');
      }

      // Stop any stale stream first
      stopCameraTracks();

      const isMobile = /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);
      const stream = await navigator.mediaDevices.getUserMedia({
        video: {
          facingMode: 'user',
          width: { ideal: isMobile ? 480 : 640 },
          height: { ideal: isMobile ? 360 : 480 },
          frameRate: { ideal: 30, max: 30 },
        },
        audio: false,
      });

      mediaStreamRef.current = stream;

      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        await videoRef.current.play();
      }

      await ensurePoseLandmarker();
      // Warm up HandLandmarker in background so camera starts fast without blocking Pose
      void ensureHandLandmarker();

      solverRef.current.reset();
      postureFocusStateRef.current = createInitialTrackerState();
      fpsCounterRef.current = { frames: 0, lastStamp: performance.now() };
      setTrackingState('live');

      // Show interactive Gesture Tutorial automatically on first camera activation
      try {
        if (!window.localStorage.getItem(GESTURE_TUTORIAL_SEEN_KEY)) {
          setTutorialOpen(true);
        }
      } catch {
        // Ignore storage access issues
      }
    } catch (err) {
      stopCameraTracks();
      const message =
        err instanceof DOMException && err.name === 'NotAllowedError'
          ? 'Camera permission denied. Allow camera access in browser settings to track live movements.'
          : err instanceof DOMException && err.name === 'NotFoundError'
            ? 'No camera device found on this device.'
            : err instanceof Error
              ? err.message
              : 'Failed to start camera tracking.';
      setErrorMsg(message);
      setTrackingState('error');
    }
  }, [ensureHandLandmarker, ensurePoseLandmarker, stopCameraTracks]);

  const handlePauseToggle = useCallback(() => {
    setTrackingState((prev) => {
      if (prev === 'live') return 'paused';
      if (prev === 'paused') return 'live';
      return prev;
    });
  }, []);

  const handleStopCamera = useCallback(() => {
    stopCameraTracks();
    setErrorMsg(null);
    setTrackingState('off');
  }, [stopCameraTracks]);

  const handleResetCameraView = useCallback(() => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (cam && ctrl) {
      cam.position.set(0, 1.38, 2.35);
      ctrl.target.set(0, 1.05, 0);
      ctrl.update();
    }
  }, []);

  const handleToggleFullscreen = useCallback(async () => {
    const el = rootContainerRef.current;
    if (!el) return;
    try {
      if (!document.fullscreenElement) {
        await el.requestFullscreen?.();
        setIsFullscreenAvatar(true);
      } else {
        await document.exitFullscreen?.();
        setIsFullscreenAvatar(false);
      }
    } catch {
      // Fallback CSS fullscreen state if browser blocks Fullscreen API inside iframe
      setIsFullscreenAvatar((prev) => !prev);
    }
  }, []);

  useEffect(() => {
    const onFsChange = () => {
      if (!document.fullscreenElement) {
        setIsFullscreenAvatar(false);
      }
    };
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Toggle sunglasses on realistic rig
  useEffect(() => {
    rigRef.current?.setSunglassesVisible(sunglassesOn);
  }, [sunglassesOn]);

  // Optional Custom .GLB Rig Loader
  const handleGlbUpload = useCallback(async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !sceneRef.current) return;

    try {
      const nextRig = await loadCustomGlbBoyRig(file);
      const oldRig = rigRef.current;
      if (oldRig) {
        sceneRef.current.remove(oldRig.root);
        oldRig.dispose();
      }
      sceneRef.current.add(nextRig.root);
      rigRef.current = nextRig;
      solverRef.current.reset();
      setCustomGlbName(file.name);
      setErrorMsg(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Invalid .GLB humanoid avatar file.');
    }
  }, []);

  const handleRestoreDefaultBoy = useCallback(() => {
    if (!sceneRef.current) return;
    const oldRig = rigRef.current;
    if (oldRig) {
      sceneRef.current.remove(oldRig.root);
      oldRig.dispose();
    }
    const boyRig = createRealisticBoyRig();
    boyRig.setSunglassesVisible(sunglassesOn);
    sceneRef.current.add(boyRig.root);
    rigRef.current = boyRig;
    solverRef.current.reset();
    setCustomGlbName(null);
  }, [sunglassesOn]);

  // Draw clean 2D pose + optional hand gesture landmarks + mobile grip bounding box on PiP camera canvas
  const drawCameraOverlay = useCallback(
    (
      normLandmarks: PoseLandmark[] | null,
      handLandmarks: HandLandmarkPoint[][] | null,
      mirrored: boolean,
      phoneBox: NormalizedBox | null
    ) => {
      const canvas = overlayCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      if (normLandmarks && normLandmarks.length > 0) {
        ctx.lineWidth = 2;
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
        for (const [a, b] of POSE_CONNECTIONS) {
          const la = normLandmarks[a];
          const lb = normLandmarks[b];
          if (!la || !lb || (la.visibility ?? 1) < 0.35 || (lb.visibility ?? 1) < 0.35) continue;
          const ax = (mirrored ? 1 - la.x : la.x) * w;
          const ay = la.y * h;
          const bx = (mirrored ? 1 - lb.x : lb.x) * w;
          const by = lb.y * h;
          ctx.beginPath();
          ctx.moveTo(ax, ay);
          ctx.lineTo(bx, by);
          ctx.stroke();
        }

        ctx.fillStyle = '#fde047';
        for (let i = 0; i < Math.min(29, normLandmarks.length); i++) {
          const lm = normLandmarks[i];
          if (!lm || (lm.visibility ?? 1) < 0.4) continue;
          const px = (mirrored ? 1 - lm.x : lm.x) * w;
          const py = lm.y * h;
          ctx.beginPath();
          ctx.arc(px, py, 2.3, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (handLandmarks && handLandmarks.length > 0) {
        ctx.fillStyle = '#34d399';
        for (const hand of handLandmarks) {
          for (const idx of [0, 4, 8, 9, 12, 16, 20]) {
            const pt = hand[idx];
            if (!pt) continue;
            const hx = (mirrored ? 1 - pt.x : pt.x) * w;
            const hy = pt.y * h;
            ctx.beginPath();
            ctx.arc(hx, hy, idx === 4 || idx === 8 ? 3.2 : 2, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Highlight detected mobile device holding zone in PiP camera preview
      if (phoneBox) {
        const cx = (mirrored ? 1 - phoneBox.x : phoneBox.x) * w;
        const cy = phoneBox.y * h;
        const bw = Math.max(28, phoneBox.w * w);
        const bh = Math.max(34, phoneBox.h * h);
        const rx = cx - bw * 0.5;
        const ry = cy - bh * 0.5;

        ctx.save();
        ctx.strokeStyle = '#f43f5e';
        ctx.lineWidth = 2;
        ctx.setLineDash([4, 3]);
        ctx.strokeRect(rx, ry, bw, bh);
        ctx.setLineDash([]);
        ctx.fillStyle = 'rgba(244, 63, 94, 0.88)';
        ctx.fillRect(rx, Math.max(0, ry - 14), Math.min(w - rx, 86), 14);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 9px sans-serif';
        ctx.fillText('MOBILE GRIP', rx + 4, Math.max(10, ry - 4));
        ctx.restore();
      }
    },
    []
  );

  // Main Three.js WebGL Stage + Pose Inference Loop
  useEffect(() => {
    if (!isOpen) return;
    const mount = mountRef.current;
    if (!mount) return;

    const isSoftwareGl = detectSoftwareWebGL();
    const width = Math.max(1, mount.clientWidth);
    const height = Math.max(1, mount.clientHeight);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isSoftwareGl,
      alpha: false,
      powerPreference: 'high-performance',
    });
    renderer.setPixelRatio(isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.shadowMap.enabled = !isSoftwareGl;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';
    mount.appendChild(renderer.domElement);

    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#090f1d');
    scene.fog = new THREE.FogExp2('#090f1d', 0.085);
    sceneRef.current = scene;

    // RoomEnvironment IBL for realistic PBR skin sheen, eyes, fabric & leather
    const pmremGenerator = new THREE.PMREMGenerator(renderer);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);
    scene.environment = envTarget.texture;
    roomEnv.dispose();

    const camera = new THREE.PerspectiveCamera(36, width / height, 0.1, 45);
    camera.position.set(0, 1.38, 2.35);
    cameraRef.current = camera;

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.07;
    controls.target.set(0, 1.05, 0);
    controls.minDistance = 1.15;
    controls.maxDistance = 4.6;
    controls.maxPolarAngle = Math.PI * 0.56;
    controls.minPolarAngle = Math.PI * 0.16;
    controlsRef.current = controls;

    // Atmospheric Back Sky Dome Shader synced with 24H Sun Theme
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      uniforms: {
        uTop: { value: new THREE.Color('#081020') },
        uHorizon: { value: new THREE.Color('#1d3557') },
      },
      vertexShader: `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uHorizon;
        varying vec3 vWorldPos;
        void main() {
          float h = clamp(normalize(vWorldPos).y * 1.45 + 0.25, 0.0, 1.0);
          vec3 col = mix(uHorizon, uTop, pow(h, 0.72));
          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });
    const skyDome = new THREE.Mesh(new THREE.SphereGeometry(22, 24, 16), skyMat);
    scene.add(skyDome);

    // Architectural Studio Pedestal & Subtle Contact Shadow Ground
    const floorGeo = new THREE.CylinderGeometry(1.15, 1.22, 0.045, 48);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#111827',
      roughness: 0.78,
      metalness: 0.12,
    });
    const pedestal = new THREE.Mesh(floorGeo, floorMat);
    pedestal.position.y = -0.0225;
    pedestal.receiveShadow = true;
    scene.add(pedestal);

    const ringGeo = new THREE.RingGeometry(1.14, 1.17, 64);
    ringGeo.rotateX(-Math.PI / 2);
    const ringMat = new THREE.MeshBasicMaterial({
      color: '#38bdf8',
      transparent: true,
      opacity: 0.28,
    });
    const accentRing = new THREE.Mesh(ringGeo, ringMat);
    accentRing.position.y = 0.002;
    scene.add(accentRing);

    const wideFloorGeo = new THREE.CircleGeometry(14, 48);
    wideFloorGeo.rotateX(-Math.PI / 2);
    const wideFloorMat = new THREE.MeshStandardMaterial({
      color: '#060a14',
      roughness: 0.94,
      metalness: 0.02,
    });
    const wideFloor = new THREE.Mesh(wideFloorGeo, wideFloorMat);
    wideFloor.position.y = -0.045;
    wideFloor.receiveShadow = true;
    scene.add(wideFloor);

    // 3-Point Realistic Studio + 24H Sun Lighting Rig
    const hemiLight = new THREE.HemisphereLight('#9ec5ff', '#161b26', 0.95);
    scene.add(hemiLight);

    const keyLight = new THREE.DirectionalLight('#fff2e0', 2.4);
    keyLight.position.set(2.4, 3.8, 3.2);
    if (!isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(1024, 1024);
      keyLight.shadow.camera.near = 0.5;
      keyLight.shadow.camera.far = 12;
      keyLight.shadow.camera.left = -1.6;
      keyLight.shadow.camera.right = 1.6;
      keyLight.shadow.camera.top = 2.4;
      keyLight.shadow.camera.bottom = -0.4;
      keyLight.shadow.bias = -0.0005;
    }
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#38bdf8', 1.15);
    rimLight.position.set(-2.4, 2.3, -2.5);
    scene.add(rimLight);

    // Build Default Realistic 3D Boy Character
    const boyRig = createRealisticBoyRig();
    boyRig.setSunglassesVisible(sunglassesOn);
    scene.add(boyRig.root);
    rigRef.current = boyRig;

    // Context loss resilience
    let contextLost = false;
    const handleContextLost = (e: Event) => {
      e.preventDefault();
      contextLost = true;
    };
    const handleContextRestored = () => {
      contextLost = false;
    };
    renderer.domElement.addEventListener('webglcontextlost', handleContextLost);
    renderer.domElement.addEventListener('webglcontextrestored', handleContextRestored);

    // ResizeObserver for crisp responsive viewport (modal, desktop, mobile, fullscreen)
    const resizeObserver = new ResizeObserver(() => {
      if (!mount) return;
      const w = Math.max(1, mount.clientWidth);
      const h = Math.max(1, mount.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObserver.observe(mount);

    // Software WebGL fenceSync pacer
    const glCtx = isSoftwareGl ? renderer.getContext() : null;
    const isGl2 = glCtx && typeof WebGL2RenderingContext !== 'undefined' && glCtx instanceof WebGL2RenderingContext;
    const afterDraw = (cb: () => void) => {
      if (!isSoftwareGl || !isGl2) {
        requestAnimationFrame(cb);
        return;
      }
      const fence = (glCtx as WebGL2RenderingContext).fenceSync(
        (glCtx as WebGL2RenderingContext).SYNC_GPU_COMMANDS_COMPLETE,
        0
      );
      if (!fence) {
        requestAnimationFrame(cb);
        return;
      }
      const poll = () => {
        const res = (glCtx as WebGL2RenderingContext).clientWaitSync(fence, 0, 0);
        if (
          res === (glCtx as WebGL2RenderingContext).TIMEOUT_EXPIRED
        ) {
          setTimeout(poll, 2);
        } else {
          (glCtx as WebGL2RenderingContext).deleteSync(fence);
          requestAnimationFrame(cb);
        }
      };
      setTimeout(poll, 2);
    };

    let disposed = false;
    let prevNow = performance.now();
    let solarUpdateTimer = -10;
    const startWall = prevNow;

    const animate = () => {
      if (disposed) return;

      const now = performance.now();
      const dtSec = Math.min(0.08, Math.max(0.001, (now - prevNow) / 1000));
      prevNow = now;
      const elapsedSec = (now - startWall) / 1000;

      if (document.hidden || contextLost) {
        afterDraw(animate);
        return;
      }

      // 1. Update 24H Solar Sync lighting periodically (once per second)
      if (elapsedSec - solarUpdateTimer >= 1.0) {
        solarUpdateTimer = elapsedSec;
        const lMode = lightingModeRef.current;
        if (lMode === 'solar-24h') {
          const solar = get24HSolarLightingParams(new Date());
          skyMat.uniforms.uTop.value.copy(solar.skyTop);
          skyMat.uniforms.uHorizon.value.copy(solar.skyHorizon);
          (scene.fog as THREE.FogExp2).color.copy(solar.fogColor);
          keyLight.color.copy(solar.keyColor);
          keyLight.intensity = solar.keyIntensity;
          keyLight.position.copy(solar.sunPos);
          hemiLight.color.copy(solar.fillColor);
          hemiLight.intensity = solar.fillIntensity;
          rimLight.color.copy(solar.rimColor);
          setSolarPhaseLabel(solar.phaseLabel);
        } else if (lMode === 'oled-black') {
          skyMat.uniforms.uTop.value.set('#000000');
          skyMat.uniforms.uHorizon.value.set('#03050a');
          (scene.fog as THREE.FogExp2).color.set('#000000');
          keyLight.color.set('#f8fafc');
          keyLight.intensity = 2.25;
          keyLight.position.set(2.2, 3.6, 3.0);
          hemiLight.color.set('#93c5fd');
          hemiLight.intensity = 0.65;
          rimLight.color.set('#38bdf8');
          setSolarPhaseLabel('Pure OLED Black');
        } else {
          skyMat.uniforms.uTop.value.set('#0b1324');
          skyMat.uniforms.uHorizon.value.set('#1f3154');
          (scene.fog as THREE.FogExp2).color.set('#0d1629');
          keyLight.color.set('#fff5e8');
          keyLight.intensity = 2.5;
          keyLight.position.set(2.4, 3.8, 3.2);
          hemiLight.color.set('#9ec5ff');
          hemiLight.intensity = 0.95;
          rimLight.color.set('#38bdf8');
          setSolarPhaseLabel('Studio Portrait');
        }
      }

      // 2. Run Auto-Adjust Lighting + Real-time MediaPipe Pose & Hand Gesture Detection
      const video = videoRef.current;
      const landmarker = poseLandmarkerRef.current;
      const activeRig = rigRef.current;

      if (
        (trackingStateRef.current === 'live' || trackingStateRef.current === 'paused') &&
        video &&
        video.readyState >= 2 &&
        now - lastLightEvalRef.current >= 320
      ) {
        lastLightEvalRef.current = now;
        if (!lightSampleCanvasRef.current) {
          const sc = document.createElement('canvas');
          sc.width = 48;
          sc.height = 36;
          lightSampleCanvasRef.current = sc;
        }
        const prevMetrics = lightingMetricsRef.current;
        const nextMetrics = analyzeCameraLighting(
          video,
          lightSampleCanvasRef.current,
          prevMetrics,
          autoLightingEnabledRef.current
        );
        lightingMetricsRef.current = nextMetrics;
        if (
          !prevMetrics ||
          prevMetrics.filterCss !== nextMetrics.filterCss ||
          prevMetrics.isLowLight !== nextMetrics.isLowLight ||
          Math.abs(prevMetrics.meanLuma - nextMetrics.meanLuma) >= 3
        ) {
          setLightingMetrics(nextMetrics);
        }
      }

      if (
        trackingStateRef.current === 'live' &&
        video &&
        landmarker &&
        video.readyState >= 2 &&
        video.currentTime !== lastVideoTimeRef.current
      ) {
        lastVideoTimeRef.current = video.currentTime;
        try {
          // Use brightened offscreen canvas for inference when Auto-Adjust Lighting boosts dim scenes
          let inferenceSource: HTMLVideoElement | HTMLCanvasElement = video;
          const lmMetrics = lightingMetricsRef.current;
          if (
            autoLightingEnabledRef.current &&
            lmMetrics &&
            lmMetrics.brightnessFactor > 1.12 &&
            video.videoWidth > 0 &&
            video.videoHeight > 0
          ) {
            if (!brightenedInferCanvasRef.current) {
              const bc = document.createElement('canvas');
              bc.width = 384;
              bc.height = 288;
              brightenedInferCanvasRef.current = bc;
            }
            const bc = brightenedInferCanvasRef.current;
            const bctx = bc.getContext('2d');
            if (bctx) {
              bctx.filter = lmMetrics.filterCss;
              bctx.drawImage(video, 0, 0, bc.width, bc.height);
              bctx.filter = 'none';
              inferenceSource = bc;
            }
          }

          const result: PoseLandmarkerResult = landmarker.detectForVideo(inferenceSource, now);
          const normPose = result.landmarks?.[0] as PoseLandmark[] | undefined;
          const worldPose = result.worldLandmarks?.[0] as PoseLandmark[] | undefined;

          if (normPose && worldPose && normPose.length >= 25 && worldPose.length >= 25) {
            latestPoseRef.current = {
              world: worldPose,
              norm: normPose,
              timestamp: now,
            };
          } else {
            latestPoseRef.current = null;
          }

          // Optional HandLandmarker pass for Pinch / Swipe gestures & mobile-phone grip check
          const handLm = handLandmarkerRef.current;
          if (handLm) {
            try {
              const hRes = handLm.detectForVideo(inferenceSource, now);
              latestHandsRef.current = (hRes.landmarks as HandLandmarkPoint[][]) || null;
            } catch {
              latestHandsRef.current = null;
            }
          }

          if (overlayCanvasRef.current && showCameraPip) {
            if (latestPoseRef.current || (latestHandsRef.current && latestHandsRef.current.length > 0)) {
              drawCameraOverlay(
                latestPoseRef.current?.norm ?? null,
                latestHandsRef.current,
                retargetOptsRef.current.mirrorMode,
                latestDetectedPhoneBoxRef.current
              );
            } else {
              const ctx = overlayCanvasRef.current.getContext('2d');
              ctx?.clearRect(0, 0, overlayCanvasRef.current.width, overlayCanvasRef.current.height);
            }
          }

          // Detect Hand Gestures (Pinch & Swipe)
          const detectedGesture = detectHandGestures(
            latestHandsRef.current,
            retargetOptsRef.current.mirrorMode,
            now,
            postureFocusStateRef.current
          );
          if (detectedGesture) {
            setLastGestureState({ gesture: detectedGesture, timestamp: now });
            if (!tutorialOpenRef.current) {
              if (detectedGesture === 'pinch') {
                setSunglassesOn((prev) => {
                  const next = !prev;
                  setGestureFeedbackBanner(
                    next ? 'Pinch · Shades Activated' : 'Pinch · Shades Removed'
                  );
                  return next;
                });
              } else {
                setLightingMode((prev) => {
                  const order: LightingThemeMode[] = ['solar-24h', 'studio', 'oled-black'];
                  const dir = detectedGesture === 'swipe_right' ? 1 : -1;
                  const next = order[(order.indexOf(prev) + dir + order.length) % order.length];
                  const label =
                    next === 'solar-24h' ? '24H Sun' : next === 'studio' ? 'Studio Rim' : 'OLED Black';
                  setGestureFeedbackBanner(`Swipe · ${label}`);
                  return next;
                });
              }
            }
          }

          fpsCounterRef.current.frames += 1;
          if (now - fpsCounterRef.current.lastStamp >= 700) {
            const fps = Math.round(
              (fpsCounterRef.current.frames * 1000) / (now - fpsCounterRef.current.lastStamp)
            );
            setFpsDisplay(fps);
            fpsCounterRef.current = { frames: 0, lastStamp: now };
          }
        } catch {
          // Skip transient frame inference glitch gracefully
        }
      }

      // 3. Drive Rig via Real-Time Pose Solver OR Living Idle Breathing + Evaluate Posture & Distraction
      let currentStats: TrackingTelemetry | null = null;
      if (activeRig) {
        if (trackingStateRef.current === 'live' && latestPoseRef.current) {
          const stats = solverRef.current.solveAndApply(
            activeRig,
            latestPoseRef.current.world,
            latestPoseRef.current.norm,
            now,
            dtSec,
            retargetOptsRef.current
          );
          currentStats = stats;
          if (now - telemetryThrottleRef.current > 180) {
            telemetryThrottleRef.current = now;
            setTelemetry(stats);
          }
        } else {
          // Only breathe naturally when camera is off/paused or waiting for first frame
          const idlePosture =
            retargetOptsRef.current.postureMode === 'sitting' ? 'sitting' : 'standing';
          activeRig.updateProceduralIdle(elapsedSec, idlePosture);
          if (
            trackingStateRef.current === 'live' &&
            !latestPoseRef.current &&
            now - telemetryThrottleRef.current > 250
          ) {
            telemetryThrottleRef.current = now;
            setTelemetry((prev) => ({ ...prev, personDetected: false, confidence: 0 }));
          }
        }
      }

      // Evaluate Posture Tips, Mobile Device Holding & Extended Look-Away Distraction (throttled ~180ms)
      if (trackingStateRef.current === 'live' && !tutorialOpenRef.current && now - lastDistractionClearRef.current > 180) {
        lastDistractionClearRef.current = now;
        const pf = evaluatePostureAndFocus({
          normPose: latestPoseRef.current?.norm ?? null,
          worldPose: latestPoseRef.current?.world ?? null,
          handLandmarks: latestHandsRef.current,
          headYawDeg: currentStats?.headYawDeg ?? 0,
          headPitchDeg: currentStats?.headPitchDeg ?? 0,
          bodyYawDeg: currentStats?.bodyYawDeg ?? 0,
          personDetected: Boolean(currentStats?.personDetected),
          mirrorMode: retargetOptsRef.current.mirrorMode,
          focusGuardEnabled: focusGuardEnabledRef.current,
          triggerThresholdMs: focusGuardDelaySecRef.current * 1000,
          nowMs: now,
          state: postureFocusStateRef.current,
        });

        latestDetectedPhoneBoxRef.current = pf.detectedPhoneBox;

        if (
          !pf.isDistracted &&
          pf.warningReason &&
          pf.warningBuildupRatio >= 0.18 &&
          now > distractionSnoozeUntilRef.current
        ) {
          setDistractionWarning({
            reason: pf.warningReason,
            ratio: pf.warningBuildupRatio,
          });
        } else {
          setDistractionWarning(null);
        }

        if (pf.isDistracted && pf.distractionReason && now > distractionSnoozeUntilRef.current) {
          setDistractionAlert({
            reason: pf.distractionReason,
            headline: pf.distractionHeadline || 'Focus Distraction Detected',
            detail:
              pf.distractionDetail ||
              'Return your attention to your study book or screen to maintain deep focus.',
            subMetrics: pf.distractionSubMetrics,
            durationSec: Math.max(1, Math.round(pf.distractionDurationMs / 1000)),
            refocusRatio: pf.refocusRecoveryRatio,
          });
          setActivePostureTip(null);
        } else {
          setDistractionAlert((prev) => (prev && prev.subMetrics === 'Simulated Test Preview' ? prev : null));
          if (pf.isProlongedSlouching && pf.postureTip && now > slouchSnoozeUntilRef.current) {
            setActivePostureTip(pf.postureTip);
          } else if (!pf.isProlongedSlouching) {
            setActivePostureTip(null);
          }
        }
      }

      controls.update();
      renderer.render(scene, camera);
      afterDraw(animate);
    };

    requestAnimationFrame(animate);

    return () => {
      disposed = true;
      resizeObserver.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', handleContextLost);
      renderer.domElement.removeEventListener('webglcontextrestored', handleContextRestored);
      controls.dispose();
      skyDome.geometry.dispose();
      skyMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      wideFloorGeo.dispose();
      wideFloorMat.dispose();
      envTarget.dispose();
      pmremGenerator.dispose();
      if (rigRef.current) {
        rigRef.current.dispose();
        rigRef.current = null;
      }
      renderer.dispose();
      if (renderer.domElement.parentElement === mount) {
        mount.removeChild(renderer.domElement);
      }
      sceneRef.current = null;
      cameraRef.current = null;
      controlsRef.current = null;
    };
  }, [drawCameraOverlay, isOpen, showCameraPip]);

  // Ensure camera & MediaPipe clean up immediately on component unmount
  useEffect(() => {
    return () => {
      stopCameraTracks();
      if (handLandmarkerRef.current) {
        handLandmarkerRef.current.close();
        handLandmarkerRef.current = null;
      }
      if (poseLandmarkerRef.current) {
        poseLandmarkerRef.current.close();
        poseLandmarkerRef.current = null;
        releaseTfliteConsoleFilter();
      }
    };
  }, [stopCameraTracks]);

  // Auto-hide transient gesture feedback whisper after 1.6s
  useEffect(() => {
    if (!gestureFeedbackBanner) return;
    const t = setTimeout(() => setGestureFeedbackBanner(null), 1600);
    return () => clearTimeout(t);
  }, [gestureFeedbackBanner]);

  const handleCloseTutorial = useCallback(() => {
    setTutorialOpen(false);
    try {
      window.localStorage.setItem(GESTURE_TUTORIAL_SEEN_KEY, 'seen');
    } catch {
      // Ignore storage failures
    }
  }, []);

  if (!isOpen) return null;

  const statusText =
    trackingState === 'live'
      ? telemetry.personDetected
        ? `Live Tracking • ${fpsDisplay || 24} FPS`
        : 'Camera On • Step Into View'
      : trackingState === 'initializing'
        ? 'Starting Camera & AI...'
        : trackingState === 'paused'
          ? 'Tracking Paused'
          : trackingState === 'error'
            ? 'Camera Unavailable'
            : 'Camera Off (Idle Pose)';

  const isWallpaper = mode === 'wallpaper' && !isFullscreenAvatar;

  return (
    <div
      ref={rootContainerRef}
      className={
        isWallpaper
          ? 'fixed inset-0 z-0 pointer-events-auto select-none'
          : isFullscreenAvatar
            ? 'fixed inset-0 z-[120] bg-[#040711] select-none flex flex-col'
            : 'fixed inset-0 z-[110] bg-black/80 flex items-center justify-center p-2 sm:p-5 select-none'
      }
    >
      <div
        className={
          isWallpaper || isFullscreenAvatar
            ? 'relative w-full h-full overflow-hidden'
            : 'relative w-full h-full max-w-[1320px] max-h-[880px] rounded-2xl overflow-hidden border border-white/15 bg-[#060a14] shadow-2xl'
        }
      >
        {/* 3D WebGL Viewport Container */}
        <div ref={mountRef} className="w-full h-full cursor-grab active:cursor-grabbing" />

        {/* Hidden local video element when PiP is toggled off so tracking continues uninterrupted */}
        <div
          className={`absolute ${
            isWallpaper ? 'bottom-20 right-4' : 'bottom-24 right-4 sm:right-6'
          } z-20 transition-opacity duration-200 ${
            showCameraPip && (trackingState === 'live' || trackingState === 'paused' || trackingState === 'initializing')
              ? 'opacity-100 pointer-events-auto'
              : 'opacity-0 pointer-events-none w-px h-px overflow-hidden'
          }`}
        >
          <div className="relative w-36 h-28 sm:w-48 sm:h-36 rounded-xl overflow-hidden border border-white/20 bg-[#070b14]/90 shadow-lg">
            <video
              ref={videoRef}
              playsInline
              muted
              className="w-full h-full object-cover transition-[filter] duration-300"
              style={{
                transform: mirrorMode ? 'scaleX(-1)' : 'none',
                filter: autoAdjustLighting ? lightingMetrics.filterCss : 'none',
              }}
            />
            <canvas
              ref={overlayCanvasRef}
              width={240}
              height={180}
              className="absolute inset-0 w-full h-full pointer-events-none"
            />
            <div className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded bg-black/75 text-[10px] font-medium text-white/90 flex items-center gap-1.5">
              <span>Local Only</span>
              {autoAdjustLighting && lightingMetrics.isLowLight && (
                <span className="text-amber-300 tabular-nums">
                  · Light +{Math.round((lightingMetrics.brightnessFactor - 1) * 100)}%
                </span>
              )}
            </div>
          </div>
        </div>

        {/* Top-Left Clean Status & Posture Readout (No backdrop-blur, No pulsing dots) */}
        <div
          className={`absolute ${
            isWallpaper ? 'top-4 left-4' : 'top-4 left-4 sm:top-5 sm:left-5'
          } z-20 flex flex-wrap items-center gap-2 pointer-events-none`}
        >
          <div className="pointer-events-auto flex items-center gap-2.5 px-3 py-1.5 rounded-xl bg-[#0a0f18]/90 border border-white/15 text-xs text-white shadow-md">
            <UserCheck
              className={`w-4 h-4 shrink-0 ${
                trackingState === 'live' && telemetry.personDetected
                  ? 'text-emerald-400'
                  : trackingState === 'live'
                    ? 'text-amber-300'
                    : trackingState === 'error'
                      ? 'text-rose-400'
                      : 'text-cyan-400'
              }`}
            />
            <div className="leading-tight">
              <div className="font-semibold text-[12px] tracking-tight">
                Realistic 3D Boy — {statusText}
              </div>
              <div className="text-[10px] text-white/60 flex items-center gap-2">
                <span>{solarPhaseLabel}</span>
                {trackingState === 'live' && telemetry.personDetected && (
                  <>
                    <span>•</span>
                    <span className="capitalize text-cyan-300">{telemetry.posture}</span>
                    <span>•</span>
                    <span>Yaw {telemetry.bodyYawDeg}°</span>
                  </>
                )}
                {customGlbName && (
                  <>
                    <span>•</span>
                    <span className="text-emerald-300 truncate max-w-[120px]">{customGlbName}</span>
                  </>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Top-Right Close / Wallpaper Switch */}
        {!isWallpaper && (
          <div className="absolute top-4 right-4 sm:top-5 sm:right-5 z-20 flex items-center gap-2">
            {onToggleWallpaperMode && (
              <button
                type="button"
                onClick={() => onToggleWallpaperMode(!isWallpaperModeActive)}
                className="px-3 py-2 rounded-xl bg-[#0a0f18]/90 hover:bg-[#131d2e] border border-white/15 text-xs font-medium text-cyan-300 flex items-center gap-1.5 cursor-pointer transition shadow-md"
                title="Run 3D Realistic Boy & 24H Sun Stage behind your study widgets"
              >
                <Layers className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Use As Live Wallpaper</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleFullscreen}
              className="p-2.5 rounded-xl bg-[#0a0f18]/90 hover:bg-[#131d2e] border border-white/15 text-white/85 hover:text-white cursor-pointer transition shadow-md"
              title={isFullscreenAvatar ? 'Exit Full-Screen Avatar' : 'Full-Screen Avatar Mode'}
            >
              {isFullscreenAvatar ? (
                <Minimize2 className="w-4 h-4" />
              ) : (
                <Maximize2 className="w-4 h-4" />
              )}
            </button>
            {onClose && (
              <button
                type="button"
                onClick={onClose}
                className="p-2.5 rounded-xl bg-[#0a0f18]/90 hover:bg-rose-500/25 border border-white/15 text-white/85 hover:text-white cursor-pointer transition shadow-md"
                title="Close 3D Motion Mirror"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        )}

        {/* Error Alert Banner */}
        {errorMsg && (
          <div className="absolute top-16 left-4 right-4 sm:left-auto sm:right-6 sm:max-w-md z-30 px-3.5 py-2.5 rounded-xl bg-rose-950/95 border border-rose-400/40 text-xs text-rose-100 flex items-center justify-between gap-3 shadow-lg">
            <span>{errorMsg}</span>
            <button
              type="button"
              onClick={() => setErrorMsg(null)}
              className="text-rose-200 hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* Brief Hand Gesture Feedback Whisper */}
        {gestureFeedbackBanner && !distractionAlert && (
          <div className="absolute top-16 left-1/2 -translate-x-1/2 z-30 px-3.5 py-1.5 rounded-xl bg-[#0a0f18]/92 border border-cyan-400/40 text-xs font-semibold text-cyan-200 shadow-lg pointer-events-none">
            {gestureFeedbackBanner}
          </div>
        )}

        {/* Subtle Non-Intrusive Slouch / Posture Correction Tip Overlay */}
        {activePostureTip && !distractionAlert && trackingState === 'live' && (
          <div
            className={`absolute ${
              isWallpaper ? 'bottom-20 left-4' : 'bottom-24 left-4 sm:left-6'
            } z-30 max-w-xs sm:max-w-sm rounded-xl bg-[#0b1320]/95 border border-emerald-400/35 px-3.5 py-3 text-xs text-white shadow-xl animate-in fade-in`}
            role="status"
            aria-live="polite"
          >
            <div className="flex items-start gap-2.5">
              <Sparkles className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div className="flex-1 min-w-0 space-y-1">
                <div className="text-[11px] font-semibold text-emerald-300">
                  Gentle Posture Tip · Slouch Detected
                </div>
                <p className="text-xs text-white/85 leading-snug">{activePostureTip}</p>
                <div className="pt-1 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      slouchSnoozeUntilRef.current = performance.now() + 25000;
                      setActivePostureTip(null);
                    }}
                    className="text-[11px] font-semibold text-emerald-300 hover:text-emerald-200 cursor-pointer"
                  >
                    Got it
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      slouchSnoozeUntilRef.current = performance.now() + 180000;
                      setActivePostureTip(null);
                    }}
                    className="text-[11px] text-white/50 hover:text-white/80 cursor-pointer"
                  >
                    Snooze 3m
                  </button>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  slouchSnoozeUntilRef.current = performance.now() + 25000;
                  setActivePostureTip(null);
                }}
                className="text-white/45 hover:text-white cursor-pointer shrink-0"
                aria-label="Dismiss posture tip"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Pre-Trigger Live Warning Buildup Pill when Mobile Hold or Look-Away Begins */}
        {distractionWarning && !distractionAlert && trackingState === 'live' && (
          <div className="absolute top-16 left-4 sm:left-5 z-30 w-64 rounded-xl bg-[#140c12]/95 border border-amber-400/45 px-3 py-2 text-xs text-white shadow-lg pointer-events-none">
            <div className="flex items-center justify-between text-[11px] font-semibold text-amber-300 tabular-nums mb-1">
              <span className="flex items-center gap-1.5">
                {distractionWarning.reason === 'mobile_phone' ? (
                  <Smartphone className="w-3.5 h-3.5 text-rose-400" />
                ) : (
                  <EyeOff className="w-3.5 h-3.5 text-amber-300" />
                )}
                {distractionWarning.reason === 'mobile_phone'
                  ? 'Mobile Device Grip Detected'
                  : distractionWarning.reason === 'looking_away'
                    ? 'Looking Away From Study'
                    : 'Away From Desk'}
              </span>
              <span>{Math.round(distractionWarning.ratio * 100)}%</span>
            </div>
            <div className="w-full h-1.5 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full bg-rose-500 transition-all duration-150"
                style={{ width: `${Math.min(100, Math.round(distractionWarning.ratio * 100))}%` }}
              />
            </div>
          </div>
        )}

        {/* Prominent High-Impact Focus Distraction Notification Overlay */}
        {distractionAlert && (
          <div
            className="fixed inset-0 z-[140] flex items-center justify-center p-4 bg-rose-950/75 backdrop-blur-md animate-in fade-in"
            role="alertdialog"
            aria-modal="true"
            aria-labelledby="focus-distraction-heading"
          >
            <div className="w-full max-w-xl rounded-2xl bg-[#12080e] border-2 border-rose-500 shadow-[0_28px_90px_rgba(244,63,94,0.55)] p-6 sm:p-8 text-white space-y-5">
              {/* Top Alert Header & Icon */}
              <div className="flex items-start gap-4">
                <div className="w-14 h-14 rounded-2xl bg-rose-500/20 border border-rose-400/50 flex items-center justify-center text-rose-300 shrink-0">
                  {distractionAlert.reason === 'mobile_phone' ? (
                    <Smartphone className="w-7 h-7" />
                  ) : distractionAlert.reason === 'looking_away' ? (
                    <EyeOff className="w-7 h-7" />
                  ) : (
                    <AlertTriangle className="w-7 h-7" />
                  )}
                </div>
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="text-xs font-bold uppercase tracking-wider text-rose-300 tabular-nums">
                    {distractionAlert.reason === 'mobile_phone'
                      ? 'Handheld Mobile Distraction'
                      : distractionAlert.reason === 'looking_away'
                        ? 'Extended Gaze Off-Book / Screen'
                        : 'Study Desk Unattended'}
                    {' · '}
                    {distractionAlert.durationSec}s Elapsed
                  </div>
                  <h3
                    id="focus-distraction-heading"
                    className="text-2xl sm:text-3xl font-extrabold tracking-tight text-white leading-tight"
                  >
                    {distractionAlert.headline}
                  </h3>
                </div>
              </div>

              {/* Main Nudge Copy */}
              <p className="text-sm sm:text-base text-rose-100/95 leading-relaxed">
                {distractionAlert.detail}
              </p>

              {/* Detected Pose / Hand Telemetry Readout */}
              {distractionAlert.subMetrics && (
                <div className="px-3.5 py-2.5 rounded-xl bg-white/[0.04] border border-white/10 text-xs text-white/75 flex items-center justify-between gap-2 tabular-nums">
                  <span>Camera Detection Signal</span>
                  <span className="font-semibold text-rose-200">{distractionAlert.subMetrics}</span>
                </div>
              )}

              {/* Live Auto-Refocus Progress Meter when User Lowers Phone & Looks Back */}
              {typeof distractionAlert.refocusRatio === 'number' && distractionAlert.refocusRatio > 0.05 && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs text-emerald-300 font-semibold tabular-nums">
                    <span>Refocusing on study material — hold steady to auto-dismiss...</span>
                    <span>{Math.round(distractionAlert.refocusRatio * 100)}%</span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-white/10 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-emerald-400 transition-all duration-150"
                      style={{ width: `${Math.round(distractionAlert.refocusRatio * 100)}%` }}
                    />
                  </div>
                </div>
              )}

              {/* Actions */}
              <div className="pt-2 flex flex-wrap items-center justify-between gap-3 border-t border-white/10">
                <span className="text-xs text-white/55">
                  Set down your phone and look at your book/screen to clear automatically
                </span>

                <div className="flex items-center gap-2.5 ml-auto">
                  <button
                    type="button"
                    onClick={() => {
                      distractionSnoozeUntilRef.current = performance.now() + 60000;
                      postureFocusStateRef.current.activeAlertReason = null;
                      postureFocusStateRef.current.alertActiveSinceMs = null;
                      postureFocusStateRef.current.mobileHoldAccumMs = 0;
                      postureFocusStateRef.current.lookAwayAccumMs = 0;
                      setDistractionAlert(null);
                    }}
                    className="px-4 py-2.5 min-h-[42px] rounded-xl bg-white/10 hover:bg-white/15 border border-white/15 text-xs font-semibold text-white/85 cursor-pointer transition whitespace-nowrap shrink-0"
                  >
                    Snooze 60s
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      distractionSnoozeUntilRef.current = performance.now() + 5000;
                      postureFocusStateRef.current.activeAlertReason = null;
                      postureFocusStateRef.current.alertActiveSinceMs = null;
                      postureFocusStateRef.current.mobileHoldAccumMs = 0;
                      postureFocusStateRef.current.lookAwayAccumMs = 0;
                      postureFocusStateRef.current.awayDeskAccumMs = 0;
                      setDistractionAlert(null);
                    }}
                    className="px-5 py-2.5 min-h-[42px] rounded-xl bg-rose-500 hover:bg-rose-400 text-white text-xs sm:text-sm font-bold flex items-center gap-2 cursor-pointer transition shadow-lg whitespace-nowrap shrink-0"
                  >
                    <BookOpen className="w-4 h-4" />
                    <span>I&apos;m Refocused on Study</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Collapsible Tuning Popover */}
        {settingsOpen && (
          <div className="absolute bottom-20 left-1/2 -translate-x-1/2 z-30 w-[92%] max-w-md p-4 rounded-2xl bg-[#0a0f18]/95 border border-white/15 text-xs text-white shadow-2xl space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-2">
              <span className="font-semibold text-white">Avatar & Tracking Controls</span>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="text-white/60 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setMirrorMode((p) => !p)}
                className={`px-2.5 py-2 rounded-lg border flex items-center justify-between cursor-pointer ${
                  mirrorMode
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                    : 'bg-white/5 border-white/10 text-white/75'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <FlipHorizontal className="w-3.5 h-3.5" />
                  Mirror Mode
                </span>
                <span className="font-mono text-[10px]">{mirrorMode ? 'ON' : 'OFF'}</span>
              </button>

              <button
                type="button"
                onClick={() => setSunglassesOn((p) => !p)}
                className={`px-2.5 py-2 rounded-lg border flex items-center justify-between cursor-pointer ${
                  sunglassesOn
                    ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200'
                    : 'bg-white/5 border-white/10 text-white/75'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Glasses className="w-3.5 h-3.5" />
                  Sunglasses
                </span>
                <span className="font-mono text-[10px]">{sunglassesOn ? 'ON' : 'OFF'}</span>
              </button>

              <button
                type="button"
                onClick={() => setAutoAdjustLighting((p) => !p)}
                className={`px-2.5 py-2 rounded-lg border flex items-center justify-between cursor-pointer ${
                  autoAdjustLighting
                    ? 'bg-amber-500/20 border-amber-400/50 text-amber-200'
                    : 'bg-white/5 border-white/10 text-white/75'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <Sun className="w-3.5 h-3.5" />
                  Auto-Light
                </span>
                <span className="font-mono text-[10px]">
                  {autoAdjustLighting
                    ? lightingMetrics.isLowLight
                      ? `BOOST ${lightingMetrics.brightnessFactor.toFixed(1)}x`
                      : 'AUTO'
                    : 'OFF'}
                </span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setFocusGuardEnabled((p) => !p);
                  if (focusGuardEnabled) setDistractionAlert(null);
                }}
                className={`px-2.5 py-2 rounded-lg border flex items-center justify-between cursor-pointer ${
                  focusGuardEnabled
                    ? 'bg-rose-500/20 border-rose-400/50 text-rose-200'
                    : 'bg-white/5 border-white/10 text-white/75'
                }`}
              >
                <span className="flex items-center gap-1.5">
                  <ShieldAlert className="w-3.5 h-3.5" />
                  Focus Guard
                </span>
                <span className="font-mono text-[10px]">{focusGuardEnabled ? 'ON' : 'OFF'}</span>
              </button>
            </div>

            <div className="space-y-1">
              <div className="flex items-center justify-between text-[11px] text-white/70">
                <span>Focus Guard Trigger Delay (Mobile &amp; Look-Away)</span>
                <span className="font-mono text-rose-300 tabular-nums">{focusGuardDelaySec.toFixed(1)}s</span>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { sec: 1.8, label: 'Fast (1.8s)' },
                    { sec: 2.6, label: 'Balanced (2.6s)' },
                    { sec: 4.2, label: 'Relaxed (4.2s)' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.sec}
                    type="button"
                    onClick={() => setFocusGuardDelaySec(opt.sec)}
                    className={`py-1.5 rounded-lg border cursor-pointer text-[11px] tabular-nums ${
                      Math.abs(focusGuardDelaySec - opt.sec) < 0.1
                        ? 'bg-rose-500/20 border-rose-400/50 text-rose-200 font-semibold'
                        : 'bg-white/5 border-white/10 text-white/70 hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() =>
                    setDistractionAlert({
                      reason: 'mobile_phone',
                      headline: 'Mobile Device Detected in Your Hand',
                      detail:
                        'Camera pose tracking detected a handheld phone posture while studying. Set your mobile device aside and bring your eyes back to your book or study screen.',
                      subMetrics: 'Simulated Test Preview',
                      durationSec: 4,
                      refocusRatio: 0,
                    })
                  }
                  className="py-1.5 px-2 rounded-lg bg-rose-500/15 hover:bg-rose-500/25 border border-rose-400/35 text-rose-200 text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <Smartphone className="w-3.5 h-3.5" />
                  <span>Test Mobile Alert</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDistractionAlert({
                      reason: 'looking_away',
                      headline: 'You Have Looked Away From Your Study Task',
                      detail:
                        'Your head and gaze have been turned away from your book or screen for an extended period. Center your gaze back on your study material to stay in deep focus.',
                      subMetrics: 'Simulated Test Preview',
                      durationSec: 5,
                      refocusRatio: 0,
                    })
                  }
                  className="py-1.5 px-2 rounded-lg bg-amber-500/15 hover:bg-amber-500/25 border border-amber-400/35 text-amber-200 text-[11px] font-medium flex items-center justify-center gap-1.5 cursor-pointer transition"
                >
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Test Look-Away Alert</span>
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <div className="flex justify-between text-[11px] text-white/70">
                <span>Motion Stabilization (Smoothness)</span>
                <span className="font-mono text-cyan-300">{Math.round(smoothness * 100)}%</span>
              </div>
              <input
                type="range"
                min={0.1}
                max={0.9}
                step={0.05}
                value={smoothness}
                onChange={(e) => setSmoothness(parseFloat(e.target.value))}
                className="w-full accent-cyan-400 cursor-pointer"
              />
            </div>

            <div className="space-y-1">
              <span className="text-[11px] text-white/70 block">Lower-Body Posture Detection</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(['auto', 'standing', 'sitting'] as const).map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setPostureMode(pm)}
                    className={`py-1.5 rounded-lg border capitalize cursor-pointer text-[11px] ${
                      postureMode === pm
                        ? 'bg-cyan-500/20 border-cyan-400/50 text-cyan-200 font-semibold'
                        : 'bg-white/5 border-white/10 text-white/70 hover:text-white'
                    }`}
                  >
                    {pm}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <span className="text-[11px] text-white/70 block">Environment Lighting</span>
              <div className="grid grid-cols-3 gap-1.5">
                {(
                  [
                    { id: 'solar-24h', label: '24H Solar' },
                    { id: 'studio', label: 'Studio Rim' },
                    { id: 'oled-black', label: 'OLED Black' },
                  ] as const
                ).map((lm) => (
                  <button
                    key={lm.id}
                    type="button"
                    onClick={() => setLightingMode(lm.id)}
                    className={`py-1.5 rounded-lg border cursor-pointer text-[11px] ${
                      lightingMode === lm.id
                        ? 'bg-amber-500/20 border-amber-400/50 text-amber-200 font-semibold'
                        : 'bg-white/5 border-white/10 text-white/70 hover:text-white'
                    }`}
                  >
                    {lm.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-1 border-t border-white/10 flex items-center justify-between gap-2">
              <input
                ref={glbInputRef}
                type="file"
                accept=".glb"
                onChange={handleGlbUpload}
                className="hidden"
              />
              <button
                type="button"
                onClick={() => glbInputRef.current?.click()}
                className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-white/85 flex items-center gap-1.5 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5 text-cyan-400" />
                Import Custom .GLB Rig
              </button>
              {customGlbName && (
                <button
                  type="button"
                  onClick={handleRestoreDefaultBoy}
                  className="px-2.5 py-1.5 rounded-lg bg-white/5 hover:bg-white/10 border border-white/15 text-amber-300 cursor-pointer"
                >
                  Restore Realistic Boy
                </button>
              )}
            </div>
          </div>
        )}

        {/* Bottom Primary Motion Control Bar */}
        <div
          className={`absolute ${
            isWallpaper ? 'bottom-3' : 'bottom-4 sm:bottom-5'
          } left-1/2 -translate-x-1/2 z-20 flex flex-wrap items-center justify-center gap-1.5 sm:gap-2 px-3 py-2 rounded-2xl bg-[#0a0f18]/92 border border-white/15 shadow-2xl max-w-[96vw]`}
        >
          {/* Start Tracking */}
          {trackingState === 'off' || trackingState === 'error' ? (
            <button
              type="button"
              onClick={handleStartTracking}
              className="px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition shadow-sm"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>Start Tracking</span>
            </button>
          ) : (
            <>
              {/* Pause / Resume Tracking */}
              <button
                type="button"
                onClick={handlePauseToggle}
                disabled={trackingState === 'initializing'}
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition border ${
                  trackingState === 'paused'
                    ? 'bg-cyan-600 hover:bg-cyan-500 border-cyan-400/50 text-white'
                    : 'bg-amber-500/20 hover:bg-amber-500/30 border-amber-400/40 text-amber-200'
                }`}
              >
                {trackingState === 'paused' ? (
                  <>
                    <Play className="w-3.5 h-3.5" />
                    <span>Resume</span>
                  </>
                ) : (
                  <>
                    <Pause className="w-3.5 h-3.5" />
                    <span>Pause Tracking</span>
                  </>
                )}
              </button>

              {/* Stop Camera */}
              <button
                type="button"
                onClick={handleStopCamera}
                className="px-3 py-2 rounded-xl bg-rose-600/90 hover:bg-rose-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer transition"
              >
                <CameraOff className="w-3.5 h-3.5" />
                <span>Stop Camera</span>
              </button>
            </>
          )}

          {/* Small Camera Preview Toggle */}
          <button
            type="button"
            onClick={() => setShowCameraPip((p) => !p)}
            className="px-2.5 py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs text-white/85 flex items-center gap-1.5 cursor-pointer transition"
            title="Toggle Live Camera Preview"
          >
            {showCameraPip ? <Eye className="w-3.5 h-3.5 text-cyan-400" /> : <EyeOff className="w-3.5 h-3.5" />}
            <span className="hidden sm:inline">Preview</span>
          </button>

          {/* Lighting Quick Cycle */}
          <button
            type="button"
            onClick={() =>
              setLightingMode((prev) =>
                prev === 'solar-24h' ? 'studio' : prev === 'studio' ? 'oled-black' : 'solar-24h'
              )
            }
            className="px-2.5 py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs text-white/85 flex items-center gap-1.5 cursor-pointer transition"
            title="Switch Lighting (24H Solar / Studio / OLED Black)"
          >
            <Sun className="w-3.5 h-3.5 text-amber-300" />
            <span className="hidden md:inline">
              {lightingMode === 'solar-24h' ? '24H Sun' : lightingMode === 'studio' ? 'Studio' : 'OLED'}
            </span>
          </button>

          {/* Reset 3D Camera Orbit */}
          <button
            type="button"
            onClick={handleResetCameraView}
            className="p-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-white/85 hover:text-white cursor-pointer transition"
            title="Reset Camera Angle"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>

          {/* Tuning Popover Toggle */}
          <button
            type="button"
            onClick={() => setSettingsOpen((p) => !p)}
            className={`px-2.5 py-2 rounded-xl border text-xs flex items-center gap-1.5 cursor-pointer transition ${
              settingsOpen
                ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200'
                : 'bg-white/8 hover:bg-white/15 border-white/12 text-white/85'
            }`}
            title="Avatar & Tracking Settings"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Tune</span>
          </button>

          {/* Gesture Tutorial Trigger */}
          <button
            type="button"
            onClick={() => setTutorialOpen(true)}
            className="px-2.5 py-2 rounded-xl bg-white/8 hover:bg-white/15 border border-white/12 text-xs text-white/85 flex items-center gap-1.5 cursor-pointer transition whitespace-nowrap shrink-0"
            title="Open Interactive Gesture & Posture Guide"
          >
            <HelpCircle className="w-3.5 h-3.5 text-cyan-300" />
            <span className="hidden sm:inline">Tutorial</span>
          </button>

          {/* Full-Screen Mode shortcut inside Wallpaper bottom bar too */}
          {isWallpaper && onToggleWallpaperMode && (
            <button
              type="button"
              onClick={() => onToggleWallpaperMode(false)}
              className="px-2.5 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/40 text-xs text-cyan-200 cursor-pointer transition"
              title="Exit 3D Motion Wallpaper back to standard 24H Wallpaper"
            >
              Exit 3D Bg
            </button>
          )}
        </div>
      </div>

      {/* First-Time / Interactive Gesture Tutorial Overlay */}
      <GestureTutorialOverlay
        isOpen={tutorialOpen}
        onClose={handleCloseTutorial}
        lastDetectedGesture={lastGestureState.gesture}
        gestureTimestamp={lastGestureState.timestamp}
        handTrackingReady={handTrackingReady}
      />
    </div>
  );
}

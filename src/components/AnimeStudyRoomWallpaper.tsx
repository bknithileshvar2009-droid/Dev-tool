/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  Focus,
  Lock,
  Minus,
  Moon,
  Move,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sun,
  Sunrise,
  Sunset,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  ANIME_ROOM_MAIN_IMAGE,
  AnimeRoomAmbientSound,
  AnimeRoomClockStyle,
  AnimeRoomThemeOverride,
  AnimeRoomWeatherOverride,
  AnimeStudyRoomSettings,
  DEFAULT_ANIME_STUDY_ROOM_SETTINGS,
  sanitizeAnimeStudyRoomSettings,
  saveLocalAnimeStudyRoomSettings,
} from '../utils/animeStudyRoomTypes';
import {
  AnimeStudyRoomSkyState,
  buildTransparentWindowRoomCanvas,
  computeAnimeStudyRoomSkyState,
  computeStudyClockScreenRect,
  createAnimeStudyRoomAssets,
  renderAnimeStudyRoomFrame,
} from '../utils/animeStudyRoomEngine';
import {
  formatISTHour12,
  getISTClockSnapshot,
  getStudyThemeCSSVariables,
  StudyAtmosphereOptions,
} from '../utils/istStudyThemeEngine';
import {
  createUnavailableWeatherSnapshot,
  fetchStudyRoomWeather,
  resolveLocationLabel,
  StudyRoomWeatherSnapshot,
} from '../utils/studyRoomWeatherEngine';
import { StudyRoomAmbientAudioEngine } from '../utils/studyRoomAudioEngine';
import { SegmentedStudyRoomAssets } from '../utils/studyRoomSegmentation';
import { AutonomousStudyAvatarController } from '../utils/studyRoomAvatarAI';
import { SolarJourneyCoordinates } from '../utils/solarJourneyTypes';
import { useSolarJourneyCoordinates } from './SolarJourneyWallpaper';

export interface StudyRoomDashboardContext {
  isFocusModeActive: boolean;
  focusSessionState: 'idle' | 'running' | 'paused' | 'onBreak';
  pomoSecondsLeft: number;
  activeSubject: string;
  activeTask: string;
  activeGoal: string;
  onToggleFocusMode?: () => void;
  todaySlotActivity?: string;
  todaySlotTime?: string;
  completedTasksCount: number;
  totalTasksCount: number;
  studyStreak: number;
  nextExamSubject?: string;
  daysToNextExam?: number | null;
  todayStudiedMinutes: number;
  dailyGoalMinutes: number;
  dailyGoalProgressPct: number;
  isDailyGoalCompletedToday: boolean;
}

interface AnimeStudyRoomWallpaperProps {
  settings?: Partial<AnimeStudyRoomSettings>;
  onUpdateSettings?: (next: AnimeStudyRoomSettings) => void;
  dashboardContext?: StudyRoomDashboardContext;
  reducedMotion?: boolean;
  dimmer?: number;
}

interface AnimeStudyRoomPreviewCanvasProps {
  settings?: Partial<AnimeStudyRoomSettings>;
  className?: string;
  forceAccelerated?: boolean;
  showTelemetry?: boolean;
}

// Module-level shared cache so the 4K anime room image + transparent window extraction
// only runs once per browser session across the live wallpaper, gallery tile, and preview modal.
let cachedRoomCanvas: HTMLCanvasElement | null = null;
const cachedSegmentedRoom: SegmentedStudyRoomAssets | null = null;
let cachedRoomPromise: Promise<{
  room: HTMLCanvasElement;
  segmented: SegmentedStudyRoomAssets | null;
} | null> | null = null;

function loadTransparentAnimeRoomLayer(): Promise<{
  room: HTMLCanvasElement;
  segmented: SegmentedStudyRoomAssets | null;
} | null> {
  if (cachedRoomCanvas) {
    return Promise.resolve({ room: cachedRoomCanvas, segmented: cachedSegmentedRoom });
  }
  if (cachedRoomPromise) {
    return cachedRoomPromise;
  }

  cachedRoomPromise = new Promise(resolve => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.decoding = 'async';
    img.onload = () => {
      try {
        const processed = buildTransparentWindowRoomCanvas(img);
        cachedRoomCanvas = processed;
        resolve({ room: processed, segmented: null });
      } catch {
        resolve(null);
      }
    };
    img.onerror = () => {
      cachedRoomPromise = null;
      resolve(null);
    };
    img.src = ANIME_ROOM_MAIN_IMAGE;
  });

  return cachedRoomPromise;
}

function formatCountdownMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function clampUnit(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function buildAtmosphereOptions(
  s: AnimeStudyRoomSettings,
  coords: SolarJourneyCoordinates,
  weather: StudyRoomWeatherSnapshot,
  date: Date
): StudyAtmosphereOptions {
  return {
    date,
    latitude: coords.latitude,
    longitude: coords.longitude,
    themeOverride: s.themeOverride,
    weatherEnabled: s.weatherEnabled,
    weatherOverride: s.weatherEffectOverride,
    liveWeatherCondition: weather.condition,
    liveCloudCover: weather.cloudCover,
    liveRainIntensity: weather.rainIntensity,
    lightningEnabled: s.lightningEnabled,
  };
}

/**
 * Full-screen Intelligent 24-Hour Personalized Anime Study Room Living Wallpaper (v3.0).
 * Features:
 * - Real-time Madurai / GPS seasonal NOAA sunrise & sunset transitions
 * - Live weather sky adaptation (clouds, rain streaks, window droplets, fog, optional lightning)
 * - Movable & fixable glassmorphism IST live clock (4 styles, size & transparency controls)
 * - Calm Focus Mode integration reusing existing dashboard study countdown & progress
 * - User-gesture-unlocked offline Web Audio ambient soundscapes (rain, wind, nature)
 * - BK NITHILESHVAR personal branding across every lighting phase
 */
export default function AnimeStudyRoomWallpaper({
  settings: rawSettings,
  onUpdateSettings,
  dashboardContext,
  reducedMotion = false,
  dimmer,
}: AnimeStudyRoomWallpaperProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const audioEngineRef = useRef<StudyRoomAmbientAudioEngine | null>(null);
  const dragSessionRef = useRef<{
    pointerId: number;
    startClientX: number;
    startClientY: number;
    startCenterX: number;
    startCenterY: number;
  } | null>(null);
  const resizeSessionRef = useRef<{
    pointerId: number;
    centerX: number;
    centerY: number;
    startDist: number;
    startScale: number;
  } | null>(null);

  const { coords } = useSolarJourneyCoordinates();
  const locationLabel = useMemo(
    () => resolveLocationLabel(coords.latitude, coords.longitude, coords.source),
    [coords.latitude, coords.longitude, coords.source]
  );

  // Local responsive mirror so clock drag and sliders run at 60fps with zero lag
  const [localSettings, setLocalSettings] = useState<AnimeStudyRoomSettings>(() =>
    sanitizeAnimeStudyRoomSettings(rawSettings || DEFAULT_ANIME_STUDY_ROOM_SETTINGS)
  );

  useEffect(() => {
    if (dragSessionRef.current || resizeSessionRef.current) return;
    setLocalSettings(
      sanitizeAnimeStudyRoomSettings(rawSettings || DEFAULT_ANIME_STUDY_ROOM_SETTINGS)
    );
  }, [rawSettings]);

  const [osReducedMotion, setOsReducedMotion] = useState<boolean>(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return false;
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  });

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
    const onChange = (e: MediaQueryListEvent) => setOsReducedMotion(e.matches);
    setOsReducedMotion(mq.matches);
    mq.addEventListener?.('change', onChange);
    return () => mq.removeEventListener?.('change', onChange);
  }, []);

  const [viewport, setViewport] = useState<{ w: number; h: number }>(() => ({
    w: typeof window !== 'undefined' ? window.innerWidth : 1440,
    h: typeof window !== 'undefined' ? window.innerHeight : 900,
  }));

  const [bottomBarOpen, setBottomBarOpen] = useState(false);
  const [popoverOpen, setPopoverOpen] = useState(false);
  const [isDraggingClock, setIsDraggingClock] = useState(false);
  const [isResizingClock, setIsResizingClock] = useState(false);
  const [audioUnlocked, setAudioUnlocked] = useState(false);

  const [weather, setWeather] = useState<StudyRoomWeatherSnapshot>(() =>
    createUnavailableWeatherSnapshot(locationLabel)
  );

  const effectiveReducedMotion = reducedMotion || osReducedMotion;

  const settingsRef = useRef<AnimeStudyRoomSettings>(localSettings);
  const coordsRef = useRef<SolarJourneyCoordinates>(coords);
  const weatherRef = useRef<StudyRoomWeatherSnapshot>(weather);
  const reducedMotionRef = useRef<boolean>(effectiveReducedMotion);
  const dashboardRef = useRef<StudyRoomDashboardContext | undefined>(dashboardContext);

  settingsRef.current = localSettings;
  coordsRef.current = coords;
  weatherRef.current = weather;
  reducedMotionRef.current = effectiveReducedMotion;
  dashboardRef.current = dashboardContext;

  const commitSettings = useCallback(
    (
      updater:
        | Partial<AnimeStudyRoomSettings>
        | ((prev: AnimeStudyRoomSettings) => AnimeStudyRoomSettings),
      options?: { persistParent?: boolean; fromUserAudioGesture?: boolean }
    ) => {
      const prev = settingsRef.current;
      const merged =
        typeof updater === 'function' ? updater(prev) : { ...prev, ...updater };
      const next = sanitizeAnimeStudyRoomSettings(merged);
      settingsRef.current = next;
      setLocalSettings(next);

      if (options?.fromUserAudioGesture) {
        if (!audioEngineRef.current) {
          audioEngineRef.current = new StudyRoomAmbientAudioEngine();
        }
        if (next.ambientSound !== 'off') {
          setAudioUnlocked(true);
        }
        audioEngineRef.current.applySettings(
          next.ambientSound,
          next.ambientVolume,
          next.ambientMuted,
          true
        );
      } else if (audioEngineRef.current) {
        audioEngineRef.current.applySettings(
          next.ambientSound,
          next.ambientVolume,
          next.ambientMuted,
          false
        );
      }

      if (options?.persistParent !== false) {
        saveLocalAnimeStudyRoomSettings(next);
        onUpdateSettings?.(next);
      }
    },
    [onUpdateSettings]
  );

  // Weather fetch lifecycle (lightweight, 15-min cache, silent fallback when offline)
  useEffect(() => {
    if (!localSettings.weatherEnabled) {
      setWeather(createUnavailableWeatherSnapshot(locationLabel));
      return;
    }

    let cancelled = false;
    const loadWeather = async (force = false) => {
      const snap = await fetchStudyRoomWeather(
        coords.latitude,
        coords.longitude,
        locationLabel,
        force
      );
      if (!cancelled) {
        setWeather(snap);
      }
    };

    loadWeather(false);

    const intervalId = window.setInterval(() => {
      if (!document.hidden && navigator.onLine !== false) {
        loadWeather(false);
      }
    }, 15 * 60 * 1000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [coords.latitude, coords.longitude, locationLabel, localSettings.weatherEnabled]);

  // Clean up ambient Web Audio engine on unmount
  useEffect(() => {
    return () => {
      audioEngineRef.current?.dispose();
      audioEngineRef.current = null;
    };
  }, []);

  // Global keyboard shortcuts:
  // - Ctrl+N: toggle the bottom Study Room bar
  // - E / Ctrl+E: toggle clock Move / Resize edit mode
  useEffect(() => {
    const handleShortcutKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      const isEditingText =
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT' ||
        Boolean(target?.isContentEditable);

      const lower = e.key.toLowerCase();

      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && lower === 'n') {
        e.preventDefault();
        e.stopPropagation();
        setBottomBarOpen(prev => {
          if (prev) setPopoverOpen(false);
          return !prev;
        });
        return;
      }

      if (isEditingText) return;

      if (!e.altKey && !e.shiftKey && lower === 'e') {
        e.preventDefault();
        e.stopPropagation();
        commitSettings(prev => ({ ...prev, clockLocked: !prev.clockLocked }));
        return;
      }

      if (e.key === 'Escape') {
        if (!settingsRef.current.clockLocked) {
          commitSettings({ clockLocked: true });
        }
        setPopoverOpen(false);
        setBottomBarOpen(false);
      }
    };

    const onToggleClockEdit = () => {
      commitSettings(prev => ({ ...prev, clockLocked: !prev.clockLocked }));
    };
    const onToggleBottomBar = () => {
      setBottomBarOpen(prev => {
        if (prev) setPopoverOpen(false);
        return !prev;
      });
    };

    window.addEventListener('keydown', handleShortcutKeyDown, { capture: true });
    window.addEventListener('study-room:toggle-clock-edit', onToggleClockEdit);
    window.addEventListener('study-room:toggle-bottom-bar', onToggleBottomBar);
    return () => {
      window.removeEventListener('keydown', handleShortcutKeyDown, { capture: true });
      window.removeEventListener('study-room:toggle-clock-edit', onToggleClockEdit);
      window.removeEventListener('study-room:toggle-bottom-bar', onToggleBottomBar);
    };
  }, [commitSettings]);

  const [hudSky, setHudSky] = useState<AnimeStudyRoomSkyState>(() => {
    const now = new Date();
    const istInit = getISTClockSnapshot(now);
    const initH =
      localSettings.timeMode === 'manual'
        ? localSettings.manualMinutes / 60
        : istInit.continuousHours;
    return computeAnimeStudyRoomSkyState(
      now,
      initH,
      coords,
      localSettings.skyIntensity,
      buildAtmosphereOptions(localSettings, coords, weather, now)
    );
  });

  const [istBadgeTime, setIstBadgeTime] = useState<string>(() => {
    return getISTClockSnapshot().compactTimeLabel;
  });

  // Single unified RAF loop with try/catch render guard and tab visibility pause
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const assets = createAnimeStudyRoomAssets();
    const avatarController = new AutonomousStudyAvatarController();
    let roomLayer: HTMLCanvasElement | null = cachedRoomCanvas;
    let segmentedLayer: SegmentedStudyRoomAssets | null = cachedSegmentedRoom;
    let unmounted = false;

    if (!roomLayer || !segmentedLayer) {
      loadTransparentAnimeRoomLayer().then(loaded => {
        if (!unmounted && loaded) {
          roomLayer = loaded.room;
          segmentedLayer = loaded.segmented;
        }
      });
    }

    let animId: number | null = null;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let lastTs = performance.now();
    let elapsedSec = 0;
    let lastHudUpdate = 0;
    let frameAccumulator = 0;

    const istInit = getISTClockSnapshot();
    let smoothedHours =
      settingsRef.current.timeMode === 'manual'
        ? settingsRef.current.manualMinutes / 60
        : istInit.continuousHours;
    let acceleratedHours = smoothedHours;

    const handleResize = () => {
      const isMobile = window.innerWidth < 768;
      const dpr = Math.min(window.devicePixelRatio || 1, isMobile ? 1.5 : 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      setViewport({ w: width, h: height });
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    const drawLoop = (ts: number) => {
      const rawDt = Math.min(0.1, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const s = settingsRef.current;
      const isReduced = reducedMotionRef.current;
      const isFocus = Boolean(dashboardRef.current?.isFocusModeActive);
      const targetInterval = isReduced
        ? 1 / 4
        : isFocus || s.animationSpeed <= 0.25
        ? 1 / 24
        : 0;

      frameAccumulator += rawDt;
      if (targetInterval > 0 && frameAccumulator < targetInterval) {
        animId = requestAnimationFrame(drawLoop);
        return;
      }

      const dt = Math.min(0.1, frameAccumulator);
      frameAccumulator = 0;
      elapsedSec += dt;

      try {
        const now = new Date();
        const istNow = getISTClockSnapshot(now);
        let targetHours: number;

        if (s.timeMode === 'accelerated' && s.themeOverride === 'auto') {
          const hoursPerSec = (24 / 72) * Math.max(0.25, s.animationSpeed);
          acceleratedHours = (acceleratedHours + hoursPerSec * dt) % 24;
          targetHours = acceleratedHours;
          smoothedHours = targetHours;
        } else if (s.timeMode === 'manual' && s.themeOverride === 'auto') {
          targetHours = s.manualMinutes / 60;
          acceleratedHours = targetHours;
          let diff = targetHours - smoothedHours;
          if (diff > 12) diff -= 24;
          if (diff < -12) diff += 24;
          smoothedHours =
            (((smoothedHours + diff * Math.min(1, dt * 6)) % 24) + 24) % 24;
        } else {
          targetHours = istNow.continuousHours;
          acceleratedHours = targetHours;
          let diff = targetHours - smoothedHours;
          if (diff > 12) diff -= 24;
          if (diff < -12) diff += 24;
          smoothedHours =
            (((smoothedHours + diff * Math.min(1, dt * 5)) % 24) + 24) % 24;
        }

        const skyState = computeAnimeStudyRoomSkyState(
          now,
          smoothedHours,
          coordsRef.current,
          s.skyIntensity,
          buildAtmosphereOptions(s, coordsRef.current, weatherRef.current, now)
        );

        const dash = dashboardRef.current;
        renderAnimeStudyRoomFrame(
          ctx,
          width,
          height,
          skyState,
          isReduced
            ? {
                ...s,
                animationSpeed: 0.02,
                cloudMovement: false,
                coffeeSteam: false,
                subtleWritingMotion: false,
                autonomousAvatar: false,
              }
            : s,
          assets,
          roomLayer,
          elapsedSec,
          dt,
          false,
          segmentedLayer,
          avatarController,
          isReduced,
          isFocus,
          dash
            ? {
                activeSubject: dash.activeSubject,
                focusState: dash.focusSessionState,
                isFocusMode: dash.isFocusModeActive,
                dailyGoalPct: dash.dailyGoalProgressPct,
                completedTasks: dash.completedTasksCount,
                totalTasks: dash.totalTasksCount,
                studyStreak: dash.studyStreak,
                todayStudiedMinutes: dash.todayStudiedMinutes,
                dailyGoalMinutes: dash.dailyGoalMinutes,
              }
            : undefined
        );

        if (ts - lastHudUpdate > 300) {
          lastHudUpdate = ts;
          setHudSky(skyState);
          setIstBadgeTime(istNow.compactTimeLabel);
        }
      } catch {
        // Smart recovery: an isolated canvas frame error never crashes the study dashboard
      }

      animId = requestAnimationFrame(drawLoop);
    };

    const handleVisibility = () => {
      audioEngineRef.current?.setTabHidden(document.hidden);
      if (document.hidden) {
        if (animId !== null) {
          cancelAnimationFrame(animId);
          animId = null;
        }
      } else if (animId === null) {
        lastTs = performance.now();
        animId = requestAnimationFrame(drawLoop);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    animId = requestAnimationFrame(drawLoop);

    return () => {
      unmounted = true;
      if (animId !== null) cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  // Compute live screen bounds of the IST clock for the draggable overlay
  const clockRect = useMemo(
    () => computeStudyClockScreenRect(viewport.w, viewport.h, localSettings),
    [
      viewport.w,
      viewport.h,
      localSettings.clockUseCustomPos,
      localSettings.clockPosX,
      localSettings.clockPosY,
      localSettings.clockScale,
    ]
  );

  // Pointer drag handlers for moving the live clock anywhere on screen
  const handleClockPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (localSettings.clockLocked) return;
    if ((e.target as HTMLElement).closest('button, [data-clock-resize-handle="true"]')) {
      return;
    }
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    dragSessionRef.current = {
      pointerId: e.pointerId,
      startClientX: e.clientX,
      startClientY: e.clientY,
      startCenterX: clockRect.cx,
      startCenterY: clockRect.cy,
    };
    setIsDraggingClock(true);
  };

  const handleClockPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragSessionRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    e.preventDefault();
    const dx = e.clientX - drag.startClientX;
    const dy = e.clientY - drag.startClientY;
    const nextPosX = clampUnit((drag.startCenterX + dx) / Math.max(1, viewport.w), 0.06, 0.94);
    const nextPosY = clampUnit((drag.startCenterY + dy) / Math.max(1, viewport.h), 0.07, 0.91);
    commitSettings(
      {
        clockUseCustomPos: true,
        clockPosX: nextPosX,
        clockPosY: nextPosY,
      },
      { persistParent: false }
    );
  };

  const finishClockDrag = (e: React.PointerEvent<HTMLDivElement>) => {
    const drag = dragSessionRef.current;
    if (!drag || drag.pointerId !== e.pointerId) return;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    dragSessionRef.current = null;
    setIsDraggingClock(false);
    commitSettings({}, { persistParent: true });
  };

  // Corner pointer handlers for smooth drag-to-resize directly on the clock
  const handleClockResizeDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (localSettings.clockLocked) return;
    e.preventDefault();
    e.stopPropagation();
    e.currentTarget.setPointerCapture(e.pointerId);
    const startDist = Math.max(
      24,
      Math.hypot(e.clientX - clockRect.cx, e.clientY - clockRect.cy)
    );
    resizeSessionRef.current = {
      pointerId: e.pointerId,
      centerX: clockRect.cx,
      centerY: clockRect.cy,
      startDist,
      startScale: localSettings.clockScale,
    };
    setIsResizingClock(true);
  };

  const handleClockResizeMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const rz = resizeSessionRef.current;
    if (!rz || rz.pointerId !== e.pointerId) return;
    e.preventDefault();
    e.stopPropagation();
    const curDist = Math.max(16, Math.hypot(e.clientX - rz.centerX, e.clientY - rz.centerY));
    const ratio = curDist / rz.startDist;
    const nextScale = clampUnit(Number((rz.startScale * ratio).toFixed(2)), 0.35, 2.2);
    commitSettings({ clockScale: nextScale }, { persistParent: false });
  };

  const finishClockResize = (e: React.PointerEvent<HTMLDivElement>) => {
    const rz = resizeSessionRef.current;
    if (!rz || rz.pointerId !== e.pointerId) return;
    e.stopPropagation();
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {}
    resizeSessionRef.current = null;
    setIsResizingClock(false);
    commitSettings({}, { persistParent: true });
  };

  const handleClockWheelResize = (e: React.WheelEvent<HTMLDivElement>) => {
    if (localSettings.clockLocked) return;
    e.preventDefault();
    e.stopPropagation();
    const delta = e.deltaY < 0 ? 0.06 : -0.06;
    const nextScale = clampUnit(
      Number((localSettings.clockScale + delta).toFixed(2)),
      0.35,
      2.2
    );
    commitSettings({ clockScale: nextScale });
  };

  const handleClockKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (localSettings.clockLocked) return;
    const step = e.shiftKey ? 0.03 : 0.01;
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      commitSettings({
        clockUseCustomPos: true,
        clockPosX: clampUnit(clockRect.cx / Math.max(1, viewport.w) - step, 0.06, 0.94),
        clockPosY: clampUnit(clockRect.cy / Math.max(1, viewport.h), 0.07, 0.91),
      });
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      commitSettings({
        clockUseCustomPos: true,
        clockPosX: clampUnit(clockRect.cx / Math.max(1, viewport.w) + step, 0.06, 0.94),
        clockPosY: clampUnit(clockRect.cy / Math.max(1, viewport.h), 0.07, 0.91),
      });
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      commitSettings({
        clockUseCustomPos: true,
        clockPosX: clampUnit(clockRect.cx / Math.max(1, viewport.w), 0.06, 0.94),
        clockPosY: clampUnit(clockRect.cy / Math.max(1, viewport.h) - step, 0.07, 0.91),
      });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      commitSettings({
        clockUseCustomPos: true,
        clockPosX: clampUnit(clockRect.cx / Math.max(1, viewport.w), 0.06, 0.94),
        clockPosY: clampUnit(clockRect.cy / Math.max(1, viewport.h) + step, 0.07, 0.91),
      });
    } else if (e.key === 'Enter' || e.key === 'Escape') {
      e.preventDefault();
      commitSettings({ clockLocked: true });
    }
  };

  const handleToggleClockMove = () => {
    commitSettings({ clockLocked: !localSettings.clockLocked });
  };

  const handleResetClockBehindBoy = () => {
    commitSettings({
      clockUseCustomPos: false,
      clockPosX: 0.502,
      clockPosY: 0.398,
      clockScale: 1.0,
    });
  };

  const handleSelectThemeOverride = (override: AnimeRoomThemeOverride) => {
    commitSettings({
      themeOverride: override,
      timeMode: 'auto',
      activePreset: override === 'auto' ? 'live-24h' : 'custom',
    });
  };

  const handleQuickSoundToggle = () => {
    if (localSettings.ambientSound === 'off') {
      commitSettings(
        { ambientSound: 'rain', ambientMuted: false },
        { fromUserAudioGesture: true }
      );
      return;
    }
    if (!audioUnlocked) {
      commitSettings(
        { ambientMuted: false },
        { fromUserAudioGesture: true }
      );
      return;
    }
    commitSettings(
      { ambientMuted: !localSettings.ambientMuted },
      { fromUserAudioGesture: true }
    );
  };

  const themeCssVars = getStudyThemeCSSVariables(
    hudSky.atmosphere
  ) as React.CSSProperties;

  const isSoundAudible =
    audioUnlocked && localSettings.ambientSound !== 'off' && !localSettings.ambientMuted;

  const showClockControlsBelow = clockRect.y < 64;

  const showBreakReminderHint =
    Boolean(dashboardContext?.isFocusModeActive) &&
    localSettings.breakReminderEnabled &&
    (dashboardContext?.focusSessionState === 'onBreak' ||
      (dashboardContext?.focusSessionState === 'running' &&
        dashboardContext.pomoSecondsLeft > 0 &&
        dashboardContext.pomoSecondsLeft <= 300));

  const ephemeris = hudSky.atmosphere.ephemeris;

  return (
    <>
      {/* Full-viewport 24-Hour Study Room Canvas & Dynamic CSS Atmosphere Layers */}
      <div
        className="study-room-atmosphere-root"
        data-study-theme={hudSky.themeId}
        style={themeCssVars}
      >
        <canvas
          id="anime-study-room-24h-canvas"
          ref={canvasRef}
          className="block w-screen h-screen"
        />
        <div className="study-room-lighting-overlay" aria-hidden="true" />
        <div className="study-room-warmth-overlay" aria-hidden="true" />
        <div className="study-room-lamp-overlay" aria-hidden="true" />
      </div>

      {/* Optional focus-mode dimmer veil */}
      {typeof dimmer === 'number' && dimmer > 0 && (
        <div
          className="fixed inset-0 pointer-events-none z-0 transition-colors duration-300"
          style={{
            backgroundColor: `rgba(0, 0, 0, ${Math.min(0.82, dimmer / 100)})`,
          }}
        />
      )}

      {/* Movable & Resizable Live Clock Interactive Frame (Active only when unlocked) */}
      {!localSettings.clockLocked && (
        <div
          role="application"
          tabIndex={0}
          aria-label="Move or resize live clock. Drag center to move, drag corners or scroll to resize, press Enter to fix in place."
          onPointerDown={handleClockPointerDown}
          onPointerMove={handleClockPointerMove}
          onPointerUp={finishClockDrag}
          onPointerCancel={finishClockDrag}
          onWheel={handleClockWheelResize}
          onKeyDown={handleClockKeyDown}
          onClick={e => e.stopPropagation()}
          style={{
            left: `${Math.round(clockRect.x)}px`,
            top: `${Math.round(clockRect.y)}px`,
            width: `${Math.round(clockRect.width)}px`,
            height: `${Math.round(clockRect.height)}px`,
          }}
          className={`fixed z-30 rounded-2xl border-2 border-dashed touch-none select-none transition-colors ${
            isDraggingClock || isResizingClock
              ? 'border-amber-300 bg-amber-400/10 cursor-grabbing shadow-[0_0_28px_rgba(251,191,36,0.3)]'
              : 'border-cyan-300/85 bg-transparent cursor-grab shadow-[0_0_24px_rgba(56,189,248,0.18)]'
          }`}
        >
          {/* 4 Interactive Corner Drag-to-Resize Handles */}
          {(
            [
              { pos: '-top-2 -left-2 cursor-nwse-resize', label: 'Resize clock top-left' },
              { pos: '-top-2 -right-2 cursor-nesw-resize', label: 'Resize clock top-right' },
              { pos: '-bottom-2 -left-2 cursor-nesw-resize', label: 'Resize clock bottom-left' },
              { pos: '-bottom-2 -right-2 cursor-nwse-resize', label: 'Resize clock bottom-right' },
            ] as const
          ).map(handle => (
            <div
              key={handle.label}
              data-clock-resize-handle="true"
              role="slider"
              aria-label={handle.label}
              aria-valuemin={35}
              aria-valuemax={220}
              aria-valuenow={Math.round(localSettings.clockScale * 100)}
              onPointerDown={handleClockResizeDown}
              onPointerMove={handleClockResizeMove}
              onPointerUp={finishClockResize}
              onPointerCancel={finishClockResize}
              className={`absolute ${handle.pos} w-4 h-4 rounded-full bg-cyan-300 border-2 border-slate-950 shadow-md hover:scale-125 transition-transform touch-none`}
            />
          ))}

          {/* Floating mini control strip attached to the clock */}
          <div
            className={`absolute left-1/2 -translate-x-1/2 ${
              showClockControlsBelow ? '-bottom-12' : '-top-12'
            } flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl bg-slate-950/90 backdrop-blur-md border border-white/15 shadow-xl text-xs whitespace-nowrap`}
          >
            <span className="hidden sm:inline-flex items-center gap-1 text-[11px] text-cyan-200/90 font-medium pr-1">
              <Move className="w-3.5 h-3.5" />
              Drag / Resize Corners
            </span>

            <button
              type="button"
              title="Smaller Clock"
              onClick={e => {
                e.stopPropagation();
                commitSettings({
                  clockScale: clampUnit(
                    Number((localSettings.clockScale - 0.1).toFixed(2)),
                    0.35,
                    2.2
                  ),
                });
              }}
              className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            >
              <Minus className="w-3.5 h-3.5" />
            </button>

            <span className="font-mono tabular-nums text-[11px] text-white/80 min-w-[38px] text-center">
              {Math.round(localSettings.clockScale * 100)}%
            </span>

            <button
              type="button"
              title="Larger Clock"
              onClick={e => {
                e.stopPropagation();
                commitSettings({
                  clockScale: clampUnit(
                    Number((localSettings.clockScale + 0.1).toFixed(2)),
                    0.35,
                    2.2
                  ),
                });
              }}
              className="p-1 rounded-lg bg-white/10 hover:bg-white/20 text-white transition cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>

            <button
              type="button"
              title="Reset behind anime boy"
              onClick={e => {
                e.stopPropagation();
                handleResetClockBehindBoy();
              }}
              className="px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-white/85 hover:text-white text-[11px] font-medium transition cursor-pointer flex items-center gap-1 shrink-0"
            >
              <RotateCcw className="w-3 h-3" />
              <span>Reset</span>
            </button>

            <button
              type="button"
              title="Fix clock at this position and size"
              onClick={e => {
                e.stopPropagation();
                commitSettings({ clockLocked: true });
              }}
              className="px-2.5 py-1 rounded-lg bg-emerald-400 hover:bg-emerald-300 text-slate-950 text-[11px] font-bold transition cursor-pointer flex items-center gap-1 shrink-0"
            >
              <Lock className="w-3 h-3" />
              <span>Fix Here</span>
            </button>
          </div>
        </div>
      )}

      {/* Dedicated Calm Focus Mode Strip (Reuses existing App.tsx countdown & goals — zero duplicate timers) */}
      {dashboardContext?.isFocusModeActive && (
        <div
          onClick={e => e.stopPropagation()}
          className="fixed top-4 left-1/2 -translate-x-1/2 z-30 max-w-[calc(100vw-2rem)] bg-slate-950/80 backdrop-blur-xl border border-white/15 rounded-2xl px-4 py-2.5 shadow-2xl text-white"
        >
          <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 text-xs">
            <div className="flex items-center gap-2">
              <Focus className="w-4 h-4 text-emerald-300 shrink-0" />
              <span className="font-mono tabular-nums text-base font-bold text-white tracking-tight">
                {formatCountdownMMSS(dashboardContext.pomoSecondsLeft)}
              </span>
              <span className="text-[11px] uppercase tracking-wider text-emerald-300/90 font-semibold">
                {dashboardContext.focusSessionState === 'onBreak'
                  ? 'Break'
                  : dashboardContext.focusSessionState === 'paused'
                  ? 'Paused'
                  : 'Focus'}
              </span>
            </div>

            <span className="hidden sm:inline text-white/25" aria-hidden="true">
              |
            </span>

            <div className="flex items-center gap-1.5 min-w-0 max-w-[260px]">
              <span className="font-semibold text-amber-200 shrink-0">
                {dashboardContext.activeSubject || 'Study'}
              </span>
              {(dashboardContext.activeTask || dashboardContext.activeGoal) && (
                <>
                  <span className="text-white/35">·</span>
                  <span className="text-white/80 truncate">
                    {dashboardContext.activeGoal || dashboardContext.activeTask}
                  </span>
                </>
              )}
            </div>

            <span className="hidden md:inline text-white/25" aria-hidden="true">
              |
            </span>

            <div className="hidden md:flex items-center gap-2 text-[11px] text-white/75 font-mono tabular-nums">
              <span>
                Today {dashboardContext.todayStudiedMinutes}/{dashboardContext.dailyGoalMinutes}m (
                {Math.min(100, Math.round(dashboardContext.dailyGoalProgressPct))}%)
              </span>
              <div className="w-16 h-1.5 rounded-full bg-white/15 overflow-hidden">
                <div
                  className="h-full bg-emerald-400 transition-all duration-500"
                  style={{
                    width: `${Math.min(100, Math.max(0, dashboardContext.dailyGoalProgressPct))}%`,
                  }}
                />
              </div>
            </div>

            {dashboardContext.onToggleFocusMode && (
              <button
                type="button"
                onClick={dashboardContext.onToggleFocusMode}
                className="px-2.5 py-1 rounded-lg bg-white/10 hover:bg-white/20 border border-white/15 text-[11px] font-semibold text-white transition cursor-pointer whitespace-nowrap shrink-0"
              >
                End Focus
              </button>
            )}
          </div>

          {showBreakReminderHint && (
            <div className="mt-1.5 pt-1.5 border-t border-white/10 text-center text-[11px] text-amber-200/90">
              {dashboardContext.focusSessionState === 'onBreak'
                ? 'Break time — relax your eyes (20-20-20) and hydrate before the next block.'
                : 'Break coming up soon — wrap up your current note cleanly.'}
            </div>
          )}
        </div>
      )}

      {/* Study Room Bar (Hidden by default; press Ctrl+N to open/hide) */}
      {bottomBarOpen && (
        <div
          onClick={e => e.stopPropagation()}
          className="fixed bottom-4 left-4 z-20 max-w-[calc(100vw-2rem)] select-none bg-slate-950/75 backdrop-blur-md border border-white/15 text-white/90 px-3 py-1.5 rounded-xl text-xs flex items-center gap-2 shadow-xl animate-in fade-in slide-in-from-bottom-2 duration-150"
        >
          <span className="font-bold tracking-wide study-brand-shimmer whitespace-nowrap">
            BK NITHILESHVAR
          </span>

          <span className="text-white/30" aria-hidden="true">
            ·
          </span>

          <span className="text-amber-200 font-semibold whitespace-nowrap">
            {hudSky.phaseLabel}
          </span>

          <span className="text-white/30" aria-hidden="true">
            ·
          </span>

          <span className="font-mono tabular-nums text-white font-semibold whitespace-nowrap">
            {istBadgeTime} IST
          </span>

          {localSettings.weatherEnabled && weather.isLive && (
            <>
              <span className="hidden sm:inline text-white/30" aria-hidden="true">
                ·
              </span>
              <span className="hidden sm:inline text-[11px] text-sky-200/90 whitespace-nowrap font-mono tabular-nums">
                {weather.temperatureC !== null ? `${weather.temperatureC}°C ` : ''}
                {weather.label}
              </span>
            </>
          )}

          <div className="h-3.5 w-px bg-white/15 mx-0.5 shrink-0" aria-hidden="true" />

          {/* Move / Resize Clock (Shortcut: E) */}
          <button
            type="button"
            onClick={handleToggleClockMove}
            title={
              localSettings.clockLocked
                ? 'Move or Resize Live Clock (Shortcut: E)'
                : 'Fix Live Clock Position & Size (Shortcut: E)'
            }
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 ${
              !localSettings.clockLocked
                ? 'bg-emerald-400 text-slate-950'
                : 'bg-white/8 hover:bg-white/16 text-white/85 hover:text-white'
            }`}
          >
            {localSettings.clockLocked ? (
              <>
                <Move className="w-3 h-3" />
                <span className="hidden md:inline">Move / Resize</span>
              </>
            ) : (
              <>
                <Lock className="w-3 h-3" />
                <span>Fix Clock</span>
              </>
            )}
          </button>

          {/* Quick Ambient Sound Toggle */}
          <button
            type="button"
            onClick={handleQuickSoundToggle}
            title={
              isSoundAudible
                ? `Mute ambient ${localSettings.ambientSound}`
                : 'Play ambient study sound'
            }
            className={`p-1.5 rounded-lg transition cursor-pointer shrink-0 ${
              isSoundAudible
                ? 'bg-cyan-400/20 text-cyan-200 border border-cyan-400/40'
                : 'bg-white/8 hover:bg-white/16 text-white/75 hover:text-white'
            }`}
            aria-label="Toggle Ambient Sound"
          >
            {isSoundAudible ? (
              <Volume2 className="w-3.5 h-3.5" />
            ) : (
              <VolumeX className="w-3.5 h-3.5" />
            )}
          </button>

          {/* Focus Mode Toggle */}
          {dashboardContext?.onToggleFocusMode && (
            <button
              type="button"
              onClick={dashboardContext.onToggleFocusMode}
              title={
                dashboardContext.isFocusModeActive
                  ? 'Exit Focus Mode'
                  : 'Enter Calm Focus Mode'
              }
              className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 ${
                dashboardContext.isFocusModeActive
                  ? 'bg-emerald-400/25 text-emerald-200 border border-emerald-400/45'
                  : 'bg-white/8 hover:bg-white/16 text-white/85 hover:text-white'
              }`}
            >
              <Focus className="w-3 h-3" />
              <span className="hidden lg:inline">Focus</span>
            </button>
          )}

          {/* Personalization Popover Toggle */}
          <button
            type="button"
            onClick={() => setPopoverOpen(prev => !prev)}
            title="Study Room Controls"
            aria-expanded={popoverOpen}
            className={`px-2 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0 ${
              popoverOpen
                ? 'bg-amber-400 text-slate-950'
                : 'bg-white/8 hover:bg-white/16 text-white/85 hover:text-white'
            }`}
          >
            <SlidersHorizontal className="w-3 h-3" />
            <span className="hidden sm:inline">Room</span>
          </button>

          {/* Hide Bottom Bar (Ctrl+N) */}
          <button
            type="button"
            onClick={() => {
              setPopoverOpen(false);
              setBottomBarOpen(false);
            }}
            title="Hide Study Room Bar (Ctrl+N)"
            aria-label="Hide Study Room Bar"
            className="p-1 rounded-lg bg-white/5 hover:bg-white/15 text-white/65 hover:text-white transition cursor-pointer shrink-0"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Streamlined Compact Personalization Popover */}
      {popoverOpen && (
        <div
          onClick={e => e.stopPropagation()}
          className="fixed bottom-16 left-4 z-30 w-[356px] sm:w-[392px] max-w-[calc(100vw-2rem)] max-h-[calc(100vh-7rem)] overflow-y-auto rounded-2xl bg-slate-950/92 backdrop-blur-2xl border border-white/15 shadow-2xl text-white p-4 space-y-4"
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-white/10">
            <div>
              <h3 className="text-xs font-bold tracking-wide text-white">
                Study Room Environment
              </h3>
              <p className="text-[11px] text-white/55 font-mono tabular-nums mt-0.5">
                {locationLabel} · {ephemeris.seasonLabel} · ☀{' '}
                {formatISTHour12(ephemeris.sunriseHour)} / {formatISTHour12(ephemeris.sunsetHour)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setPopoverOpen(false)}
              aria-label="Close Study Room Controls"
              className="p-1.5 rounded-lg bg-white/5 hover:bg-white/15 text-white/70 hover:text-white transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 1. Theme Mode (Auto Solar + Manual Overrides) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
                Lighting Theme
              </span>
              {localSettings.themeOverride !== 'auto' && (
                <button
                  type="button"
                  onClick={() => handleSelectThemeOverride('auto')}
                  className="text-[11px] text-amber-300 hover:text-amber-200 font-medium cursor-pointer flex items-center gap-1"
                >
                  <RotateCcw className="w-3 h-3" />
                  Reset to Auto
                </button>
              )}
            </div>
            <div className="grid grid-cols-5 gap-1.5">
              {(
                [
                  { id: 'auto', label: 'Auto', Icon: Sun },
                  { id: 'morning', label: 'Morning', Icon: Sunrise },
                  { id: 'day', label: 'Day', Icon: Sun },
                  { id: 'evening', label: 'Evening', Icon: Sunset },
                  { id: 'night', label: 'Night', Icon: Moon },
                ] as const
              ).map(({ id, label, Icon }) => {
                const active = localSettings.themeOverride === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleSelectThemeOverride(id)}
                    className={`py-1.5 px-1 rounded-lg border text-[11px] font-medium transition cursor-pointer flex flex-col items-center gap-1 ${
                      active
                        ? 'bg-amber-400/20 border-amber-400/70 text-amber-200'
                        : 'bg-white/[0.03] border-white/10 text-white/65 hover:text-white hover:border-white/25'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Live Clock Controls */}
          <div className="space-y-2.5 pt-2.5 border-t border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
                Live IST Clock
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={handleToggleClockMove}
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold transition cursor-pointer ${
                    !localSettings.clockLocked
                      ? 'bg-emerald-400 text-slate-950'
                      : 'bg-white/10 hover:bg-white/20 text-white/85'
                  }`}
                >
                  {localSettings.clockLocked ? 'Move Clock' : 'Fix Position'}
                </button>
                {localSettings.clockUseCustomPos && (
                  <button
                    type="button"
                    onClick={handleResetClockBehindBoy}
                    className="px-2 py-0.5 rounded-md bg-white/5 hover:bg-white/15 text-[11px] text-white/75 hover:text-white transition cursor-pointer"
                  >
                    Behind Boy
                  </button>
                )}
              </div>
            </div>

            {/* Clock Styles */}
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'glass-modern', label: 'Glass' },
                  { id: 'minimal-editorial', label: 'Editorial' },
                  { id: 'neon-glow', label: 'Neon' },
                  { id: 'classic-mono', label: 'Mono' },
                ] as { id: AnimeRoomClockStyle; label: string }[]
              ).map(styleOpt => (
                <button
                  key={styleOpt.id}
                  type="button"
                  onClick={() => commitSettings({ clockStyle: styleOpt.id })}
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                    localSettings.clockStyle === styleOpt.id
                      ? 'bg-cyan-400/20 border-cyan-400/70 text-cyan-200'
                      : 'bg-white/[0.03] border-white/10 text-white/65 hover:text-white'
                  }`}
                >
                  {styleOpt.label}
                </button>
              ))}
            </div>

            {/* Clock Size & Transparency */}
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/70">Size</span>
                  <span className="font-mono tabular-nums text-cyan-300">
                    {Math.round(localSettings.clockScale * 100)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={35}
                  max={220}
                  step={2}
                  value={Math.round(localSettings.clockScale * 100)}
                  onChange={e =>
                    commitSettings({ clockScale: Number(e.target.value) / 100 })
                  }
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/70">Opacity</span>
                  <span className="font-mono tabular-nums text-cyan-300">
                    {localSettings.clockOpacity}%
                  </span>
                </div>
                <input
                  type="range"
                  min={15}
                  max={100}
                  step={2}
                  value={localSettings.clockOpacity}
                  onChange={e =>
                    commitSettings({ clockOpacity: Number(e.target.value) })
                  }
                  className="w-full accent-cyan-400 cursor-pointer"
                />
              </label>
            </div>
          </div>

          {/* 3. Real-Time Weather & Atmospheric Effects */}
          <div className="space-y-2 pt-2.5 border-t border-white/10">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
                Weather Effects
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() =>
                    commitSettings({ lightningEnabled: !localSettings.lightningEnabled })
                  }
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold transition cursor-pointer flex items-center gap-1 ${
                    localSettings.lightningEnabled
                      ? 'bg-sky-400/15 border-sky-400/45 text-sky-200'
                      : 'bg-white/[0.03] border-white/10 text-white/50'
                  }`}
                >
                  <CloudLightning className="w-3 h-3" />
                  Lightning
                </button>
                <button
                  type="button"
                  onClick={() =>
                    commitSettings({ weatherEnabled: !localSettings.weatherEnabled })
                  }
                  className={`px-2 py-0.5 rounded-md border text-[10px] font-semibold transition cursor-pointer ${
                    localSettings.weatherEnabled
                      ? 'bg-emerald-400/20 border-emerald-400/50 text-emerald-200'
                      : 'bg-white/[0.03] border-white/10 text-white/50'
                  }`}
                >
                  {localSettings.weatherEnabled ? 'ON' : 'OFF'}
                </button>
              </div>
            </div>

            {localSettings.weatherEnabled && (
              <div className="grid grid-cols-6 gap-1">
                {(
                  [
                    { id: 'auto', label: 'Live', Icon: Cloud },
                    { id: 'clear', label: 'Clear', Icon: Sun },
                    { id: 'cloudy', label: 'Cloud', Icon: Cloud },
                    { id: 'rainy', label: 'Rain', Icon: CloudRain },
                    { id: 'foggy', label: 'Fog', Icon: CloudFog },
                    { id: 'storm', label: 'Storm', Icon: CloudLightning },
                  ] as {
                    id: AnimeRoomWeatherOverride;
                    label: string;
                    Icon: React.ComponentType<{ className?: string }>;
                  }[]
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => commitSettings({ weatherEffectOverride: id })}
                    className={`py-1.5 px-1 rounded-lg border text-[10px] font-medium transition cursor-pointer flex flex-col items-center gap-0.5 ${
                      localSettings.weatherEffectOverride === id
                        ? 'bg-sky-400/20 border-sky-400/70 text-sky-200'
                        : 'bg-white/[0.03] border-white/10 text-white/60 hover:text-white'
                    }`}
                  >
                    <Icon className="w-3 h-3" />
                    <span>{label}</span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* 4. Ambient Soundscapes (Starts ONLY on user click) */}
          <div className="space-y-2 pt-2.5 border-t border-white/10">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-white/60">
                Ambient Sound
              </span>
              {localSettings.ambientSound !== 'off' && (
                <button
                  type="button"
                  onClick={() =>
                    commitSettings(
                      { ambientMuted: !localSettings.ambientMuted },
                      { fromUserAudioGesture: true }
                    )
                  }
                  className="text-[11px] text-white/75 hover:text-white flex items-center gap-1 cursor-pointer"
                >
                  {localSettings.ambientMuted ? (
                    <>
                      <VolumeX className="w-3.5 h-3.5 text-rose-300" /> Unmute
                    </>
                  ) : (
                    <>
                      <Volume2 className="w-3.5 h-3.5 text-cyan-300" /> Mute
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { id: 'off', label: 'Off' },
                  { id: 'rain', label: 'Rain' },
                  { id: 'wind', label: 'Wind' },
                  { id: 'nature', label: 'Nature' },
                ] as { id: AnimeRoomAmbientSound; label: string }[]
              ).map(snd => (
                <button
                  key={snd.id}
                  type="button"
                  onClick={() =>
                    commitSettings(
                      {
                        ambientSound: snd.id,
                        ambientMuted: snd.id === 'off' ? localSettings.ambientMuted : false,
                      },
                      { fromUserAudioGesture: true }
                    )
                  }
                  className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                    localSettings.ambientSound === snd.id
                      ? 'bg-emerald-400/20 border-emerald-400/70 text-emerald-200'
                      : 'bg-white/[0.03] border-white/10 text-white/65 hover:text-white'
                  }`}
                >
                  {snd.label}
                </button>
              ))}
            </div>

            {localSettings.ambientSound !== 'off' && (
              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/70">Volume</span>
                  <span className="font-mono tabular-nums text-emerald-300">
                    {localSettings.ambientMuted ? 'Muted' : `${localSettings.ambientVolume}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={2}
                  value={localSettings.ambientVolume}
                  onChange={e =>
                    commitSettings(
                      { ambientVolume: Number(e.target.value), ambientMuted: false },
                      { fromUserAudioGesture: true }
                    )
                  }
                  className="w-full accent-emerald-400 cursor-pointer"
                />
              </label>
            )}
          </div>

          {/* 5. Atmosphere Sliders & Study Focus */}
          <div className="space-y-2.5 pt-2.5 border-t border-white/10">
            <div className="grid grid-cols-2 gap-3">
              <label className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/70">Animation</span>
                  <span className="font-mono tabular-nums text-amber-300">
                    {localSettings.animationSpeed.toFixed(1)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={20}
                  max={250}
                  step={10}
                  value={Math.round(localSettings.animationSpeed * 100)}
                  onChange={e =>
                    commitSettings({ animationSpeed: Number(e.target.value) / 100 })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </label>

              <label className="space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-white/70">Brightness</span>
                  <span className="font-mono tabular-nums text-amber-300">
                    {localSettings.brightness}%
                  </span>
                </div>
                <input
                  type="range"
                  min={45}
                  max={125}
                  step={1}
                  value={localSettings.brightness}
                  onChange={e =>
                    commitSettings({ brightness: Number(e.target.value) })
                  }
                  className="w-full accent-amber-400 cursor-pointer"
                />
              </label>
            </div>

            <div className="grid grid-cols-2 gap-2">
              {dashboardContext?.onToggleFocusMode && (
                <button
                  type="button"
                  onClick={dashboardContext.onToggleFocusMode}
                  className={`py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer flex items-center justify-between ${
                    dashboardContext.isFocusModeActive
                      ? 'bg-emerald-400/20 border-emerald-400/60 text-emerald-200'
                      : 'bg-white/[0.03] border-white/10 text-white/75 hover:text-white'
                  }`}
                >
                  <span>Focus Mode</span>
                  <span className="font-mono text-[10px]">
                    {dashboardContext.isFocusModeActive ? 'ON' : 'OFF'}
                  </span>
                </button>
              )}

              <button
                type="button"
                onClick={() =>
                  commitSettings({
                    breakReminderEnabled: !localSettings.breakReminderEnabled,
                  })
                }
                className={`py-1.5 px-2.5 rounded-lg border text-[11px] font-semibold transition cursor-pointer flex items-center justify-between ${
                  localSettings.breakReminderEnabled
                    ? 'bg-amber-400/15 border-amber-400/50 text-amber-200'
                    : 'bg-white/[0.03] border-white/10 text-white/60 hover:text-white'
                }`}
              >
                <span>Break Hints</span>
                <span className="font-mono text-[10px]">
                  {localSettings.breakReminderEnabled ? 'ON' : 'OFF'}
                </span>
              </button>
            </div>
          </div>

          {/* 6. Compact Live Study Summary (Connected to existing dashboard state) */}
          {dashboardContext && (
            <div className="pt-2.5 border-t border-white/10 text-[11px] text-white/70 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="truncate text-white/90 font-medium">
                  {dashboardContext.todaySlotActivity
                    ? `Now: ${dashboardContext.todaySlotActivity}`
                    : `Subject: ${dashboardContext.activeSubject}`}
                </span>
                <span className="font-mono tabular-nums text-emerald-300 shrink-0">
                  Goal {Math.min(100, Math.round(dashboardContext.dailyGoalProgressPct))}%
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[10px] font-mono tabular-nums text-white/55">
                <span>
                  Tasks {dashboardContext.completedTasksCount}/{dashboardContext.totalTasksCount}
                </span>
                <span>·</span>
                <span>Streak {dashboardContext.studyStreak}d</span>
                {dashboardContext.nextExamSubject &&
                  typeof dashboardContext.daysToNextExam === 'number' && (
                    <>
                      <span>·</span>
                      <span className="text-amber-200/85">
                        {dashboardContext.nextExamSubject} in {dashboardContext.daysToNextExam}d
                      </span>
                    </>
                  )}
              </div>
            </div>
          )}
        </div>
      )}
    </>
  );
}

/**
 * Animated canvas preview for the Visual Customization Studio gallery, featured banner,
 * settings panel, and full preview modal. Throttled to ~30fps and auto-paused when hidden.
 */
export function AnimeStudyRoomPreviewCanvas({
  settings: rawSettings,
  className = '',
  forceAccelerated = false,
  showTelemetry = false,
}: AnimeStudyRoomPreviewCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { coords } = useSolarJourneyCoordinates();

  const settings = sanitizeAnimeStudyRoomSettings(
    rawSettings || DEFAULT_ANIME_STUDY_ROOM_SETTINGS
  );
  const settingsRef = useRef<AnimeStudyRoomSettings>(settings);
  const coordsRef = useRef<SolarJourneyCoordinates>(coords);
  const forceAccelRef = useRef<boolean>(forceAccelerated);

  settingsRef.current = settings;
  coordsRef.current = coords;
  forceAccelRef.current = forceAccelerated;

  const [telemetry, setTelemetry] = useState<AnimeStudyRoomSkyState>(() => {
    const now = new Date();
    const ist = getISTClockSnapshot(now);
    const h =
      settings.timeMode === 'manual'
        ? settings.manualMinutes / 60
        : ist.continuousHours;
    return computeAnimeStudyRoomSkyState(
      now,
      h,
      coords,
      settings.skyIntensity,
      {
        date: now,
        latitude: coords.latitude,
        longitude: coords.longitude,
        themeOverride: settings.themeOverride,
        weatherEnabled: settings.weatherEnabled,
        weatherOverride: settings.weatherEffectOverride,
        lightningEnabled: settings.lightningEnabled,
      }
    );
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const assets = createAnimeStudyRoomAssets();
    const avatarController = new AutonomousStudyAvatarController();
    let roomLayer: HTMLCanvasElement | null = cachedRoomCanvas;
    let segmentedLayer: SegmentedStudyRoomAssets | null = cachedSegmentedRoom;
    let unmounted = false;

    if (!roomLayer || !segmentedLayer) {
      loadTransparentAnimeRoomLayer().then(loaded => {
        if (!unmounted && loaded) {
          roomLayer = loaded.room;
          segmentedLayer = loaded.segmented;
        }
      });
    }

    let animId: number | null = null;
    let width = Math.max(160, container.clientWidth);
    let height = Math.max(90, container.clientHeight);
    let lastTs = performance.now();
    let elapsedSec = 0;
    let lastTelemetryTs = 0;
    let frameAcc = 0;

    const istInit = getISTClockSnapshot();
    let accelHour = forceAccelRef.current ? 17.5 : istInit.continuousHours;

    const resize = () => {
      const rect = container.getBoundingClientRect();
      width = Math.max(120, Math.floor(rect.width));
      height = Math.max(68, Math.floor(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    resize();
    let ro: ResizeObserver | null = null;
    if (typeof ResizeObserver !== 'undefined') {
      ro = new ResizeObserver(resize);
      ro.observe(container);
    }

    const tick = (ts: number) => {
      const rawDt = Math.min(0.1, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;
      frameAcc += rawDt;

      if (frameAcc < 1 / 30) {
        animId = requestAnimationFrame(tick);
        return;
      }

      const dt = Math.min(0.1, frameAcc);
      frameAcc = 0;
      elapsedSec += dt;

      try {
        const s = settingsRef.current;
        const now = new Date();
        let effHour: number;

        if (forceAccelRef.current || (s.timeMode === 'accelerated' && s.themeOverride === 'auto')) {
          const rate = forceAccelRef.current
            ? 24 / 30
            : (24 / 48) * Math.max(0.25, s.animationSpeed);
          accelHour = (accelHour + rate * dt) % 24;
          effHour = accelHour;
        } else if (s.timeMode === 'manual' && s.themeOverride === 'auto') {
          effHour = s.manualMinutes / 60;
          accelHour = effHour;
        } else {
          effHour = getISTClockSnapshot(now).continuousHours;
          accelHour = effHour;
        }

        const skyState = computeAnimeStudyRoomSkyState(
          now,
          effHour,
          coordsRef.current,
          s.skyIntensity,
          {
            date: now,
            latitude: coordsRef.current.latitude,
            longitude: coordsRef.current.longitude,
            themeOverride: forceAccelRef.current ? 'auto' : s.themeOverride,
            weatherEnabled: s.weatherEnabled,
            weatherOverride: s.weatherEffectOverride,
            lightningEnabled: s.lightningEnabled,
          }
        );

        renderAnimeStudyRoomFrame(
          ctx,
          width,
          height,
          skyState,
          s,
          assets,
          roomLayer,
          elapsedSec,
          dt,
          true,
          segmentedLayer,
          avatarController
        );

        if (showTelemetry && ts - lastTelemetryTs > 250) {
          lastTelemetryTs = ts;
          setTelemetry(skyState);
        }
      } catch {}

      animId = requestAnimationFrame(tick);
    };

    const handleVisibility = () => {
      if (document.hidden) {
        if (animId !== null) {
          cancelAnimationFrame(animId);
          animId = null;
        }
      } else if (animId === null) {
        lastTs = performance.now();
        animId = requestAnimationFrame(tick);
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    animId = requestAnimationFrame(tick);

    return () => {
      unmounted = true;
      if (animId !== null) cancelAnimationFrame(animId);
      if (ro) ro.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [showTelemetry]);

  return (
    <div
      ref={containerRef}
      className={`relative w-full h-full overflow-hidden bg-slate-950 ${className}`}
    >
      <canvas ref={canvasRef} className="w-full h-full block" />
      {showTelemetry && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/40 to-transparent px-4 py-3 flex flex-wrap items-end justify-between gap-2 text-xs">
          <div>
            <div className="font-semibold text-white">{telemetry.phaseLabel}</div>
            <div className="text-[11px] text-white/70 font-mono tabular-nums">
              {telemetry.atmosphere.ephemeris.seasonLabel} · Sunrise{' '}
              {formatISTHour12(telemetry.atmosphere.ephemeris.sunriseHour)} · Sunset{' '}
              {formatISTHour12(telemetry.atmosphere.ephemeris.sunsetHour)}
            </div>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-base font-bold text-white leading-none">
              {formatISTHour12(telemetry.astro.effectiveHours)}
            </div>
            <div className="text-[10px] text-white/70 mt-0.5">
              IST (Asia/Kolkata)
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  ANIME_ROOM_MAIN_IMAGE,
  AnimeStudyRoomSettings,
  DEFAULT_ANIME_STUDY_ROOM_SETTINGS,
  sanitizeAnimeStudyRoomSettings,
} from '../utils/animeStudyRoomTypes';
import {
  AnimeStudyRoomSkyState,
  buildTransparentWindowRoomCanvas,
  computeAnimeStudyRoomSkyState,
  createAnimeStudyRoomAssets,
  formatSolarHour,
  renderAnimeStudyRoomFrame,
} from '../utils/animeStudyRoomEngine';
import { SegmentedStudyRoomAssets } from '../utils/studyRoomSegmentation';
import { AutonomousStudyAvatarController } from '../utils/studyRoomAvatarAI';
import { SolarJourneyCoordinates } from '../utils/solarJourneyTypes';
import { useSolarJourneyCoordinates } from './SolarJourneyWallpaper';

interface AnimeStudyRoomWallpaperProps {
  settings?: Partial<AnimeStudyRoomSettings>;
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

/**
 * Full-screen 24-Hour Personalized Japanese Anime Study Room Living Wallpaper.
 * Renders real-time NOAA solar/lunar sky movement outside the panoramic window,
 * seamless 7-phase atmospheric transitions, skin-tone-faithful interior lighting,
 * adaptive warm shelf LEDs, drifting clouds, mountain silhouettes, twilight city lights,
 * volumetric sunbeams, rising coffee steam, and subtle pen highlight motion.
 */
export default function AnimeStudyRoomWallpaper({
  settings: rawSettings,
  reducedMotion = false,
  dimmer,
}: AnimeStudyRoomWallpaperProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { coords } = useSolarJourneyCoordinates();

  const normalizedSettings = sanitizeAnimeStudyRoomSettings(
    rawSettings || DEFAULT_ANIME_STUDY_ROOM_SETTINGS
  );
  const settingsRef = useRef<AnimeStudyRoomSettings>(normalizedSettings);
  const coordsRef = useRef<SolarJourneyCoordinates>(coords);
  const reducedMotionRef = useRef<boolean>(reducedMotion);

  settingsRef.current = normalizedSettings;
  coordsRef.current = coords;
  reducedMotionRef.current = reducedMotion;

  const [hudSky, setHudSky] = useState<AnimeStudyRoomSkyState>(() => {
    const now = new Date();
    const initH =
      normalizedSettings.timeMode === 'manual'
        ? normalizedSettings.manualMinutes / 60
        : now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
    return computeAnimeStudyRoomSkyState(now, initH, coords);
  });

  const [activityLabel, setActivityLabel] = useState<string>('Focused & Smiling');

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

    // Immediately match current local time on mount (never reset to sunrise)
    const nowInit = new Date();
    let smoothedHours =
      settingsRef.current.timeMode === 'manual'
        ? settingsRef.current.manualMinutes / 60
        : nowInit.getHours() +
          nowInit.getMinutes() / 60 +
          nowInit.getSeconds() / 3600;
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
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    const drawLoop = (ts: number) => {
      const rawDt = Math.min(0.1, Math.max(0.001, (ts - lastTs) / 1000));
      lastTs = ts;

      const s = settingsRef.current;
      const targetInterval =
        reducedMotionRef.current || s.animationSpeed <= 0.25 ? 1 / 24 : 0;

      frameAccumulator += rawDt;
      if (targetInterval > 0 && frameAccumulator < targetInterval) {
        animId = requestAnimationFrame(drawLoop);
        return;
      }

      const dt = Math.min(0.1, frameAccumulator);
      frameAccumulator = 0;
      elapsedSec += dt;

      const now = new Date();
      let targetHours: number;

      if (s.timeMode === 'accelerated') {
        // Completes full 24h cycle in ~72 seconds at 1.0x speed
        const hoursPerSec = (24 / 72) * Math.max(0.25, s.animationSpeed);
        acceleratedHours = (acceleratedHours + hoursPerSec * dt) % 24;
        targetHours = acceleratedHours;
        smoothedHours = targetHours;
      } else if (s.timeMode === 'manual') {
        targetHours = s.manualMinutes / 60;
        acceleratedHours = targetHours;
        let diff = targetHours - smoothedHours;
        if (diff > 12) diff -= 24;
        if (diff < -12) diff += 24;
        smoothedHours = ((smoothedHours + diff * Math.min(1, dt * 8)) % 24 + 24) % 24;
      } else {
        targetHours =
          now.getHours() +
          now.getMinutes() / 60 +
          now.getSeconds() / 3600 +
          now.getMilliseconds() / 3600000;
        acceleratedHours = targetHours;
        let diff = targetHours - smoothedHours;
        if (diff > 12) diff -= 24;
        if (diff < -12) diff += 24;
        smoothedHours = ((smoothedHours + diff * Math.min(1, dt * 6)) % 24 + 24) % 24;
      }

      const skyState = computeAnimeStudyRoomSkyState(
        now,
        smoothedHours,
        coordsRef.current
      );

      renderAnimeStudyRoomFrame(
        ctx,
        width,
        height,
        skyState,
        reducedMotionRef.current
          ? {
              ...s,
              animationSpeed: 0.05,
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
        avatarController
      );

      if (ts - lastHudUpdate > 500) {
        lastHudUpdate = ts;
        setHudSky(skyState);
        setActivityLabel(avatarController.getCurrentActivity().label);
      }

      animId = requestAnimationFrame(drawLoop);
    };

    const handleVisibility = () => {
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

  const modeTag =
    normalizedSettings.timeMode === 'accelerated'
      ? '24h Cycle'
      : normalizedSettings.timeMode === 'manual'
      ? 'Manual Time'
      : 'Live Solar';

  return (
    <>
      <canvas
        id="anime-study-room-24h-canvas"
        ref={canvasRef}
        style={{
          position: 'fixed',
          inset: 0,
          width: '100vw',
          height: '100vh',
          zIndex: -1,
          pointerEvents: 'none',
        }}
      />

      {/* Optional focus-mode dimmer veil */}
      {typeof dimmer === 'number' && dimmer > 0 && (
        <div
          className="fixed inset-0 pointer-events-none z-0 transition-colors duration-300"
          style={{
            backgroundColor: `rgba(0, 0, 0, ${Math.min(0.82, dimmer / 100)})`,
          }}
        />
      )}

      {/* Quiet bottom-left real-time astronomical indicator */}
      <div className="fixed bottom-4 left-4 z-20 pointer-events-none select-none bg-black/50 backdrop-blur-md border border-white/12 text-white/90 px-3.5 py-1.5 rounded-xl text-xs flex items-center gap-2 shadow-lg">
        <span className="font-semibold tracking-tight text-amber-200">
          Anime Study Room
        </span>
        <span className="text-white/35" aria-hidden="true">
          ·
        </span>
        <span className="text-white/85">{hudSky.phaseLabel}</span>
        <span className="text-white/35" aria-hidden="true">
          ·
        </span>
        <span className="font-mono tabular-nums text-white/90">
          {formatSolarHour(hudSky.astro.effectiveHours)}
        </span>
        <span className="hidden sm:inline text-white/35" aria-hidden="true">
          ·
        </span>
        <span className="hidden sm:inline text-[11px] text-white/60 font-mono tabular-nums">
          {modeTag}
        </span>
        {normalizedSettings.autonomousAvatar && normalizedSettings.showActivityLabel && (
          <>
            <span className="hidden md:inline text-white/35" aria-hidden="true">
              ·
            </span>
            <span className="hidden md:inline text-[11px] text-emerald-300/90">
              {activityLabel}
            </span>
          </>
        )}
      </div>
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
    const h =
      settings.timeMode === 'manual'
        ? settings.manualMinutes / 60
        : now.getHours() + now.getMinutes() / 60;
    return computeAnimeStudyRoomSkyState(now, h, coords);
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

    const nowInit = new Date();
    let accelHour = forceAccelRef.current
      ? 17.6
      : nowInit.getHours() + nowInit.getMinutes() / 60;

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

      const s = settingsRef.current;
      const now = new Date();
      let effHour: number;

      if (forceAccelRef.current || s.timeMode === 'accelerated') {
        const rate = forceAccelRef.current
          ? 24 / 30
          : (24 / 48) * Math.max(0.25, s.animationSpeed);
        accelHour = (accelHour + rate * dt) % 24;
        effHour = accelHour;
      } else if (s.timeMode === 'manual') {
        effHour = s.manualMinutes / 60;
        accelHour = effHour;
      } else {
        effHour =
          now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
        accelHour = effHour;
      }

      const skyState = computeAnimeStudyRoomSkyState(
        now,
        effHour,
        coordsRef.current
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
              Sunrise {formatSolarHour(telemetry.astro.sunriseHour)} · Noon{' '}
              {formatSolarHour(telemetry.astro.solarNoonHour)} · Sunset{' '}
              {formatSolarHour(telemetry.astro.sunsetHour)}
            </div>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-base font-bold text-white leading-none">
              {formatSolarHour(telemetry.astro.effectiveHours)}
            </div>
            <div className="text-[10px] text-white/70 mt-0.5">
              Solar Alt {telemetry.astro.solarAltitudeDeg.toFixed(1)}°
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

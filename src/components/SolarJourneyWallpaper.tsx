/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState } from 'react';
import {
  DEFAULT_SOLAR_JOURNEY_SETTINGS,
  SolarJourneyAstronomicalState,
  SolarJourneyCoordinates,
  SolarJourneySettings,
  sanitizeSolarJourneySettings,
} from '../utils/solarJourneyTypes';
import {
  computeSolarJourneyAstronomy,
  createSolarJourneyAssets,
  formatSolarHour,
  getFallbackCoordinates,
  persistCoordinates,
  renderSolarJourneyFrame,
} from '../utils/solarJourneyEngine';

interface SolarJourneyWallpaperProps {
  settings?: Partial<SolarJourneySettings>;
  reducedMotion?: boolean;
  dimmer?: number;
}

interface SolarJourneyPreviewCanvasProps {
  settings?: Partial<SolarJourneySettings>;
  className?: string;
  forceAccelerated?: boolean;
  showTelemetry?: boolean;
}

/**
 * Shared Geolocation hook with safe non-blocking timezone fallback and localStorage cache.
 */
export function useSolarJourneyCoordinates(): {
  coords: SolarJourneyCoordinates;
  refreshLocation: () => void;
  locating: boolean;
} {
  const [coords, setCoords] = useState<SolarJourneyCoordinates>(() => getFallbackCoordinates());
  const [locating, setLocating] = useState(false);

  const requestLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) return;
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      pos => {
        const next: SolarJourneyCoordinates = {
          latitude: Number(pos.coords.latitude.toFixed(4)),
          longitude: Number(pos.coords.longitude.toFixed(4)),
          source: 'geolocation',
          updatedAt: Date.now(),
        };
        persistCoordinates(next);
        setCoords(next);
        setLocating(false);
      },
      () => {
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 6000, maximumAge: 1000 * 60 * 60 }
    );
  };

  useEffect(() => {
    // Request geolocation once if we only have fallback or cache is older than 6 hours
    const isStale =
      coords.source !== 'geolocation' ||
      !coords.updatedAt ||
      Date.now() - coords.updatedAt > 1000 * 60 * 60 * 6;
    if (isStale) {
      requestLocation();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { coords, refreshLocation: requestLocation, locating };
}

/**
 * Independent full-screen Solar Journey 24H Live Animation wallpaper component.
 */
export default function SolarJourneyWallpaper({
  settings: rawSettings,
  reducedMotion = false,
  dimmer,
}: SolarJourneyWallpaperProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { coords } = useSolarJourneyCoordinates();

  const normalizedSettings = sanitizeSolarJourneySettings(rawSettings || DEFAULT_SOLAR_JOURNEY_SETTINGS);
  const settingsRef = useRef<SolarJourneySettings>(normalizedSettings);
  const coordsRef = useRef<SolarJourneyCoordinates>(coords);
  const reducedMotionRef = useRef<boolean>(reducedMotion);

  settingsRef.current = normalizedSettings;
  coordsRef.current = coords;
  reducedMotionRef.current = reducedMotion;

  const [hudAstro, setHudAstro] = useState<SolarJourneyAstronomicalState>(() => {
    const now = new Date();
    const initH =
      normalizedSettings.timeMode === 'manual'
        ? normalizedSettings.manualMinutes / 60
        : now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
    return computeSolarJourneyAstronomy(now, initH, coords);
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const assets = createSolarJourneyAssets(220);
    let animId: number | null = null;
    let width = window.innerWidth;
    let height = window.innerHeight;
    let lastTs = performance.now();
    let elapsedSec = 0;
    let lastHudUpdate = 0;

    // Smoothly interpolated effective hour so manual scrub / mode switches glide cleanly
    const nowInit = new Date();
    let smoothedHours =
      settingsRef.current.timeMode === 'manual'
        ? settingsRef.current.manualMinutes / 60
        : nowInit.getHours() + nowInit.getMinutes() / 60 + nowInit.getSeconds() / 3600;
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

    // Battery-friendly adaptive frame pacing (30fps when reduced motion or slow deep focus, 60fps otherwise)
    let frameAccumulator = 0;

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
        // Shortest wrap-around lerp for butter-smooth manual preview scrubbing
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

      const astro = computeSolarJourneyAstronomy(now, smoothedHours, coordsRef.current);

      renderSolarJourneyFrame(
        ctx,
        width,
        height,
        astro,
        reducedMotionRef.current ? { ...s, animationSpeed: 0.05, cloudMovement: false } : s,
        assets,
        elapsedSec,
        dt,
        false
      );

      if (ts - lastHudUpdate > 500) {
        lastHudUpdate = ts;
        setHudAstro(astro);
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
      if (animId !== null) cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  const modeTag =
    normalizedSettings.timeMode === 'accelerated'
      ? '24h Preview'
      : normalizedSettings.timeMode === 'manual'
      ? 'Manual Time'
      : 'Live Solar';

  return (
    <>
      <canvas
        id="solar-journey-24h-canvas"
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

      {/* Optional focus-mode extra dimmer veil */}
      {typeof dimmer === 'number' && dimmer > 0 && (
        <div
          className="fixed inset-0 pointer-events-none z-0 transition-colors duration-300"
          style={{ backgroundColor: `rgba(0, 0, 0, ${Math.min(0.82, dimmer / 100)})` }}
        />
      )}

      {/* Subtle astronomical telemetry readout (bottom-left, non-intrusive) */}
      <div className="fixed bottom-4 left-4 z-20 pointer-events-none select-none bg-black/45 backdrop-blur-md border border-white/12 text-white/90 px-3.5 py-1.5 rounded-xl text-xs flex items-center gap-2 shadow-lg">
        <span className="font-semibold tracking-tight text-amber-200">Solar Journey</span>
        <span className="text-white/35" aria-hidden="true">·</span>
        <span className="text-white/85">{hudAstro.phaseLabel}</span>
        <span className="text-white/35" aria-hidden="true">·</span>
        <span className="font-mono tabular-nums text-white/90">
          {formatSolarHour(hudAstro.effectiveHours)}
        </span>
        <span className="hidden sm:inline text-white/35" aria-hidden="true">·</span>
        <span className="hidden sm:inline text-[11px] text-white/60 font-mono tabular-nums">
          {modeTag}
        </span>
      </div>
    </>
  );
}

/**
 * Compact animated canvas preview used inside the Wallpaper Gallery and Solar Journey customization panel.
 * Pauses automatically when tab is hidden or element is detached.
 */
export function SolarJourneyPreviewCanvas({
  settings: rawSettings,
  className = '',
  forceAccelerated = false,
  showTelemetry = false,
}: SolarJourneyPreviewCanvasProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const { coords } = useSolarJourneyCoordinates();

  const settings = sanitizeSolarJourneySettings(rawSettings || DEFAULT_SOLAR_JOURNEY_SETTINGS);
  const settingsRef = useRef<SolarJourneySettings>(settings);
  const coordsRef = useRef<SolarJourneyCoordinates>(coords);
  const forceAccelRef = useRef<boolean>(forceAccelerated);

  settingsRef.current = settings;
  coordsRef.current = coords;
  forceAccelRef.current = forceAccelerated;

  const [telemetry, setTelemetry] = useState<SolarJourneyAstronomicalState>(() => {
    const now = new Date();
    const h =
      settings.timeMode === 'manual'
        ? settings.manualMinutes / 60
        : now.getHours() + now.getMinutes() / 60;
    return computeSolarJourneyAstronomy(now, h, coords);
  });

  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;
    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    const assets = createSolarJourneyAssets(110);
    let animId: number | null = null;
    let width = Math.max(160, container.clientWidth);
    let height = Math.max(90, container.clientHeight);
    let lastTs = performance.now();
    let elapsedSec = 0;
    let lastTelemetryTs = 0;
    let frameAcc = 0;

    const nowInit = new Date();
    let accelHour = forceAccelRef.current
      ? 6.1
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

      // Throttle previews to ~30fps for low battery / GPU overhead inside modals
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
          ? 24 / 26
          : (24 / 48) * Math.max(0.25, s.animationSpeed);
        accelHour = (accelHour + rate * dt) % 24;
        effHour = accelHour;
      } else if (s.timeMode === 'manual') {
        effHour = s.manualMinutes / 60;
        accelHour = effHour;
      } else {
        effHour = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;
        accelHour = effHour;
      }

      const astro = computeSolarJourneyAstronomy(now, effHour, coordsRef.current);
      renderSolarJourneyFrame(ctx, width, height, astro, s, assets, elapsedSec, dt, true);

      if (showTelemetry && ts - lastTelemetryTs > 250) {
        lastTelemetryTs = ts;
        setTelemetry(astro);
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
      if (animId !== null) cancelAnimationFrame(animId);
      if (ro) ro.disconnect();
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [showTelemetry]);

  return (
    <div ref={containerRef} className={`relative w-full h-full overflow-hidden ${className}`}>
      <canvas ref={canvasRef} className="w-full h-full block" />
      {showTelemetry && (
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/35 to-transparent px-4 py-3 flex flex-wrap items-end justify-between gap-2 text-xs">
          <div>
            <div className="font-semibold text-white">{telemetry.phaseLabel}</div>
            <div className="text-[11px] text-white/70 font-mono tabular-nums">
              Sunrise {formatSolarHour(telemetry.sunriseHour)} · Noon {formatSolarHour(telemetry.solarNoonHour)} · Sunset {formatSolarHour(telemetry.sunsetHour)}
            </div>
          </div>
          <div className="text-right font-mono tabular-nums">
            <div className="text-base font-bold text-white leading-none">
              {formatSolarHour(telemetry.effectiveHours)}
            </div>
            <div className="text-[10px] text-white/70 mt-0.5">
              Alt {telemetry.solarAltitudeDeg.toFixed(1)}°
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

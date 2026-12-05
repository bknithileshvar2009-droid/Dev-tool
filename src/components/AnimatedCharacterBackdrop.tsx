/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { CanvasThemeType, AnimationControlsConfig } from '../utils/visualStudioData';
import { Loader2, AlertCircle, X, RotateCcw } from 'lucide-react';
import { calculate24hSolarSky, SolarTimes } from '../utils/solarWeather';

export const VERIFIED_DEFAULT_WALLPAPER = '/wallpapers/jp_tokyo_cyberpunk.jpg';

interface AnimatedCharacterBackdropProps {
  canvasTheme: CanvasThemeType;
  wallpaperUrl: string;
  videoUrl?: string;
  isStatic?: boolean;
  reducedMotion?: boolean;
  dimmer?: number;
  blur?: number;
  brightness?: number;
  saturation?: number;
  scaling?: 'cover' | 'contain' | 'fill';
  controls?: Partial<AnimationControlsConfig>;
  activeThemeId?: string;
  onWallpaperFallback?: (fallbackUrl: string) => void;
  skyMode?: 'live' | 'fast';
  pureBlack?: boolean;
  solarThemeOverride?: 'auto' | 'light' | 'dark';
}

interface Star {
  x: number;
  y: number;
  size: number;
  twinkleSpeed: number;
  phase: number;
}

interface Cloud {
  x: number;
  y: number;
  width: number;
  height: number;
  speed: number;
  opacity: number;
}

type RGB = [number, number, number];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpRGB(c1: RGB, c2: RGB, t: number): string {
  const clamped = Math.max(0, Math.min(1, t));
  const r = Math.round(lerp(c1[0], c2[0], clamped));
  const g = Math.round(lerp(c1[1], c2[1], clamped));
  const b = Math.round(lerp(c1[2], c2[2], clamped));
  return `rgb(${r}, ${g}, ${b})`;
}

// Keyframe palette stops across 24 hours for seamless smooth sky atmosphere transitions
interface SkyKeyframe {
  hour: number;
  top: RGB;
  mid: RGB;
  bot: RGB;
  starAlpha: number;
  cloudAlpha: number;
  readabilityAlpha: number;
}

const SKY_KEYFRAMES: SkyKeyframe[] = [
  { hour: 0,  top: [0, 0, 0],       mid: [3, 6, 14],     bot: [10, 16, 34],   starAlpha: 0.9,  cloudAlpha: 0.04, readabilityAlpha: 0.05 },
  { hour: 4.5,top: [2, 5, 16],      mid: [12, 18, 42],   bot: [30, 32, 68],   starAlpha: 0.75, cloudAlpha: 0.08, readabilityAlpha: 0.1 },
  { hour: 5.7,top: [22, 24, 68],    mid: [148, 56, 78],  bot: [234, 132, 58], starAlpha: 0.25, cloudAlpha: 0.22, readabilityAlpha: 0.2 },
  { hour: 6.5,top: [30, 58, 122],   mid: [232, 120, 62], bot: [248, 186, 86], starAlpha: 0.05, cloudAlpha: 0.25, readabilityAlpha: 0.24 },
  { hour: 8.5,top: [14, 102, 178],  mid: [56, 162, 224], bot: [162, 214, 242],starAlpha: 0.0,  cloudAlpha: 0.2,  readabilityAlpha: 0.34 },
  { hour: 12, top: [8, 92, 168],    mid: [42, 152, 218], bot: [148, 206, 240],starAlpha: 0.0,  cloudAlpha: 0.18, readabilityAlpha: 0.36 },
  { hour: 16, top: [18, 96, 168],   mid: [72, 150, 205], bot: [188, 198, 212],starAlpha: 0.0,  cloudAlpha: 0.2,  readabilityAlpha: 0.32 },
  { hour: 17.5,top:[46, 24, 78],    mid: [212, 92, 34],  bot: [245, 158, 36], starAlpha: 0.12, cloudAlpha: 0.26, readabilityAlpha: 0.24 },
  { hour: 18.5,top:[24, 12, 54],    mid: [128, 42, 66],  bot: [194, 74, 32],  starAlpha: 0.35, cloudAlpha: 0.16, readabilityAlpha: 0.18 },
  { hour: 19.8,top:[4, 6, 18],      mid: [10, 14, 32],   bot: [22, 24, 52],   starAlpha: 0.78, cloudAlpha: 0.06, readabilityAlpha: 0.08 },
  { hour: 21.5,top:[0, 0, 0],       mid: [2, 5, 12],     bot: [8, 12, 26],    starAlpha: 0.9,  cloudAlpha: 0.04, readabilityAlpha: 0.04 },
  { hour: 24, top: [0, 0, 0],       mid: [3, 6, 14],     bot: [10, 16, 34],   starAlpha: 0.9,  cloudAlpha: 0.04, readabilityAlpha: 0.05 },
];

function sampleSkyPalette(hours: number) {
  const h = ((hours % 24) + 24) % 24;
  let prev = SKY_KEYFRAMES[0];
  let next = SKY_KEYFRAMES[SKY_KEYFRAMES.length - 1];

  for (let i = 0; i < SKY_KEYFRAMES.length - 1; i++) {
    if (h >= SKY_KEYFRAMES[i].hour && h <= SKY_KEYFRAMES[i + 1].hour) {
      prev = SKY_KEYFRAMES[i];
      next = SKY_KEYFRAMES[i + 1];
      break;
    }
  }

  const span = Math.max(0.001, next.hour - prev.hour);
  const t = Math.max(0, Math.min(1, (h - prev.hour) / span));

  return {
    top: lerpRGB(prev.top, next.top, t),
    mid: lerpRGB(prev.mid, next.mid, t),
    bot: lerpRGB(prev.bot, next.bot, t),
    starAlpha: lerp(prev.starAlpha, next.starAlpha, t),
    cloudAlpha: lerp(prev.cloudAlpha, next.cloudAlpha, t),
    readabilityAlpha: lerp(prev.readabilityAlpha, next.readabilityAlpha, t),
  };
}

export default function AnimatedCharacterBackdrop({
  canvasTheme,
  wallpaperUrl,
  videoUrl,
  isStatic = false,
  reducedMotion = false,
  dimmer = 30,
  blur = 0,
  brightness = 100,
  saturation = 100,
  scaling = 'cover',
  controls,
  onWallpaperFallback,
  skyMode = 'live',
  pureBlack = false,
}: AnimatedCharacterBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  // Wallpaper Loading, Fallback & Crossfade State
  const [activeImageSrc, setActiveImageSrc] = useState<string>(() => wallpaperUrl || VERIFIED_DEFAULT_WALLPAPER);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorInfo, setErrorInfo] = useState<{ message: string; failedUrl: string } | null>(null);
  const [isCrossfading, setIsCrossfading] = useState<boolean>(false);

  const fastStartRef = useRef<number>(Date.now());
  const skyModeRef = useRef<'live' | 'fast'>(skyMode);
  const pureBlackRef = useRef<boolean>(pureBlack);
  const reducedMotionRef = useRef<boolean>(reducedMotion || isStatic);

  useEffect(() => {
    if (skyMode === 'fast' && skyModeRef.current !== 'fast') {
      fastStartRef.current = Date.now();
    }
    skyModeRef.current = skyMode;
  }, [skyMode]);

  useEffect(() => {
    pureBlackRef.current = pureBlack;
  }, [pureBlack]);

  useEffect(() => {
    reducedMotionRef.current = reducedMotion || isStatic;
  }, [reducedMotion, isStatic]);

  const [badgeData, setBadgeData] = useState<SolarTimes>(() =>
    calculate24hSolarSky(new Date(), skyMode, fastStartRef.current)
  );

  // Update lightweight status badge every second (without tearing down canvas)
  useEffect(() => {
    const syncBadge = () => {
      setBadgeData(calculate24hSolarSky(new Date(), skyModeRef.current, fastStartRef.current));
    };
    syncBadge();
    const timer = setInterval(syncBadge, 1000);
    const handleVisibility = () => {
      if (!document.hidden) syncBadge();
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      clearInterval(timer);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [skyMode]);

  // Preload and validate wallpaper when wallpaperUrl prop changes
  useEffect(() => {
    if (!wallpaperUrl) {
      setActiveImageSrc('');
      setIsLoading(false);
      setErrorInfo(null);
      return;
    }

    if (wallpaperUrl === activeImageSrc && !errorInfo) {
      return;
    }

    let isCancelled = false;
    setIsLoading(true);
    setErrorInfo(null);

    const img = new Image();
    img.src = wallpaperUrl;

    img.onload = () => {
      if (isCancelled) return;
      setIsCrossfading(true);
      setActiveImageSrc(wallpaperUrl);
      setIsLoading(false);
      setErrorInfo(null);
      setTimeout(() => setIsCrossfading(false), 400);
    };

    img.onerror = () => {
      if (isCancelled) return;
      setIsLoading(false);
      setErrorInfo({
        message: 'Could not load requested wallpaper image.',
        failedUrl: wallpaperUrl,
      });
      if (!activeImageSrc) {
        setActiveImageSrc(VERIFIED_DEFAULT_WALLPAPER);
      }
    };

    return () => {
      isCancelled = true;
    };
  }, [wallpaperUrl]);

  const handleRetry = useCallback(() => {
    if (!errorInfo) return;
    const targetUrl = errorInfo.failedUrl;
    setErrorInfo(null);
    setIsLoading(true);

    const retryImg = new Image();
    const cacheBuster = targetUrl.startsWith('http')
      ? `${targetUrl}${targetUrl.includes('?') ? '&' : '?'}t=${Date.now()}`
      : targetUrl;
    retryImg.src = cacheBuster;

    retryImg.onload = () => {
      setActiveImageSrc(targetUrl);
      setIsLoading(false);
      setErrorInfo(null);
    };

    retryImg.onerror = () => {
      setIsLoading(false);
      setErrorInfo({
        message: 'Retry failed. Retaining current wallpaper.',
        failedUrl: targetUrl,
      });
    };
  }, [errorInfo]);

  const handleUseDefault = useCallback(() => {
    setErrorInfo(null);
    setActiveImageSrc(VERIFIED_DEFAULT_WALLPAPER);
    if (onWallpaperFallback) {
      onWallpaperFallback(VERIFIED_DEFAULT_WALLPAPER);
    }
  }, [onWallpaperFallback]);

  // Persistent GPU-friendly requestAnimationFrame 24/7 Solar Sky Canvas Engine
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number | null = null;
    let stars: Star[] = [];
    let clouds: Cloud[] = [];

    const initProceduralElements = (w: number, h: number) => {
      stars = [];
      for (let i = 0; i < 110; i++) {
        stars.push({
          x: Math.random() * w,
          y: Math.random() * (h * 0.78),
          size: Math.random() * 1.8 + 0.5,
          twinkleSpeed: Math.random() * 0.035 + 0.01,
          phase: Math.random() * Math.PI * 2,
        });
      }

      clouds = [];
      for (let i = 0; i < 6; i++) {
        clouds.push({
          x: Math.random() * w,
          y: Math.random() * (h * 0.38) + 45,
          width: Math.random() * 280 + 220,
          height: Math.random() * 26 + 24,
          speed: Math.random() * 0.18 + 0.06,
          opacity: Math.random() * 0.5 + 0.5,
        });
      }
    };

    const handleResize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      initProceduralElements(canvas.width, canvas.height);
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    let lastTime = performance.now();

    const drawFrame = (now: number) => {
      if (document.hidden) {
        animId = null;
        return;
      }

      const dt = Math.min(32, Math.max(0, now - lastTime)) / 16.67;
      lastTime = now;

      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Pure Black OLED Void Override
      if (pureBlackRef.current) {
        ctx.fillStyle = '#000000';
        ctx.fillRect(0, 0, w, h);
        animId = requestAnimationFrame(drawFrame);
        return;
      }

      // Compute continuous exact hour (0.0 to 24.0)
      const current = calculate24hSolarSky(new Date(), skyModeRef.current, fastStartRef.current);
      const hours = current.timeHours;
      const palette = sampleSkyPalette(hours);

      // 1. Dynamic 4-Phase Sky Gradient
      const skyGrad = ctx.createLinearGradient(0, 0, 0, h);
      skyGrad.addColorStop(0, palette.top);
      skyGrad.addColorStop(0.55, palette.mid);
      skyGrad.addColorStop(1, palette.bot);
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, w, h);

      // Horizon atmospheric glow during sunrise (5-7h) and sunset (17-19h)
      const sunriseGlow = Math.max(0, 1 - Math.abs(hours - 6) / 1.4);
      const sunsetGlow = Math.max(0, 1 - Math.abs(hours - 18) / 1.4);
      const horizonIntensity = Math.max(sunriseGlow, sunsetGlow);
      if (horizonIntensity > 0.01) {
        const horizonX = sunriseGlow >= sunsetGlow ? w * 0.16 : w * 0.84;
        const horizonGrad = ctx.createRadialGradient(horizonX, h * 0.88, 10, horizonX, h * 0.88, w * 0.55);
        horizonGrad.addColorStop(0, `rgba(255, 168, 76, ${0.42 * horizonIntensity})`);
        horizonGrad.addColorStop(0.45, `rgba(235, 92, 68, ${0.22 * horizonIntensity})`);
        horizonGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = horizonGrad;
        ctx.fillRect(0, 0, w, h);
      }

      // 2. Twinkling Procedural Starfield (Night / Twilight)
      if (palette.starAlpha > 0.01) {
        for (let i = 0; i < stars.length; i++) {
          const star = stars[i];
          if (!reducedMotionRef.current) {
            star.phase += star.twinkleSpeed * dt;
          }
          const twinkle = 0.35 + 0.65 * Math.abs(Math.sin(star.phase));
          ctx.beginPath();
          ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${twinkle * palette.starAlpha})`;
          ctx.fill();
        }
      }

      // 3. Glowing Sun (6:00 AM left -> 12:00 PM zenith -> 6:00 PM right)
      if (current.isDaytime) {
        const sunX = current.sunPosition.x * w;
        const sunY = current.sunPosition.y * h;
        const sunRadius = Math.max(22, Math.min(34, w * 0.022));

        const outerGlow = ctx.createRadialGradient(sunX, sunY, sunRadius * 0.3, sunX, sunY, sunRadius * 4.5);
        outerGlow.addColorStop(0, 'rgba(255, 244, 180, 0.8)');
        outerGlow.addColorStop(0.35, 'rgba(251, 191, 36, 0.32)');
        outerGlow.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = outerGlow;
        ctx.beginPath();
        ctx.arc(sunX, sunY, sunRadius * 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
        ctx.fillStyle = '#fff9d6';
        ctx.shadowBlur = 38;
        ctx.shadowColor = '#f59e0b';
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        // 4. Glowing Moon (6:00 PM -> 6:00 AM parabolic arc)
        const moonX = current.moonPosition.x * w;
        const moonY = current.moonPosition.y * h;
        const moonRadius = Math.max(18, Math.min(26, w * 0.017));

        const moonGlow = ctx.createRadialGradient(moonX, moonY, moonRadius * 0.3, moonX, moonY, moonRadius * 3.6);
        moonGlow.addColorStop(0, 'rgba(226, 232, 240, 0.38)');
        moonGlow.addColorStop(0.5, 'rgba(148, 163, 184, 0.12)');
        moonGlow.addColorStop(1, 'rgba(148, 163, 184, 0)');
        ctx.fillStyle = moonGlow;
        ctx.beginPath();
        ctx.arc(moonX, moonY, moonRadius * 3.6, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(moonX, moonY, moonRadius, 0, Math.PI * 2);
        ctx.fillStyle = '#f8fafc';
        ctx.shadowBlur = 22;
        ctx.shadowColor = '#cbd5e1';
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // 5. Subtle Drifting Procedural Clouds
      if (palette.cloudAlpha > 0.01) {
        for (let i = 0; i < clouds.length; i++) {
          const cloud = clouds[i];
          if (!reducedMotionRef.current) {
            cloud.x += cloud.speed * dt;
            if (cloud.x > w + cloud.width) {
              cloud.x = -cloud.width;
            }
          }
          const alpha = palette.cloudAlpha * cloud.opacity;
          ctx.fillStyle = `rgba(255, 255, 255, ${alpha})`;
          ctx.beginPath();
          ctx.ellipse(cloud.x, cloud.y, cloud.width * 0.5, cloud.height, 0, 0, Math.PI * 2);
          ctx.ellipse(cloud.x - cloud.width * 0.22, cloud.y + 8, cloud.width * 0.32, cloud.height * 0.78, 0, 0, Math.PI * 2);
          ctx.ellipse(cloud.x + cloud.width * 0.22, cloud.y + 6, cloud.width * 0.3, cloud.height * 0.75, 0, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // 6. Readability Darkening Overlay so white HUD text stays crisp in daytime
      if (palette.readabilityAlpha > 0.01) {
        ctx.fillStyle = `rgba(4, 8, 16, ${palette.readabilityAlpha})`;
        ctx.fillRect(0, 0, w, h);
      }

      animId = requestAnimationFrame(drawFrame);
    };

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (animId !== null) {
          cancelAnimationFrame(animId);
          animId = null;
        }
      } else if (animId === null) {
        lastTime = performance.now();
        animId = requestAnimationFrame(drawFrame);
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    animId = requestAnimationFrame(drawFrame);

    return () => {
      if (animId !== null) cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [canvasTheme, controls?.enabled]);

  // Show custom uploaded/selected wallpaper image only if user chose a non-default wallpaper
  const showCustomImageWallpaper =
    Boolean(activeImageSrc) &&
    activeImageSrc !== VERIFIED_DEFAULT_WALLPAPER &&
    !pureBlack;

  return (
    <>
      {/* ================= STRICT INJECTED 24/7 LIVE SOLAR SKY CANVAS ================= */}
      <canvas
        id="solar-sky-canvas"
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

      <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none z-0">
        {/* ================= OPTIONAL VIDEO OR CUSTOM WALLPAPER LAYER ================= */}
        {videoUrl && !videoFailed && !pureBlack ? (
          <video
            autoPlay
            loop
            muted
            playsInline
            onError={() => setVideoFailed(true)}
            className="absolute inset-0 w-full h-full object-cover transition-opacity duration-700"
            style={{
              filter: `blur(${blur}px) brightness(${brightness}%) saturate(${saturation}%)`,
            }}
          >
            <source src={videoUrl} type="video/mp4" />
            <source src={videoUrl} type="video/webm" />
          </video>
        ) : showCustomImageWallpaper ? (
          <img
            key={activeImageSrc}
            src={activeImageSrc}
            alt="Dashboard Wallpaper"
            className={`absolute inset-0 w-full h-full transition-all duration-700 ${
              isCrossfading ? 'opacity-80 scale-[1.01]' : 'opacity-100 scale-100'
            }`}
            style={{
              objectFit: scaling,
              filter: `blur(${blur}px) brightness(${brightness}%) saturate(${saturation}%)`,
            }}
            onError={() => {
              if (activeImageSrc !== VERIFIED_DEFAULT_WALLPAPER) {
                setActiveImageSrc(VERIFIED_DEFAULT_WALLPAPER);
              }
            }}
          />
        ) : null}

        {/* ================= BACKGROUND DIMMER & VIGNETTE ================= */}
        {!pureBlack && showCustomImageWallpaper && (
          <div
            className="absolute inset-0 pointer-events-none z-[2] transition-colors duration-300"
            style={{ backgroundColor: `rgba(0, 0, 0, ${dimmer / 100})` }}
          />
        )}
        {!pureBlack && (
          <div
            className="absolute inset-0 pointer-events-none z-[3]"
            style={{
              background: 'radial-gradient(circle at center, transparent 42%, rgba(0,0,0,0.52) 100%)',
            }}
          />
        )}

        {/* ================= REAL-TIME SOLAR STATUS BADGE ================= */}
        <div className="absolute bottom-4 left-4 z-20 pointer-events-auto bg-black/50 backdrop-blur-md border border-white/15 text-white px-3.5 py-1.5 rounded-full text-xs flex items-center gap-2 shadow-xl">
          <span
            className="w-2 h-2 rounded-full"
            style={{ backgroundColor: pureBlack ? '#64748b' : badgeData.isDaytime ? '#fbbf24' : '#818cf8' }}
          />
          <span className="font-medium capitalize">
            {pureBlack ? 'Pure Black' : `${badgeData.phase} Sky`}
          </span>
          <span className="text-white/60">·</span>
          <span className="text-white/80 font-mono tabular-digits">
            {String(Math.floor(badgeData.timeHours) % 24).padStart(2, '0')}:
            {String(Math.floor((badgeData.timeHours % 1) * 60)).padStart(2, '0')}
          </span>
        </div>

        {/* ================= LOADING & ERROR INDICATORS ================= */}
        {isLoading && (
          <div className="fixed bottom-4 right-4 z-40 bg-black/80 backdrop-blur-md border border-cyan-400/40 text-cyan-300 px-3.5 py-2 rounded-2xl text-xs flex items-center gap-2.5 shadow-2xl animate-in fade-in zoom-in-95 pointer-events-auto">
            <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
            <span className="font-medium tracking-wide">Applying wallpaper...</span>
          </div>
        )}

        {errorInfo && (
          <div className="fixed bottom-4 right-4 z-50 bg-slate-900/90 backdrop-blur-md border border-rose-500/50 text-white px-4 py-2.5 rounded-2xl text-xs flex items-center gap-3 shadow-2xl pointer-events-auto max-w-md animate-in slide-in-from-bottom-3 duration-200">
            <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
            <div className="flex-1 min-w-0 pr-1">
              <p className="font-semibold text-rose-300 text-xs truncate">Image unavailable</p>
              <p className="text-[10px] text-slate-300/80">Retained previous wallpaper</p>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                onClick={handleRetry}
                className="px-2.5 py-1 bg-white/10 hover:bg-white/20 border border-white/15 rounded-lg text-[10px] font-bold text-white transition flex items-center gap-1 cursor-pointer"
              >
                <RotateCcw className="w-2.5 h-2.5" />
                <span>Retry</span>
              </button>
              <button
                onClick={handleUseDefault}
                className="px-2.5 py-1 bg-cyan-500/25 hover:bg-cyan-500/35 border border-cyan-500/40 text-cyan-300 rounded-lg text-[10px] font-bold transition cursor-pointer"
              >
                Default
              </button>
              <button
                onClick={() => setErrorInfo(null)}
                className="p-1 text-slate-400 hover:text-white hover:bg-white/10 rounded-md transition cursor-pointer"
                title="Dismiss"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

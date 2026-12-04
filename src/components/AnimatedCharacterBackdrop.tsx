/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { CanvasThemeType, AnimationControlsConfig } from '../utils/visualStudioData';
import { Loader2, AlertCircle, X, RotateCcw } from 'lucide-react';
import { calculateSolarTimes, fetchLiveWeather, SolarTimes } from '../utils/solarWeather';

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
  solarThemeOverride?: 'auto' | 'light' | 'dark';
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  color: string;
  maxLife: number;
  life: number;
}

interface Star {
  x: number;
  y: number;
  size: number;
  twinkleSpeed: number;
  phase: number;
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
  solarThemeOverride = 'auto',
}: AnimatedCharacterBackdropProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [videoFailed, setVideoFailed] = useState(false);

  // Wallpaper Loading, Fallback & Crossfade State
  const [activeImageSrc, setActiveImageSrc] = useState<string>(() => wallpaperUrl || VERIFIED_DEFAULT_WALLPAPER);
  const [previousWorkingSrc, setPreviousWorkingSrc] = useState<string>(() => wallpaperUrl || VERIFIED_DEFAULT_WALLPAPER);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [errorInfo, setErrorInfo] = useState<{ message: string; failedUrl: string } | null>(null);
  const [isCrossfading, setIsCrossfading] = useState<boolean>(false);

  // Solar & Weather State
  const [solarData, setSolarData] = useState<SolarTimes>(() => calculateSolarTimes());
  const [coords, setCoords] = useState<{ lat: number; lng: number }>({ lat: 13.0827, lng: 80.2707 });

  // Geolocation & Weather Fetching + Visibility Change & Minute Recalculation
  useEffect(() => {
    const updateSolar = () => {
      const next = calculateSolarTimes(new Date(), coords.lat, coords.lng);
      setSolarData(prev => ({ ...next, weatherCondition: prev.weatherCondition }));
    };

    if (navigator.geolocation) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          const lat = pos.coords.latitude;
          const lng = pos.coords.longitude;
          setCoords({ lat, lng });
          updateSolar();
          fetchLiveWeather(lat, lng).then((weather) => {
            setSolarData((prev) => ({ ...prev, weatherCondition: weather }));
          });
        },
        () => {
          updateSolar();
        },
        { timeout: 10000, maximumAge: 600000 }
      );
    }

    // Update solar position every 60 seconds
    const interval = setInterval(updateSolar, 60000);

    // Immediate recalculation on tab visibility resume
    const handleVisibility = () => {
      if (!document.hidden) {
        updateSolar();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, [coords.lat, coords.lng]);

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
      setPreviousWorkingSrc(activeImageSrc || VERIFIED_DEFAULT_WALLPAPER);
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
      setPreviousWorkingSrc(targetUrl);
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
    setPreviousWorkingSrc(VERIFIED_DEFAULT_WALLPAPER);
    if (onWallpaperFallback) {
      onWallpaperFallback(VERIFIED_DEFAULT_WALLPAPER);
    }
  }, [onWallpaperFallback]);

  const isAnimated = !isStatic && !reducedMotion && controls?.enabled !== false && canvasTheme !== 'none';
  const intensity = controls?.intensity === 'low' ? 0.5 : controls?.intensity === 'high' ? 1.8 : 1.0;
  const speed = controls?.speed ?? 1.0;
  const energyColor = controls?.energyColor;

  // True Real-Time Astronomical Solar System Engine & Atmosphere Canvas Simulation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let particles: Particle[] = [];
    let matrixCols: number[] = [];
    let stars: Star[] = [];

    const handleResize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;
      particles = [];
      stars = [];

      // Generate background twinkling stars for nighttime
      for (let i = 0; i < 85; i++) {
        stars.push({
          x: Math.random() * canvas.width,
          y: Math.random() * (canvas.height * 0.7),
          size: Math.random() * 2 + 0.5,
          twinkleSpeed: Math.random() * 0.03 + 0.01,
          phase: Math.random() * Math.PI * 2,
        });
      }

      if (canvasTheme === 'matrix' || canvasTheme === 'digital-rain') {
        const cols = Math.floor(canvas.width / 20);
        matrixCols = [];
        for (let i = 0; i < cols; i++) {
          matrixCols[i] = Math.random() * -100;
        }
      } else if (
        canvasTheme === 'aurora' ||
        canvasTheme === 'nebula' ||
        canvasTheme === 'fireflies' ||
        canvasTheme === 'embers' ||
        canvasTheme === 'cyberpunk' ||
        canvasTheme === 'warp-speed' ||
        canvasTheme === 'thunder'
      ) {
        const count = Math.round(50 * intensity);
        for (let i = 0; i < count; i++) {
          const defaultColor =
            canvasTheme === 'embers'
              ? '#f59e0b'
              : canvasTheme === 'fireflies'
              ? '#fbbf24'
              : canvasTheme === 'nebula'
              ? '#818cf8'
              : canvasTheme === 'cyberpunk'
              ? '#c084fc'
              : '#06b6d4';

          particles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            vx: (Math.random() - 0.5) * 0.5 * speed,
            vy: -(Math.random() * 0.6 + 0.2) * speed,
            size: Math.random() * 2.5 + 1,
            alpha: Math.random() * 0.7 + 0.2,
            color: energyColor || defaultColor,
            maxLife: 220,
            life: Math.random() * 220,
          });
        }
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    let lastTime = performance.now();
    let currentSunX = solarData.sunPosition.x * window.innerWidth;
    let currentSunY = solarData.sunPosition.y * window.innerHeight;

    const render = (now: number) => {
      // Throttle rendering when tab is hidden to save battery & CPU
      if (document.hidden) {
        animId = requestAnimationFrame(render);
        return;
      }

      const dt = Math.min(32, now - lastTime) / 16;
      lastTime = now;

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      // Smooth interpolation (lerp) towards target solar coordinates (Zero Jumping)
      const targetSunX = solarData.sunPosition.x * canvas.width;
      const targetSunY = solarData.sunPosition.y * canvas.height;
      currentSunX += (targetSunX - currentSunX) * 0.06 * dt;
      currentSunY += (targetSunY - currentSunY) * 0.06 * dt;

      // Altitude-driven atmosphere & celestial rendering
      const alt = solarData.sunAltitude; // -90 to +90 degrees

      if (alt <= 0) {
        // Nighttime or Deep Twilight Sky Gradient & Twinkling Stars
        const twilightOpacity = Math.max(0, Math.min(1, (alt + 6) / 6)); // twilight glow near horizon
        const nightGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
        nightGrad.addColorStop(0, '#020617');
        nightGrad.addColorStop(0.6, '#0f172a');
        nightGrad.addColorStop(1, twilightOpacity > 0 ? '#fb923c' : '#1e1b4b');
        ctx.fillStyle = nightGrad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        // Twinkling Stars (opacity scaled by darkness)
        const starOpacity = Math.max(0.2, 1.0 - (alt + 18) / 18);
        stars.forEach((star) => {
          star.phase += star.twinkleSpeed * dt;
          const twinkleAlpha = (0.3 + 0.7 * Math.abs(Math.sin(star.phase))) * starOpacity;
          ctx.beginPath();
          ctx.arc(star.x, star.y, star.size, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${twinkleAlpha})`;
          ctx.fill();
        });

        // Glowing Moon (altitude-positioned)
        const moonX = currentSunX;
        const moonY = Math.max(70, currentSunY);
        const moonGlow = ctx.createRadialGradient(moonX, moonY, 5, moonX, moonY, 70);
        moonGlow.addColorStop(0, 'rgba(226, 232, 240, 0.3)');
        moonGlow.addColorStop(1, 'rgba(226, 232, 240, 0)');
        ctx.fillStyle = moonGlow;
        ctx.beginPath();
        ctx.arc(moonX, moonY, 70, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(moonX, moonY, 24, 0, Math.PI * 2);
        ctx.fillStyle = '#f8fafc';
        ctx.shadowBlur = 25;
        ctx.shadowColor = '#cbd5e1';
        ctx.fill();
        ctx.shadowBlur = 0;
      } else {
        // Daytime / Golden Hour / Midday Sky Atmosphere
        const isGoldenHour = alt > 0 && alt < 15;
        const dayGrad = ctx.createLinearGradient(0, 0, 0, canvas.height);
        if (isGoldenHour) {
          dayGrad.addColorStop(0, '#f97316'); // Warm sunrise/sunset amber
          dayGrad.addColorStop(0.5, '#fb923c');
          dayGrad.addColorStop(1, '#38bdf8');
        } else {
          dayGrad.addColorStop(0, '#0284c7'); // Clear midday blue sky
          dayGrad.addColorStop(0.5, '#38bdf8');
          dayGrad.addColorStop(1, '#e0f2fe');
        }
        ctx.fillStyle = dayGrad;
        ctx.globalAlpha = isGoldenHour ? 0.35 : 0.2;
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.globalAlpha = 1.0;

        // Radiant Sun Body along 24h Arc
        const sunX = currentSunX;
        const sunY = currentSunY;
        const sunRays = ctx.createRadialGradient(sunX, sunY, 10, sunX, sunY, 100);
        sunRays.addColorStop(0, isGoldenHour ? 'rgba(251, 191, 36, 0.7)' : 'rgba(253, 224, 71, 0.6)');
        sunRays.addColorStop(0.5, 'rgba(251, 191, 36, 0.25)');
        sunRays.addColorStop(1, 'rgba(251, 191, 36, 0)');
        ctx.fillStyle = sunRays;
        ctx.beginPath();
        ctx.arc(sunX, sunY, 100, 0, Math.PI * 2);
        ctx.fill();

        ctx.beginPath();
        ctx.arc(sunX, sunY, 28, 0, Math.PI * 2);
        ctx.fillStyle = isGoldenHour ? '#fde047' : '#fef08a';
        ctx.shadowBlur = 40;
        ctx.shadowColor = isGoldenHour ? '#f97316' : '#f59e0b';
        ctx.fill();
        ctx.shadowBlur = 0;
      }

      // Weather Atmospheric Overlay (Clouds / Mist)
      if (solarData.weatherCondition.isCloudy || solarData.weatherCondition.isRainy) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
        const cloudDrift = (now * 0.015) % canvas.width;
        ctx.beginPath();
        ctx.ellipse(cloudDrift - 100, 110, 320, 55, 0, 0, Math.PI * 2);
        ctx.ellipse(cloudDrift + 380, 160, 480, 75, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Atmospheric Code Stream / Matrix / Particles
      if (canvasTheme === 'matrix' || canvasTheme === 'digital-rain') {
        if (isAnimated) {
          ctx.fillStyle = 'rgba(0, 240, 255, 0.65)';
          ctx.font = '12px "JetBrains Mono", monospace';
          const characters = '0123456789ABCDEF<>/*+~-';

          for (let i = 0; i < matrixCols.length; i++) {
            const char = characters.charAt(Math.floor(Math.random() * characters.length));
            const x = i * 20;
            const y = matrixCols[i];

            ctx.fillText(char, x, y);

            if (y > canvas.height && Math.random() > 0.985) {
              matrixCols[i] = 0;
            } else {
              matrixCols[i] += 10 * speed * dt;
            }
          }
        }
      } else if (particles.length > 0 && isAnimated) {
        for (let i = 0; i < particles.length; i++) {
          const p = particles[i];
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.life += dt;

          if (p.life >= p.maxLife || p.y < -20 || p.x < -20 || p.x > canvas.width + 20) {
            p.x = Math.random() * canvas.width;
            p.y = canvas.height + 10;
            p.life = 0;
            p.alpha = Math.random() * 0.7 + 0.2;
          }

          const currentAlpha = p.alpha * Math.sin((p.life / p.maxLife) * Math.PI);
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fillStyle = p.color;
          ctx.globalAlpha = Math.max(0, Math.min(1, currentAlpha));
          ctx.shadowBlur = p.size * 3;
          ctx.shadowColor = p.color;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
        ctx.globalAlpha = 1.0;
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, [canvasTheme, isAnimated, intensity, speed, energyColor, solarData]);

  return (
    <div className="absolute inset-0 w-full h-full overflow-hidden pointer-events-none select-none z-0">
      {/* ================= ATMOSPHERIC VIDEO WALLPAPER LAYER ================= */}
      {videoUrl && !videoFailed ? (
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
      ) : activeImageSrc ? (
        /* ================= STATIC & DYNAMIC WALLPAPER IMAGE ================= */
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
      ) : (
        /* Minimal Pure Dark Background Fallback */
        <div className="absolute inset-0 w-full h-full bg-[#030407]" />
      )}

      {/* ================= HARDWARE ACCELERATED CANVAS FX LAYER ================= */}
      <canvas
        ref={canvasRef}
        className="absolute inset-0 w-full h-full pointer-events-none z-[1]"
        style={{ mixBlendMode: 'screen' }}
      />

      {/* ================= BACKGROUND DIMMER & VIGNETTE ================= */}
      <div
        className="absolute inset-0 pointer-events-none z-[2] transition-colors duration-300"
        style={{ backgroundColor: `rgba(0, 0, 0, ${dimmer / 100})` }}
      />
      <div
        className="absolute inset-0 pointer-events-none z-[3]"
        style={{
          background: 'radial-gradient(circle at center, transparent 35%, rgba(0,0,0,0.7) 100%)',
        }}
      />

      {/* ================= REAL-TIME SOLAR & WEATHER STATUS BADGE ================= */}
      <div className="absolute bottom-4 left-4 z-20 pointer-events-auto bg-black/40 backdrop-blur-md border border-white/10 text-white px-3.5 py-1.5 rounded-full text-xs flex items-center gap-2 shadow-lg">
        <span className="w-2 h-2 rounded-full animate-pulse" style={{ backgroundColor: solarData.isDaytime ? '#fbbf24' : '#818cf8' }} />
        <span className="font-medium">{solarData.weatherCondition.text}</span>
        <span className="text-white/60">·</span>
        <span className="text-white/80">{Math.round(solarData.sunAltitude)}° Alt</span>
        <span className="text-white/60">·</span>
        <span className="text-white/80">{Math.round(solarData.weatherCondition.temperature)}°C</span>
      </div>

      {/* ================= LOADING INDICATOR ================= */}
      {isLoading && (
        <div className="fixed bottom-4 right-4 z-40 bg-black/80 backdrop-blur-md border border-cyan-400/40 text-cyan-300 px-3.5 py-2 rounded-2xl text-xs flex items-center gap-2.5 shadow-2xl animate-in fade-in zoom-in-95 pointer-events-auto">
          <Loader2 className="w-4 h-4 animate-spin text-cyan-400" />
          <span className="font-medium tracking-wide">Applying wallpaper...</span>
        </div>
      )}

      {/* ================= ERROR NOTIFICATION WITH RETRY & DEFAULT ================= */}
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
  );
}

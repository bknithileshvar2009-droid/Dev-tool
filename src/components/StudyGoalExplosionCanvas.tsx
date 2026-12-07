/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useRef } from 'react';
import type { AnimationControlsConfig } from '../utils/visualStudioData';

export interface ExplosionThemeColors {
  accent: string;
  energy: string;
  glow: string;
  primaryText: string;
}

export interface StudyGoalExplosionCanvasProps {
  /** Monotonically increasing counter; each increment > 0 triggers a burst at dashboard center */
  triggerId: number;
  /** Dashboard global animationIntensity multiplier (0.5 .. 2.0) */
  animationIntensity: number;
  /** Optional Visual Studio animation controls */
  animationControls?: AnimationControlsConfig;
  /** Active dashboard theme color tokens */
  themeColors: ExplosionThemeColors;
  /** Accessibility reduced-motion preference */
  reducedMotion?: boolean;
}

interface RgbColor {
  r: number;
  g: number;
  b: number;
}

interface BurstParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  length: number;
  drag: number;
  gravity: number;
  alpha: number;
  decay: number;
  color: string;
  kind: 'spark' | 'orb' | 'ribbon';
  angle: number;
  spin: number;
  tiltPhase: number;
  tiltSpeed: number;
  delayMs: number;
  elapsedMs: number;
}

interface ShockwaveRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  alpha: number;
  lineWidth: number;
  color: string;
  delayMs: number;
  elapsedMs: number;
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function parseColor(input: string, fallback: RgbColor = { r: 16, g: 185, b: 129 }): RgbColor {
  const s = (input || '').trim();
  if (s.startsWith('#')) {
    let hex = s.slice(1);
    if (hex.length === 3 || hex.length === 4) {
      hex = hex
        .slice(0, 3)
        .split('')
        .map((ch) => ch + ch)
        .join('');
    }
    if (hex.length >= 6) {
      const r = parseInt(hex.slice(0, 2), 16);
      const g = parseInt(hex.slice(2, 4), 16);
      const b = parseInt(hex.slice(4, 6), 16);
      if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) {
        return { r, g, b };
      }
    }
  }
  const rgbMatch = s.match(/rgba?\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)/i);
  if (rgbMatch) {
    return {
      r: clamp(parseInt(rgbMatch[1], 10), 0, 255),
      g: clamp(parseInt(rgbMatch[2], 10), 0, 255),
      b: clamp(parseInt(rgbMatch[3], 10), 0, 255),
    };
  }
  return fallback;
}

function mixRgb(a: RgbColor, b: RgbColor, t: number): RgbColor {
  return {
    r: Math.round(a.r + (b.r - a.r) * t),
    g: Math.round(a.g + (b.g - a.g) * t),
    b: Math.round(a.b + (b.b - a.b) * t),
  };
}

function toRgbString(c: RgbColor): string {
  return `rgb(${c.r}, ${c.g}, ${c.b})`;
}

export default function StudyGoalExplosionCanvas({
  triggerId,
  animationIntensity,
  animationControls,
  themeColors,
  reducedMotion = false,
}: StudyGoalExplosionCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const particlesRef = useRef<BurstParticle[]>([]);
  const ringsRef = useRef<ShockwaveRing[]>([]);
  const centerFlashRef = useRef<{ alpha: number; color: string; radius: number } | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const lastFrameTimeRef = useRef<number>(0);

  // Keep canvas sized cleanly to viewport with crisp DPR scaling
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      canvas.width = Math.max(1, Math.floor(w * dpr));
      canvas.height = Math.max(1, Math.floor(h * dpr));
      canvas.style.width = `${w}px`;
      canvas.style.height = `${h}px`;
    };

    resize();
    window.addEventListener('resize', resize);
    return () => window.removeEventListener('resize', resize);
  }, []);

  // Spawn center explosion & run requestAnimationFrame simulation on triggerId > 0
  useEffect(() => {
    if (triggerId <= 0) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = window.innerWidth;
    const h = window.innerHeight;
    const cx = w * 0.5;
    const cy = h * 0.5;

    // Resolve palette directly from active dashboard theme colors
    const accentRgb = parseColor(themeColors.accent, { r: 16, g: 185, b: 129 });
    const energyRgb = parseColor(themeColors.energy || themeColors.accent, { r: 6, g: 182, b: 212 });
    const glowRgb = parseColor(themeColors.glow || themeColors.accent, accentRgb);
    const textRgb = parseColor(themeColors.primaryText, { r: 255, g: 255, b: 255 });

    const tintHighlight = mixRgb(accentRgb, { r: 255, g: 255, b: 255 }, 0.58);
    const tintWarmMix = mixRgb(energyRgb, glowRgb, 0.5);

    const palette = [
      toRgbString(accentRgb),
      toRgbString(energyRgb),
      toRgbString(glowRgb),
      toRgbString(tintHighlight),
      toRgbString(tintWarmMix),
      toRgbString(mixRgb(accentRgb, textRgb, 0.35)),
    ];

    // Derive multipliers from existing animation intensity + Visual Studio animationControls
    const ctrl = animationControls;
    const studioFactor =
      ctrl?.intensity === 'high' ? 1.32 : ctrl?.intensity === 'low' ? 0.68 : 1.0;
    const energyScale =
      ctrl && typeof ctrl.energyIntensity === 'number'
        ? clamp(0.65 + (ctrl.energyIntensity / 100) * 0.65, 0.65, 1.35)
        : 1.0;
    const baseIntensity = clamp(animationIntensity || 1.0, 0.4, 2.2);
    const countMult = clamp(baseIntensity * studioFactor * energyScale, 0.45, 2.4);
    const speedMult = clamp(baseIntensity * (ctrl?.speed ?? 1.0), 0.55, 2.25);

    const isLowMotion = reducedMotion || ctrl?.enabled === false;

    if (isLowMotion) {
      // Calm accessible single-ring glow when reduced motion is active
      ringsRef.current.push({
        x: cx,
        y: cy,
        radius: 18,
        maxRadius: Math.min(w, h) * 0.24,
        alpha: 0.72,
        lineWidth: 3,
        color: toRgbString(accentRgb),
        delayMs: 0,
        elapsedMs: 0,
      });
      centerFlashRef.current = {
        alpha: 0.45,
        color: toRgbString(tintHighlight),
        radius: 140,
      };
    } else {
      const maxDim = Math.min(w, h);

      // 1. Expanding center shockwave rings synced to theme accent & energy colors
      ringsRef.current.push(
        {
          x: cx,
          y: cy,
          radius: 10,
          maxRadius: maxDim * 0.38,
          alpha: 0.92,
          lineWidth: 4.2,
          color: toRgbString(accentRgb),
          delayMs: 0,
          elapsedMs: 0,
        },
        {
          x: cx,
          y: cy,
          radius: 6,
          maxRadius: maxDim * 0.28,
          alpha: 0.85,
          lineWidth: 2.6,
          color: toRgbString(energyRgb),
          delayMs: 110,
          elapsedMs: 0,
        }
      );

      centerFlashRef.current = {
        alpha: clamp(0.65 * energyScale, 0.35, 0.9),
        color: toRgbString(tintHighlight),
        radius: Math.min(260, maxDim * 0.28),
      };

      // 2. Primary radiant sparks (additive glow streaks)
      const sparkCount = Math.round(58 * countMult);
      for (let i = 0; i < sparkCount; i++) {
        const theta = (i / sparkCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
        const speed = (5.5 + Math.random() * 11.5) * speedMult;
        particlesRef.current.push({
          x: cx,
          y: cy,
          vx: Math.cos(theta) * speed,
          vy: Math.sin(theta) * speed - Math.random() * 1.4,
          size: 1.8 + Math.random() * 2.4,
          length: 10 + Math.random() * 18,
          drag: 0.952 + Math.random() * 0.018,
          gravity: 0.065,
          alpha: 1,
          decay: (0.012 + Math.random() * 0.011) * clamp(speedMult, 0.75, 1.4),
          color: palette[i % palette.length],
          kind: 'spark',
          angle: theta,
          spin: 0,
          tiltPhase: 0,
          tiltSpeed: 0,
          delayMs: Math.random() * 45,
          elapsedMs: 0,
        });
      }

      // 3. Tumbling theme-colored celebration ribbons
      const ribbonCount = Math.round(64 * countMult);
      for (let i = 0; i < ribbonCount; i++) {
        const theta = Math.random() * Math.PI * 2;
        const speed = (3.4 + Math.random() * 10.2) * speedMult;
        particlesRef.current.push({
          x: cx + (Math.random() - 0.5) * 14,
          y: cy + (Math.random() - 0.5) * 14,
          vx: Math.cos(theta) * speed,
          vy: Math.sin(theta) * speed - (1.8 + Math.random() * 2.4),
          size: 4.5 + Math.random() * 5.0,
          length: 7 + Math.random() * 8,
          drag: 0.964 + Math.random() * 0.012,
          gravity: 0.11,
          alpha: 1,
          decay: (0.0085 + Math.random() * 0.008) * clamp(speedMult, 0.75, 1.3),
          color: palette[Math.floor(Math.random() * palette.length)],
          kind: 'ribbon',
          angle: Math.random() * Math.PI * 2,
          spin: (Math.random() - 0.5) * 0.24,
          tiltPhase: Math.random() * Math.PI * 2,
          tiltSpeed: 0.12 + Math.random() * 0.18,
          delayMs: 25 + Math.random() * 80,
          elapsedMs: 0,
        });
      }

      // 4. Secondary delayed starburst orbs & lateral micro-clusters
      const orbCount = Math.round(36 * countMult);
      const subOrigins = [
        { ox: cx, oy: cy, delay: 0 },
        { ox: cx - Math.min(110, w * 0.09), oy: cy - Math.min(48, h * 0.06), delay: 145 },
        { ox: cx + Math.min(110, w * 0.09), oy: cy - Math.min(48, h * 0.06), delay: 245 },
      ];
      for (let i = 0; i < orbCount; i++) {
        const origin = subOrigins[i % subOrigins.length];
        const theta = Math.random() * Math.PI * 2;
        const speed = (2.6 + Math.random() * 7.8) * speedMult;
        particlesRef.current.push({
          x: origin.ox,
          y: origin.oy,
          vx: Math.cos(theta) * speed,
          vy: Math.sin(theta) * speed - 0.8,
          size: 2.2 + Math.random() * 3.4,
          length: 0,
          drag: 0.958,
          gravity: 0.055,
          alpha: 1,
          decay: 0.011 + Math.random() * 0.009,
          color: palette[(i + 1) % palette.length],
          kind: 'orb',
          angle: theta,
          spin: 0,
          tiltPhase: Math.random() * Math.PI * 2,
          tiltSpeed: 0.14,
          delayMs: origin.delay,
          elapsedMs: 0,
        });
      }
    }

    if (rafIdRef.current !== null) return; // Loop already running cleanly
    lastFrameTimeRef.current = performance.now();

    const step = (now: number) => {
      const dtMs = Math.min(48, Math.max(4, now - lastFrameTimeRef.current));
      const dtNorm = dtMs / 16.6667;
      lastFrameTimeRef.current = now;

      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const vw = window.innerWidth;
      const vh = window.innerHeight;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, vw, vh);

      // Draw central luminous flash
      if (centerFlashRef.current) {
        const flash = centerFlashRef.current;
        const grad = ctx.createRadialGradient(
          vw * 0.5,
          vh * 0.5,
          2,
          vw * 0.5,
          vh * 0.5,
          flash.radius
        );
        grad.addColorStop(0, flash.color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        ctx.globalAlpha = flash.alpha;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(vw * 0.5, vh * 0.5, flash.radius, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        flash.alpha -= 0.036 * dtNorm;
        flash.radius += 3.2 * dtNorm;
        if (flash.alpha <= 0.01) {
          centerFlashRef.current = null;
        }
      }

      // Draw & advance expanding shockwave rings
      const nextRings: ShockwaveRing[] = [];
      for (const ring of ringsRef.current) {
        ring.elapsedMs += dtMs;
        if (ring.elapsedMs < ring.delayMs) {
          nextRings.push(ring);
          continue;
        }
        ring.radius += (ring.maxRadius - ring.radius) * (0.095 * dtNorm) + 1.8 * dtNorm;
        ring.alpha -= 0.022 * dtNorm;
        if (ring.alpha > 0.015 && ring.radius < ring.maxRadius) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          ctx.globalAlpha = clamp(ring.alpha, 0, 1);
          ctx.strokeStyle = ring.color;
          ctx.lineWidth = Math.max(0.8, ring.lineWidth * ring.alpha);
          ctx.beginPath();
          ctx.arc(ring.x, ring.y, ring.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
          nextRings.push(ring);
        }
      }
      ringsRef.current = nextRings;

      // Draw & advance particles
      const nextParticles: BurstParticle[] = [];
      for (const p of particlesRef.current) {
        p.elapsedMs += dtMs;
        if (p.elapsedMs < p.delayMs) {
          nextParticles.push(p);
          continue;
        }

        const dragFactor = Math.pow(p.drag, dtNorm);
        p.vx *= dragFactor;
        p.vy = p.vy * dragFactor + p.gravity * dtNorm;
        p.x += p.vx * dtNorm;
        p.y += p.vy * dtNorm;
        p.alpha -= p.decay * dtNorm;
        p.angle += p.spin * dtNorm;
        p.tiltPhase += p.tiltSpeed * dtNorm;

        if (p.alpha <= 0.015) continue;

        ctx.save();
        ctx.globalAlpha = clamp(p.alpha, 0, 1);

        if (p.kind === 'spark') {
          ctx.globalCompositeOperation = 'lighter';
          const velAngle = Math.atan2(p.vy, p.vx);
          const speedMag = Math.hypot(p.vx, p.vy);
          const trailLen = Math.min(p.length, 4 + speedMag * 2.1);
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.x, p.y);
          ctx.lineTo(p.x - Math.cos(velAngle) * trailLen, p.y - Math.sin(velAngle) * trailLen);
          ctx.stroke();
        } else if (p.kind === 'orb') {
          ctx.globalCompositeOperation = 'lighter';
          const twinkle = 0.65 + 0.35 * Math.sin(p.tiltPhase * 2);
          ctx.globalAlpha = clamp(p.alpha * twinkle, 0, 1);
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        } else {
          // Ribbon confetti piece with 3D tumble scale
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          ctx.scale(1, Math.cos(p.tiltPhase));
          ctx.fillStyle = p.color;
          ctx.fillRect(-p.length * 0.5, -p.size * 0.45, p.length, p.size * 0.9);
        }

        ctx.restore();
        nextParticles.push(p);
      }
      particlesRef.current = nextParticles;

      if (
        particlesRef.current.length > 0 ||
        ringsRef.current.length > 0 ||
        centerFlashRef.current !== null
      ) {
        rafIdRef.current = requestAnimationFrame(step);
      } else {
        ctx.clearRect(0, 0, vw, vh);
        rafIdRef.current = null;
      }
    };

    rafIdRef.current = requestAnimationFrame(step);
  }, [triggerId, animationIntensity, animationControls, themeColors, reducedMotion]);

  // Cleanup animation loop on unmount
  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null) {
        cancelAnimationFrame(rafIdRef.current);
        rafIdRef.current = null;
      }
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-[85] pointer-events-none"
    />
  );
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { AnimeRoomPhase } from './animeStudyRoomTypes';
import { SegmentedStudyRoomAssets } from './studyRoomSegmentation';

export type AvatarActivityCategory = 'studying' | 'computer' | 'natural' | 'relaxation';

export type AvatarActivityId =
  | 'smiling_study'
  | 'evening_study'
  | 'tired_night_study'
  | 'sleepy_yawn';

export interface ActivityDefinition {
  id: AvatarActivityId;
  category: AvatarActivityCategory;
  label: string;
}

export interface AvatarPoseState {
  mugNormX: number;
  mugNormY: number;
  daySmile: number; // 0..1
  nightTired: number; // 0..1
  yawnAmount: number; // 0..1
}

const DEFAULT_POSE: AvatarPoseState = {
  mugNormX: 0.743,
  mugNormY: 0.748,
  daySmile: 1,
  nightTired: 0,
  yawnAmount: 0,
};

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

/**
 * Calm, Constant-Posture Facial Mood Controller:
 * Keeps the student 100% steady and natural in the study room with ZERO body dancing or limb warping.
 * Synchronizes facial expressions smoothly with real solar time:
 * - Daytime (Sunrise through Sunset): Warm, content focused smile & bright sunglass reflection.
 * - Nighttime: Visibly tired late-night expression with heavy sleepy blinks, subtle under-eye fatigue,
 *   drooped relaxed lips, and occasional quiet sleepy yawn.
 */
export class AutonomousStudyAvatarController {
  private currentLabel = 'Focused & Smiling';
  private currentId: AvatarActivityId = 'smiling_study';
  private pose: AvatarPoseState = { ...DEFAULT_POSE };
  private simTimeSec = 0;
  private nextBlinkSec = 3.4;
  private blinkAlpha = 0;
  private nextYawnSec = 11.0;
  private yawnPhase = -1; // < 0 means idle

  getCurrentActivity(): ActivityDefinition {
    return {
      id: this.currentId,
      category: this.pose.nightTired > 0.5 ? 'relaxation' : 'studying',
      label: this.currentLabel,
    };
  }

  getPose(): AvatarPoseState {
    return this.pose;
  }

  getBlinkAlpha(): number {
    return this.blinkAlpha;
  }

  update(
    dtSec: number,
    phase: AnimeRoomPhase,
    speedScale: number,
    enabled: boolean,
    solarAltDeg = 15
  ): void {
    const scaledDt = clamp(dtSec, 0.001, 0.1) * clamp(speedScale, 0.35, 2.2);
    this.simTimeSec += scaledDt;

    if (!enabled) {
      this.pose.daySmile = 0;
      this.pose.nightTired = 0;
      this.pose.yawnAmount = 0;
      this.blinkAlpha = 0;
      this.currentId = 'smiling_study';
      this.currentLabel = 'Studying';
      return;
    }

    // Smooth circadian transition: smiling when sun is up/horizon, tired when dark at night
    const targetDaySmile = smoothstep(-2.0, 6.0, solarAltDeg);
    const targetNightTired = 1 - smoothstep(-5.5, 2.0, solarAltDeg);

    const k = clamp(1 - Math.exp(-4.0 * scaledDt), 0.02, 0.3);
    this.pose.daySmile += (targetDaySmile - this.pose.daySmile) * k;
    this.pose.nightTired += (targetNightTired - this.pose.nightTired) * k;

    // Blinking cadence: crisp normal blinks in daytime, slow heavy sleepy blinks at night
    if (this.simTimeSec >= this.nextBlinkSec) {
      this.blinkAlpha = 1;
      const baseGap = this.pose.nightTired > 0.5 ? 2.6 + Math.random() * 2.5 : 3.2 + Math.random() * 3.0;
      this.nextBlinkSec = this.simTimeSec + baseGap;
    }
    const blinkCloseRate = this.pose.nightTired > 0.5 ? 2.4 : 6.5;
    this.blinkAlpha = Math.max(0, this.blinkAlpha - scaledDt * blinkCloseRate);

    // Subtle periodic sleepy yawn only during nighttime tired state
    if (this.pose.nightTired > 0.55) {
      if (this.yawnPhase < 0 && this.simTimeSec >= this.nextYawnSec) {
        this.yawnPhase = 0;
      }
      if (this.yawnPhase >= 0) {
        this.yawnPhase += scaledDt / 2.6; // ~2.6s gentle quiet yawn
        if (this.yawnPhase >= 1) {
          this.yawnPhase = -1;
          this.pose.yawnAmount = 0;
          this.nextYawnSec = this.simTimeSec + 12 + Math.random() * 10;
        } else {
          this.pose.yawnAmount = Math.sin(this.yawnPhase * Math.PI);
        }
      }
    } else {
      this.yawnPhase = -1;
      this.pose.yawnAmount *= 0.85;
    }

    if (this.pose.nightTired >= 0.5) {
      this.currentId = this.pose.yawnAmount > 0.2 ? 'sleepy_yawn' : 'tired_night_study';
      this.currentLabel =
        this.pose.yawnAmount > 0.25 ? 'Sleepy Late Study' : 'Tired · Late Night';
    } else if (this.pose.daySmile >= 0.5) {
      this.currentId = 'smiling_study';
      this.currentLabel =
        phase === 'sunrise'
          ? 'Morning Smile'
          : phase === 'sunset'
          ? 'Sunset Smile'
          : 'Focused & Smiling';
    } else {
      this.currentId = 'evening_study';
      this.currentLabel = 'Evening Study';
    }
  }

  /**
   * Renders ONLY delicate, pixel-accurate daytime smile / nighttime tired expressions
   * directly on top of the constant static original boy without moving his body or limbs.
   */
  renderCharacterAndProps(
    ctx: CanvasRenderingContext2D,
    cover: { dx: number; dy: number; dw: number; dh: number },
    _seg: SegmentedStudyRoomAssets | null | undefined,
    sunWindowX: number,
    _sunWindowY: number,
    solarAltDeg: number,
    settings: {
      subtleWritingMotion: boolean;
      coffeeSteam: boolean;
    }
  ) {
    const { dx, dy, dw, dh } = cover;
    const p = this.pose;
    const px = Math.max(0.55, dw / 1376);

    // Pixel-verified landmarks in anime_study_room_main_1796480431613.jpg (1376x768):
    // Sunglasses lens & lower rim: nx ~ 0.511, ny ~ 0.628..0.638
    // Side-profile mouth/lips crease: nx ~ 0.518..0.527, ny ~ 0.660..0.664
    const eyeX = dx + 0.511 * dw;
    const eyeY = dy + 0.625 * dh;
    const mouthCornerX = dx + 0.518 * dw;
    const mouthEndX = dx + 0.528 * dw;
    const mouthY = dy + 0.662 * dh;

    ctx.save();

    // 1. Subtle sky / sunset / moon reflection sweep across constant sunglasses lens
    const sunVis = solarAltDeg > -4;
    const glassAlpha = sunVis ? 0.16 : 0.08;
    ctx.fillStyle =
      solarAltDeg < 14 && solarAltDeg > -4
        ? `rgba(255, 196, 128, ${glassAlpha.toFixed(3)})`
        : sunVis
        ? `rgba(222, 240, 255, ${glassAlpha.toFixed(3)})`
        : `rgba(148, 184, 242, ${glassAlpha.toFixed(3)})`;
    ctx.beginPath();
    ctx.moveTo(eyeX - 0.008 * dw, eyeY - 0.008 * dh);
    ctx.lineTo(eyeX - 0.001 * dw, eyeY - 0.008 * dh);
    ctx.lineTo(eyeX - 0.006 * dw, eyeY + 0.007 * dh);
    ctx.lineTo(eyeX - 0.012 * dw, eyeY + 0.007 * dh);
    ctx.closePath();
    ctx.fill();

    // 2. Eyelid fatigue & heavy blinking / daytime bright brow
    const moodStrength = Math.max(p.daySmile, p.nightTired);
    if (moodStrength > 0.04) {
      // Soft under-eye tired shadow crescent at night (authentic dark-brown shadow, never pale)
      if (p.nightTired > 0.05) {
        const tAlpha = clamp(p.nightTired, 0, 1);
        const underEyeX = dx + 0.516 * dw;
        const underEyeY = dy + 0.637 * dh;

        ctx.fillStyle = `rgba(38, 19, 12, ${(tAlpha * 0.48).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(underEyeX, underEyeY, 0.0085 * dw, 0.0038 * dh, -0.18, 0, Math.PI * 2);
        ctx.fill();

        // Fine tired under-eye crescent crease
        ctx.strokeStyle = `rgba(24, 10, 5, ${(tAlpha * 0.68).toFixed(3)})`;
        ctx.lineWidth = 1.15 * px;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(underEyeX - 0.006 * dw, underEyeY - 0.001 * dh);
        ctx.quadraticCurveTo(
          underEyeX,
          underEyeY + 0.0038 * dh,
          underEyeX + 0.007 * dw,
          underEyeY + 0.0005 * dh
        );
        ctx.stroke();

        // Subtle heavy drooped brow shadow above sunglasses
        ctx.fillStyle = `rgba(28, 13, 8, ${(tAlpha * 0.35).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(dx + 0.512 * dw, dy + 0.608 * dh, 0.009 * dw, 0.0035 * dh, -0.1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Natural blinking / heavy sleepy eye droop along brow/lid rim
      const baseDroop = p.nightTired * 0.22;
      const effectiveBlink = Math.max(baseDroop, this.blinkAlpha * (p.nightTired > 0.5 ? 0.9 : 0.55));
      if (effectiveBlink > 0.06) {
        ctx.fillStyle = `rgba(32, 16, 9, ${(effectiveBlink * 0.5).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(eyeX, eyeY - 0.001 * dh, 0.012 * dw, 0.0055 * dh, -0.16, 0, Math.PI * 2);
        ctx.fill();
      }

      // 3. Soft skin-matched neutral mouth cover ONLY when applying smile or tired curve
      // Exact dark-brown skin around lips sampled from image: RGB(78, 48, 35) (#4e3023)
      const skinBlend = clamp(Math.max(p.daySmile, p.nightTired), 0, 1);
      const midMouthX = (mouthCornerX + mouthEndX) * 0.5;

      const patchGrad = ctx.createRadialGradient(
        midMouthX,
        mouthY,
        0,
        midMouthX,
        mouthY,
        0.0082 * dw
      );
      patchGrad.addColorStop(0, `rgba(79, 48, 35, ${(skinBlend * 0.94).toFixed(3)})`);
      patchGrad.addColorStop(0.62, `rgba(79, 48, 35, ${(skinBlend * 0.78).toFixed(3)})`);
      patchGrad.addColorStop(1, 'rgba(79, 48, 35, 0)');
      ctx.fillStyle = patchGrad;
      ctx.beginPath();
      ctx.ellipse(midMouthX, mouthY, 0.0082 * dw, 0.0056 * dh, 0, 0, Math.PI * 2);
      ctx.fill();

      // 4A. DAYTIME: Warm, Genuine Focused Smile
      if (p.daySmile > 0.05) {
        const sA = clamp(p.daySmile, 0, 1);

        // Soft warm cheek dimple lift highlight
        ctx.fillStyle = `rgba(116, 72, 48, ${(sA * 0.34).toFixed(3)})`;
        ctx.beginPath();
        ctx.ellipse(
          mouthEndX + 0.0018 * dw,
          mouthY - 0.004 * dh,
          0.0045 * dw,
          0.003 * dh,
          -0.3,
          0,
          Math.PI * 2
        );
        ctx.fill();

        // Crisp dark anime smile contour curving warmly upward toward cheek
        ctx.strokeStyle = `rgba(22, 8, 4, ${(sA * 0.92).toFixed(3)})`;
        ctx.lineWidth = 1.65 * px;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(mouthCornerX - 0.0005 * dw, mouthY - 0.0004 * dh);
        ctx.quadraticCurveTo(
          midMouthX + 0.0006 * dw,
          mouthY + 0.0022 * dh,
          mouthEndX + 0.0008 * dw,
          mouthY - 0.0042 * dh
        );
        ctx.stroke();

        // Subtle upturned smile corner crease
        ctx.strokeStyle = `rgba(38, 16, 9, ${(sA * 0.65).toFixed(3)})`;
        ctx.lineWidth = 1.05 * px;
        ctx.beginPath();
        ctx.moveTo(mouthEndX - 0.0006 * dw, mouthY - 0.0022 * dh);
        ctx.lineTo(mouthEndX + 0.0018 * dw, mouthY - 0.0056 * dh);
        ctx.stroke();

        // Delicate lower-lip shadow tint below smile
        ctx.strokeStyle = `rgba(52, 26, 17, ${(sA * 0.45).toFixed(3)})`;
        ctx.lineWidth = 1.15 * px;
        ctx.beginPath();
        ctx.moveTo(mouthCornerX + 0.0015 * dw, mouthY + 0.0038 * dh);
        ctx.quadraticCurveTo(
          midMouthX + 0.001 * dw,
          mouthY + 0.0048 * dh,
          mouthEndX - 0.002 * dw,
          mouthY + 0.0025 * dh
        );
        ctx.stroke();
      }

      // 4B. NIGHTTIME: Visibly Tired Mouth & Occasional Soft Sleepy Yawn
      if (p.nightTired > 0.05) {
        const tA = clamp(p.nightTired, 0, 1);
        const yawn = clamp(p.yawnAmount, 0, 1);

        if (yawn > 0.08) {
          // Gentle quiet sleepy yawn opening
          const rx = (0.0022 + yawn * 0.0024) * dw;
          const ry = (0.0014 + yawn * 0.0036) * dh;
          ctx.fillStyle = `rgba(26, 9, 6, ${(tA * 0.92).toFixed(3)})`;
          ctx.strokeStyle = `rgba(18, 6, 3, ${(tA * 0.9).toFixed(3)})`;
          ctx.lineWidth = 1.2 * px;
          ctx.beginPath();
          ctx.ellipse(midMouthX - 0.001 * dw, mouthY + 0.0018 * dh, rx, ry, 0.12, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else {
          // Relaxed tired slightly downturned lip curve
          ctx.strokeStyle = `rgba(24, 9, 5, ${(tA * 0.90).toFixed(3)})`;
          ctx.lineWidth = 1.55 * px;
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(mouthCornerX - 0.0004 * dw, mouthY - 0.0005 * dh);
          ctx.quadraticCurveTo(
            midMouthX,
            mouthY - 0.0012 * dh,
            mouthEndX - 0.0004 * dw,
            mouthY + 0.0032 * dh
          );
          ctx.stroke();

          // Slight parted tired lip shadow beneath
          ctx.strokeStyle = `rgba(48, 22, 15, ${(tA * 0.42).toFixed(3)})`;
          ctx.lineWidth = 1.0 * px;
          ctx.beginPath();
          ctx.moveTo(mouthCornerX + 0.0015 * dw, mouthY + 0.0024 * dh);
          ctx.lineTo(mouthEndX - 0.0025 * dw, mouthY + 0.0042 * dh);
          ctx.stroke();
        }
      }
    }

    // 5. Gentle pen-tip glimmer on notebook when actively studying in daytime/evening
    if (settings.subtleWritingMotion && p.yawnAmount < 0.25) {
      const nibX = dx + 0.456 * dw;
      const nibY = dy + 0.840 * dh;
      const pulse = 0.5 + 0.5 * Math.sin(this.simTimeSec * 2.2);
      ctx.globalCompositeOperation = 'screen';
      const nibGlow = ctx.createRadialGradient(nibX, nibY, 0, nibX, nibY, dw * 0.015);
      nibGlow.addColorStop(0, `rgba(255, 238, 200, ${(0.08 + pulse * 0.1).toFixed(3)})`);
      nibGlow.addColorStop(1, 'rgba(255, 238, 200, 0)');
      ctx.fillStyle = nibGlow;
      ctx.beginPath();
      ctx.arc(nibX, nibY, dw * 0.015, 0, Math.PI * 2);
      ctx.fill();
    }

    void sunWindowX;
    void settings.coffeeSteam;
    ctx.restore();
  }
}

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  SolarJourneyAstronomicalState,
  SolarJourneyCoordinates,
} from './solarJourneyTypes';
import {
  computeSolarJourneyAstronomy,
  formatSolarHour,
} from './solarJourneyEngine';
import {
  AnimeRoomPhase,
  AnimeStudyRoomSettings,
} from './animeStudyRoomTypes';
import { SegmentedStudyRoomAssets } from './studyRoomSegmentation';
import { AutonomousStudyAvatarController } from './studyRoomAvatarAI';
import {
  drawAnimeStudyTableLaptop,
  drawAnimeLaptopScreenGlow,
  StudyLaptopLiveState,
} from './studyRoomTableLaptop';
export type { StudyLaptopLiveState } from './studyRoomTableLaptop';
import {
  computeISTStudyAtmosphere,
  getISTClockSnapshot,
  ISTClockSnapshot,
  StudyAtmosphereOptions,
  StudyRoomAtmosphereState,
  StudyRoomThemeId,
} from './istStudyThemeEngine';

type RGB = [number, number, number];

export interface ClockScreenRect {
  cx: number;
  cy: number;
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface AnimeRoomStar {
  x: number; // 0..1 inside window
  y: number; // 0..0.72 inside window
  radius: number;
  baseAlpha: number;
  twinkleSpeed: number;
  phase: number;
  tint: RGB;
}

export interface AnimeRoomCloud {
  x: number; // -0.25..1.35 normalized in window
  y: number; // 0.08..0.64
  width: number; // 0.14..0.34
  height: number; // 0.05..0.12
  speed: number;
  layer: number; // 0 far, 1 mid, 2 foreground cumulus
  puffs: { ox: number; oy: number; r: number }[];
}

export interface AnimeCityLight {
  x: number; // 0..1 across window width
  y: number; // 0.78..0.97 valley floor
  size: number;
  warm: boolean;
  twinklePhase: number;
  twinkleSpeed: number;
  isBeacon: boolean;
  threshold: number; // 0..1 twilight activation threshold
}

export interface AnimeDustMote {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
  phase: number;
}

export interface AnimeSteamParticle {
  age: number;
  life: number;
  ox: number;
  drift: number;
  radius: number;
  freq: number;
}

export interface AnimeRainStreak {
  x: number; // 0..1 inside window
  y: number; // 0..1 inside window
  len: number; // 0.03..0.09 of window height
  speed: number; // 0.8..1.85 window heights/sec
  alpha: number;
}

export interface AnimeWindowGlassDrop {
  x: number; // 0.03..0.97 inside window
  y: number; // 0..1 inside window
  r: number; // 1.1..3.1 px
  speed: number; // slow downward glass slide
  wobblePhase: number;
}

export interface AnimeStudyRoomSceneAssets {
  stars: AnimeRoomStar[];
  clouds: AnimeRoomCloud[];
  cityLights: AnimeCityLight[];
  dustMotes: AnimeDustMote[];
  steam: AnimeSteamParticle[];
  rainStreaks: AnimeRainStreak[];
  glassDrops: AnimeWindowGlassDrop[];
  farMountainRidge: { x: number; y: number }[];
  midMountainRidge: { x: number; y: number }[];
  nearMountainRidge: { x: number; y: number }[];
}

export interface AnimeStudyRoomSkyState {
  astro: SolarJourneyAstronomicalState;
  phase: AnimeRoomPhase;
  phaseLabel: string;
  themeId: StudyRoomThemeId;
  atmosphere: StudyRoomAtmosphereState;
}

// Normalized coordinates in anime_study_room_main_1796480431613.jpg (1376x768)
export const WINDOW_BOUNDS_NORM = {
  left: 0.122,
  right: 0.872,
  top: 0.052,
  bottom: 0.722,
};

// Normalized coffee mug mouth & writing hand coordinates in anime_study_room_main_1796480431613.jpg
const COFFEE_MUG_NORM = { x: 0.743, y: 0.748 };
const WRITING_HAND_NORM = { x: 0.456, y: 0.838 };

// Normalized ambient LED strip paths along the bookshelves & desk backing
const LED_STRIPS_NORM: { x1: number; y1: number; x2: number; y2: number; radius: number }[] = [
  { x1: 0.068, y1: 0.806, x2: 0.326, y2: 0.806, radius: 0.045 }, // Left lower desk-shelf LED
  { x1: 0.676, y1: 0.806, x2: 0.902, y2: 0.806, radius: 0.048 }, // Right lower desk-shelf LED
  { x1: 0.122, y1: 0.752, x2: 0.874, y2: 0.752, radius: 0.055 }, // Back window-sill cove LED
  { x1: 0.914, y1: 0.212, x2: 0.996, y2: 0.175, radius: 0.04 },  // Right top shelf LED
  { x1: 0.914, y1: 0.418, x2: 0.996, y2: 0.402, radius: 0.04 },  // Right upper-mid shelf LED
  { x1: 0.914, y1: 0.632, x2: 0.996, y2: 0.632, radius: 0.04 },  // Right lower-mid shelf LED
];

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerpRGB(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(lerp(a[0], b[0], t)),
    Math.round(lerp(a[1], b[1], t)),
    Math.round(lerp(a[2], b[2], t)),
  ];
}

function rgbStr(c: RGB, alpha = 1): string {
  if (alpha >= 0.999) return `rgb(${c[0]}, ${c[1]}, ${c[2]})`;
  return `rgba(${c[0]}, ${c[1]}, ${c[2]}, ${alpha.toFixed(3)})`;
}

function boostSaturation(c: RGB, factor: number): RGB {
  const lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  return [
    clamp(Math.round(lum + (c[0] - lum) * factor), 0, 255),
    clamp(Math.round(lum + (c[1] - lum) * factor), 0, 255),
    clamp(Math.round(lum + (c[2] - lum) * factor), 0, 255),
  ];
}

function createSeededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Classifies the 5 real-time India Standard Time (Asia/Kolkata) themes seamlessly:
 * - Early Morning (5:00 AM – 8:00 AM)
 * - Daytime       (8:00 AM – 4:00 PM)
 * - Evening       (4:00 PM – 6:30 PM)
 * - Dusk          (6:30 PM – 8:00 PM)
 * - Night         (8:00 PM – 5:00 AM)
 */
export function computeAnimeStudyRoomSkyState(
  date: Date,
  effectiveHours: number,
  coords: SolarJourneyCoordinates,
  skyIntensity = 105,
  atmosphereOptions?: StudyAtmosphereOptions
): AnimeStudyRoomSkyState {
  const baseAstro = computeSolarJourneyAstronomy(date, effectiveHours, coords);
  const atmosphere = computeISTStudyAtmosphere(effectiveHours, skyIntensity, {
    date,
    latitude: coords.latitude,
    longitude: coords.longitude,
    ...atmosphereOptions,
  });

  // Align astronomical display & avatar lighting seamlessly with the real sunrise/sunset IST atmosphere
  const astro: SolarJourneyAstronomicalState = {
    ...baseAstro,
    effectiveHours: atmosphere.effectiveHours,
    solarAltitudeDeg: atmosphere.solarAltitudeDeg,
    sunriseHour: atmosphere.ephemeris.sunriseHour,
    solarNoonHour: atmosphere.ephemeris.solarNoonHour,
    sunsetHour: atmosphere.ephemeris.sunsetHour,
    dayProgress: atmosphere.sunWindowProgress,
    nightProgress: atmosphere.moonWindowProgress,
    moonVisible: atmosphere.moonVisibility > 0.02,
  };

  let phase: AnimeRoomPhase;
  switch (atmosphere.themeId) {
    case 'early-morning':
      phase = 'sunrise';
      break;
    case 'daytime':
      phase = effectiveHours < 11.5 ? 'morning' : effectiveHours < 14 ? 'midday' : 'afternoon';
      break;
    case 'evening':
      phase = 'sunset';
      break;
    case 'dusk':
      phase = 'twilight';
      break;
    case 'night':
    default:
      phase = 'night';
      break;
  }

  return {
    astro,
    phase,
    phaseLabel: atmosphere.themeLabel,
    themeId: atmosphere.themeId,
    atmosphere,
  };
}

/**
 * Generates deterministic anime clouds, starfield, distant Japanese mountain ridges,
 * valley city lights, floating golden dust motes, and coffee steam particles.
 */
export function createAnimeStudyRoomAssets(): AnimeStudyRoomSceneAssets {
  const rand = createSeededRandom(20261205);

  // Stars
  const stars: AnimeRoomStar[] = [];
  const starTints: RGB[] = [
    [255, 255, 255],
    [214, 232, 255],
    [255, 241, 214],
    [194, 219, 255],
  ];
  for (let i = 0; i < 190; i++) {
    stars.push({
      x: rand(),
      y: Math.pow(rand(), 1.25) * 0.76,
      radius: 0.55 + Math.pow(rand(), 2.8) * 1.9,
      baseAlpha: 0.25 + rand() * 0.75,
      twinkleSpeed: 0.9 + rand() * 2.5,
      phase: rand() * Math.PI * 2,
      tint: starTints[Math.floor(rand() * starTints.length)],
    });
  }

  // Makoto Shinkai style multi-puff anime cumulus clouds
  const clouds: AnimeRoomCloud[] = [];
  const cloudCount = 13;
  for (let i = 0; i < cloudCount; i++) {
    const layer = i < 4 ? 0 : i < 9 ? 1 : 2;
    const puffCount = 5 + Math.floor(rand() * 5);
    const puffs: { ox: number; oy: number; r: number }[] = [];
    for (let p = 0; p < puffCount; p++) {
      const frac = puffCount > 1 ? p / (puffCount - 1) : 0.5;
      const arch = Math.sin(frac * Math.PI);
      puffs.push({
        ox: (frac - 0.5) * 0.85 + (rand() - 0.5) * 0.14,
        oy: -arch * 0.34 + (rand() - 0.5) * 0.15,
        r: 0.22 + arch * 0.28 + rand() * 0.14,
      });
    }
    clouds.push({
      x: -0.15 + (i / cloudCount) * 1.35 + (rand() - 0.5) * 0.1,
      y:
        layer === 0
          ? 0.42 + rand() * 0.22
          : layer === 1
          ? 0.22 + rand() * 0.26
          : 0.11 + rand() * 0.22,
      width: (layer === 0 ? 0.17 : layer === 1 ? 0.24 : 0.30) + rand() * 0.08,
      height: (layer === 0 ? 0.055 : layer === 1 ? 0.08 : 0.105) + rand() * 0.03,
      speed: (layer === 0 ? 0.0022 : layer === 1 ? 0.004 : 0.0062) * (0.75 + rand() * 0.5),
      layer,
      puffs,
    });
  }

  // Layered distant Japanese-anime mountain silhouettes (3 depth planes)
  const buildRidge = (
    baseY: number,
    amp1: number,
    amp2: number,
    freq1: number,
    phase1: number,
    steps = 48
  ) => {
    const pts: { x: number; y: number }[] = [];
    for (let i = 0; i <= steps; i++) {
      const x = i / steps;
      const y =
        baseY -
        Math.abs(Math.sin(x * Math.PI * freq1 + phase1)) * amp1 -
        Math.sin(x * Math.PI * (freq1 * 2.35) + phase1 * 1.9) * amp2 -
        Math.cos(x * Math.PI * 5.2 + phase1) * (amp2 * 0.45);
      pts.push({ x, y: clamp(y, 0.52, 0.96) });
    }
    return pts;
  };

  const farMountainRidge = buildRidge(0.84, 0.135, 0.028, 2.1, 0.45);
  const midMountainRidge = buildRidge(0.89, 0.105, 0.025, 2.8, 1.85);
  const nearMountainRidge = buildRidge(0.94, 0.075, 0.018, 3.4, 3.1);

  // Distant valley city skyline lights
  const cityLights: AnimeCityLight[] = [];
  for (let i = 0; i < 165; i++) {
    const cluster = rand() < 0.72 ? (rand() < 0.5 ? 0.28 : 0.74) : 0.5;
    const x = clamp(cluster + (rand() - 0.5) * 0.52, 0.02, 0.98);
    const y = 0.87 + Math.pow(rand(), 0.8) * 0.11;
    cityLights.push({
      x,
      y,
      size: 0.9 + Math.pow(rand(), 2.2) * 2.2,
      warm: rand() < 0.76,
      twinklePhase: rand() * Math.PI * 2,
      twinkleSpeed: 0.7 + rand() * 2.2,
      isBeacon: rand() < 0.045,
      threshold: rand(),
    });
  }

  // Floating sunlit dust motes inside the study room
  const dustMotes: AnimeDustMote[] = [];
  for (let i = 0; i < 34; i++) {
    dustMotes.push({
      x: 0.15 + rand() * 0.72,
      y: 0.18 + rand() * 0.75,
      r: 0.8 + rand() * 1.7,
      vx: (rand() - 0.35) * 0.008,
      vy: -(0.003 + rand() * 0.007),
      phase: rand() * Math.PI * 2,
    });
  }

  // Coffee mug rising steam wisps
  const steam: AnimeSteamParticle[] = [];
  for (let i = 0; i < 10; i++) {
    steam.push({
      age: rand() * 5.2,
      life: 4.0 + rand() * 2.4,
      ox: (rand() - 0.5) * 0.012,
      drift: (rand() - 0.45) * 0.018,
      radius: 0.008 + rand() * 0.014,
      freq: 1.4 + rand() * 1.6,
    });
  }

  // Lightweight exterior rainfall streaks & panoramic window glass condensation droplets
  const rainStreaks: AnimeRainStreak[] = [];
  for (let i = 0; i < 82; i++) {
    rainStreaks.push({
      x: rand(),
      y: rand(),
      len: 0.032 + rand() * 0.058,
      speed: 0.95 + rand() * 0.95,
      alpha: 0.22 + rand() * 0.45,
    });
  }

  const glassDrops: AnimeWindowGlassDrop[] = [];
  for (let i = 0; i < 36; i++) {
    glassDrops.push({
      x: 0.04 + rand() * 0.92,
      y: rand(),
      r: 1.15 + rand() * 1.95,
      speed: 0.014 + rand() * 0.038,
      wobblePhase: rand() * Math.PI * 2,
    });
  }

  return {
    stars,
    clouds,
    cityLights,
    dustMotes,
    steam,
    rainStreaks,
    glassDrops,
    farMountainRidge,
    midMountainRidge,
    nearMountainRidge,
  };
}

/**
 * Extracts a pixel-accurate transparent panoramic window cutout from the generated 4K
 * Japanese anime study-room image. Uses multi-seed flood-fill + anti-aliased edge feathering
 * strictly confined to the 3 panoramic window glass panes so the student (dark-brown skin,
 * hair, sunglasses), monstera leaves, bookshelves, desk, and dark mullions stay 100% crisp.
 */
export function buildTransparentWindowRoomCanvas(
  img: HTMLImageElement
): HTMLCanvasElement {
  const w = img.naturalWidth || 1376;
  const h = img.naturalHeight || 768;
  const off = document.createElement('canvas');
  off.width = w;
  off.height = h;
  const ctx = off.getContext('2d', { willReadFrequently: true });
  if (!ctx) return off;

  ctx.drawImage(img, 0, 0, w, h);
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;

  const minX = Math.floor(w * WINDOW_BOUNDS_NORM.left);
  const maxX = Math.ceil(w * WINDOW_BOUNDS_NORM.right);
  const minY = Math.floor(h * WINDOW_BOUNDS_NORM.top);
  const maxY = Math.ceil(h * WINDOW_BOUNDS_NORM.bottom);

  // Classify sky-glass pixels strictly inside the panoramic window frame:
  // In anime_study_room_main_1796480431613.jpg, the glass panes are uniform bright pale cyan-white
  // (R ~185-235, G ~215-248, B ~235-255, B >= R + 6, high luminance, cool hue).
  // Nothing inside the room in that upper rectangle matches (plants are green G>B, hair/mullions
  // are dark, skin is rich dark brown R>G>B, wood is warm R>B).
  const isGlassPixel = (idx: number): boolean => {
    const r = d[idx];
    const g = d[idx + 1];
    const b = d[idx + 2];
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    const isBrightSkyBlue =
      b >= 198 &&
      g >= 182 &&
      r >= 150 &&
      b >= r + 6 &&
      b >= g - 4 &&
      lum >= 185;
    // Also catch anti-aliased inner glass rim pixels that are clearly cool sky-tinted
    const isNearWhiteSky = r >= 218 && g >= 228 && b >= 236 && b >= r;
    return isBrightSkyBlue || isNearWhiteSky;
  };

  // Flood-fill from multiple seeds in all 3 panes + also detect enclosed glass holes
  // inside the monstera leaves (left pane) and behind the student's head/shoulders.
  const mask = new Uint8Array(w * h);
  const stack: number[] = [];

  const trySeed = (sx: number, sy: number) => {
    const x = clamp(Math.floor(sx), minX, maxX - 1);
    const y = clamp(Math.floor(sy), minY, maxY - 1);
    const p = y * w + x;
    if (!mask[p] && isGlassPixel(p * 4)) {
      mask[p] = 1;
      stack.push(p);
    }
  };

  // Scan a coarse grid inside the window frame to catch all 3 panes AND monstera leaf cutouts
  for (let gy = minY + 4; gy < maxY - 4; gy += 6) {
    for (let gx = minX + 4; gx < maxX - 4; gx += 6) {
      trySeed(gx, gy);
    }
  }

  while (stack.length > 0) {
    const p = stack.pop()!;
    const x = p % w;
    const y = (p - x) / w;

    if (x > minX) {
      const n = p - 1;
      if (!mask[n] && isGlassPixel(n * 4)) {
        mask[n] = 1;
        stack.push(n);
      }
    }
    if (x < maxX - 1) {
      const n = p + 1;
      if (!mask[n] && isGlassPixel(n * 4)) {
        mask[n] = 1;
        stack.push(n);
      }
    }
    if (y > minY) {
      const n = p - w;
      if (!mask[n] && isGlassPixel(n * 4)) {
        mask[n] = 1;
        stack.push(n);
      }
    }
    if (y < maxY - 1) {
      const n = p + w;
      if (!mask[n] && isGlassPixel(n * 4)) {
        mask[n] = 1;
        stack.push(n);
      }
    }
  }

  // Apply transparent cutout + 1px soft edge feather & blue-spill neutralization
  for (let y = minY; y < maxY; y++) {
    for (let x = minX; x < maxX; x++) {
      const p = y * w + x;
      const idx = p * 4;
      if (mask[p]) {
        d[idx + 3] = 0;
      } else {
        // Check 4-neighbors for anti-aliased edge feathering
        let glassNeighbors = 0;
        if (x > minX && mask[p - 1]) glassNeighbors++;
        if (x < maxX - 1 && mask[p + 1]) glassNeighbors++;
        if (y > minY && mask[p - w]) glassNeighbors++;
        if (y < maxY - 1 && mask[p + w]) glassNeighbors++;

        if (glassNeighbors > 0) {
          const r = d[idx];
          const g = d[idx + 1];
          const b = d[idx + 2];
          // If this edge pixel has pale sky-blue fringe, soften alpha and neutralize blue cast
          if (b > r + 14 && b > 140) {
            d[idx + 3] = Math.round(255 * (1 - glassNeighbors * 0.2));
            d[idx + 2] = Math.min(b, Math.round((r + g) * 0.52));
          }
        }
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
  return off;
}

/**
 * Computes object-cover draw rectangle for the 1376x768 anime study room on any viewport.
 */
function computeCoverRect(
  viewportW: number,
  viewportH: number,
  imgW: number,
  imgH: number
): { dx: number; dy: number; dw: number; dh: number } {
  const viewRatio = viewportW / Math.max(1, viewportH);
  const imgRatio = imgW / Math.max(1, imgH);
  if (viewRatio > imgRatio) {
    const dw = viewportW;
    const dh = viewportW / imgRatio;
    return { dx: 0, dy: (viewportH - dh) * 0.5, dw, dh };
  }
  const dh = viewportH;
  const dw = viewportH * imgRatio;
  return { dx: (viewportW - dw) * 0.5, dy: 0, dw, dh };
}

export interface ISTLiveClockState extends ISTClockSnapshot {
  dateLabel: string;
}

/**
 * Computes exact, real-time India Standard Time (Asia/Kolkata) using Date & Intl.DateTimeFormat.
 * Never freezes, never drifts, and works identically across every OS timezone.
 */
export function getCurrentISTClockState(nowEpochMs?: number): ISTLiveClockState {
  const date = typeof nowEpochMs === 'number' ? new Date(nowEpochMs) : new Date();
  const snap = getISTClockSnapshot(date);
  return {
    ...snap,
    dateLabel: `${snap.fullDateLabel} · IST`,
  };
}

// Reusable offscreen scratch canvas for stamping the boy's foreground head & hair over the live clock
// with exact lighting match so the boy always appears in front of the clock with true 3D depth.
let boyForegroundScratchCanvas: HTMLCanvasElement | null = null;

function stampForegroundBoyOverClock(
  ctx: CanvasRenderingContext2D,
  roomLayer: HTMLCanvasElement | HTMLImageElement,
  cover: { dx: number; dy: number; dw: number; dh: number },
  imgW: number,
  imgH: number,
  roomMultiplyColor: RGB | null
): void {
  // Normalized box enclosing the boy's head, hair spikes, sunglasses, and upper shoulders inside the window
  // (Strictly between the two vertical window mullions 0.374 and 0.620 above ny=0.618!)
  const nx0 = 0.448;
  const ny0 = 0.464;
  const nx1 = 0.610;
  const ny1 = 0.626;

  const sx = Math.floor(nx0 * imgW);
  const sy = Math.floor(ny0 * imgH);
  const sw = Math.max(1, Math.ceil((nx1 - nx0) * imgW));
  const sh = Math.max(1, Math.ceil((ny1 - ny0) * imgH));

  const dx = cover.dx + (sx / imgW) * cover.dw;
  const dy = cover.dy + (sy / imgH) * cover.dh;
  const dw = (sw / imgW) * cover.dw;
  const dh = (sh / imgH) * cover.dh;

  if (dw <= 1 || dh <= 1) return;

  if (!roomMultiplyColor) {
    ctx.drawImage(roomLayer, sx, sy, sw, sh, dx, dy, dw, dh);
    return;
  }

  if (!boyForegroundScratchCanvas) {
    boyForegroundScratchCanvas = document.createElement('canvas');
  }
  const targetW = Math.max(1, Math.min(512, Math.ceil(dw * 1.25)));
  const targetH = Math.max(1, Math.min(512, Math.ceil(dh * 1.25)));
  if (
    boyForegroundScratchCanvas.width !== targetW ||
    boyForegroundScratchCanvas.height !== targetH
  ) {
    boyForegroundScratchCanvas.width = targetW;
    boyForegroundScratchCanvas.height = targetH;
  }

  const bCtx = boyForegroundScratchCanvas.getContext('2d');
  if (!bCtx) {
    ctx.drawImage(roomLayer, sx, sy, sw, sh, dx, dy, dw, dh);
    return;
  }

  bCtx.clearRect(0, 0, targetW, targetH);
  bCtx.globalCompositeOperation = 'source-over';
  bCtx.drawImage(roomLayer, sx, sy, sw, sh, 0, 0, targetW, targetH);

  // Apply the exact same room ambient multiply tint as Layer 3A
  bCtx.globalCompositeOperation = 'multiply';
  bCtx.fillStyle = rgbStr(roomMultiplyColor);
  bCtx.fillRect(0, 0, targetW, targetH);

  // Restore exact pixel-accurate hair-strand alpha mask from roomLayer
  bCtx.globalCompositeOperation = 'destination-in';
  bCtx.drawImage(roomLayer, sx, sy, sw, sh, 0, 0, targetW, targetH);

  ctx.drawImage(boyForegroundScratchCanvas, 0, 0, targetW, targetH, dx, dy, dw, dh);
}

/**
 * Computes the live pixel bounding box of the wallpaper IST clock in viewport coordinates.
 * Default placement anchors behind the anime boy; custom placement allows moving anywhere on screen.
 */
export function computeStudyClockScreenRect(
  viewportW: number,
  viewportH: number,
  settings: Pick<
    AnimeStudyRoomSettings,
    'clockUseCustomPos' | 'clockPosX' | 'clockPosY' | 'clockScale'
  >,
  imgW = 1376,
  imgH = 768
): ClockScreenRect {
  const cover = computeCoverRect(viewportW, viewportH, imgW, imgH);
  const scale = clamp(settings.clockScale ?? 1.0, 0.35, 2.2);
  const baseFontSize = Math.max(26, Math.min(132, cover.dh * 0.132));
  const clockFontSize = clamp(baseFontSize * scale, 18, Math.min(280, viewportW * 0.24));

  const digitSlotW = clockFontSize * 0.63;
  const colonSlotW = clockFontSize * 0.34;
  const totalClockW = digitSlotW * 6 + colonSlotW * 2;
  const padX = Math.max(14, clockFontSize * 0.22);
  const padTop = Math.max(10, clockFontSize * 0.18);
  const padBottom = Math.max(22, clockFontSize * 0.46);

  const panelW = totalClockW + padX * 2;
  const panelH = clockFontSize + padTop + padBottom;

  const cx = settings.clockUseCustomPos
    ? clamp(settings.clockPosX, 0.06, 0.94) * viewportW
    : cover.dx + 0.502 * cover.dw;
  const cy = settings.clockUseCustomPos
    ? clamp(settings.clockPosY, 0.07, 0.91) * viewportH
    : cover.dy + 0.398 * cover.dh;

  return {
    cx,
    cy,
    x: cx - panelW * 0.5,
    y: cy - clockFontSize * 0.5 - padTop,
    width: panelW,
    height: panelH,
  };
}

/**
 * Draws the transparent India Standard Time (Asia/Kolkata) Live Digital Clock
 * directly integrated into the panoramic sky behind the anime boy.
 * Borderless and box-free so clouds, sunlight, rain, and stars stay completely visible,
 * with 4 typographic styles, smooth per-second digit transitions, and full drag/resize support.
 */
function drawOversizedWindowISTClock(
  ctx: CanvasRenderingContext2D,
  viewportW: number,
  viewportH: number,
  cover: { dx: number; dy: number; dw: number; dh: number },
  atmosphere: StudyRoomAtmosphereState,
  settings: AnimeStudyRoomSettings,
  reducedMotion: boolean
): ClockScreenRect {
  const { dw, dh } = cover;
  const ist = getISTClockSnapshot();
  const px = Math.max(0.55, dw / 1376);
  const scale = clamp(settings.clockScale ?? 1.0, 0.35, 2.2);
  const masterOpacity = clamp((settings.clockOpacity ?? 78) / 100, 0.15, 1.0);
  const clockStyle = settings.clockStyle || 'glass-modern';

  const rect = computeStudyClockScreenRect(viewportW, viewportH, settings);
  const centerX = rect.cx;
  const clockCenterY = rect.cy;

  const baseFontSize = Math.max(26, Math.min(132, dh * 0.132));
  const clockFontSize = clamp(baseFontSize * scale, 18, Math.min(280, viewportW * 0.24));
  const dateLineY = clockCenterY + clockFontSize * 0.72;

  const { themeId } = atmosphere;
  const primaryGlowCol = atmosphere.themeDef.cssVars.clockGlowColor;
  const textTint = atmosphere.themeDef.cssVars.clockTextColor;
  const isBrightSky =
    (themeId === 'daytime' || themeId === 'early-morning') &&
    atmosphere.activeWeatherMode !== 'rainy' &&
    atmosphere.activeWeatherMode !== 'storm';
  const isNightOrDusk = themeId === 'night' || themeId === 'dusk';

  const msFrac = ist.milliseconds / 1000;
  const transitionDuration = 0.24;
  const slideT =
    reducedMotion
      ? 1.0
      : msFrac < transitionDuration
      ? smoothstep(0, transitionDuration, msFrac)
      : 1.0;

  ctx.save();
  ctx.globalAlpha = masterOpacity;

  // 1. Fully Transparent Background (zero opaque box — only a feather-soft ambient contrast breath on bright skies)
  if (isBrightSky && masterOpacity > 0.25) {
    const auraGrad = ctx.createRadialGradient(
      centerX,
      clockCenterY + clockFontSize * 0.12,
      rect.height * 0.08,
      centerX,
      clockCenterY + clockFontSize * 0.12,
      rect.width * 0.56
    );
    auraGrad.addColorStop(0, 'rgba(6, 14, 30, 0.14)');
    auraGrad.addColorStop(0.6, 'rgba(8, 16, 34, 0.05)');
    auraGrad.addColorStop(1, 'rgba(8, 16, 34, 0)');
    ctx.fillStyle = auraGrad;
    ctx.beginPath();
    ctx.ellipse(
      centerX,
      clockCenterY + clockFontSize * 0.12,
      rect.width * 0.56,
      rect.height * 0.58,
      0,
      0,
      Math.PI * 2
    );
    ctx.fill();
  }

  // 2. Animated Live Digital Clock ("HH:MM:SS") tailored to selected Clock Style
  const fontSpec =
    clockStyle === 'minimal-editorial'
      ? `300 ${clockFontSize.toFixed(1)}px "Plus Jakarta Sans", "Inter", system-ui, sans-serif`
      : clockStyle === 'classic-mono'
      ? `700 ${clockFontSize.toFixed(1)}px "JetBrains Mono", ui-monospace, monospace`
      : `800 ${clockFontSize.toFixed(1)}px "JetBrains Mono", "Inter", system-ui, monospace`;

  ctx.font = fontSpec;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const currChars = [
    ist.hours12Str[0],
    ist.hours12Str[1],
    ':',
    ist.mmStr[0],
    ist.mmStr[1],
    ':',
    ist.ssStr[0],
    ist.ssStr[1],
  ];
  const prevChars = [
    ist.prevHours12Str[0],
    ist.prevHours12Str[1],
    ':',
    ist.prevMmStr[0],
    ist.prevMmStr[1],
    ':',
    ist.prevSsStr[0],
    ist.prevSsStr[1],
  ];

  const digitSlotW = clockFontSize * 0.63;
  const colonSlotW = clockFontSize * 0.34;
  const slotWidths = currChars.map(ch => (ch === ':' ? colonSlotW : digitSlotW));
  const totalClockW = slotWidths.reduce((acc, w) => acc + w, 0);
  const amPmFontSize = Math.max(10, clockFontSize * 0.23);
  const amPmSlotW = amPmFontSize * 1.68;
  const combinedClockW = totalClockW + amPmSlotW;

  // Adaptive gradient ensuring crisp readability in every lighting condition & weather
  const numGrad = ctx.createLinearGradient(
    centerX,
    clockCenterY - clockFontSize * 0.54,
    centerX,
    clockCenterY + clockFontSize * 0.54
  );
  if (clockStyle === 'neon-glow') {
    numGrad.addColorStop(0, '#ffffff');
    numGrad.addColorStop(0.5, isNightOrDusk ? '#bae6fd' : '#fef08a');
    numGrad.addColorStop(1, isNightOrDusk ? '#38bdf8' : '#fb923c');
  } else if (themeId === 'early-morning') {
    numGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    numGrad.addColorStop(0.55, 'rgba(255, 248, 232, 0.92)');
    numGrad.addColorStop(1, 'rgba(254, 215, 146, 0.88)');
  } else if (themeId === 'evening') {
    numGrad.addColorStop(0, 'rgba(255, 255, 255, 0.96)');
    numGrad.addColorStop(0.55, 'rgba(255, 241, 224, 0.92)');
    numGrad.addColorStop(1, 'rgba(253, 186, 134, 0.88)');
  } else if (themeId === 'dusk') {
    numGrad.addColorStop(0, 'rgba(255, 255, 255, 0.95)');
    numGrad.addColorStop(0.55, 'rgba(245, 236, 255, 0.90)');
    numGrad.addColorStop(1, 'rgba(216, 180, 254, 0.86)');
  } else if (themeId === 'night') {
    numGrad.addColorStop(0, 'rgba(248, 252, 255, 0.96)');
    numGrad.addColorStop(0.55, 'rgba(224, 242, 254, 0.90)');
    numGrad.addColorStop(1, 'rgba(147, 197, 253, 0.85)');
  } else {
    numGrad.addColorStop(0, 'rgba(255, 255, 255, 0.97)');
    numGrad.addColorStop(0.55, 'rgba(240, 249, 255, 0.92)');
    numGrad.addColorStop(1, 'rgba(186, 230, 253, 0.88)');
  }

  const drawSingleClockChar = (
    ch: string,
    x: number,
    y: number,
    alpha: number,
    extraGlow = 0,
    isSecondsSlot = false
  ) => {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha * masterOpacity, 0, 1);

    ctx.lineJoin = 'round';
    ctx.strokeStyle = isBrightSky ? 'rgba(6, 14, 30, 0.50)' : 'rgba(4, 10, 24, 0.44)';
    ctx.lineWidth = Math.max(1.5, (clockStyle === 'minimal-editorial' ? 2.0 : 3.2) * px * scale);
    ctx.strokeText(ch, x, y);

    const glowBase =
      clockStyle === 'neon-glow'
        ? 30
        : clockStyle === 'minimal-editorial'
        ? 12
        : isNightOrDusk
        ? 24
        : 17;
    ctx.shadowColor = primaryGlowCol;
    ctx.shadowBlur = (glowBase + extraGlow * 14) * px;
    ctx.fillStyle = isSecondsSlot && clockStyle === 'classic-mono' ? textTint : numGrad;
    ctx.fillText(ch, x, y);

    ctx.shadowBlur = 6 * px;
    ctx.fillText(ch, x, y);
    ctx.restore();
  };

  let cursorX = centerX - combinedClockW * 0.5;
  for (let i = 0; i < currChars.length; i++) {
    const slotW = slotWidths[i];
    const charX = cursorX + slotW * 0.5;
    const ch = currChars[i];
    const prevCh = prevChars[i];
    const isSecondsSlot = i >= 6;

    if (ch === ':') {
      const colonPulse = reducedMotion ? 0.84 : 0.52 + 0.48 * Math.sin(msFrac * Math.PI * 2);
      drawSingleClockChar(':', charX, clockCenterY - clockFontSize * 0.04, colonPulse, 0.25, false);
    } else if (ch !== prevCh && slideT < 0.999) {
      const slideDist = clockFontSize * 0.30;
      const outY = clockCenterY - slideT * slideDist;
      const inY = clockCenterY + (1 - slideT) * slideDist;
      drawSingleClockChar(prevCh, charX, outY, 1 - slideT, 0, isSecondsSlot);
      drawSingleClockChar(ch, charX, inY, slideT, 1 - slideT, isSecondsSlot);
    } else {
      drawSingleClockChar(ch, charX, clockCenterY, 1, 0, isSecondsSlot);
    }

    cursorX += slotW;
  }

  // Crisp 12-hour AM / PM period badge aligned beside seconds
  ctx.save();
  ctx.font = `700 ${amPmFontSize.toFixed(1)}px "Plus Jakarta Sans", "Inter", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const amPmX = cursorX + amPmSlotW * 0.54;
  const amPmY = clockCenterY + clockFontSize * 0.16;
  ctx.globalAlpha = 0.92 * masterOpacity;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = isBrightSky ? 'rgba(6, 14, 30, 0.52)' : 'rgba(4, 10, 24, 0.48)';
  ctx.lineWidth = Math.max(1.2, 2.2 * px * scale);
  ctx.strokeText(ist.period, amPmX, amPmY);
  ctx.shadowColor = primaryGlowCol;
  ctx.shadowBlur = 10 * px;
  ctx.fillStyle = textTint;
  ctx.fillText(ist.period, amPmX, amPmY);
  ctx.restore();

  // 3. Animated Second Progress Hairline + Full Weekday, Date & IST directly beneath
  const deckW = combinedClockW * 0.88;
  const trackY = clockCenterY + clockFontSize * 0.50;

  ctx.strokeStyle = 'rgba(255, 255, 255, 0.18)';
  ctx.lineWidth = 1.4 * px;
  ctx.beginPath();
  ctx.moveTo(centerX - deckW * 0.5, trackY);
  ctx.lineTo(centerX + deckW * 0.5, trackY);
  ctx.stroke();

  const secProgress = (ist.seconds + (reducedMotion ? 0 : msFrac)) / 60;
  const activeBarW = deckW * clamp(secProgress, 0.015, 1);
  ctx.save();
  ctx.shadowColor = primaryGlowCol;
  ctx.shadowBlur = 9 * px;
  ctx.strokeStyle = primaryGlowCol;
  ctx.lineWidth = 2.0 * px;
  ctx.beginPath();
  ctx.moveTo(centerX - deckW * 0.5, trackY);
  ctx.lineTo(centerX - deckW * 0.5 + activeBarW, trackY);
  ctx.stroke();
  ctx.restore();

  const dateFontSize = Math.max(9.5, Math.min(22, clockFontSize * 0.165));
  ctx.font = `600 ${dateFontSize.toFixed(1)}px "Plus Jakarta Sans", "Inter", system-ui, sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';

  const dateDisplay = `${ist.fullDateLabel.toUpperCase()}  ·  IST`;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(5, 11, 24, 0.52)';
  ctx.lineWidth = Math.max(1.3, 2.4 * px);
  ctx.strokeText(dateDisplay, centerX, dateLineY);

  ctx.shadowColor = primaryGlowCol;
  ctx.shadowBlur = 9 * px;
  ctx.fillStyle = textTint;
  ctx.globalAlpha = 0.94 * masterOpacity;
  ctx.fillText(dateDisplay, centerX, dateLineY);
  ctx.restore();

  ctx.restore();
  return rect;
}

/**
 * Draws a sleek minimalist matte-black & brushed-brass architect study desk lamp
 * resting naturally on the open wooden desk edge between the pencil cup and boy's workspace.
 * Unobtrusive by day; becomes the glowing centerpiece fixture at Dusk and Night.
 */
function drawNighttimeDeskLampHardware(
  ctx: CanvasRenderingContext2D,
  cover: { dx: number; dy: number; dw: number; dh: number },
  deskLampStrength: number
): void {
  const { dx, dy, dw, dh } = cover;
  const px = Math.max(0.55, dw / 1376);

  // Anchored cleanly on the clear desk surface behind the open notebook & right of the laptop
  const baseX = dx + 0.406 * dw;
  const baseY = dy + 0.794 * dh;
  const jointX = dx + 0.398 * dw;
  const jointY = dy + 0.728 * dh;
  const headX = dx + 0.432 * dw;
  const headY = dy + 0.706 * dh;

  ctx.save();

  // Grounded desk contact shadow under lamp base
  ctx.fillStyle = 'rgba(4, 6, 12, 0.42)';
  ctx.beginPath();
  ctx.ellipse(baseX + 2 * px, baseY + 3 * px, 20 * px, 6.5 * px, 0, 0, Math.PI * 2);
  ctx.fill();

  // Heavy anodized circular base
  const baseGrad = ctx.createLinearGradient(baseX - 18 * px, baseY, baseX + 18 * px, baseY);
  baseGrad.addColorStop(0, '#181c24');
  baseGrad.addColorStop(0.5, '#343b4a');
  baseGrad.addColorStop(1, '#12151c');
  ctx.fillStyle = baseGrad;
  ctx.beginPath();
  ctx.ellipse(baseX, baseY, 17 * px, 5.2 * px, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(212, 178, 124, 0.32)';
  ctx.lineWidth = 0.9 * px;
  ctx.stroke();

  // Articulated slender architect stem (lower + upper arm)
  ctx.strokeStyle = '#1f242f';
  ctx.lineWidth = 3.2 * px;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(baseX, baseY - 2 * px);
  ctx.lineTo(jointX, jointY);
  ctx.lineTo(headX, headY);
  ctx.stroke();

  // Brushed brass elbow accent joint
  ctx.fillStyle = '#c8a468';
  ctx.beginPath();
  ctx.arc(jointX, jointY, 2.7 * px, 0, Math.PI * 2);
  ctx.fill();

  // Conical matte-black & warm brass-lined lamp shade tilted toward the notebook, boy & laptop
  ctx.save();
  ctx.translate(headX, headY);
  ctx.rotate(0.46);

  // Outer hood
  const hoodGrad = ctx.createLinearGradient(-12 * px, -6 * px, 14 * px, 10 * px);
  hoodGrad.addColorStop(0, '#2a303d');
  hoodGrad.addColorStop(0.55, '#171b24');
  hoodGrad.addColorStop(1, '#0e1118');
  ctx.fillStyle = hoodGrad;
  ctx.beginPath();
  ctx.moveTo(-6 * px, -4 * px);
  ctx.lineTo(6 * px, -4 * px);
  ctx.lineTo(15 * px, 11 * px);
  ctx.lineTo(-15 * px, 11 * px);
  ctx.closePath();
  ctx.fill();

  // Warm illuminated inner shade rim when desk lamp is switched on (Dusk / Night)
  const bulbGlow = clamp(deskLampStrength, 0, 1);
  ctx.fillStyle =
    bulbGlow > 0.05
      ? `rgba(255, 224, 152, ${(0.25 + bulbGlow * 0.75).toFixed(3)})`
      : 'rgba(180, 162, 130, 0.30)';
  ctx.beginPath();
  ctx.ellipse(0, 11 * px, 14.5 * px, 3.6 * px, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

/**
 * Renders the warm tungsten study desk lamp as the PRIMARY light source during Dusk & Night:
 * casts a rich volumetric light cone and warm golden bounce illumination onto the anime boy,
 * open study notebook, desk books, and photorealistic laptop.
 */
function drawNighttimeDeskLampPrimaryLight(
  ctx: CanvasRenderingContext2D,
  cover: { dx: number; dy: number; dw: number; dh: number },
  deskLampStrength: number,
  elapsedSec: number,
  lightingFactor: number,
  reducedMotion: boolean
): void {
  const lampPower = clamp(deskLampStrength, 0, 1) * clamp(0.4 + lightingFactor * 0.6, 0.4, 1);
  if (lampPower <= 0.02) return;

  const { dx, dy, dw, dh } = cover;
  const px = Math.max(0.55, dw / 1376);
  const headX = dx + 0.436 * dw;
  const headY = dy + 0.718 * dh;

  // Imperceptible organic filament warmth breathing (completely steady when reducedMotion is enabled)
  const filamentPulse = reducedMotion ? 1.0 : 0.97 + 0.03 * Math.sin(elapsedSec * 1.45);
  const p = lampPower * filamentPulse;

  ctx.save();
  ctx.globalCompositeOperation = 'screen';

  // 1. Incandescent bulb hotspot right under the shade
  const bulbGrad = ctx.createRadialGradient(headX, headY, 0, headX, headY, 34 * px);
  bulbGrad.addColorStop(0, `rgba(255, 246, 214, ${(0.88 * p).toFixed(3)})`);
  bulbGrad.addColorStop(0.35, `rgba(255, 198, 108, ${(0.48 * p).toFixed(3)})`);
  bulbGrad.addColorStop(1, 'rgba(255, 168, 72, 0)');
  ctx.fillStyle = bulbGrad;
  ctx.beginPath();
  ctx.arc(headX, headY, 34 * px, 0, Math.PI * 2);
  ctx.fill();

  // 2. Volumetric downward tungsten light cone onto the desk, notebook, laptop & boy's hands
  const coneGrad = ctx.createLinearGradient(headX, headY, dx + 0.48 * dw, dy + 0.98 * dh);
  coneGrad.addColorStop(0, `rgba(255, 224, 152, ${(0.44 * p).toFixed(3)})`);
  coneGrad.addColorStop(0.42, `rgba(255, 186, 98, ${(0.24 * p).toFixed(3)})`);
  coneGrad.addColorStop(0.82, `rgba(255, 156, 72, ${(0.10 * p).toFixed(3)})`);
  coneGrad.addColorStop(1, 'rgba(255, 148, 64, 0)');
  ctx.fillStyle = coneGrad;
  ctx.beginPath();
  ctx.moveTo(headX - 10 * px, headY);
  ctx.lineTo(headX + 14 * px, headY + 3 * px);
  ctx.lineTo(dx + 0.67 * dw, dy + 0.99 * dh);
  ctx.lineTo(dx + 0.24 * dw, dy + 0.99 * dh);
  ctx.closePath();
  ctx.fill();

  // 3. Broad warm pool illuminating the open notebook, wooden desk surface, and photorealistic laptop
  const deskPoolX = dx + 0.465 * dw;
  const deskPoolY = dy + 0.875 * dh;
  const deskPoolR = dw * 0.27;
  const deskGrad = ctx.createRadialGradient(deskPoolX, deskPoolY, deskPoolR * 0.08, deskPoolX, deskPoolY, deskPoolR);
  deskGrad.addColorStop(0, `rgba(255, 206, 128, ${(0.34 * p).toFixed(3)})`);
  deskGrad.addColorStop(0.48, `rgba(255, 174, 88, ${(0.18 * p).toFixed(3)})`);
  deskGrad.addColorStop(1, 'rgba(255, 148, 64, 0)');
  ctx.fillStyle = deskGrad;
  ctx.beginPath();
  ctx.ellipse(deskPoolX, deskPoolY, deskPoolR * 1.15, deskPoolR * 0.52, 0, 0, Math.PI * 2);
  ctx.fill();

  // 4. Warm cinematic key-light bounce on the boy's hoodie, shoulders, books & cheek
  const boyBounceX = dx + 0.518 * dw;
  const boyBounceY = dy + 0.69 * dh;
  const boyBounceR = dw * 0.175;
  const boyGrad = ctx.createRadialGradient(boyBounceX, boyBounceY, boyBounceR * 0.06, boyBounceX, boyBounceY, boyBounceR);
  boyGrad.addColorStop(0, `rgba(255, 198, 122, ${(0.24 * p).toFixed(3)})`);
  boyGrad.addColorStop(0.55, `rgba(255, 164, 86, ${(0.11 * p).toFixed(3)})`);
  boyGrad.addColorStop(1, 'rgba(255, 148, 64, 0)');
  ctx.fillStyle = boyGrad;
  ctx.beginPath();
  ctx.ellipse(boyBounceX, boyBounceY, boyBounceR * 1.05, boyBounceR * 1.18, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.restore();
}

/**
 * Enhances the books, plants, wooden desk surface, notebook pages, and directional contact shadows
 * to create a rich, realistic, peaceful anime study-room environment.
 */
function drawEnhancedRoomEnvironmentDetails(
  ctx: CanvasRenderingContext2D,
  cover: { dx: number; dy: number; dw: number; dh: number },
  solarAltDeg: number,
  dayProgress: number,
  elapsedSec: number,
  ledFactor: number
): void {
  const { dx, dy, dw, dh } = cover;
  const px = Math.max(0.55, dw / 1376);
  const dayFactor = smoothstep(-3, 18, solarAltDeg);
  const goldenFactor =
    smoothstep(-3, 5, solarAltDeg) * (1 - smoothstep(14, 28, solarAltDeg));
  const nightFactor = 1 - smoothstep(-6, 8, solarAltDeg);

  // Subtle horizontal shadow shift based on Sun position across the panoramic window
  const sunShiftX = (0.5 - clamp(dayProgress, 0.1, 0.9)) * dw * 0.012;

  ctx.save();

  // 1. Directional Contact Shadows under Desk & Shelf Objects (Pencil Cup, Notebook, Plant Pot, Coffee Mug, Books)
  const contactShadows = [
    { nx: 0.148, ny: 0.808, rx: 0.032, ry: 0.008, alpha: 0.42 }, // Left monstera ceramic pot base
    { nx: 0.262, ny: 0.810, rx: 0.044, ry: 0.007, alpha: 0.38 }, // Left horizontal book stack
    { nx: 0.365, ny: 0.816, rx: 0.018, ry: 0.006, alpha: 0.48 }, // Dark pencil holder cup on desk
    { nx: 0.417, ny: 0.834, rx: 0.034, ry: 0.006, alpha: 0.38 }, // Upper small notepad on desk
    { nx: 0.468, ny: 0.906, rx: 0.062, ry: 0.010, alpha: 0.46 }, // Open study notebook on desk
    { nx: 0.743, ny: 0.808, rx: 0.022, ry: 0.007, alpha: 0.45 }, // Warm coffee mug on right shelf
    { nx: 0.834, ny: 0.812, rx: 0.065, ry: 0.008, alpha: 0.40 }, // Right shelf Algorithms/AI books
  ];

  for (let i = 0; i < contactShadows.length; i++) {
    const cs = contactShadows[i];
    const cx = dx + cs.nx * dw + sunShiftX * 0.45;
    const cy = dy + cs.ny * dh;
    const rx = Math.max(3, cs.rx * dw);
    const ry = Math.max(2, cs.ry * dh);
    const sGrad = ctx.createRadialGradient(cx, cy, 1, cx, cy, rx);
    const a = cs.alpha * (0.65 + 0.35 * dayFactor);
    sGrad.addColorStop(0, `rgba(12, 6, 2, ${a.toFixed(3)})`);
    sGrad.addColorStop(0.65, `rgba(16, 8, 3, ${(a * 0.45).toFixed(3)})`);
    sGrad.addColorStop(1, 'rgba(16, 8, 3, 0)');
    ctx.fillStyle = sGrad;
    ctx.beginPath();
    ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // 2. Polished Oak Study Desk Specular Sky/Sunlight Reflection & Warm Wood Depth
  const deskCenterX = dx + 0.395 * dw;
  const deskCenterY = dy + 0.875 * dh;
  const gentleSunBreathe = 0.86 + 0.14 * Math.sin(elapsedSec * 0.45);
  const deskSheenGrad = ctx.createRadialGradient(
    deskCenterX - sunShiftX * 1.6,
    deskCenterY - dh * 0.03,
    4,
    deskCenterX,
    deskCenterY,
    dw * 0.19
  );
  if (goldenFactor > 0.2) {
    deskSheenGrad.addColorStop(
      0,
      `rgba(255, 196, 112, ${(0.16 * goldenFactor * gentleSunBreathe).toFixed(3)})`
    );
  } else if (dayFactor > 0.25) {
    deskSheenGrad.addColorStop(
      0,
      `rgba(224, 242, 254, ${(0.11 * dayFactor * gentleSunBreathe).toFixed(3)})`
    );
  } else {
    deskSheenGrad.addColorStop(
      0,
      `rgba(255, 184, 108, ${(0.09 * ledFactor * nightFactor).toFixed(3)})`
    );
  }
  deskSheenGrad.addColorStop(1, 'rgba(255, 200, 140, 0)');
  ctx.fillStyle = deskSheenGrad;
  ctx.beginPath();
  ctx.moveTo(dx + 0.335 * dw, dy + 0.795 * dh);
  ctx.lineTo(dx + 0.545 * dw, dy + 0.795 * dh);
  ctx.lineTo(dx + 0.585 * dw, dy + 0.952 * dh);
  ctx.lineTo(dx + 0.206 * dw, dy + 0.952 * dh);
  ctx.closePath();
  ctx.fill();

  // 3. Open Study Notebook Crisp Ruled Lines & Highlighted Study Notes Detail
  const nbX = dx + 0.462 * dw;
  const nbY = dy + 0.872 * dh;
  ctx.strokeStyle = 'rgba(71, 85, 105, 0.24)';
  ctx.lineWidth = 0.75 * px;
  for (let row = 0; row < 4; row++) {
    const ly = nbY - dh * 0.016 + row * dh * 0.0075;
    ctx.beginPath();
    ctx.moveTo(nbX - dw * 0.034 + row * dw * 0.002, ly);
    ctx.lineTo(nbX + dw * 0.028 + row * dw * 0.002, ly - dh * 0.003);
    ctx.stroke();
  }
  // Subtle amber highlighter accent line on study notebook page
  ctx.strokeStyle = 'rgba(251, 191, 36, 0.32)';
  ctx.lineWidth = 2.0 * px;
  ctx.beginPath();
  ctx.moveTo(nbX - dw * 0.028, nbY - dh * 0.008);
  ctx.lineTo(nbX + dw * 0.008, nbY - dh * 0.010);
  ctx.stroke();

  // 4. Botanical Plants: Dewy Leaf Sheen & Subtle Breeze Shimmer (Left Monstera & Right Trailing Ivy)
  const leafHighlights = [
    { nx: 0.142, ny: 0.492, rx: 0.016, ry: 0.007, angle: -0.4, phase: 0.2 },
    { nx: 0.178, ny: 0.448, rx: 0.018, ry: 0.008, angle: 0.3, phase: 1.4 },
    { nx: 0.198, ny: 0.545, rx: 0.015, ry: 0.006, angle: 0.5, phase: 2.6 },
    { nx: 0.112, ny: 0.558, rx: 0.014, ry: 0.006, angle: -0.6, phase: 3.8 },
    { nx: 0.916, ny: 0.118, rx: 0.012, ry: 0.005, angle: 0.4, phase: 0.9 },
    { nx: 0.902, ny: 0.242, rx: 0.011, ry: 0.005, angle: -0.3, phase: 2.1 },
    { nx: 0.912, ny: 0.365, rx: 0.010, ry: 0.004, angle: 0.2, phase: 3.3 },
  ];

  const leafSheenBase =
    goldenFactor > 0.2
      ? [255, 224, 156]
      : dayFactor > 0.2
      ? [206, 250, 224]
      : [186, 230, 255];

  for (let i = 0; i < leafHighlights.length; i++) {
    const lf = leafHighlights[i];
    const breeze = Math.sin(elapsedSec * 1.35 + lf.phase) * dw * 0.0014;
    const lx = dx + lf.nx * dw + breeze;
    const ly = dy + lf.ny * dh + breeze * 0.4;
    const lAlpha =
      (0.10 + 0.12 * dayFactor + 0.08 * goldenFactor) *
      (0.75 + 0.25 * Math.sin(elapsedSec * 1.8 + lf.phase));
    const lGrad = ctx.createRadialGradient(lx, ly, 0.5, lx, ly, lf.rx * dw);
    lGrad.addColorStop(0, `rgba(${leafSheenBase[0]}, ${leafSheenBase[1]}, ${leafSheenBase[2]}, ${lAlpha.toFixed(3)})`);
    lGrad.addColorStop(1, `rgba(${leafSheenBase[0]}, ${leafSheenBase[1]}, ${leafSheenBase[2]}, 0)`);
    ctx.fillStyle = lGrad;
    ctx.beginPath();
    ctx.ellipse(lx, ly, lf.rx * dw, lf.ry * dh, lf.angle, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Bookshelf Metallic Spine Foil Accents & Warm Under-Shelf LED Rim Glints
  const bookFoilAccents = [
    { x1: 0.835, y1: 0.712, x2: 0.835, y2: 0.785 }, // Algorithms spine foil
    { x1: 0.854, y1: 0.708, x2: 0.854, y2: 0.785 }, // AI spine foil
    { x1: 0.871, y1: 0.708, x2: 0.871, y2: 0.785 }, // Programming spine foil
    { x1: 0.198, y1: 0.715, x2: 0.198, y2: 0.785 }, // Left desk book spine foil
    { x1: 0.214, y1: 0.710, x2: 0.214, y2: 0.785 }, // Left desk book 2 spine foil
  ];
  const foilAlpha = 0.18 + 0.22 * ledFactor + 0.15 * goldenFactor;
  ctx.strokeStyle = `rgba(253, 224, 71, ${foilAlpha.toFixed(3)})`;
  ctx.lineWidth = 1.0 * px;
  for (let i = 0; i < bookFoilAccents.length; i++) {
    const bf = bookFoilAccents[i];
    ctx.beginPath();
    ctx.moveTo(dx + bf.x1 * dw, dy + bf.y1 * dh);
    ctx.lineTo(dx + bf.x2 * dw, dy + bf.y2 * dh);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Draws the complete living 24-hour anime study room frame:
 * 1. Real-time astronomical sky, sun, moon, twinkling stars, anime cumulus clouds,
 *    layered mountain silhouettes, and twilight/night valley city lights inside the panoramic window.
 * 2. The 4K Makoto Shinkai anime study room interior with transparent window panes,
 *    photorealistic CNC laptop, executive "BK NITHILESHVAR" nameplate, and enhanced room details.
 * 3. Self-luminous Live IST Digital Clock & "BK NITHILESHVAR" window branding behind the boy
 *    (with pixel-accurate boy foreground depth occlusion), volumetric sunlight rays with gentle
 *    sunlight breathing, warm adaptive shelf LEDs, rising coffee steam, and subtle writing motion.
 */
export function renderAnimeStudyRoomFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  skyState: AnimeStudyRoomSkyState,
  settings: AnimeStudyRoomSettings,
  assets: AnimeStudyRoomSceneAssets,
  roomLayer: HTMLCanvasElement | HTMLImageElement | null,
  elapsedSec: number,
  dtSec: number,
  isPreview = false,
  segmentedRoom?: SegmentedStudyRoomAssets | null,
  avatarController?: AutonomousStudyAvatarController | null,
  reducedMotion = false,
  isFocusMode = false,
  liveLaptopState?: StudyLaptopLiveState
): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 1 || height <= 1) {
    return;
  }
  const safeElapsed = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  const safeDt = Number.isFinite(dtSec) ? clamp(dtSec, 0, 0.1) : 0.016;
  const { astro } = skyState;
  const pal = skyState.atmosphere;
  // Automatically calm nonessential animations during Focus Mode, restoring seamlessly afterward
  const focusMotionScale = isFocusMode ? 0.32 : 1.0;
  const effAnimSpeed = reducedMotion ? 0 : settings.animationSpeed * focusMotionScale;

  const imgW =
    roomLayer instanceof HTMLCanvasElement
      ? roomLayer.width
      : roomLayer?.naturalWidth || 1376;
  const imgH =
    roomLayer instanceof HTMLCanvasElement
      ? roomLayer.height
      : roomLayer?.naturalHeight || 768;

  const cover = computeCoverRect(width, height, imgW, imgH);

  // Exact pixel rectangle of the panoramic glass window in viewport space
  const wx = cover.dx + WINDOW_BOUNDS_NORM.left * cover.dw - 4;
  const wy = cover.dy + WINDOW_BOUNDS_NORM.top * cover.dh - 4;
  const ww = (WINDOW_BOUNDS_NORM.right - WINDOW_BOUNDS_NORM.left) * cover.dw + 8;
  const wh = (WINDOW_BOUNDS_NORM.bottom - WINDOW_BOUNDS_NORM.top) * cover.dh + 8;

  // Base dark room backing
  ctx.fillStyle = '#090c14';
  ctx.fillRect(0, 0, width, height);

  // =========================================================================
  // LAYER 1: LIVING 24-HOUR WORLD OUTSIDE THE PANORAMIC WINDOW
  // =========================================================================
  ctx.save();
  ctx.beginPath();
  ctx.rect(wx, wy, ww, wh);
  ctx.clip();

  // 1A. Continuous atmospheric sky gradient
  const skyGrad = ctx.createLinearGradient(wx, wy, wx, wy + wh);
  skyGrad.addColorStop(0.0, rgbStr(pal.zenith));
  skyGrad.addColorStop(0.32, rgbStr(pal.upper));
  skyGrad.addColorStop(0.68, rgbStr(pal.mid));
  skyGrad.addColorStop(1.0, rgbStr(pal.horizon));
  ctx.fillStyle = skyGrad;
  ctx.fillRect(wx, wy, ww, wh);

  // Map true astronomical Sun position smoothly across the panoramic window (left=East, right=West)
  const sunWindowX = wx + lerp(0.08, 0.92, clamp(astro.dayProgress, -0.15, 1.15)) * ww;
  // Map altitude (-12°..+68°) onto window vertical sky (0.88 near mountains up to 0.14 at midday zenith)
  const altNorm = clamp((astro.solarAltitudeDeg + 6) / 68, -0.12, 1.0);
  const sunWindowY = wy + lerp(0.86, 0.14, Math.pow(Math.max(0, altNorm), 0.78)) * wh;

  // 1B. Atmospheric directional scattering dome around the Sun (sunrise/sunset horizon glow)
  if (astro.solarAltitudeDeg > -11) {
    const glowVis = smoothstep(-11, 2, astro.solarAltitudeDeg);
    const scatterRadius = Math.max(ww, wh) * (astro.solarAltitudeDeg < 14 ? 0.85 : 0.65);
    const scatter = ctx.createRadialGradient(
      sunWindowX,
      Math.min(sunWindowY, wy + wh * 0.92),
      0,
      sunWindowX,
      Math.min(sunWindowY, wy + wh * 0.92),
      scatterRadius
    );
    scatter.addColorStop(0, rgbStr(pal.sunHalo, glowVis * 0.62));
    scatter.addColorStop(0.32, rgbStr(pal.horizon, glowVis * 0.34));
    scatter.addColorStop(1, rgbStr(pal.horizon, 0));
    ctx.fillStyle = scatter;
    ctx.fillRect(wx, wy, ww, wh);
  }

  // 1C. Realistic Twinkling Starfield (fades in at twilight, shines at night, vanishes before sunrise)
  if (settings.showStarsAndMoon && pal.starVisibility > 0.01) {
    const starStep = isPreview ? 2 : 1;
    for (let i = 0; i < assets.stars.length; i += starStep) {
      const st = assets.stars[i];
      const twinkle =
        0.52 + 0.48 * Math.sin(elapsedSec * st.twinkleSpeed * settings.animationSpeed + st.phase);
      const alpha = pal.starVisibility * st.baseAlpha * twinkle;
      if (alpha < 0.02) continue;

      const sx = wx + st.x * ww;
      const sy = wy + st.y * wh;
      const r = st.radius * (isPreview ? 0.85 : 1);

      ctx.fillStyle = rgbStr(st.tint, alpha);
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();

      // Subtle 4-point anime sparkle on brightest stars
      if (st.radius > 1.75 && alpha > 0.55) {
        ctx.strokeStyle = rgbStr(st.tint, alpha * 0.45);
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(sx - r * 3.1, sy);
        ctx.lineTo(sx + r * 3.1, sy);
        ctx.moveTo(sx, sy - r * 3.1);
        ctx.lineTo(sx, sy + r * 3.1);
        ctx.stroke();
      }
    }
  }

  // 1D. Glowing Moon with realistic lunar phase (traverses across the night sky)
  if (settings.showStarsAndMoon && pal.moonVisibility > 0.01 && astro.moonVisible) {
    const moonX = wx + lerp(0.14, 0.86, clamp(astro.nightProgress, 0, 1)) * ww;
    const moonArc = Math.sin(clamp(astro.nightProgress, 0, 1) * Math.PI);
    const moonY = wy + lerp(0.68, 0.20, moonArc) * wh;
    const moonR = Math.max(10, Math.min(ww, wh) * 0.044);

    // Soft silver-blue moonlight halo with subtle atmospheric lunar breathing
    const moonBreath = reducedMotion ? 1.0 : 0.92 + 0.08 * Math.sin(safeElapsed * 0.45);
    const mHalo = ctx.createRadialGradient(moonX, moonY, moonR * 0.5, moonX, moonY, moonR * 6.5);
    mHalo.addColorStop(0, `rgba(214, 232, 255, ${(pal.moonVisibility * 0.34 * moonBreath).toFixed(3)})`);
    mHalo.addColorStop(0.35, `rgba(148, 184, 240, ${(pal.moonVisibility * 0.14 * moonBreath).toFixed(3)})`);
    mHalo.addColorStop(1, 'rgba(148, 184, 240, 0)');
    ctx.fillStyle = mHalo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR * 6.5, 0, Math.PI * 2);
    ctx.fill();

    // Luminous Moon disc
    ctx.save();
    ctx.globalAlpha = pal.moonVisibility;
    const discGrad = ctx.createRadialGradient(
      moonX - moonR * 0.25,
      moonY - moonR * 0.25,
      moonR * 0.1,
      moonX,
      moonY,
      moonR
    );
    discGrad.addColorStop(0, '#ffffff');
    discGrad.addColorStop(0.7, '#e2ecff');
    discGrad.addColorStop(1, '#bdd2f4');
    ctx.fillStyle = discGrad;
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonR, 0, Math.PI * 2);
    ctx.fill();

    // Subtle lunar mare shading
    ctx.fillStyle = 'rgba(130, 152, 192, 0.22)';
    ctx.beginPath();
    ctx.arc(moonX + moonR * 0.22, moonY - moonR * 0.12, moonR * 0.32, 0, Math.PI * 2);
    ctx.arc(moonX - moonR * 0.24, moonY + moonR * 0.24, moonR * 0.24, 0, Math.PI * 2);
    ctx.fill();

    // Realistic lunar shadow phase terminator
    const phaseDist = Math.abs(astro.moonPhaseFraction - 0.5) * 2; // 0 = full, 1 = new
    if (phaseDist > 0.12) {
      ctx.globalCompositeOperation = 'source-atop';
      const offsetSign = astro.moonPhaseFraction < 0.5 ? -1 : 1;
      ctx.fillStyle = rgbStr(pal.upper, 0.88);
      ctx.beginPath();
      ctx.arc(
        moonX + offsetSign * moonR * (1.28 - phaseDist * 0.85),
        moonY,
        moonR * 1.04,
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.restore();
  }

  // 1E. Single Continuous Glowing 3D Sun Body (emerges behind far mountains at sunrise,
  //     climbs smoothly to midday peak, descends behind western mountains at sunset)
  if (astro.solarAltitudeDeg > -6.5) {
    const sunVis = smoothstep(-6.5, 0.5, astro.solarAltitudeDeg);
    const sunR = Math.max(12, Math.min(ww, wh) * (astro.solarAltitudeDeg < 12 ? 0.058 : 0.046));

    // Wide cinematic atmospheric corona
    const outerCorona = ctx.createRadialGradient(sunWindowX, sunWindowY, sunR * 0.4, sunWindowX, sunWindowY, sunR * 8.5);
    outerCorona.addColorStop(0, rgbStr(pal.sunCore, sunVis * 0.65));
    outerCorona.addColorStop(0.22, rgbStr(pal.sunHalo, sunVis * 0.38));
    outerCorona.addColorStop(0.55, rgbStr(pal.sunHalo, sunVis * 0.12));
    outerCorona.addColorStop(1, rgbStr(pal.sunHalo, 0));
    ctx.fillStyle = outerCorona;
    ctx.beginPath();
    ctx.arc(sunWindowX, sunWindowY, sunR * 8.5, 0, Math.PI * 2);
    ctx.fill();

    // Inner incandescent photosphere
    const sunDisc = ctx.createRadialGradient(sunWindowX, sunWindowY, 0, sunWindowX, sunWindowY, sunR * 1.3);
    sunDisc.addColorStop(0, `rgba(255, 255, 252, ${sunVis.toFixed(3)})`);
    sunDisc.addColorStop(0.58, rgbStr(pal.sunCore, sunVis));
    sunDisc.addColorStop(0.84, rgbStr(pal.sunHalo, sunVis * 0.85));
    sunDisc.addColorStop(1, rgbStr(pal.sunHalo, 0));
    ctx.fillStyle = sunDisc;
    ctx.beginPath();
    ctx.arc(sunWindowX, sunWindowY, sunR * 1.3, 0, Math.PI * 2);
    ctx.fill();
  }

  // 1F. Layered Anime Cumulus Clouds with Dynamic Sun-Direction Rim Highlights & Weather Volume
  const cloudSpeedScale = settings.cloudMovement ? effAnimSpeed : 0;
  const cloudDensityBoost = clamp(pal.cloudBoost, 0, 1);
  for (let i = 0; i < assets.clouds.length; i++) {
    const c = assets.clouds[i];
    if (cloudSpeedScale > 0) {
      c.x += c.speed * cloudSpeedScale * safeDt;
      if (c.x > 1.32) c.x = -0.28;
    }

    const cx = wx + c.x * ww;
    const cy = wy + c.y * wh;
    const cw = c.width * ww * (1 + cloudDensityBoost * 0.35);
    const ch = c.height * wh * (1 + cloudDensityBoost * 0.28);
    const baseOpacity = c.layer === 0 ? 0.52 : c.layer === 1 ? 0.72 : 0.86;
    const nightFade = lerp(0.32, 1.0, smoothstep(-10, 4, astro.solarAltitudeDeg));
    const opacity = clamp(baseOpacity * nightFade * (1 + cloudDensityBoost * 0.32), 0.12, 0.96);

    // Direction from cloud toward Sun for realistic Makoto Shinkai sunlit cloud rim
    const toSunX = clamp((sunWindowX - cx) / Math.max(1, ww), -1, 1);
    const toSunY = clamp((sunWindowY - cy) / Math.max(1, wh), -1, 1);

    for (let p = 0; p < c.puffs.length; p++) {
      const pf = c.puffs[p];
      const px = cx + pf.ox * cw;
      const py = cy + pf.oy * ch;
      const pr = pf.r * cw * 0.56;

      const grad = ctx.createRadialGradient(
        px + toSunX * pr * 0.35,
        py + toSunY * pr * 0.35 - pr * 0.18,
        pr * 0.1,
        px,
        py + pr * 0.12,
        pr
      );
      grad.addColorStop(0, rgbStr(pal.cloudLight, opacity));
      grad.addColorStop(0.58, rgbStr(lerpRGB(pal.cloudLight, pal.cloudShadow, 0.42), opacity * 0.88));
      grad.addColorStop(1, rgbStr(pal.cloudShadow, 0));

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.ellipse(px, py, pr * 1.18, pr * 0.72, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 1F-b. Optional Distant Sheet Lightning behind Storm Clouds (suppressed during Focus Mode & reducedMotion)
  if (pal.lightningActive && !reducedMotion && !isFocusMode) {
    const cycle = safeElapsed % 9.5;
    const flash =
      (cycle > 7.1 && cycle < 7.22) || (cycle > 7.30 && cycle < 7.42)
        ? cycle < 7.25
          ? 0.42
          : 0.24
        : 0;
    if (flash > 0) {
      const boltX = wx + (0.28 + ((Math.floor(safeElapsed / 9.5) * 37) % 45) / 100) * ww;
      const boltGrad = ctx.createRadialGradient(boltX, wy + wh * 0.24, 2, boltX, wy + wh * 0.24, ww * 0.48);
      boltGrad.addColorStop(0, `rgba(224, 242, 255, ${flash.toFixed(3)})`);
      boltGrad.addColorStop(0.45, `rgba(186, 218, 255, ${(flash * 0.45).toFixed(3)})`);
      boltGrad.addColorStop(1, 'rgba(186, 218, 255, 0)');
      ctx.fillStyle = boltGrad;
      ctx.fillRect(wx, wy, ww, wh);
    }
  }

  // 1G. Distant Layered Japanese-Anime Mountain Silhouettes (drawn OVER low horizon Sun so Sun genuinely rises & sets behind them!)
  const drawMountainLayer = (
    ridge: { x: number; y: number }[],
    topCol: RGB,
    botCol: RGB
  ) => {
    ctx.beginPath();
    ctx.moveTo(wx, wy + wh);
    for (let i = 0; i < ridge.length; i++) {
      ctx.lineTo(wx + ridge[i].x * ww, wy + ridge[i].y * wh);
    }
    ctx.lineTo(wx + ww, wy + wh);
    ctx.closePath();

    const mGrad = ctx.createLinearGradient(wx, wy + wh * 0.62, wx, wy + wh);
    mGrad.addColorStop(0, rgbStr(topCol, 0.96));
    mGrad.addColorStop(1, rgbStr(botCol, 1));
    ctx.fillStyle = mGrad;
    ctx.fill();
  };

  drawMountainLayer(assets.farMountainRidge, pal.mountainFar, lerpRGB(pal.mountainFar, pal.horizon, 0.25));
  drawMountainLayer(assets.midMountainRidge, pal.mountainMid, lerpRGB(pal.mountainMid, pal.mountainNear, 0.4));

  // Soft atmospheric horizon mist between mid and near mountains
  const mistGrad = ctx.createLinearGradient(wx, wy + wh * 0.72, wx, wy + wh);
  mistGrad.addColorStop(0, rgbStr(pal.horizon, 0));
  mistGrad.addColorStop(0.6, rgbStr(pal.horizon, 0.18));
  mistGrad.addColorStop(1, rgbStr(pal.horizon, 0.08));
  ctx.fillStyle = mistGrad;
  ctx.fillRect(wx, wy + wh * 0.72, ww, wh * 0.28);

  drawMountainLayer(assets.nearMountainRidge, pal.mountainNear, lerpRGB(pal.mountainNear, [6, 9, 20], 0.55));

  // 1H. Distant Valley City Lights (gradually turn on during twilight and twinkle gently at night)
  if (settings.cityLights && pal.cityLightStrength > 0.02) {
    const cityStep = isPreview ? 2 : 1;
    for (let i = 0; i < assets.cityLights.length; i += cityStep) {
      const cl = assets.cityLights[i];
      const onAmount = smoothstep(cl.threshold * 0.75, cl.threshold * 0.75 + 0.25, pal.cityLightStrength);
      if (onAmount <= 0.01) continue;

      const lx = wx + cl.x * ww;
      const ly = wy + cl.y * wh;
      const shimmer =
        0.72 + 0.28 * Math.sin(elapsedSec * cl.twinkleSpeed * settings.animationSpeed + cl.twinklePhase);
      const alpha = onAmount * shimmer;

      const color: RGB = cl.isBeacon
        ? [255, 86, 86]
        : cl.warm
        ? [255, 214, 138]
        : [176, 220, 255];

      // Tiny warm city-glow halo
      if (cl.size > 1.7 || cl.isBeacon) {
        const g = ctx.createRadialGradient(lx, ly, 0, lx, ly, cl.size * 3.8);
        g.addColorStop(0, rgbStr(color, alpha * 0.55));
        g.addColorStop(1, rgbStr(color, 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(lx, ly, cl.size * 3.8, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = rgbStr(color, Math.min(1, alpha * 0.95));
      ctx.fillRect(lx - cl.size * 0.5, ly - cl.size * 0.5, cl.size, cl.size * 0.85);
    }
  }

  // 1I. Subtle Panoramic Window Glass Reflections (shifts smoothly with sky & indoor LED glow)
  if (settings.windowReflections) {
    const glassReflAlpha = lerp(0.055, 0.14, pal.ledBoost);
    const sheenOffset = (astro.dayProgress - 0.5) * ww * 0.16;
    ctx.save();
    ctx.fillStyle = `rgba(255, 255, 255, ${glassReflAlpha.toFixed(3)})`;
    // Diagonal architectural glass glint streaks
    for (let s = 0; s < 3; s++) {
      const gx = wx + ww * (0.18 + s * 0.31) + sheenOffset;
      ctx.beginPath();
      ctx.moveTo(gx, wy);
      ctx.lineTo(gx + ww * 0.045, wy);
      ctx.lineTo(gx - ww * 0.11, wy + wh);
      ctx.lineTo(gx - ww * 0.155, wy + wh);
      ctx.closePath();
      ctx.fill();
    }
    // Subtle warm indoor reflection near lower glass edge at night
    if (pal.ledBoost > 0.45 && settings.ledGlowStrength > 0) {
      const reflGrad = ctx.createLinearGradient(wx, wy + wh * 0.72, wx, wy + wh);
      reflGrad.addColorStop(0, 'rgba(255, 190, 110, 0)');
      reflGrad.addColorStop(
        1,
        `rgba(255, 185, 108, ${(pal.ledBoost * (settings.ledGlowStrength / 100) * 0.14).toFixed(3)})`
      );
      ctx.fillStyle = reflGrad;
      ctx.fillRect(wx, wy + wh * 0.72, ww, wh * 0.28);
    }
    ctx.restore();
  }

  // 1J. Lightweight Atmospheric Fog / Mist Veil across Panoramic Valley & Lower Window
  if (pal.fogIntensity > 0.04) {
    const fogAlpha = clamp(pal.fogIntensity * 0.58, 0, 0.54);
    const fogRgb: RGB =
      pal.themeId === 'night' || pal.themeId === 'dusk'
        ? [116, 138, 178]
        : [224, 234, 246];
    const fogGrad = ctx.createLinearGradient(wx, wy + wh * 0.36, wx, wy + wh);
    fogGrad.addColorStop(0, rgbStr(fogRgb, 0));
    fogGrad.addColorStop(0.58, rgbStr(fogRgb, fogAlpha * 0.52));
    fogGrad.addColorStop(1, rgbStr(fogRgb, fogAlpha));
    ctx.fillStyle = fogGrad;
    ctx.fillRect(wx, wy + wh * 0.36, ww, wh * 0.64);
  }

  // 1K. Realistic Exterior Rain Streaks & Subtle Panoramic Window Glass Droplets
  if (pal.rainIntensity > 0.04) {
    const rainStrength = clamp(pal.rainIntensity, 0, 1);
    const rainStep = isPreview ? 2 : 1;
    const rainSpeedScale = reducedMotion ? 0 : Math.max(0.35, effAnimSpeed);
    const slantX = -0.14;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.strokeStyle =
      pal.themeId === 'night' || pal.themeId === 'dusk'
        ? `rgba(196, 222, 255, ${(0.28 * rainStrength).toFixed(3)})`
        : `rgba(226, 240, 255, ${(0.34 * rainStrength).toFixed(3)})`;
    ctx.lineWidth = isPreview ? 0.9 : 1.15;

    ctx.beginPath();
    for (let i = 0; i < assets.rainStreaks.length; i += rainStep) {
      const r = assets.rainStreaks[i];
      if (rainSpeedScale > 0) {
        r.y += r.speed * rainSpeedScale * safeDt;
        r.x += slantX * r.speed * rainSpeedScale * safeDt * 0.4;
        if (r.y > 1.08) {
          r.y = -0.08;
          r.x = (r.x + 1.13) % 1;
        }
        if (r.x < -0.05) r.x += 1.05;
      }
      const rx = wx + r.x * ww;
      const ry = wy + r.y * wh;
      const dyLen = r.len * wh * (0.75 + rainStrength * 0.45);
      ctx.moveTo(rx, ry);
      ctx.lineTo(rx + dyLen * slantX, ry + dyLen);
    }
    ctx.stroke();

    // Subtle glass condensation droplets rolling gently down the window panes
    const dropCount = Math.floor(assets.glassDrops.length * clamp(rainStrength, 0.35, 1));
    for (let i = 0; i < dropCount; i += rainStep) {
      const gd = assets.glassDrops[i];
      if (rainSpeedScale > 0) {
        gd.y += gd.speed * rainSpeedScale * safeDt * (isFocusMode ? 0.4 : 1);
        if (gd.y > 1.02) {
          gd.y = -0.02;
        }
      }
      const gx =
        wx +
        gd.x * ww +
        (reducedMotion ? 0 : Math.sin(safeElapsed * 0.9 + gd.wobblePhase) * 1.4);
      const gy = wy + gd.y * wh;
      const gr = gd.r * (isPreview ? 0.75 : 1);

      ctx.fillStyle = `rgba(226, 242, 255, ${(0.36 * rainStrength).toFixed(3)})`;
      ctx.beginPath();
      ctx.ellipse(gx, gy, gr * 0.78, gr * 1.18, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = `rgba(255, 255, 255, ${(0.55 * rainStrength).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(gx - gr * 0.22, gy - gr * 0.28, Math.max(0.45, gr * 0.32), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  ctx.restore();

  // =========================================================================
  // LAYER 2: 4K ANIME STUDY ROOM INTERIOR, ENHANCED ROOM DETAILS & PHOTOREALISTIC LAPTOP
  // =========================================================================
  if (roomLayer) {
    ctx.drawImage(roomLayer, cover.dx, cover.dy, cover.dw, cover.dh);
    drawEnhancedRoomEnvironmentDetails(
      ctx,
      cover,
      astro.solarAltitudeDeg,
      astro.dayProgress,
      safeElapsed,
      clamp(settings.ledGlowStrength / 100, 0, 1)
    );
    drawNighttimeDeskLampHardware(ctx, cover, pal.deskLampStrength);
    drawAnimeStudyTableLaptop(
      ctx,
      cover,
      safeElapsed,
      astro.solarAltitudeDeg,
      settings.ledGlowStrength,
      reducedMotion,
      liveLaptopState
    );
  }
  if (avatarController) {
    avatarController.update(
      safeDt,
      skyState.phase,
      settings.animationSpeed,
      settings.autonomousAvatar,
      astro.solarAltitudeDeg
    );
    avatarController.renderCharacterAndProps(
      ctx,
      cover,
      segmentedRoom,
      sunWindowX,
      sunWindowY,
      astro.solarAltitudeDeg,
      {
        subtleWritingMotion: settings.subtleWritingMotion && !isPreview,
        coffeeSteam: settings.coffeeSteam,
      }
    );
  }

  // =========================================================================
  // LAYER 3: DYNAMIC ROOM ILLUMINATION, LIVE IST CLOCK BEHIND BOY, SUNBEAMS & LED GLOW
  // (Calibrated to preserve the student's natural DARK BROWN complexion accurately!)
  // =========================================================================
  const lightingFactor = settings.roomLightingStrength / 100;
  let appliedRoomMultiplyColor: RGB | null = null;

  // 3A. Gentle ambient room color grading (only darkens/tints softly; NEVER washes out dark-brown skin!)
  if (lightingFactor > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const multAlpha = pal.ambientRoomAlpha * lightingFactor;
    const mColor = lerpRGB([255, 255, 255], pal.ambientRoomTint, multAlpha);
    appliedRoomMultiplyColor = mColor;
    ctx.fillStyle = rgbStr(mColor);
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 3B. INTELLIGENT GLASSMORPHISM LIVE IST CLOCK (BEHIND THE BOY OR MOVABLE ANYWHERE)
  // Drawn self-luminous, followed immediately by stamping the boy's pixel-accurate foreground
  // head/hair/shoulders on top so the boy naturally appears in front whenever the clock is behind him!
  if (roomLayer) {
    drawOversizedWindowISTClock(
      ctx,
      width,
      height,
      cover,
      pal,
      settings,
      reducedMotion
    );
    stampForegroundBoyOverClock(
      ctx,
      roomLayer,
      cover,
      imgW,
      imgH,
      appliedRoomMultiplyColor
    );
    // Re-apply subtle daytime smile / nighttime tired facial expression over the stamped head
    if (avatarController) {
      avatarController.renderCharacterAndProps(
        ctx,
        cover,
        segmentedRoom,
        sunWindowX,
        sunWindowY,
        astro.solarAltitudeDeg,
        {
          subtleWritingMotion: settings.subtleWritingMotion && !isPreview,
          coffeeSteam: settings.coffeeSteam,
        }
      );
    }
  }

  // 3C. Warm Nighttime Desk Lamp Primary Study Light (illuminates boy, notebook, books & laptop)
  if (roomLayer && pal.deskLampStrength > 0.02) {
    drawNighttimeDeskLampPrimaryLight(
      ctx,
      cover,
      pal.deskLampStrength,
      safeElapsed,
      lightingFactor,
      reducedMotion
    );
  }

  // 3D. Warm Adaptive Ambient LED Lighting Strips (under shelves & desk cove; intensifies peacefully at dusk/night)
  if (settings.ledGlowStrength > 0) {
    const ledAlpha = (settings.ledGlowStrength / 100) * pal.ledBoost;
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let i = 0; i < LED_STRIPS_NORM.length; i++) {
      const strip = LED_STRIPS_NORM[i];
      const x1 = cover.dx + strip.x1 * cover.dw;
      const y1 = cover.dy + strip.y1 * cover.dh;
      const x2 = cover.dx + strip.x2 * cover.dw;
      const y2 = cover.dy + strip.y2 * cover.dh;
      const mx = (x1 + x2) * 0.5;
      const my = (y1 + y2) * 0.5;
      const rx = Math.max(3, Math.hypot(x2 - x1, y2 - y1) * 0.62);
      const ry = Math.max(3, strip.radius * cover.dh * 1.45);

      const ledGrad = ctx.createRadialGradient(mx, my, 1, mx, my, Math.max(4, rx, ry));
      ledGrad.addColorStop(0, `rgba(255, 194, 112, ${(ledAlpha * 0.36).toFixed(3)})`);
      ledGrad.addColorStop(0.45, `rgba(255, 152, 68, ${(ledAlpha * 0.16).toFixed(3)})`);
      ledGrad.addColorStop(1, 'rgba(255, 140, 60, 0)');
      ctx.fillStyle = ledGrad;
      ctx.beginPath();
      ctx.ellipse(mx, my, rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // Self-luminous laptop screen, keybed & "BK NITHILESHVAR" glass desk nameplate glow
  if (roomLayer) {
    drawAnimeLaptopScreenGlow(
      ctx,
      cover,
      safeElapsed,
      astro.solarAltitudeDeg,
      lightingFactor,
      reducedMotion,
      liveLaptopState
    );
  }

  // 3D. Volumetric Sunlight / Moonlight Rays entering through the panoramic window onto the desk
  // Includes gentle organic sunlight modulation (simulating drifting clouds & atmospheric shimmer)
  if (lightingFactor > 0.05 && pal.sunbeamAlpha > 0.01) {
    const gentleSunBreath =
      0.84 +
      0.11 * Math.sin(safeElapsed * 0.42) +
      0.05 * Math.cos(safeElapsed * 0.19);
    const beamAlpha = pal.sunbeamAlpha * lightingFactor * gentleSunBreath;
    const beamOriginX =
      astro.solarAltitudeDeg > -2
        ? clamp(sunWindowX, wx + ww * 0.12, wx + ww * 0.88)
        : wx + lerp(0.18, 0.82, clamp(astro.nightProgress, 0, 1)) * ww;
    const beamOriginY = wy + wh * 0.18;
    const dirX = (cover.dx + cover.dw * 0.48 - beamOriginX) * 0.58;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let r = 0; r < 4; r++) {
      const spread = (r - 1.5) * ww * 0.15;
      const sway = Math.sin(safeElapsed * 0.28 + r * 1.1) * ww * 0.012;
      const gx1 = beamOriginX + spread + sway;
      const gx2 = gx1 + dirX + (r - 1.5) * ww * 0.085;
      const rayGrad = ctx.createLinearGradient(gx1, beamOriginY, gx2, cover.dy + cover.dh * 0.97);
      rayGrad.addColorStop(0, rgbStr(pal.sunbeamColor, beamAlpha * 0.78));
      rayGrad.addColorStop(0.52, rgbStr(pal.sunbeamColor, beamAlpha * 0.32));
      rayGrad.addColorStop(1, rgbStr(pal.sunbeamColor, 0));

      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(gx1 - ww * 0.055, wy);
      ctx.lineTo(gx1 + ww * 0.075, wy);
      ctx.lineTo(gx2 + ww * 0.155, cover.dy + cover.dh);
      ctx.lineTo(gx2 - ww * 0.115, cover.dy + cover.dh);
      ctx.closePath();
      ctx.fill();
    }

    // Floating sunlit dust motes catching window light across all daytime & golden hours
    if (!isPreview && astro.solarAltitudeDeg > -1) {
      const moteVis =
        smoothstep(-1, 5, astro.solarAltitudeDeg) *
        (1 - smoothstep(28, 60, astro.solarAltitudeDeg) * 0.45);
      for (let i = 0; i < assets.dustMotes.length; i++) {
        const m = assets.dustMotes[i];
        m.x += m.vx * settings.animationSpeed * dtSec;
        m.y += m.vy * settings.animationSpeed * dtSec;
        if (m.y < 0.14) m.y = 0.88;
        if (m.x > 0.88) m.x = 0.14;
        if (m.x < 0.12) m.x = 0.86;
        const pulse = 0.45 + 0.55 * Math.sin(elapsedSec * 1.4 + m.phase);
        const mx = cover.dx + m.x * cover.dw;
        const my = cover.dy + m.y * cover.dh;
        ctx.fillStyle = rgbStr(pal.sunbeamColor, moteVis * pulse * 0.46 * lightingFactor);
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 3E. Steaming Coffee Mug Animation (follows mug whether resting on shelf OR lifted to sip!)
  if (settings.coffeeSteam) {
    const mugNormX = avatarController ? avatarController.getPose().mugNormX : COFFEE_MUG_NORM.x;
    const mugNormY = avatarController
      ? avatarController.getPose().mugNormY - 0.03
      : COFFEE_MUG_NORM.y;
    const mugX = cover.dx + mugNormX * cover.dw;
    const mugY = cover.dy + mugNormY * cover.dh;
    const steamColor: RGB =
      astro.solarAltitudeDeg > -2 && astro.solarAltitudeDeg < 16
        ? [255, 232, 206]
        : [232, 240, 255];

    ctx.save();
    for (let i = 0; i < assets.steam.length; i++) {
      const sp = assets.steam[i];
      sp.age += dtSec * Math.max(0.25, settings.animationSpeed);
      if (sp.age >= sp.life) {
        sp.age = sp.age % sp.life;
      }
      const p = sp.age / sp.life; // 0 -> 1
      const fadeIn = smoothstep(0, 0.22, p);
      const fadeOut = 1 - smoothstep(0.48, 1.0, p);
      const alpha = fadeIn * fadeOut * 0.24;
      if (alpha < 0.01) continue;

      const sway = Math.sin(elapsedSec * sp.freq + i * 1.7) * cover.dw * 0.008 * p;
      const sx = mugX + sp.ox * cover.dw + sp.drift * cover.dw * p + sway;
      const sy = mugY - p * cover.dh * 0.088;
      const sr = sp.radius * cover.dw * (0.7 + p * 1.15);

      const sg = ctx.createRadialGradient(sx, sy, 0, sx, sy, sr);
      sg.addColorStop(0, rgbStr(steamColor, alpha));
      sg.addColorStop(1, rgbStr(steamColor, 0));
      ctx.fillStyle = sg;
      ctx.beginPath();
      ctx.ellipse(sx, sy, sr * 0.72, sr * 1.25, sway * 0.02, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 3F. Fallback subtle writing glint when segmented avatar layer hasn't initialized yet
  if (settings.subtleWritingMotion && !isPreview && !(segmentedRoom && avatarController)) {
    const handX = cover.dx + WRITING_HAND_NORM.x * cover.dw;
    const handY = cover.dy + WRITING_HAND_NORM.y * cover.dh;
    const writeCycle = elapsedSec * 1.65 * settings.animationSpeed;
    const strokeX = Math.sin(writeCycle) * cover.dw * 0.0055;
    const strokeY = Math.cos(writeCycle * 2.1) * cover.dh * 0.0022;
    const penAlpha = 0.14 + 0.10 * Math.sin(writeCycle * 1.3);

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    const pg = ctx.createRadialGradient(
      handX + strokeX,
      handY + strokeY,
      0,
      handX + strokeX,
      handY + strokeY,
      cover.dw * 0.026
    );
    pg.addColorStop(0, `rgba(255, 236, 198, ${penAlpha.toFixed(3)})`);
    pg.addColorStop(1, 'rgba(255, 236, 198, 0)');
    ctx.fillStyle = pg;
    ctx.beginPath();
    ctx.arc(handX + strokeX, handY + strokeY, cover.dw * 0.026, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 3G. Master Brightness Adjustment & Soft Vignette (keeps dashboard HUD text crisp!)
  const brightRatio = settings.brightness / 100;
  if (brightRatio < 0.99) {
    ctx.fillStyle = `rgba(0, 0, 0, ${clamp(1 - brightRatio, 0, 0.65).toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
  } else if (brightRatio > 1.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.fillStyle = `rgba(255, 248, 236, ${clamp((brightRatio - 1) * 0.35, 0, 0.16).toFixed(3)})`;
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // Subtle edge vignette for comfortable widget contrast
  const vig = ctx.createRadialGradient(
    width * 0.5,
    height * 0.5,
    Math.min(width, height) * 0.34,
    width * 0.5,
    height * 0.5,
    Math.max(width, height) * 0.78
  );
  vig.addColorStop(0, 'rgba(0, 0, 0, 0)');
  vig.addColorStop(1, 'rgba(0, 0, 0, 0.34)');
  ctx.fillStyle = vig;
  ctx.fillRect(0, 0, width, height);
}

export { formatSolarHour };

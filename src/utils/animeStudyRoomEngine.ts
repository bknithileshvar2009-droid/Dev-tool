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
} from './studyRoomTableLaptop';

type RGB = [number, number, number];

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

export interface AnimeStudyRoomSceneAssets {
  stars: AnimeRoomStar[];
  clouds: AnimeRoomCloud[];
  cityLights: AnimeCityLight[];
  dustMotes: AnimeDustMote[];
  steam: AnimeSteamParticle[];
  farMountainRidge: { x: number; y: number }[];
  midMountainRidge: { x: number; y: number }[];
  nearMountainRidge: { x: number; y: number }[];
}

export interface AnimeStudyRoomSkyState {
  astro: SolarJourneyAstronomicalState;
  phase: AnimeRoomPhase;
  phaseLabel: string;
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
 * Classifies the 7 Japanese anime study-room sky phases seamlessly from real astronomical state.
 */
export function computeAnimeStudyRoomSkyState(
  date: Date,
  effectiveHours: number,
  coords: SolarJourneyCoordinates
): AnimeStudyRoomSkyState {
  const astro = computeSolarJourneyAstronomy(date, effectiveHours, coords);
  const alt = astro.solarAltitudeDeg;
  const beforeNoon = effectiveHours < astro.solarNoonHour;

  let phase: AnimeRoomPhase;
  let phaseLabel: string;

  if (alt < -12) {
    phase = 'night';
    phaseLabel = 'Night';
  } else if (alt < -1.5) {
    if (beforeNoon) {
      phase = 'sunrise';
      phaseLabel = 'Sunrise Dawn';
    } else {
      phase = 'twilight';
      phaseLabel = 'Twilight';
    }
  } else if (alt < 12) {
    if (beforeNoon) {
      phase = 'sunrise';
      phaseLabel = 'Sunrise';
    } else {
      phase = 'sunset';
      phaseLabel = 'Golden Sunset';
    }
  } else if (alt < 32) {
    if (beforeNoon) {
      phase = 'morning';
      phaseLabel = 'Morning';
    } else {
      phase = 'afternoon';
      phaseLabel = 'Afternoon';
    }
  } else {
    phase = 'midday';
    phaseLabel = 'Midday';
  }

  return { astro, phase, phaseLabel };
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

  return {
    stars,
    clouds,
    cityLights,
    dustMotes,
    steam,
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

interface AnimeSkyPalette {
  zenith: RGB;
  upper: RGB;
  mid: RGB;
  horizon: RGB;
  cloudLight: RGB;
  cloudShadow: RGB;
  mountainFar: RGB;
  mountainMid: RGB;
  mountainNear: RGB;
  sunCore: RGB;
  sunHalo: RGB;
  ambientRoomTint: RGB;
  ambientRoomAlpha: number;
  sunbeamColor: RGB;
  sunbeamAlpha: number;
  starVisibility: number;
  moonVisibility: number;
  cityLightStrength: number;
  ledBoost: number; // 0.35 day .. 1.0 night
}

function computeAnimeSkyPalette(
  astro: SolarJourneyAstronomicalState,
  skyIntensity: number
): AnimeSkyPalette {
  const alt = astro.solarAltitudeDeg;
  const isEvening = astro.effectiveHours >= astro.solarNoonHour;
  const sat = clamp(skyIntensity / 100, 0.5, 1.5);

  // Keyframe palettes crafted for Makoto Shinkai / Japanese anime cinema aesthetics
  const nightP = {
    zenith: [4, 7, 18] as RGB,
    upper: [8, 15, 36] as RGB,
    mid: [14, 24, 54] as RGB,
    horizon: [22, 34, 68] as RGB,
    cloudLight: [42, 58, 96] as RGB,
    cloudShadow: [10, 16, 34] as RGB,
    mFar: [14, 22, 46] as RGB,
    mMid: [10, 16, 34] as RGB,
    mNear: [7, 11, 24] as RGB,
    tint: [14, 26, 58] as RGB,
  };

  const twilightP = isEvening
    ? {
        zenith: [16, 22, 58] as RGB,
        upper: [44, 34, 92] as RGB,
        mid: [118, 58, 108] as RGB,
        horizon: [218, 108, 92] as RGB,
        cloudLight: [232, 134, 122] as RGB,
        cloudShadow: [46, 36, 78] as RGB,
        mFar: [48, 38, 82] as RGB,
        mMid: [30, 26, 60] as RGB,
        mNear: [18, 18, 42] as RGB,
        tint: [38, 32, 74] as RGB,
      }
    : {
        // Pre-dawn sunrise purple/pink emergence
        zenith: [18, 26, 68] as RGB,
        upper: [64, 48, 106] as RGB,
        mid: [152, 86, 128] as RGB,
        horizon: [246, 156, 122] as RGB,
        cloudLight: [255, 184, 156] as RGB,
        cloudShadow: [66, 50, 96] as RGB,
        mFar: [64, 52, 98] as RGB,
        mMid: [42, 36, 74] as RGB,
        mNear: [24, 24, 52] as RGB,
        tint: [62, 46, 78] as RGB,
      };

  const goldenP = isEvening
    ? {
        // Spectacular cinematic orange, pink, crimson & purple anime sunset
        zenith: [34, 46, 106] as RGB,
        upper: [112, 64, 132] as RGB,
        mid: [232, 106, 112] as RGB,
        horizon: [255, 178, 86] as RGB,
        cloudLight: [255, 206, 136] as RGB,
        cloudShadow: [106, 56, 102] as RGB,
        mFar: [74, 56, 104] as RGB,
        mMid: [48, 38, 78] as RGB,
        mNear: [28, 24, 52] as RGB,
        tint: [245, 128, 66] as RGB,
      }
    : {
        // Warm golden-rose sunrise
        zenith: [46, 78, 146] as RGB,
        upper: [122, 106, 166] as RGB,
        mid: [242, 156, 144] as RGB,
        horizon: [255, 214, 132] as RGB,
        cloudLight: [255, 232, 182] as RGB,
        cloudShadow: [124, 92, 136] as RGB,
        mFar: [88, 78, 124] as RGB,
        mMid: [58, 56, 94] as RGB,
        mNear: [34, 38, 66] as RGB,
        tint: [255, 178, 106] as RGB,
      };

  const morningAfternoonP = isEvening
    ? {
        // Warm afternoon approaching golden hour
        zenith: [38, 102, 198] as RGB,
        upper: [76, 146, 226] as RGB,
        mid: [148, 192, 238] as RGB,
        horizon: [244, 218, 184] as RGB,
        cloudLight: [255, 246, 228] as RGB,
        cloudShadow: [148, 168, 202] as RGB,
        mFar: [108, 132, 174] as RGB,
        mMid: [74, 96, 138] as RGB,
        mNear: [48, 66, 102] as RGB,
        tint: [255, 210, 152] as RGB,
      }
    : {
        // Crisp luminous morning blue
        zenith: [28, 106, 212] as RGB,
        upper: [64, 152, 238] as RGB,
        mid: [134, 202, 250] as RGB,
        horizon: [218, 240, 255] as RGB,
        cloudLight: [255, 255, 255] as RGB,
        cloudShadow: [152, 186, 224] as RGB,
        mFar: [112, 146, 192] as RGB,
        mMid: [76, 110, 156] as RGB,
        mNear: [48, 74, 116] as RGB,
        tint: [195, 226, 255] as RGB,
      };

  const middayP = {
    zenith: [20, 96, 214] as RGB,
    upper: [56, 148, 242] as RGB,
    mid: [122, 198, 252] as RGB,
    horizon: [212, 238, 255] as RGB,
    cloudLight: [255, 255, 255] as RGB,
    cloudShadow: [158, 192, 228] as RGB,
    mFar: [118, 154, 202] as RGB,
    mMid: [82, 118, 168] as RGB,
    mNear: [54, 82, 124] as RGB,
    tint: [220, 238, 255] as RGB,
  };

  let zenith: RGB;
  let upper: RGB;
  let mid: RGB;
  let horizon: RGB;
  let cloudLight: RGB;
  let cloudShadow: RGB;
  let mFar: RGB;
  let mMid: RGB;
  let mNear: RGB;
  let ambientTint: RGB;

  if (alt <= -14) {
    zenith = nightP.zenith;
    upper = nightP.upper;
    mid = nightP.mid;
    horizon = nightP.horizon;
    cloudLight = nightP.cloudLight;
    cloudShadow = nightP.cloudShadow;
    mFar = nightP.mFar;
    mMid = nightP.mMid;
    mNear = nightP.mNear;
    ambientTint = nightP.tint;
  } else if (alt <= -3) {
    const t = smoothstep(-14, -3, alt);
    zenith = lerpRGB(nightP.zenith, twilightP.zenith, t);
    upper = lerpRGB(nightP.upper, twilightP.upper, t);
    mid = lerpRGB(nightP.mid, twilightP.mid, t);
    horizon = lerpRGB(nightP.horizon, twilightP.horizon, t);
    cloudLight = lerpRGB(nightP.cloudLight, twilightP.cloudLight, t);
    cloudShadow = lerpRGB(nightP.cloudShadow, twilightP.cloudShadow, t);
    mFar = lerpRGB(nightP.mFar, twilightP.mFar, t);
    mMid = lerpRGB(nightP.mMid, twilightP.mMid, t);
    mNear = lerpRGB(nightP.mNear, twilightP.mNear, t);
    ambientTint = lerpRGB(nightP.tint, twilightP.tint, t);
  } else if (alt <= 6) {
    const t = smoothstep(-3, 6, alt);
    zenith = lerpRGB(twilightP.zenith, goldenP.zenith, t);
    upper = lerpRGB(twilightP.upper, goldenP.upper, t);
    mid = lerpRGB(twilightP.mid, goldenP.mid, t);
    horizon = lerpRGB(twilightP.horizon, goldenP.horizon, t);
    cloudLight = lerpRGB(twilightP.cloudLight, goldenP.cloudLight, t);
    cloudShadow = lerpRGB(twilightP.cloudShadow, goldenP.cloudShadow, t);
    mFar = lerpRGB(twilightP.mFar, goldenP.mFar, t);
    mMid = lerpRGB(twilightP.mMid, goldenP.mMid, t);
    mNear = lerpRGB(twilightP.mNear, goldenP.mNear, t);
    ambientTint = lerpRGB(twilightP.tint, goldenP.tint, t);
  } else if (alt <= 24) {
    const t = smoothstep(6, 24, alt);
    zenith = lerpRGB(goldenP.zenith, morningAfternoonP.zenith, t);
    upper = lerpRGB(goldenP.upper, morningAfternoonP.upper, t);
    mid = lerpRGB(goldenP.mid, morningAfternoonP.mid, t);
    horizon = lerpRGB(goldenP.horizon, morningAfternoonP.horizon, t);
    cloudLight = lerpRGB(goldenP.cloudLight, morningAfternoonP.cloudLight, t);
    cloudShadow = lerpRGB(goldenP.cloudShadow, morningAfternoonP.cloudShadow, t);
    mFar = lerpRGB(goldenP.mFar, morningAfternoonP.mFar, t);
    mMid = lerpRGB(goldenP.mMid, morningAfternoonP.mMid, t);
    mNear = lerpRGB(goldenP.mNear, morningAfternoonP.mNear, t);
    ambientTint = lerpRGB(goldenP.tint, morningAfternoonP.tint, t);
  } else {
    const t = smoothstep(24, 52, alt);
    zenith = lerpRGB(morningAfternoonP.zenith, middayP.zenith, t);
    upper = lerpRGB(morningAfternoonP.upper, middayP.upper, t);
    mid = lerpRGB(morningAfternoonP.mid, middayP.mid, t);
    horizon = lerpRGB(morningAfternoonP.horizon, middayP.horizon, t);
    cloudLight = lerpRGB(morningAfternoonP.cloudLight, middayP.cloudLight, t);
    cloudShadow = lerpRGB(morningAfternoonP.cloudShadow, middayP.cloudShadow, t);
    mFar = lerpRGB(morningAfternoonP.mFar, middayP.mFar, t);
    mMid = lerpRGB(morningAfternoonP.mMid, middayP.mMid, t);
    mNear = lerpRGB(morningAfternoonP.mNear, middayP.mNear, t);
    ambientTint = lerpRGB(morningAfternoonP.tint, middayP.tint, t);
  }

  const starVisibility = 1 - smoothstep(-10, -0.5, alt);
  const moonVisibility = 1 - smoothstep(-6, 4, alt);
  const cityLightStrength = 1 - smoothstep(-7, 2.5, alt);
  const ledBoost = lerp(1.0, 0.28, smoothstep(-5, 16, alt));

  // Sun core & halo color shift naturally with elevation
  const highSunFactor = smoothstep(0, 26, alt);
  const sunCore = lerpRGB([255, 224, 152], [255, 253, 244], highSunFactor);
  const sunHalo = lerpRGB(
    isEvening ? [255, 108, 62] : [255, 156, 86],
    [255, 240, 198],
    highSunFactor
  );

  // Golden hour sunbeams are richest when sun is between -1° and +22°
  const goldenBeamStrength =
    smoothstep(-2, 3, alt) * (1 - smoothstep(14, 38, alt) * 0.65);
  const moonBeamStrength = (1 - smoothstep(-4, 2, alt)) * 0.42;

  const sunbeamColor =
    alt > -2
      ? lerpRGB(
          isEvening ? [255, 146, 78] : [255, 196, 126],
          [255, 248, 226],
          highSunFactor
        )
      : ([152, 186, 245] as RGB);

  const sunbeamAlpha = Math.max(goldenBeamStrength * 0.26, moonBeamStrength * 0.16);

  // Room ambient illumination alpha (kept gentle so the student's natural dark-brown skin tone stays rich and authentic!)
  const nightDarkness = 1 - smoothstep(-11, 8, alt);
  const goldenWarmth = smoothstep(-3, 5, alt) * (1 - smoothstep(12, 26, alt));
  const ambientRoomAlpha = clamp(
    nightDarkness * 0.46 + goldenWarmth * 0.16,
    0.02,
    0.50
  );

  return {
    zenith: boostSaturation(zenith, sat),
    upper: boostSaturation(upper, sat),
    mid: boostSaturation(mid, sat),
    horizon: boostSaturation(horizon, sat),
    cloudLight: boostSaturation(cloudLight, sat),
    cloudShadow: boostSaturation(cloudShadow, sat),
    mountainFar: mFar,
    mountainMid: mMid,
    mountainNear: mNear,
    sunCore,
    sunHalo,
    ambientRoomTint: ambientTint,
    ambientRoomAlpha,
    sunbeamColor,
    sunbeamAlpha,
    starVisibility,
    moonVisibility,
    cityLightStrength,
    ledBoost,
  };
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

/**
 * Draws the complete living 24-hour anime study room frame:
 * 1. Real-time astronomical sky, sun, moon, twinkling stars, anime cumulus clouds,
 *    layered mountain silhouettes, and twilight/night valley city lights inside the panoramic window.
 * 2. The 4K Makoto Shinkai anime study room interior with transparent window panes.
 * 3. Dynamic window glass reflections, volumetric sunlight/moonlight rays, drifting dust motes,
 *    skin-tone-safe ambient room illumination, warm adaptive shelf LEDs, rising coffee steam,
 *    and subtle writing-hand highlight motion.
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
  avatarController?: AutonomousStudyAvatarController | null
): void {
  if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 1 || height <= 1) {
    return;
  }
  const safeElapsed = Number.isFinite(elapsedSec) ? elapsedSec : 0;
  const safeDt = Number.isFinite(dtSec) ? clamp(dtSec, 0, 0.1) : 0.016;
  const { astro } = skyState;
  const pal = computeAnimeSkyPalette(astro, settings.skyIntensity);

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

    // Soft silver-blue moonlight halo
    const mHalo = ctx.createRadialGradient(moonX, moonY, moonR * 0.5, moonX, moonY, moonR * 6.5);
    mHalo.addColorStop(0, `rgba(214, 232, 255, ${(pal.moonVisibility * 0.34).toFixed(3)})`);
    mHalo.addColorStop(0.35, `rgba(148, 184, 240, ${(pal.moonVisibility * 0.14).toFixed(3)})`);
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

  // 1F. Layered Anime Cumulus Clouds with Dynamic Sun-Direction Rim Highlights
  const cloudSpeedScale = settings.cloudMovement ? settings.animationSpeed : 0;
  for (let i = 0; i < assets.clouds.length; i++) {
    const c = assets.clouds[i];
    if (cloudSpeedScale > 0) {
      c.x += c.speed * cloudSpeedScale * dtSec;
      if (c.x > 1.32) c.x = -0.28;
    }

    const cx = wx + c.x * ww;
    const cy = wy + c.y * wh;
    const cw = c.width * ww;
    const ch = c.height * wh;
    const baseOpacity = c.layer === 0 ? 0.52 : c.layer === 1 ? 0.72 : 0.86;
    const nightFade = lerp(0.32, 1.0, smoothstep(-10, 4, astro.solarAltitudeDeg));
    const opacity = baseOpacity * nightFade;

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

  ctx.restore();

  // =========================================================================
  // LAYER 2: 4K ANIME STUDY ROOM INTERIOR (100% STEADY) + DAY/NIGHT EXPRESSIONS
  // =========================================================================
  if (roomLayer) {
    ctx.drawImage(roomLayer, cover.dx, cover.dy, cover.dw, cover.dh);
    drawAnimeStudyTableLaptop(
      ctx,
      cover,
      safeElapsed,
      astro.solarAltitudeDeg,
      settings.ledGlowStrength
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
  // LAYER 3: DYNAMIC ROOM ILLUMINATION, SUNBEAMS, LED GLOW & LIVING MICRO-MOTION
  // (Calibrated to preserve the student's natural DARK BROWN complexion accurately!)
  // =========================================================================
  const lightingFactor = settings.roomLightingStrength / 100;

  // 3A. Gentle ambient room color grading (only darkens/tints softly; NEVER washes out dark-brown skin!)
  if (lightingFactor > 0.01) {
    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    const multAlpha = pal.ambientRoomAlpha * lightingFactor;
    // Use neutral-to-cool multiply at night, warm subtle multiply at sunset
    const mColor = lerpRGB([255, 255, 255], pal.ambientRoomTint, multAlpha);
    ctx.fillStyle = rgbStr(mColor);
    ctx.fillRect(0, 0, width, height);
    ctx.restore();
  }

  // 3B. Warm Adaptive Ambient LED Lighting Strips (under shelves & desk cove; intensifies peacefully at twilight/night)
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

  // Self-luminous laptop screen & keybed glow spilling softly across desk at twilight/night
  if (roomLayer) {
    drawAnimeLaptopScreenGlow(
      ctx,
      cover,
      safeElapsed,
      astro.solarAltitudeDeg,
      lightingFactor
    );
  }

  // 3C. Volumetric Sunlight / Moonlight Rays entering through the panoramic window onto the desk
  if (lightingFactor > 0.05 && pal.sunbeamAlpha > 0.01) {
    const beamAlpha = pal.sunbeamAlpha * lightingFactor;
    const beamOriginX =
      astro.solarAltitudeDeg > -2
        ? clamp(sunWindowX, wx + ww * 0.12, wx + ww * 0.88)
        : wx + lerp(0.18, 0.82, clamp(astro.nightProgress, 0, 1)) * ww;
    const beamOriginY = wy + wh * 0.25;
    const dirX = (cover.dx + cover.dw * 0.5 - beamOriginX) * 0.55;

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    for (let r = 0; r < 3; r++) {
      const spread = (r - 1) * ww * 0.18;
      const gx1 = beamOriginX + spread;
      const gx2 = gx1 + dirX + (r - 1) * ww * 0.09;
      const rayGrad = ctx.createLinearGradient(gx1, beamOriginY, gx2, cover.dy + cover.dh * 0.96);
      rayGrad.addColorStop(0, rgbStr(pal.sunbeamColor, beamAlpha * 0.72));
      rayGrad.addColorStop(0.55, rgbStr(pal.sunbeamColor, beamAlpha * 0.28));
      rayGrad.addColorStop(1, rgbStr(pal.sunbeamColor, 0));

      ctx.fillStyle = rayGrad;
      ctx.beginPath();
      ctx.moveTo(gx1 - ww * 0.06, wy);
      ctx.lineTo(gx1 + ww * 0.08, wy);
      ctx.lineTo(gx2 + ww * 0.16, cover.dy + cover.dh);
      ctx.lineTo(gx2 - ww * 0.12, cover.dy + cover.dh);
      ctx.closePath();
      ctx.fill();
    }

    // Floating sunlit dust motes catching golden window light
    if (!isPreview && astro.solarAltitudeDeg > -1 && astro.solarAltitudeDeg < 34) {
      const moteVis = smoothstep(-1, 5, astro.solarAltitudeDeg) * (1 - smoothstep(18, 34, astro.solarAltitudeDeg));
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
        ctx.fillStyle = rgbStr(pal.sunbeamColor, moteVis * pulse * 0.42 * lightingFactor);
        ctx.beginPath();
        ctx.arc(mx, my, m.r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  // 3D. Steaming Coffee Mug Animation (follows mug whether resting on shelf OR lifted to sip!)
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

  // 3E. Fallback subtle writing glint when segmented avatar layer hasn't initialized yet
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

  // 3F. Master Brightness Adjustment & Soft Vignette (keeps dashboard HUD text crisp!)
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

/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  SolarJourneyAstronomicalState,
  SolarJourneyColorTheme,
  SolarJourneyCoordinates,
  SolarJourneyPhase,
  SolarJourneySettings,
  SOLAR_JOURNEY_COORDS_KEY,
} from './solarJourneyTypes';

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;

type RGB = [number, number, number];

interface SkyStop {
  hour: number;
  zenith: RGB;
  upper: RGB;
  mid: RGB;
  horizon: RGB;
  glow: RGB;
  cloudLit: RGB;
  cloudShadow: RGB;
  starVisibility: number;
  horizonGlowAlpha: number;
  readabilityScrim: number;
}

export interface SolarJourneyStar {
  x: number; // 0..1
  y: number; // 0..0.76
  radius: number;
  baseAlpha: number;
  twinkleSpeed: number;
  twinklePhase: number;
  tint: string;
}

export interface SolarJourneyCloud {
  x: number; // -0.25..1.25
  y: number; // 0.12..0.64
  scale: number;
  speed: number;
  layer: 0 | 1 | 2; // 0=distant cirrus, 1=mid cumulus, 2=foreground soft wisps
  puffs: { ox: number; oy: number; rx: number; ry: number; alpha: number }[];
}

export interface SolarJourneySceneAssets {
  stars: SolarJourneyStar[];
  clouds: SolarJourneyCloud[];
}

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = clamp((x - edge0) / Math.max(0.0001, edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function adjustSaturationAndBrightness(
  rgb: RGB,
  saturationFactor: number,
  brightnessFactor: number
): RGB {
  const lum = 0.2126 * rgb[0] + 0.7152 * rgb[1] + 0.0722 * rgb[2];
  const r = (lum + (rgb[0] - lum) * saturationFactor) * brightnessFactor;
  const g = (lum + (rgb[1] - lum) * saturationFactor) * brightnessFactor;
  const b = (lum + (rgb[2] - lum) * saturationFactor) * brightnessFactor;
  return [
    Math.round(clamp(r, 0, 255)),
    Math.round(clamp(g, 0, 255)),
    Math.round(clamp(b, 0, 255)),
  ];
}

function lerpRgbTuple(a: RGB, b: RGB, t: number): RGB {
  const c = clamp(t, 0, 1);
  return [
    Math.round(lerp(a[0], b[0], c)),
    Math.round(lerp(a[1], b[1], c)),
    Math.round(lerp(a[2], b[2], c)),
  ];
}

function rgbCss(rgb: RGB, alpha = 1): string {
  if (alpha >= 0.999) {
    return `rgb(${rgb[0]}, ${rgb[1]}, ${rgb[2]})`;
  }
  return `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${alpha.toFixed(3)})`;
}

// ============================================================================
// LOCATION & ASTRONOMICAL SOLAR / LUNAR ENGINE (NOAA / SUNCALC EQUATIONS)
// ============================================================================

export function getFallbackCoordinates(): SolarJourneyCoordinates {
  if (typeof window !== 'undefined') {
    try {
      const cached = localStorage.getItem(SOLAR_JOURNEY_COORDS_KEY);
      if (cached) {
        const parsed = JSON.parse(cached);
        if (
          typeof parsed?.latitude === 'number' &&
          typeof parsed?.longitude === 'number' &&
          Number.isFinite(parsed.latitude) &&
          Number.isFinite(parsed.longitude)
        ) {
          return parsed;
        }
      }
    } catch {}
  }

  // Approximate longitude from browser timezone offset (15 deg per hour)
  const tzOffsetMin = new Date().getTimezoneOffset(); // minutes behind UTC
  const approxLon = clamp((-tzOffsetMin / 60) * 15, -180, 180);
  // Moderate mid-latitude default (e.g. ~20°N in India/tropics or 35°N temperate)
  const approxLat = approxLon >= 60 && approxLon <= 95 ? 13.08 : 34.0;
  return {
    latitude: approxLat,
    longitude: approxLon,
    source: 'timezone-fallback',
  };
}

export function persistCoordinates(coords: SolarJourneyCoordinates): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SOLAR_JOURNEY_COORDS_KEY, JSON.stringify(coords));
  } catch {}
}

/**
 * Day of year (1..366) for NOAA solar calculations.
 */
function getDayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  return Math.floor(diff / 86400000);
}

/**
 * Compute lunar synodic phase fraction (0 = New Moon, 0.5 = Full Moon, 1 = New Moon).
 */
function computeLunarPhaseFraction(date: Date): number {
  const knownNewMoonMs = Date.UTC(2000, 0, 6, 18, 14, 0);
  const synodicMonthDays = 29.53058867;
  const elapsedDays = (date.getTime() - knownNewMoonMs) / 86400000;
  const cycle = ((elapsedDays % synodicMonthDays) + synodicMonthDays) % synodicMonthDays;
  return cycle / synodicMonthDays;
}

/**
 * Accurate real-time NOAA astronomical solar calculator for local date, time, and coordinates.
 */
export function computeSolarJourneyAstronomy(
  date: Date,
  effectiveHours: number,
  coords: SolarJourneyCoordinates
): SolarJourneyAstronomicalState {
  const h = ((effectiveHours % 24) + 24) % 24;
  const lat = clamp(coords.latitude, -64, 64);
  const lon = clamp(coords.longitude, -180, 180);
  const latRad = lat * DEG2RAD;

  const dayOfYear = getDayOfYear(date);
  // Fractional year gamma (radians)
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (h - 12) / 24);

  // Equation of time (minutes)
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  // Solar declination angle (radians)
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const browserTzHours = -date.getTimezoneOffset() / 60;
  const tzHours = Math.abs(lon / 15 - browserTzHours) > 3 ? lon / 15 : browserTzHours;
  // Time offset (minutes)
  const timeOffset = eqTime + 4 * lon - 60 * tzHours;
  const trueSolarTimeMin = ((h * 60 + timeOffset) % 1440 + 1440) % 1440;
  const hourAngleDeg = trueSolarTimeMin / 4 - 180;
  const hourAngleRad = hourAngleDeg * DEG2RAD;

  // Solar zenith & altitude (elevation angle)
  const cosZenith = clamp(
    Math.sin(latRad) * Math.sin(decl) +
      Math.cos(latRad) * Math.cos(decl) * Math.cos(hourAngleRad),
    -1,
    1
  );
  const zenithRad = Math.acos(cosZenith);
  const solarAltitudeDeg = 90 - zenithRad * RAD2DEG;

  // Solar azimuth (clockwise from North)
  const sinZenith = Math.max(0.0001, Math.sin(zenithRad));
  const cosAz = clamp(
    (Math.sin(decl) - Math.sin(latRad) * cosZenith) / (Math.cos(latRad) * sinZenith),
    -1,
    1
  );
  let solarAzimuthDeg = Math.acos(cosAz) * RAD2DEG;
  if (hourAngleDeg > 0) {
    solarAzimuthDeg = 360 - solarAzimuthDeg;
  }

  // Dynamic local sunrise, solar noon, and sunset hours (using standard -0.833 deg horizon refraction)
  const zenithSunriseRad = 90.833 * DEG2RAD;
  const cosHaSunrise = clamp(
    Math.cos(zenithSunriseRad) / (Math.cos(latRad) * Math.cos(decl)) -
      Math.tan(latRad) * Math.tan(decl),
    -0.98,
    0.98
  );
  const haSunriseDeg = Math.acos(cosHaSunrise) * RAD2DEG;

  const solarNoonMin = 720 - 4 * lon - eqTime + tzHours * 60;
  const sunriseHour = clamp((solarNoonMin - haSunriseDeg * 4) / 60, 3.5, 9.0);
  const solarNoonHour = clamp(solarNoonMin / 60, 10.5, 14.5);
  const sunsetHour = clamp((solarNoonMin + haSunriseDeg * 4) / 60, 15.0, 21.5);

  const dayLength = Math.max(4, sunsetHour - sunriseHour);
  const dayProgress = (h - sunriseHour) / dayLength; // 0 at sunrise, 0.5 noon, 1 sunset

  // Night progress: 0 at sunset -> 0.5 around solar midnight -> 1 at next sunrise
  const nightLength = 24 - dayLength;
  let hoursSinceSunset = h - sunsetHour;
  if (hoursSinceSunset < 0) hoursSinceSunset += 24;
  const nightProgress = clamp(hoursSinceSunset / Math.max(4, nightLength), 0, 1);

  // Screen trajectory coordinates for the 3D sun
  // Horizon sits at y = 0.78; sun peaks near y = 0.18 at local solar noon
  const horizonY = 0.78;
  const peakY = 0.17;
  const clampedDayX = clamp(dayProgress, -0.18, 1.18);
  const sunXNorm = lerp(0.11, 0.89, clamp(clampedDayX, -0.15, 1.15));

  // Derive vertical elevation cleanly from real solar altitude relative to local maximum altitude
  const maxAltitudeDeg = Math.max(22, 90 - Math.abs(lat - decl * RAD2DEG));
  const altNormalized = solarAltitudeDeg / maxAltitudeDeg;
  let sunYNorm: number;
  if (altNormalized >= 0) {
    // Smooth architectural dome arc above horizon
    const curvedLift = Math.pow(clamp(altNormalized, 0, 1), 0.76);
    sunYNorm = lerp(horizonY, peakY, curvedLift);
  } else {
    // Gracefully dips below the horizon line
    sunYNorm = horizonY + Math.min(0.32, Math.abs(altNormalized) * 0.45);
  }

  // Lunar arc across night sky (east -> zenith -> west)
  const moonVisible = h >= sunsetHour - 0.35 || h <= sunriseHour + 0.35;
  const moonXNorm = lerp(0.16, 0.84, nightProgress);
  const moonLift = Math.sin(clamp(nightProgress, 0, 1) * Math.PI);
  const moonYNorm = lerp(horizonY - 0.02, 0.20, Math.pow(Math.max(0, moonLift), 0.82));
  const moonPhaseFraction = computeLunarPhaseFraction(date);

  // Determine exact named solar phase from real altitude & time
  let phase: SolarJourneyPhase;
  let phaseLabel: string;
  if (solarAltitudeDeg < -16) {
    if (h >= 23.0 || h < 3.0) {
      phase = 'midnight';
      phaseLabel = 'Midnight OLED';
    } else if (h >= 3.0 && h < sunriseHour - 0.6) {
      phase = 'pre-dawn';
      phaseLabel = 'Pre-Dawn';
    } else {
      phase = 'night';
      phaseLabel = 'Starry Night';
    }
  } else if (solarAltitudeDeg < -3) {
    if (h < solarNoonHour) {
      phase = 'pre-dawn';
      phaseLabel = 'Dawn Glow';
    } else {
      phase = 'twilight';
      phaseLabel = 'Twilight';
    }
  } else if (solarAltitudeDeg < 11) {
    if (h < solarNoonHour) {
      phase = 'sunrise';
      phaseLabel = 'Sunrise';
    } else {
      phase = 'sunset';
      phaseLabel = 'Sunset';
    }
  } else if (h < solarNoonHour - 1.5) {
    phase = 'morning';
    phaseLabel = 'Morning';
  } else if (h <= solarNoonHour + 1.5) {
    phase = 'midday';
    phaseLabel = 'Midday';
  } else {
    phase = 'afternoon';
    phaseLabel = 'Afternoon';
  }

  return {
    effectiveHours: h,
    solarAltitudeDeg,
    solarAzimuthDeg,
    sunriseHour,
    solarNoonHour,
    sunsetHour,
    dayProgress,
    nightProgress,
    sunXNorm,
    sunYNorm,
    moonXNorm,
    moonYNorm,
    moonVisible,
    moonPhaseFraction,
    phase,
    phaseLabel,
    isDaytime: solarAltitudeDeg > -1.5,
  };
}

// ============================================================================
// SKY PALETTE ENGINE (4 SUNRISE/SUNSET COLOR THEMES + DYNAMIC DAY ANCHORING)
// ============================================================================

function getThemeAccentStops(theme: SolarJourneyColorTheme): {
  sunriseUpper: RGB;
  sunriseMid: RGB;
  sunriseHorizon: RGB;
  sunriseGlow: RGB;
  sunsetUpper: RGB;
  sunsetMid: RGB;
  sunsetHorizon: RGB;
  sunsetGlow: RGB;
  twilightMid: RGB;
  twilightHorizon: RGB;
} {
  switch (theme) {
    case 'alpine-rose':
      return {
        sunriseUpper: [46, 36, 98],
        sunriseMid: [188, 78, 126],
        sunriseHorizon: [252, 168, 134],
        sunriseGlow: [255, 196, 164],
        sunsetUpper: [54, 28, 92],
        sunsetMid: [198, 66, 124],
        sunsetHorizon: [250, 142, 114],
        sunsetGlow: [255, 168, 146],
        twilightMid: [42, 24, 78],
        twilightHorizon: [118, 46, 96],
      };
    case 'desert-amber':
      return {
        sunriseUpper: [34, 42, 86],
        sunriseMid: [196, 92, 46],
        sunriseHorizon: [254, 186, 86],
        sunriseGlow: [255, 208, 110],
        sunsetUpper: [56, 26, 54],
        sunsetMid: [216, 86, 34],
        sunsetHorizon: [255, 158, 52],
        sunsetGlow: [255, 174, 68],
        twilightMid: [38, 22, 48],
        twilightHorizon: [114, 46, 44],
      };
    case 'violet-aurora':
      return {
        sunriseUpper: [26, 30, 82],
        sunriseMid: [116, 68, 158],
        sunriseHorizon: [228, 134, 146],
        sunriseGlow: [242, 168, 186],
        sunsetUpper: [32, 20, 74],
        sunsetMid: [128, 54, 156],
        sunsetHorizon: [232, 108, 124],
        sunsetGlow: [244, 134, 162],
        twilightMid: [26, 18, 62],
        twilightHorizon: [82, 44, 116],
      };
    case 'samsung-horizon':
    default:
      return {
        sunriseUpper: [30, 52, 112],
        sunriseMid: [212, 102, 86],
        sunriseHorizon: [255, 182, 98],
        sunriseGlow: [255, 202, 118],
        sunsetUpper: [42, 26, 86],
        sunsetMid: [214, 84, 78],
        sunsetHorizon: [254, 148, 68],
        sunsetGlow: [255, 168, 86],
        twilightMid: [30, 24, 68],
        twilightHorizon: [112, 48, 84],
      };
  }
}

/**
 * Builds dynamically anchored 24-hour palette keyframes aligned to the user's true sunrise, noon, and sunset.
 */
function sampleDynamicSkyColors(
  astro: SolarJourneyAstronomicalState,
  theme: SolarJourneyColorTheme,
  skyColorIntensityPct: number,
  brightnessPct: number
) {
  const sr = astro.sunriseHour;
  const noon = astro.solarNoonHour;
  const ss = astro.sunsetHour;
  const accent = getThemeAccentStops(theme);

  const stops: SkyStop[] = [
    // Deep Midnight OLED Black
    {
      hour: 0.0,
      zenith: [0, 0, 0],
      upper: [1, 3, 8],
      mid: [4, 8, 20],
      horizon: [8, 14, 30],
      glow: [24, 38, 72],
      cloudLit: [26, 36, 62],
      cloudShadow: [6, 10, 22],
      starVisibility: 1.0,
      horizonGlowAlpha: 0.08,
      readabilityScrim: 0.04,
    },
    // Late Midnight OLED
    {
      hour: Math.max(1.5, sr - 2.4),
      zenith: [0, 0, 0],
      upper: [2, 5, 14],
      mid: [7, 13, 30],
      horizon: [14, 22, 46],
      glow: [34, 48, 88],
      cloudLit: [32, 44, 76],
      cloudShadow: [8, 12, 26],
      starVisibility: 0.94,
      horizonGlowAlpha: 0.12,
      readabilityScrim: 0.06,
    },
    // Pre-Dawn
    {
      hour: Math.max(2.5, sr - 1.15),
      zenith: [6, 10, 28],
      upper: [18, 24, 60],
      mid: [54, 42, 88],
      horizon: [128, 70, 94],
      glow: [186, 102, 92],
      cloudLit: [132, 82, 102],
      cloudShadow: [24, 22, 48],
      starVisibility: 0.55,
      horizonGlowAlpha: 0.35,
      readabilityScrim: 0.12,
    },
    // Sunrise
    {
      hour: sr,
      zenith: [18, 34, 78],
      upper: accent.sunriseUpper,
      mid: accent.sunriseMid,
      horizon: accent.sunriseHorizon,
      glow: accent.sunriseGlow,
      cloudLit: [255, 208, 168],
      cloudShadow: [96, 62, 88],
      starVisibility: 0.14,
      horizonGlowAlpha: 0.82,
      readabilityScrim: 0.18,
    },
    // Golden Morning
    {
      hour: sr + 1.35,
      zenith: [16, 78, 152],
      upper: [36, 122, 198],
      mid: [104, 174, 226],
      horizon: [232, 208, 184],
      glow: [255, 228, 172],
      cloudLit: [255, 244, 228],
      cloudShadow: [128, 152, 186],
      starVisibility: 0.0,
      horizonGlowAlpha: 0.5,
      readabilityScrim: 0.26,
    },
    // Midday Zenith
    {
      hour: noon,
      zenith: [10, 74, 154],
      upper: [26, 118, 198],
      mid: [72, 166, 232],
      horizon: [164, 214, 244],
      glow: [246, 250, 255],
      cloudLit: [255, 255, 255],
      cloudShadow: [140, 174, 206],
      starVisibility: 0.0,
      horizonGlowAlpha: 0.34,
      readabilityScrim: 0.3,
    },
    // Warm Afternoon
    {
      hour: ss - 1.6,
      zenith: [18, 72, 146],
      upper: [44, 114, 186],
      mid: [122, 162, 208],
      horizon: [234, 192, 154],
      glow: [255, 212, 148],
      cloudLit: [255, 236, 206],
      cloudShadow: [118, 126, 158],
      starVisibility: 0.0,
      horizonGlowAlpha: 0.48,
      readabilityScrim: 0.25,
    },
    // Sunset (Orange / Pink / Purple atmospheric gradient)
    {
      hour: ss,
      zenith: [24, 18, 62],
      upper: accent.sunsetUpper,
      mid: accent.sunsetMid,
      horizon: accent.sunsetHorizon,
      glow: accent.sunsetGlow,
      cloudLit: [255, 178, 128],
      cloudShadow: [86, 44, 86],
      starVisibility: 0.16,
      horizonGlowAlpha: 0.88,
      readabilityScrim: 0.18,
    },
    // Twilight
    {
      hour: Math.min(22.2, ss + 1.1),
      zenith: [6, 8, 26],
      upper: [16, 18, 52],
      mid: accent.twilightMid,
      horizon: accent.twilightHorizon,
      glow: [168, 74, 108],
      cloudLit: [108, 62, 98],
      cloudShadow: [18, 16, 40],
      starVisibility: 0.68,
      horizonGlowAlpha: 0.34,
      readabilityScrim: 0.1,
    },
    // Deep Night
    {
      hour: Math.min(23.2, ss + 2.4),
      zenith: [0, 1, 5],
      upper: [4, 9, 24],
      mid: [10, 18, 42],
      horizon: [18, 28, 56],
      glow: [40, 56, 98],
      cloudLit: [38, 52, 86],
      cloudShadow: [8, 14, 30],
      starVisibility: 0.96,
      horizonGlowAlpha: 0.12,
      readabilityScrim: 0.05,
    },
    // Midnight wrap
    {
      hour: 24.0,
      zenith: [0, 0, 0],
      upper: [1, 3, 8],
      mid: [4, 8, 20],
      horizon: [8, 14, 30],
      glow: [24, 38, 72],
      cloudLit: [26, 36, 62],
      cloudShadow: [6, 10, 22],
      starVisibility: 1.0,
      horizonGlowAlpha: 0.08,
      readabilityScrim: 0.04,
    },
  ];

  // Ensure strictly non-decreasing hours for safe interpolation
  for (let i = 1; i < stops.length; i++) {
    if (stops[i].hour <= stops[i - 1].hour) {
      stops[i].hour = stops[i - 1].hour + 0.05;
    }
  }

  const h = astro.effectiveHours;
  let s0 = stops[0];
  let s1 = stops[stops.length - 1];
  for (let i = 0; i < stops.length - 1; i++) {
    if (h >= stops[i].hour && h <= stops[i + 1].hour) {
      s0 = stops[i];
      s1 = stops[i + 1];
      break;
    }
  }

  const rawT = (h - s0.hour) / Math.max(0.001, s1.hour - s0.hour);
  // Smooth cubic easing between atmospheric keyframes
  const t = rawT * rawT * (3 - 2 * rawT);

  const satFactor = clamp(skyColorIntensityPct / 100, 0.4, 1.5);
  const brightFactor = clamp(brightnessPct / 100, 0.35, 1.3);

  return {
    zenith: adjustSaturationAndBrightness(lerpRgbTuple(s0.zenith, s1.zenith, t), satFactor, brightFactor),
    upper: adjustSaturationAndBrightness(lerpRgbTuple(s0.upper, s1.upper, t), satFactor, brightFactor),
    mid: adjustSaturationAndBrightness(lerpRgbTuple(s0.mid, s1.mid, t), satFactor, brightFactor),
    horizon: adjustSaturationAndBrightness(lerpRgbTuple(s0.horizon, s1.horizon, t), satFactor, brightFactor),
    glow: adjustSaturationAndBrightness(lerpRgbTuple(s0.glow, s1.glow, t), satFactor, brightFactor),
    cloudLit: adjustSaturationAndBrightness(lerpRgbTuple(s0.cloudLit, s1.cloudLit, t), satFactor, brightFactor),
    cloudShadow: adjustSaturationAndBrightness(lerpRgbTuple(s0.cloudShadow, s1.cloudShadow, t), satFactor, brightFactor),
    starVisibility: lerp(s0.starVisibility, s1.starVisibility, t),
    horizonGlowAlpha: lerp(s0.horizonGlowAlpha, s1.horizonGlowAlpha, t),
    readabilityScrim: lerp(s0.readabilityScrim, s1.readabilityScrim, t),
  };
}

// ============================================================================
// PROCEDURAL SCENE ASSETS (DETERMINISTIC SEEDED STARS & VOLUMETRIC CLOUDS)
// ============================================================================

function mulberry32(seed: number) {
  let a = seed;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function createSolarJourneyAssets(maxStars = 220): SolarJourneySceneAssets {
  const rand = mulberry32(20261205);
  const starTints = [
    '255, 255, 255',
    '215, 232, 255',
    '255, 244, 224',
    '195, 220, 255',
    '255, 232, 205',
  ];

  const stars: SolarJourneyStar[] = [];
  for (let i = 0; i < maxStars; i++) {
    const isHeroStar = i < 18;
    stars.push({
      x: rand(),
      y: Math.pow(rand(), 1.15) * 0.75,
      radius: isHeroStar ? 1.35 + rand() * 1.15 : 0.45 + rand() * 0.95,
      baseAlpha: isHeroStar ? 0.65 + rand() * 0.35 : 0.22 + rand() * 0.58,
      twinkleSpeed: 0.7 + rand() * 2.4,
      twinklePhase: rand() * Math.PI * 2,
      tint: starTints[Math.floor(rand() * starTints.length)],
    });
  }

  const clouds: SolarJourneyCloud[] = [];
  const totalClouds = 11;
  for (let i = 0; i < totalClouds; i++) {
    const layer = (i < 4 ? 0 : i < 8 ? 1 : 2) as 0 | 1 | 2;
    const puffCount = layer === 0 ? 4 : layer === 1 ? 6 : 5;
    const puffs = [];
    for (let p = 0; p < puffCount; p++) {
      const spread = (p / Math.max(1, puffCount - 1) - 0.5) * 2;
      puffs.push({
        ox: spread * (0.48 + rand() * 0.14),
        oy: (rand() - 0.5) * 0.22 - (1 - Math.abs(spread)) * 0.14,
        rx: (0.28 + (1 - Math.abs(spread)) * 0.26) * (0.85 + rand() * 0.3),
        ry: (0.16 + (1 - Math.abs(spread)) * 0.18) * (0.8 + rand() * 0.3),
        alpha: 0.28 + rand() * 0.35,
      });
    }
    clouds.push({
      x: (i / totalClouds) * 1.35 - 0.15 + (rand() - 0.5) * 0.08,
      y: layer === 0 ? 0.16 + rand() * 0.18 : layer === 1 ? 0.30 + rand() * 0.22 : 0.46 + rand() * 0.18,
      scale: layer === 0 ? 0.75 + rand() * 0.35 : layer === 1 ? 0.95 + rand() * 0.45 : 1.15 + rand() * 0.45,
      speed: layer === 0 ? 0.0022 + rand() * 0.0014 : layer === 1 ? 0.0038 + rand() * 0.002 : 0.0055 + rand() * 0.0025,
      layer,
      puffs,
    });
  }

  return { stars, clouds };
}

// ============================================================================
// SAMSUNG GALAXY-INSPIRED 3D SOLAR CANVAS RENDERER
// ============================================================================

export function renderSolarJourneyFrame(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  astro: SolarJourneyAstronomicalState,
  settings: SolarJourneySettings,
  assets: SolarJourneySceneAssets,
  elapsedSec: number,
  dtSec: number,
  isCompactPreview = false
): void {
  if (width <= 0 || height <= 0) return;

  const palette = sampleDynamicSkyColors(
    astro,
    settings.colorTheme,
    settings.skyColorIntensity,
    settings.brightness
  );

  const horizonY = height * 0.785;
  const minDim = Math.min(width, height);
  const sunX = astro.sunXNorm * width;
  const sunY = astro.sunYNorm * height;
  const sunVisibleFactor = smoothstep(-9, 3.5, astro.solarAltitudeDeg);
  const sunHorizonProximity = 1 - clamp(Math.abs(astro.solarAltitudeDeg) / 22, 0, 1);
  const glowScale = clamp(settings.sunGlow / 100, 0, 1.5);
  const sizeScale = clamp(settings.sunSize / 100, 0.5, 1.6);

  // 1. MULTI-STOP ATMOSPHERIC SKY GRADIENT
  const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
  skyGrad.addColorStop(0.0, rgbCss(palette.zenith));
  skyGrad.addColorStop(0.32, rgbCss(palette.upper));
  skyGrad.addColorStop(0.64, rgbCss(palette.mid));
  skyGrad.addColorStop(0.84, rgbCss(palette.horizon));
  skyGrad.addColorStop(1.0, rgbCss(palette.cloudShadow));
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, width, height);

  // 2. DIRECTIONAL MIE ATMOSPHERIC SCATTERING DOME AROUND THE SUN
  if (sunVisibleFactor > 0.01 && glowScale > 0.01) {
    const scatterRadius = Math.max(width, height) * (0.48 + 0.24 * sunHorizonProximity) * (0.75 + 0.25 * glowScale);
    const scatterGrad = ctx.createRadialGradient(
      sunX,
      Math.min(sunY, horizonY + height * 0.05),
      0,
      sunX,
      Math.min(sunY, horizonY + height * 0.05),
      scatterRadius
    );
    const scatterAlpha = (0.28 + 0.34 * sunHorizonProximity) * sunVisibleFactor * Math.min(1.2, glowScale);
    scatterGrad.addColorStop(0.0, rgbCss(palette.glow, clamp(scatterAlpha, 0, 0.82)));
    scatterGrad.addColorStop(0.32, rgbCss(palette.horizon, clamp(scatterAlpha * 0.55, 0, 0.55)));
    scatterGrad.addColorStop(0.7, rgbCss(palette.mid, clamp(scatterAlpha * 0.18, 0, 0.22)));
    scatterGrad.addColorStop(1.0, 'rgba(0,0,0,0)');
    ctx.fillStyle = scatterGrad;
    ctx.fillRect(0, 0, width, height);
  }

  // 3. HORIZON ATMOSPHERIC BAND (WARM SUNRISE/SUNSET OR COOL NIGHT AIRGLOW)
  if (palette.horizonGlowAlpha > 0.02) {
    const bandHeight = height * 0.36;
    const bandGrad = ctx.createLinearGradient(0, horizonY - bandHeight, 0, horizonY + height * 0.06);
    bandGrad.addColorStop(0, 'rgba(0,0,0,0)');
    bandGrad.addColorStop(0.62, rgbCss(palette.glow, palette.horizonGlowAlpha * 0.26));
    bandGrad.addColorStop(0.9, rgbCss(palette.horizon, palette.horizonGlowAlpha * 0.52));
    bandGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = bandGrad;
    ctx.fillRect(0, horizonY - bandHeight, width, bandHeight + height * 0.08);
  }

  // 4. NIGHT STARFIELD & SUBTLE GALACTIC VEIL
  if (settings.showStars && palette.starVisibility > 0.02 && settings.starDensity > 0) {
    const activeStarCount = Math.floor(
      assets.stars.length *
        clamp(settings.starDensity / 100, 0, 1) *
        (isCompactPreview ? 0.55 : 1)
    );
    const speedFactor = settings.animationSpeed;

    // Subtle deep-night Milky Way dust arc at midnight
    if (palette.starVisibility > 0.65 && !isCompactPreview) {
      ctx.save();
      ctx.translate(width * 0.52, height * 0.32);
      ctx.rotate(-0.34);
      const mwGrad = ctx.createRadialGradient(0, 0, minDim * 0.02, 0, 0, width * 0.42);
      const mwAlpha = (palette.starVisibility - 0.65) * 0.16 * (settings.starDensity / 100);
      mwGrad.addColorStop(0, `rgba(148, 178, 255, ${mwAlpha.toFixed(3)})`);
      mwGrad.addColorStop(0.5, `rgba(98, 118, 210, ${(mwAlpha * 0.45).toFixed(3)})`);
      mwGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.scale(1.6, 0.36);
      ctx.fillStyle = mwGrad;
      ctx.beginPath();
      ctx.arc(0, 0, width * 0.42, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    for (let i = 0; i < activeStarCount; i++) {
      const star = assets.stars[i];
      const twinkle =
        0.58 +
        0.42 *
          Math.sin(elapsedSec * star.twinkleSpeed * Math.max(0.15, speedFactor) + star.twinklePhase);
      // Fade stars near horizon haze
      const heightFade = smoothstep(0.76, 0.42, star.y);
      const alpha = star.baseAlpha * twinkle * palette.starVisibility * heightFade;
      if (alpha < 0.02) continue;

      const sx = star.x * width;
      const sy = star.y * height;
      const r = star.radius * (isCompactPreview ? 0.8 : 1);

      ctx.fillStyle = `rgba(${star.tint}, ${clamp(alpha, 0, 1).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();

      // Subtle 4-point diffraction sparkle on brightest stars
      if (r > 1.55 && alpha > 0.52 && !isCompactPreview) {
        const arm = r * 3.2;
        ctx.strokeStyle = `rgba(${star.tint}, ${(alpha * 0.34).toFixed(3)})`;
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.moveTo(sx - arm, sy);
        ctx.lineTo(sx + arm, sy);
        ctx.moveTo(sx, sy - arm);
        ctx.lineTo(sx, sy + arm);
        ctx.stroke();
      }
    }
  }

  // 5. REALISTIC 3D SHADED MOON WITH PHASE TERMINATOR
  if (settings.showMoon && astro.moonVisible && palette.starVisibility > 0.08) {
    const moonX = astro.moonXNorm * width;
    const moonY = astro.moonYNorm * height;
    const moonAlpha = smoothstep(0.08, 0.55, palette.starVisibility);
    const moonRadius = minDim * (isCompactPreview ? 0.055 : 0.036);

    // Outer moonlight atmospheric halo
    const haloRadius = moonRadius * (4.6 + glowScale * 1.4);
    const moonHalo = ctx.createRadialGradient(moonX, moonY, moonRadius * 0.6, moonX, moonY, haloRadius);
    moonHalo.addColorStop(0, `rgba(216, 232, 255, ${(0.24 * moonAlpha).toFixed(3)})`);
    moonHalo.addColorStop(0.4, `rgba(148, 178, 238, ${(0.1 * moonAlpha).toFixed(3)})`);
    moonHalo.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = moonHalo;
    ctx.beginPath();
    ctx.arc(moonX, moonY, haloRadius, 0, Math.PI * 2);
    ctx.fill();

    // 3D lunar sphere
    ctx.save();
    ctx.beginPath();
    ctx.arc(moonX, moonY, moonRadius, 0, Math.PI * 2);
    ctx.clip();

    const moonBodyGrad = ctx.createRadialGradient(
      moonX - moonRadius * 0.28,
      moonY - moonRadius * 0.25,
      moonRadius * 0.08,
      moonX,
      moonY,
      moonRadius * 1.1
    );
    moonBodyGrad.addColorStop(0, `rgba(252, 253, 255, ${(0.96 * moonAlpha).toFixed(3)})`);
    moonBodyGrad.addColorStop(0.65, `rgba(218, 226, 240, ${(0.94 * moonAlpha).toFixed(3)})`);
    moonBodyGrad.addColorStop(1, `rgba(148, 162, 188, ${(0.9 * moonAlpha).toFixed(3)})`);
    ctx.fillStyle = moonBodyGrad;
    ctx.fillRect(moonX - moonRadius, moonY - moonRadius, moonRadius * 2, moonRadius * 2);

    // Subtle lunar maria craters for 3D depth
    const craters = [
      { ox: -0.22, oy: -0.18, r: 0.24, a: 0.12 },
      { ox: 0.18, oy: -0.12, r: 0.18, a: 0.1 },
      { ox: 0.06, oy: 0.24, r: 0.26, a: 0.11 },
      { ox: -0.3, oy: 0.16, r: 0.14, a: 0.09 },
    ];
    for (const c of craters) {
      ctx.fillStyle = `rgba(92, 108, 138, ${(c.a * moonAlpha).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(moonX + c.ox * moonRadius, moonY + c.oy * moonRadius, c.r * moonRadius, 0, Math.PI * 2);
      ctx.fill();
    }

    // Lunar phase shadow mask (realistic waxing/waning illumination, always keeping >= 22% crescent visible)
    const phaseAngle = astro.moonPhaseFraction * Math.PI * 2;
    const shadowOffsetX = Math.cos(phaseAngle) * moonRadius * 1.35;
    if (Math.abs(Math.cos(phaseAngle)) > 0.15) {
      const shadowGrad = ctx.createRadialGradient(
        moonX + shadowOffsetX,
        moonY,
        moonRadius * 0.2,
        moonX + shadowOffsetX,
        moonY,
        moonRadius * 1.15
      );
      shadowGrad.addColorStop(0, `rgba(6, 10, 24, ${(0.76 * moonAlpha).toFixed(3)})`);
      shadowGrad.addColorStop(0.75, `rgba(6, 10, 24, ${(0.58 * moonAlpha).toFixed(3)})`);
      shadowGrad.addColorStop(1, 'rgba(6, 10, 24, 0)');
      ctx.fillStyle = shadowGrad;
      ctx.beginPath();
      ctx.arc(moonX + shadowOffsetX, moonY, moonRadius * 1.15, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  // 6. SAMSUNG GALAXY-INSPIRED REALISTIC 3D SUN BODY, CORONA & LIGHT SHAFTS
  if (sunVisibleFactor > 0.01) {
    const baseRadius = minDim * (isCompactPreview ? 0.082 : 0.056) * sizeScale;
    // Slight realistic optical magnification near the horizon
    const sunRadius = baseRadius * (1 + 0.18 * sunHorizonProximity);

    // Subtle volumetric sunbeams / crepuscular rays
    if (!isCompactPreview && glowScale > 0.2) {
      ctx.save();
      ctx.translate(sunX, sunY);
      const rayRotation = elapsedSec * 0.018 * settings.animationSpeed;
      ctx.rotate(rayRotation);
      const rayCount = 8;
      const rayAlpha = 0.075 * sunVisibleFactor * Math.min(1.2, glowScale);
      for (let i = 0; i < rayCount; i++) {
        const angle = (i / rayCount) * Math.PI * 2;
        const rayLen = sunRadius * (5.2 + 2.2 * Math.sin(elapsedSec * 0.35 + i));
        const grad = ctx.createLinearGradient(0, 0, Math.cos(angle) * rayLen, Math.sin(angle) * rayLen);
        grad.addColorStop(0, rgbCss(palette.glow, rayAlpha));
        grad.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.arc(0, 0, rayLen, angle - 0.08, angle + 0.08);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();
    }

    // Outer volumetric solar corona
    if (glowScale > 0.02) {
      const coronaOuter = sunRadius * (3.6 + glowScale * 2.4);
      const coronaGrad = ctx.createRadialGradient(sunX, sunY, sunRadius * 0.72, sunX, sunY, coronaOuter);
      const coreTint: RGB = sunHorizonProximity > 0.5
        ? [255, 198, 122]
        : [255, 246, 214];
      coronaGrad.addColorStop(0.0, rgbCss([255, 252, 236], clamp(0.82 * sunVisibleFactor * Math.min(1.2, glowScale), 0, 0.92)));
      coronaGrad.addColorStop(0.24, rgbCss(coreTint, clamp(0.45 * sunVisibleFactor * Math.min(1.2, glowScale), 0, 0.65)));
      coronaGrad.addColorStop(0.55, rgbCss(palette.glow, clamp(0.18 * sunVisibleFactor * Math.min(1.2, glowScale), 0, 0.35)));
      coronaGrad.addColorStop(1.0, 'rgba(255, 220, 150, 0)');
      ctx.fillStyle = coronaGrad;
      ctx.beginPath();
      ctx.arc(sunX, sunY, coronaOuter, 0, Math.PI * 2);
      ctx.fill();
    }

    // 3D Solar Photosphere with limb darkening & subtle animated convection shimmer
    ctx.save();
    // Clip above horizon line slightly blended so sun rises/sets realistically behind the earth horizon
    ctx.beginPath();
    ctx.rect(0, 0, width, horizonY + height * 0.025);
    ctx.clip();

    const shimmerOffset = Math.sin(elapsedSec * 0.9 * settings.animationSpeed) * sunRadius * 0.06;
    const sphereGrad = ctx.createRadialGradient(
      sunX - sunRadius * 0.22 + shimmerOffset,
      sunY - sunRadius * 0.22,
      sunRadius * 0.04,
      sunX,
      sunY,
      sunRadius
    );
    if (sunHorizonProximity > 0.55) {
      // Rich golden-crimson sunrise / sunset 3D solar orb
      sphereGrad.addColorStop(0.0, `rgba(255, 252, 236, ${sunVisibleFactor.toFixed(3)})`);
      sphereGrad.addColorStop(0.42, `rgba(255, 224, 146, ${sunVisibleFactor.toFixed(3)})`);
      sphereGrad.addColorStop(0.78, `rgba(255, 148, 66, ${(sunVisibleFactor * 0.96).toFixed(3)})`);
      sphereGrad.addColorStop(1.0, `rgba(224, 78, 38, ${(sunVisibleFactor * 0.88).toFixed(3)})`);
    } else {
      // Radiant white-gold midday 3D solar sphere
      sphereGrad.addColorStop(0.0, `rgba(255, 255, 252, ${sunVisibleFactor.toFixed(3)})`);
      sphereGrad.addColorStop(0.5, `rgba(255, 248, 218, ${sunVisibleFactor.toFixed(3)})`);
      sphereGrad.addColorStop(0.84, `rgba(255, 218, 128, ${(sunVisibleFactor * 0.96).toFixed(3)})`);
      sphereGrad.addColorStop(1.0, `rgba(255, 176, 78, ${(sunVisibleFactor * 0.85).toFixed(3)})`);
    }

    ctx.fillStyle = sphereGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunRadius, 0, Math.PI * 2);
    ctx.fill();

    // Subtle animated surface plasma rim highlight
    ctx.strokeStyle = `rgba(255, 255, 240, ${(0.32 * sunVisibleFactor).toFixed(3)})`;
    ctx.lineWidth = Math.max(1, sunRadius * 0.04);
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunRadius * 0.98, 0, Math.PI * 2);
    ctx.stroke();

    ctx.restore();
  }

  // 7. LAYERED VOLUMETRIC CLOUDS WITH SUN-DIRECTION RIM LIGHTING
  if (settings.cloudMovement) {
    const cloudOpacityScale = astro.isDaytime
      ? 0.42
      : lerp(0.14, 0.36, 1 - palette.starVisibility);

    for (const cloud of assets.clouds) {
      cloud.x += cloud.speed * settings.animationSpeed * dtSec;
      if (cloud.x > 1.28) cloud.x = -0.28;

      const cx = cloud.x * width;
      const cy = cloud.y * height;
      const cw = minDim * 0.34 * cloud.scale * (isCompactPreview ? 1.15 : 1);
      const ch = cw * 0.34;

      // Dynamic sun-to-cloud lighting vector
      const sunProximityToCloud = clamp(1 - Math.hypot(cx - sunX, cy - sunY) / (width * 0.65), 0, 1);

      for (const puff of cloud.puffs) {
        const px = cx + puff.ox * cw;
        const py = cy + puff.oy * ch;
        const prx = puff.rx * cw;
        const pry = puff.ry * ch;

        ctx.save();
        ctx.translate(px, py);
        ctx.scale(1, pry / Math.max(1, prx));
        const pGrad = ctx.createRadialGradient(
          (sunX - px) * 0.08,
          -prx * 0.25,
          prx * 0.05,
          0,
          0,
          prx
        );
        const litBoost = clamp(puff.alpha * cloudOpacityScale * (1 + sunProximityToCloud * 0.55), 0, 0.62);
        const shadowAlpha = clamp(litBoost * 0.52, 0, 0.4);
        pGrad.addColorStop(0.0, rgbCss(palette.cloudLit, litBoost));
        pGrad.addColorStop(0.55, rgbCss(palette.cloudShadow, shadowAlpha));
        pGrad.addColorStop(1.0, 'rgba(0, 0, 0, 0)');
        ctx.fillStyle = pGrad;
        ctx.beginPath();
        ctx.arc(0, 0, prx, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  // 8. SAMSUNG-STYLE CURVED PLANETARY HORIZON & LAYERED ATMOSPHERIC MOUNTAIN RIDGES
  drawLayeredHorizonTerrain(ctx, width, height, horizonY, sunX, sunVisibleFactor, palette);

  // 9. SUBTLE WIDGET READABILITY SCRIM (PRESERVES CRISP WHITE/LIGHT HUD CONTRAST AT MIDDAY)
  if (palette.readabilityScrim > 0.01) {
    const scrimGrad = ctx.createLinearGradient(0, 0, 0, height);
    scrimGrad.addColorStop(0, `rgba(2, 6, 18, ${(palette.readabilityScrim * 0.72).toFixed(3)})`);
    scrimGrad.addColorStop(0.5, `rgba(2, 6, 18, ${(palette.readabilityScrim * 0.45).toFixed(3)})`);
    scrimGrad.addColorStop(1, `rgba(0, 0, 0, ${(palette.readabilityScrim * 0.85).toFixed(3)})`);
    ctx.fillStyle = scrimGrad;
    ctx.fillRect(0, 0, width, height);
  }
}

function drawLayeredHorizonTerrain(
  ctx: CanvasRenderingContext2D,
  width: number,
  height: number,
  horizonY: number,
  sunX: number,
  sunVisibleFactor: number,
  palette: {
    zenith: RGB;
    mid: RGB;
    horizon: RGB;
    glow: RGB;
    cloudShadow: RGB;
    horizonGlowAlpha: number;
  }
): void {
  // Distant misty ridge layer
  ctx.beginPath();
  ctx.moveTo(0, height);
  const steps = 48;
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = u * width;
    const ridge =
      Math.sin(u * Math.PI * 2.1 + 0.5) * height * 0.022 +
      Math.sin(u * Math.PI * 5.3 + 1.8) * height * 0.011 +
      Math.cos(u * Math.PI * 9.7) * height * 0.004;
    ctx.lineTo(x, horizonY + ridge - height * 0.012);
  }
  ctx.lineTo(width, height);
  ctx.closePath();

  const farGrad = ctx.createLinearGradient(0, horizonY - height * 0.04, 0, height);
  farGrad.addColorStop(0, rgbCss(lerpRgbTuple(palette.cloudShadow, palette.horizon, 0.28), 0.78));
  farGrad.addColorStop(0.5, rgbCss(palette.cloudShadow, 0.92));
  farGrad.addColorStop(1, 'rgb(3, 5, 11)');
  ctx.fillStyle = farGrad;
  ctx.fill();

  // Subtle atmospheric sun-kissed rim haze along the horizon crest
  if (sunVisibleFactor > 0.05) {
    const rimGrad = ctx.createRadialGradient(sunX, horizonY, 0, sunX, horizonY, width * 0.42);
    rimGrad.addColorStop(0, rgbCss(palette.glow, 0.24 * sunVisibleFactor));
    rimGrad.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = rimGrad;
    ctx.fillRect(0, horizonY - height * 0.06, width, height * 0.14);
  }

  // Foreground sleek dark horizon curve (Samsung One UI style clean grounding)
  ctx.beginPath();
  ctx.moveTo(0, height);
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const x = u * width;
    // Gentle planetary curvature + soft distant hills
    const curve = Math.pow(u - 0.5, 2) * height * 0.055;
    const hill =
      Math.sin(u * Math.PI * 3.1 + 2.4) * height * 0.014 +
      Math.cos(u * Math.PI * 6.8 + 0.9) * height * 0.005;
    ctx.lineTo(x, horizonY + height * 0.028 + curve + hill);
  }
  ctx.lineTo(width, height);
  ctx.closePath();

  const nearGrad = ctx.createLinearGradient(0, horizonY, 0, height);
  nearGrad.addColorStop(0, rgbCss(lerpRgbTuple([4, 6, 14], palette.cloudShadow, 0.35), 0.96));
  nearGrad.addColorStop(1, 'rgb(0, 0, 0)');
  ctx.fillStyle = nearGrad;
  ctx.fill();
}

export function formatSolarHour(hours: number): string {
  const norm = ((hours % 24) + 24) % 24;
  const h = Math.floor(norm);
  const m = Math.floor((norm - h) * 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

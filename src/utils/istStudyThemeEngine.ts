/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import {
  AnimeRoomThemeOverride,
  AnimeRoomWeatherOverride,
} from './animeStudyRoomTypes';
import {
  DEFAULT_MADURAI_COORDS,
  StudyWeatherCondition,
} from './studyRoomWeatherEngine';

export type RGB = [number, number, number];

export type StudyRoomThemeId =
  | 'early-morning'
  | 'daytime'
  | 'evening'
  | 'dusk'
  | 'night';

export type StudyRoomSeason = 'spring' | 'summer' | 'monsoon' | 'autumn' | 'winter';

export interface SolarEphemerisIST {
  latitude: number;
  longitude: number;
  sunriseHour: number;
  solarNoonHour: number;
  sunsetHour: number;
  civilDawnHour: number;
  civilDuskHour: number;
  dayLengthHours: number;
  season: StudyRoomSeason;
  seasonLabel: string;
}

export interface StudyAtmosphereOptions {
  date?: Date;
  latitude?: number;
  longitude?: number;
  themeOverride?: AnimeRoomThemeOverride;
  weatherEnabled?: boolean;
  weatherOverride?: AnimeRoomWeatherOverride;
  liveWeatherCondition?: StudyWeatherCondition;
  liveCloudCover?: number;
  liveRainIntensity?: number;
  lightningEnabled?: boolean;
}

export interface ISTClockSnapshot {
  /** 0..23 in Asia/Kolkata */
  hours: number;
  /** 0..59 in Asia/Kolkata */
  minutes: number;
  /** 0..59 in Asia/Kolkata */
  seconds: number;
  /** 0..999 sub-second precision */
  milliseconds: number;
  /** Continuous hour 0.0 .. 23.9999 in Asia/Kolkata */
  continuousHours: number;
  /** Zero-padded 24-hour strings */
  hhStr: string;
  mmStr: string;
  ssStr: string;
  /** Previous second's zero-padded strings for smooth digit transition animations */
  prevHhStr: string;
  prevMmStr: string;
  prevSsStr: string;
  /** 12-hour display helpers */
  hours12Str: string;
  prevHours12Str: string;
  period: 'AM' | 'PM';
  /** Full weekday & date formatted via Intl.DateTimeFormat (Asia/Kolkata) */
  weekday: string;
  dateOnlyLabel: string;
  fullDateLabel: string;
  compactTimeLabel: string;
}

export interface StudyRoomThemeDefinition {
  id: StudyRoomThemeId;
  label: string;
  rangeLabel: string;
  atmosphereDescription: string;
  /** CSS variables synced smoothly to the wallpaper atmosphere wrapper */
  cssVars: {
    windowBrightness: number;
    roomOverlayColor: string;
    sunWarmthOverlay: string;
    deskLampGlowOpacity: number;
    clockGlowColor: string;
    clockTextColor: string;
    reflectionOpacity: number;
  };
}

export interface StudyRoomAtmosphereState {
  themeId: StudyRoomThemeId;
  themeLabel: string;
  themeDef: StudyRoomThemeDefinition;
  effectiveHours: number;
  /** Synthetic IST-aligned solar altitude (-28° midnight .. +66° noon) for sun/moon/avatar sync */
  solarAltitudeDeg: number;
  /** 0..1 across sunlit window period (5:00 AM .. 6:45 PM) */
  sunWindowProgress: number;
  /** 0..1 across night moon arc (6:30 PM .. 5:30 AM) */
  moonWindowProgress: number;
  /** Smoothly interpolated sky & room palette */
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
  /** Warm shelf & cove LEDs */
  ledBoost: number;
  /** Warm architectural desk lamp (0 during bright daytime, rises at Dusk, primary light 1.0 at Night) */
  deskLampStrength: number;
  /** Window outer brightness multiplier */
  windowBrightness: number;
  /** Real-world seasonal NOAA sunrise & sunset for configured location (default Madurai, Tamil Nadu) */
  ephemeris: SolarEphemerisIST;
  /** Active visual weather intensity signals */
  activeWeatherMode: 'clear' | 'cloudy' | 'rainy' | 'foggy' | 'storm';
  cloudBoost: number; // 0..1 extra cloud volume/opacity
  fogIntensity: number; // 0..1 mist & window haze
  rainIntensity: number; // 0..1 rain streak & glass droplet density
  lightningActive: boolean;
  isManualTheme: boolean;
}

const IST_TIMEZONE = 'Asia/Kolkata';

// Cached Intl.DateTimeFormat instances for zero-allocation per-frame formatting
const IST_TIME_PARTS_FMT = new Intl.DateTimeFormat('en-GB', {
  timeZone: IST_TIMEZONE,
  hour12: false,
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
});

const IST_DATE_PARTS_FMT = new Intl.DateTimeFormat('en-IN', {
  timeZone: IST_TIMEZONE,
  weekday: 'long',
  day: '2-digit',
  month: 'long',
  year: 'numeric',
});

function clamp(v: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = clamp((x - e0) / Math.max(1e-6, e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
}

function lerpRGB(a: RGB, b: RGB, t: number): RGB {
  return [
    Math.round(lerp(a[0], b[0], t)),
    Math.round(lerp(a[1], b[1], t)),
    Math.round(lerp(a[2], b[2], t)),
  ];
}

function boostSaturation(c: RGB, factor: number): RGB {
  const lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
  return [
    clamp(Math.round(lum + (c[0] - lum) * factor), 0, 255),
    clamp(Math.round(lum + (c[1] - lum) * factor), 0, 255),
    clamp(Math.round(lum + (c[2] - lum) * factor), 0, 255),
  ];
}

function extractTimeHMS(date: Date): { h: number; m: number; s: number } {
  const parts = IST_TIME_PARTS_FMT.formatToParts(date);
  let h = 0;
  let m = 0;
  let s = 0;
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.type === 'hour') h = parseInt(p.value, 10) || 0;
    else if (p.type === 'minute') m = parseInt(p.value, 10) || 0;
    else if (p.type === 'second') s = parseInt(p.value, 10) || 0;
  }
  // Guard against engines that format midnight as "24" when hour12: false
  if (h === 24) h = 0;
  return { h: clamp(h, 0, 23), m: clamp(m, 0, 59), s: clamp(s, 0, 59) };
}

// Lightweight 1-second cache for the date label so Intl weekday/month formatting only runs when the second changes
let cachedDateEpochSec = -1;
let cachedWeekday = '';
let cachedDateOnly = '';
let cachedFullDate = '';

function extractDateLabels(date: Date): {
  weekday: string;
  dateOnlyLabel: string;
  fullDateLabel: string;
} {
  const secKey = Math.floor(date.getTime() / 1000);
  if (secKey === cachedDateEpochSec && cachedFullDate) {
    return {
      weekday: cachedWeekday,
      dateOnlyLabel: cachedDateOnly,
      fullDateLabel: cachedFullDate,
    };
  }

  const parts = IST_DATE_PARTS_FMT.formatToParts(date);
  let weekday = '';
  let day = '';
  let month = '';
  let year = '';
  for (let i = 0; i < parts.length; i++) {
    const p = parts[i];
    if (p.type === 'weekday') weekday = p.value;
    else if (p.type === 'day') day = p.value;
    else if (p.type === 'month') month = p.value;
    else if (p.type === 'year') year = p.value;
  }

  cachedDateEpochSec = secKey;
  cachedWeekday = weekday;
  cachedDateOnly = `${day} ${month} ${year}`;
  cachedFullDate = `${weekday}, ${day} ${month} ${year}`;

  return {
    weekday: cachedWeekday,
    dateOnlyLabel: cachedDateOnly,
    fullDateLabel: cachedFullDate,
  };
}

/**
 * Computes exact India Standard Time (Asia/Kolkata) using Date & Intl.DateTimeFormat.
 * Accepts an optional Date instance so any time can be accurately simulated & verified.
 */
export function getISTClockSnapshot(date: Date = new Date()): ISTClockSnapshot {
  const epochMs = date.getTime();
  const { h, m, s } = extractTimeHMS(date);
  const prev = extractTimeHMS(new Date(epochMs - 1000));
  const milliseconds = ((epochMs % 1000) + 1000) % 1000;

  const hhStr = String(h).padStart(2, '0');
  const mmStr = String(m).padStart(2, '0');
  const ssStr = String(s).padStart(2, '0');

  const prevHhStr = String(prev.h).padStart(2, '0');
  const prevMmStr = String(prev.m).padStart(2, '0');
  const prevSsStr = String(prev.s).padStart(2, '0');

  const h12 = h % 12 === 0 ? 12 : h % 12;
  const prevH12 = prev.h % 12 === 0 ? 12 : prev.h % 12;
  const hours12Str = String(h12).padStart(2, '0');
  const prevHours12Str = String(prevH12).padStart(2, '0');
  const period: 'AM' | 'PM' = h >= 12 ? 'PM' : 'AM';
  const { weekday, dateOnlyLabel, fullDateLabel } = extractDateLabels(date);

  return {
    hours: h,
    minutes: m,
    seconds: s,
    milliseconds,
    continuousHours: h + m / 60 + s / 3600 + milliseconds / 3600000,
    hhStr,
    mmStr,
    ssStr,
    prevHhStr,
    prevMmStr,
    prevSsStr,
    hours12Str,
    prevHours12Str,
    period,
    weekday,
    dateOnlyLabel,
    fullDateLabel,
    compactTimeLabel: `${hours12Str}:${mmStr}:${ssStr} ${period}`,
  };
}

/**
 * Exact 5-theme definitions matching the Indian local time schedule:
 * - Early Morning: 5:00 AM – 8:00 AM
 * - Daytime:       8:00 AM – 4:00 PM
 * - Evening:       4:00 PM – 6:30 PM
 * - Dusk:          6:30 PM – 8:00 PM
 * - Night:         8:00 PM – 5:00 AM
 */
export const STUDY_ROOM_THEMES: Record<StudyRoomThemeId, StudyRoomThemeDefinition> = {
  'early-morning': {
    id: 'early-morning',
    label: 'Early Morning',
    rangeLabel: '5:00 AM – 8:00 AM',
    atmosphereDescription: 'Soft golden sunrise, light blue sky, gentle morning glow on desk',
    cssVars: {
      windowBrightness: 1.04,
      roomOverlayColor: 'rgba(255, 198, 128, 0.06)',
      sunWarmthOverlay: 'radial-gradient(ellipse at 26% 32%, rgba(255, 184, 96, 0.22), transparent 68%)',
      deskLampGlowOpacity: 0.08,
      clockGlowColor: 'rgba(255, 206, 128, 0.90)',
      clockTextColor: '#fffbeb',
      reflectionOpacity: 0.14,
    },
  },
  daytime: {
    id: 'daytime',
    label: 'Daytime',
    rangeLabel: '8:00 AM – 4:00 PM',
    atmosphereDescription: 'Bright blue sky, natural sunlight, slow white clouds, clear room lighting',
    cssVars: {
      windowBrightness: 1.08,
      roomOverlayColor: 'rgba(186, 230, 255, 0.03)',
      sunWarmthOverlay: 'radial-gradient(ellipse at 52% 24%, rgba(255, 249, 232, 0.14), transparent 66%)',
      deskLampGlowOpacity: 0.0,
      clockGlowColor: 'rgba(56, 189, 248, 0.85)',
      clockTextColor: '#f8fafc',
      reflectionOpacity: 0.12,
    },
  },
  evening: {
    id: 'evening',
    label: 'Evening',
    rangeLabel: '4:00 PM – 6:30 PM',
    atmosphereDescription: 'Orange and pink sunset, warm golden reflection across the study desk',
    cssVars: {
      windowBrightness: 0.98,
      roomOverlayColor: 'rgba(249, 136, 78, 0.10)',
      sunWarmthOverlay: 'radial-gradient(ellipse at 74% 40%, rgba(255, 140, 82, 0.26), transparent 68%)',
      deskLampGlowOpacity: 0.22,
      clockGlowColor: 'rgba(255, 166, 108, 0.92)',
      clockTextColor: '#fff7ed',
      reflectionOpacity: 0.16,
    },
  },
  dusk: {
    id: 'dusk',
    label: 'Dusk',
    rangeLabel: '6:30 PM – 8:00 PM',
    atmosphereDescription: 'Purple, dark blue & pink twilight sky with warming interior room light',
    cssVars: {
      windowBrightness: 0.84,
      roomOverlayColor: 'rgba(54, 34, 92, 0.16)',
      sunWarmthOverlay: 'radial-gradient(ellipse at 68% 58%, rgba(217, 104, 138, 0.16), transparent 68%)',
      deskLampGlowOpacity: 0.64,
      clockGlowColor: 'rgba(196, 164, 255, 0.92)',
      clockTextColor: '#f5f3ff',
      reflectionOpacity: 0.18,
    },
  },
  night: {
    id: 'night',
    label: 'Night',
    rangeLabel: '8:00 PM – 5:00 AM',
    atmosphereDescription: 'Deep navy sky, stars & moonlight, warm desk lamp as primary study light',
    cssVars: {
      windowBrightness: 0.72,
      roomOverlayColor: 'rgba(8, 16, 40, 0.24)',
      sunWarmthOverlay: 'radial-gradient(ellipse at 45% 78%, rgba(255, 184, 96, 0.18), transparent 58%)',
      deskLampGlowOpacity: 1.0,
      clockGlowColor: 'rgba(125, 211, 252, 0.94)',
      clockTextColor: '#e0f2fe',
      reflectionOpacity: 0.20,
    },
  },
};

const DEG2RAD = Math.PI / 180;
const RAD2DEG = 180 / Math.PI;
const IST_UTC_OFFSET_HOURS = 5.5;

function getISTMonthAndDayOfYear(date: Date): { month: number; dayOfYear: number } {
  const istMs = date.getTime() + IST_UTC_OFFSET_HOURS * 3600 * 1000;
  const d = new Date(istMs);
  const yearStart = Date.UTC(d.getUTCFullYear(), 0, 0);
  const dayOfYear = Math.max(
    1,
    Math.min(366, Math.floor((d.getTime() - yearStart) / 86400000))
  );
  return { month: d.getUTCMonth() + 1, dayOfYear };
}

function classifySeason(month: number): { season: StudyRoomSeason; seasonLabel: string } {
  if (month === 3 || month === 4) return { season: 'spring', seasonLabel: 'Spring' };
  if (month === 5 || month === 6) return { season: 'summer', seasonLabel: 'Summer' };
  if (month >= 7 && month <= 9) return { season: 'monsoon', seasonLabel: 'Monsoon' };
  if (month === 10 || month === 11) return { season: 'autumn', seasonLabel: 'Autumn' };
  return { season: 'winter', seasonLabel: 'Winter' };
}

/**
 * Calculates accurate real-world sunrise, solar noon, sunset, twilight, and season
 * using NOAA solar equations pinned to India Standard Time (UTC+05:30).
 * Defaults to Madurai, Tamil Nadu (9.9252° N, 78.1198° E).
 */
export function computeSolarEphemerisIST(
  date: Date = new Date(),
  latitude = DEFAULT_MADURAI_COORDS.latitude,
  longitude = DEFAULT_MADURAI_COORDS.longitude
): SolarEphemerisIST {
  const lat = clamp(latitude, -62, 62);
  const lon = clamp(longitude, -180, 180);
  const latRad = lat * DEG2RAD;
  const { month, dayOfYear } = getISTMonthAndDayOfYear(date);

  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1);
  const eqTime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  // Standard solar horizon refraction (-0.833 deg -> zenith 90.833 deg)
  const cosHa = clamp(
    Math.cos(90.833 * DEG2RAD) / (Math.cos(latRad) * Math.cos(decl)) -
      Math.tan(latRad) * Math.tan(decl),
    -0.96,
    0.96
  );
  const haDeg = Math.acos(cosHa) * RAD2DEG;

  // Civil twilight (-6 deg -> zenith 96 deg)
  const cosHaCivil = clamp(
    Math.cos(96 * DEG2RAD) / (Math.cos(latRad) * Math.cos(decl)) -
      Math.tan(latRad) * Math.tan(decl),
    -0.98,
    0.98
  );
  const haCivilDeg = Math.acos(cosHaCivil) * RAD2DEG;

  // Use IST (+5.5h) for Indian longitudes (65E..98E), otherwise approximate local meridian
  const tzHours = lon >= 65 && lon <= 98 ? IST_UTC_OFFSET_HOURS : Math.round(lon / 15);
  const solarNoonMin = 720 - 4 * lon - eqTime + tzHours * 60;

  const sunriseHour = clamp((solarNoonMin - haDeg * 4) / 60, 4.2, 8.2);
  const solarNoonHour = clamp(solarNoonMin / 60, 10.8, 13.8);
  const sunsetHour = clamp((solarNoonMin + haDeg * 4) / 60, 16.2, 20.5);
  const civilDawnHour = clamp((solarNoonMin - haCivilDeg * 4) / 60, 3.6, sunriseHour - 0.25);
  const civilDuskHour = clamp((solarNoonMin + haCivilDeg * 4) / 60, sunsetHour + 0.25, 21.5);
  const { season, seasonLabel } = classifySeason(month);

  return {
    latitude: lat,
    longitude: lon,
    sunriseHour,
    solarNoonHour,
    sunsetHour,
    civilDawnHour,
    civilDuskHour,
    dayLengthHours: Math.max(6, sunsetHour - sunriseHour),
    season,
    seasonLabel,
  };
}

/**
 * Classifies any IST hour into one of the 5 atmospheric themes dynamically anchored
 * to the actual calculated sunrise and sunset for that date and location.
 */
export function classifyISTStudyTheme(
  istHours: number,
  ephemeris?: SolarEphemerisIST
): StudyRoomThemeId {
  const h = ((istHours % 24) + 24) % 24;
  if (!ephemeris) {
    if (h >= 5.0 && h < 8.0) return 'early-morning';
    if (h >= 8.0 && h < 16.0) return 'daytime';
    if (h >= 16.0 && h < 18.5) return 'evening';
    if (h >= 18.5 && h < 20.0) return 'dusk';
    return 'night';
  }

  const dawnStart = ephemeris.sunriseHour - 0.85;
  const morningEnd = ephemeris.sunriseHour + 1.85;
  const eveningStart = ephemeris.sunsetHour - 1.55;
  const duskStart = ephemeris.sunsetHour + 0.28;
  const nightStart = ephemeris.sunsetHour + 1.35;

  if (h >= dawnStart && h < morningEnd) return 'early-morning';
  if (h >= morningEnd && h < eveningStart) return 'daytime';
  if (h >= eveningStart && h < duskStart) return 'evening';
  if (h >= duskStart && h < nightStart) return 'dusk';
  return 'night';
}

/**
 * Maps real solar time (anchored to actual seasonal sunrise/sunset) onto the 24-hour
 * reference keyframe track so transitions align smoothly with actual sunrise & sunset all year.
 */
function warpHourToSolarTrack(h: number, eph: SolarEphemerisIST): number {
  const dawnStart = eph.sunriseHour - 0.85;
  const morningEnd = eph.sunriseHour + 1.85;
  const eveningStart = eph.sunsetHour - 1.55;
  const duskStart = eph.sunsetHour + 0.28;
  const nightStart = eph.sunsetHour + 1.35;

  if (h >= dawnStart && h < eph.sunriseHour) {
    return lerp(4.75, 6.0, (h - dawnStart) / Math.max(0.1, eph.sunriseHour - dawnStart));
  }
  if (h >= eph.sunriseHour && h < morningEnd) {
    return lerp(6.0, 8.0, (h - eph.sunriseHour) / Math.max(0.1, morningEnd - eph.sunriseHour));
  }
  if (h >= morningEnd && h < eveningStart) {
    return lerp(8.0, 16.0, (h - morningEnd) / Math.max(0.1, eveningStart - morningEnd));
  }
  if (h >= eveningStart && h < duskStart) {
    return lerp(16.0, 18.5, (h - eveningStart) / Math.max(0.1, duskStart - eveningStart));
  }
  if (h >= duskStart && h < nightStart) {
    return lerp(18.5, 20.0, (h - duskStart) / Math.max(0.1, nightStart - duskStart));
  }
  // Night span wrapping midnight
  const nightLen = 24 - nightStart + dawnStart;
  const intoNight = h >= nightStart ? h - nightStart : 24 - nightStart + h;
  const frac = clamp(intoNight / Math.max(1, nightLen), 0, 1);
  // 20.0 -> 24.0 -> 4.75 (8.75h reference night span)
  return (20.0 + frac * 8.75) % 24;
}

export function getManualThemeTargetHour(
  override: Exclude<AnimeRoomThemeOverride, 'auto'>,
  eph: SolarEphemerisIST
): number {
  switch (override) {
    case 'morning':
      return eph.sunriseHour + 0.25;
    case 'day':
      return eph.solarNoonHour + 0.5;
    case 'evening':
      return eph.sunsetHour - 0.45;
    case 'night':
    default:
      return 22.0;
  }
}

interface AtmosphereKeyframe {
  hour: number;
  zenith: RGB;
  upper: RGB;
  mid: RGB;
  horizon: RGB;
  cloudLight: RGB;
  cloudShadow: RGB;
  mFar: RGB;
  mMid: RGB;
  mNear: RGB;
  sunCore: RGB;
  sunHalo: RGB;
  ambientTint: RGB;
  ambientAlpha: number;
  sunbeamColor: RGB;
  sunbeamAlpha: number;
  starVis: number;
  moonVis: number;
  cityStrength: number;
  ledBoost: number;
  deskLamp: number;
  winBright: number;
}

// Smooth 24-hour keyframe track calibrated specifically to the 5 Indian Standard Time themes
// so transitions glide imperceptibly with zero flashes or flicker.
const IST_ATMOSPHERE_KEYFRAMES: AtmosphereKeyframe[] = [
  {
    // 00:00 — Deep Midnight Study
    hour: 0.0,
    zenith: [4, 9, 24],
    upper: [8, 17, 44],
    mid: [14, 28, 64],
    horizon: [22, 40, 82],
    cloudLight: [40, 58, 98],
    cloudShadow: [9, 15, 34],
    mFar: [14, 23, 48],
    mMid: [10, 17, 36],
    mNear: [6, 11, 24],
    sunCore: [255, 224, 152],
    sunHalo: [255, 160, 92],
    ambientTint: [14, 26, 58],
    ambientAlpha: 0.45,
    sunbeamColor: [152, 188, 248],
    sunbeamAlpha: 0.16,
    starVis: 1.0,
    moonVis: 1.0,
    cityStrength: 1.0,
    ledBoost: 1.0,
    deskLamp: 1.0,
    winBright: 0.72,
  },
  {
    // 04:30 — Late Night approaching Dawn
    hour: 4.5,
    zenith: [6, 11, 30],
    upper: [12, 22, 54],
    mid: [20, 34, 74],
    horizon: [36, 48, 92],
    cloudLight: [56, 72, 112],
    cloudShadow: [12, 18, 40],
    mFar: [18, 28, 56],
    mMid: [12, 20, 42],
    mNear: [8, 13, 28],
    sunCore: [255, 214, 138],
    sunHalo: [255, 146, 84],
    ambientTint: [18, 30, 62],
    ambientAlpha: 0.42,
    sunbeamColor: [164, 196, 248],
    sunbeamAlpha: 0.15,
    starVis: 0.92,
    moonVis: 0.85,
    cityStrength: 0.95,
    ledBoost: 0.95,
    deskLamp: 0.92,
    winBright: 0.76,
  },
  {
    // 05:15 — Early Morning Dawn Break
    hour: 5.25,
    zenith: [32, 68, 138],
    upper: [76, 126, 196],
    mid: [194, 162, 178],
    horizon: [255, 186, 112],
    cloudLight: [255, 218, 162],
    cloudShadow: [108, 96, 142],
    mFar: [76, 78, 124],
    mMid: [50, 56, 94],
    mNear: [30, 36, 66],
    sunCore: [255, 226, 154],
    sunHalo: [255, 152, 76],
    ambientTint: [255, 188, 118],
    ambientAlpha: 0.18,
    sunbeamColor: [255, 194, 116],
    sunbeamAlpha: 0.30,
    starVis: 0.24,
    moonVis: 0.18,
    cityStrength: 0.35,
    ledBoost: 0.58,
    deskLamp: 0.35,
    winBright: 0.94,
  },
  {
    // 06:00 — Peak Early Morning Golden Sunrise (Soft light blue sky + warm orange sunlight)
    hour: 6.0,
    zenith: [46, 116, 206],
    upper: [102, 174, 238],
    mid: [218, 210, 212],
    horizon: [255, 188, 102],
    cloudLight: [255, 236, 194],
    cloudShadow: [136, 152, 196],
    mFar: [96, 116, 164],
    mMid: [66, 84, 128],
    mNear: [40, 56, 92],
    sunCore: [255, 238, 178],
    sunHalo: [255, 164, 78],
    ambientTint: [255, 198, 126],
    ambientAlpha: 0.12,
    sunbeamColor: [255, 198, 116],
    sunbeamAlpha: 0.36,
    starVis: 0.0,
    moonVis: 0.0,
    cityStrength: 0.0,
    ledBoost: 0.36,
    deskLamp: 0.08,
    winBright: 1.04,
  },
  {
    // 07:30 — Late Early Morning brightening toward Daytime
    hour: 7.5,
    zenith: [32, 116, 218],
    upper: [78, 166, 244],
    mid: [154, 214, 252],
    horizon: [246, 232, 196],
    cloudLight: [255, 252, 242],
    cloudShadow: [150, 184, 222],
    mFar: [110, 146, 194],
    mMid: [76, 110, 158],
    mNear: [48, 76, 118],
    sunCore: [255, 250, 224],
    sunHalo: [255, 224, 164],
    ambientTint: [236, 234, 218],
    ambientAlpha: 0.05,
    sunbeamColor: [255, 236, 184],
    sunbeamAlpha: 0.30,
    starVis: 0.0,
    moonVis: 0.0,
    cityStrength: 0.0,
    ledBoost: 0.24,
    deskLamp: 0.0,
    winBright: 1.06,
  },
  {
    // 10:00 — Crisp Bright Morning Daytime
    hour: 10.0,
    zenith: [22, 108, 222],
    upper: [62, 158, 248],
    mid: [132, 206, 254],
    horizon: [218, 242, 255],
    cloudLight: [255, 255, 255],
    cloudShadow: [158, 194, 232],
    mFar: [118, 156, 206],
    mMid: [82, 118, 170],
    mNear: [54, 84, 128],
    sunCore: [255, 254, 246],
    sunHalo: [255, 246, 214],
    ambientTint: [226, 240, 255],
    ambientAlpha: 0.03,
    sunbeamColor: [255, 250, 234],
    sunbeamAlpha: 0.28,
    starVis: 0.0,
    moonVis: 0.0,
    cityStrength: 0.0,
    ledBoost: 0.20,
    deskLamp: 0.0,
    winBright: 1.08,
  },
  {
    // 14:00 — Bright Clear Afternoon Daytime
    hour: 14.0,
    zenith: [26, 110, 218],
    upper: [68, 158, 244],
    mid: [142, 204, 250],
    horizon: [228, 240, 248],
    cloudLight: [255, 255, 252],
    cloudShadow: [156, 188, 224],
    mFar: [114, 148, 196],
    mMid: [78, 112, 160],
    mNear: [52, 78, 120],
    sunCore: [255, 252, 238],
    sunHalo: [255, 238, 196],
    ambientTint: [244, 236, 222],
    ambientAlpha: 0.04,
    sunbeamColor: [255, 244, 214],
    sunbeamAlpha: 0.29,
    starVis: 0.0,
    moonVis: 0.0,
    cityStrength: 0.0,
    ledBoost: 0.22,
    deskLamp: 0.0,
    winBright: 1.07,
  },
  {
    // 16:00 — Early Evening Transition (Warming Gold)
    hour: 16.0,
    zenith: [44, 92, 182],
    upper: [108, 134, 210],
    mid: [216, 168, 178],
    horizon: [255, 198, 126],
    cloudLight: [255, 232, 188],
    cloudShadow: [132, 118, 162],
    mFar: [96, 102, 148],
    mMid: [66, 74, 116],
    mNear: [40, 48, 84],
    sunCore: [255, 236, 174],
    sunHalo: [255, 166, 92],
    ambientTint: [255, 192, 122],
    ambientAlpha: 0.11,
    sunbeamColor: [255, 196, 120],
    sunbeamAlpha: 0.34,
    starVis: 0.0,
    moonVis: 0.0,
    cityStrength: 0.0,
    ledBoost: 0.42,
    deskLamp: 0.10,
    winBright: 1.01,
  },
  {
    // 17:30 — Peak Evening Sunset (Vivid Orange & Pink Anime Sunset + Warm Golden Room Glow)
    hour: 17.5,
    zenith: [44, 52, 122],
    upper: [138, 72, 138],
    mid: [242, 114, 124],
    horizon: [255, 174, 82],
    cloudLight: [255, 204, 142],
    cloudShadow: [116, 62, 112],
    mFar: [82, 58, 108],
    mMid: [54, 40, 82],
    mNear: [32, 26, 56],
    sunCore: [255, 224, 146],
    sunHalo: [255, 112, 72],
    ambientTint: [248, 136, 76],
    ambientAlpha: 0.17,
    sunbeamColor: [255, 152, 84],
    sunbeamAlpha: 0.38,
    starVis: 0.08,
    moonVis: 0.05,
    cityStrength: 0.18,
    ledBoost: 0.68,
    deskLamp: 0.25,
    winBright: 0.96,
  },
  {
    // 18:30 — Evening-to-Dusk Boundary
    hour: 18.5,
    zenith: [26, 30, 82],
    upper: [76, 46, 114],
    mid: [176, 78, 122],
    horizon: [242, 122, 108],
    cloudLight: [242, 148, 138],
    cloudShadow: [68, 44, 96],
    mFar: [58, 42, 90],
    mMid: [38, 30, 68],
    mNear: [22, 20, 48],
    sunCore: [255, 198, 126],
    sunHalo: [245, 96, 98],
    ambientTint: [118, 62, 98],
    ambientAlpha: 0.25,
    sunbeamColor: [245, 132, 116],
    sunbeamAlpha: 0.24,
    starVis: 0.36,
    moonVis: 0.38,
    cityStrength: 0.58,
    ledBoost: 0.84,
    deskLamp: 0.52,
    winBright: 0.88,
  },
  {
    // 19:00 — Peak Dusk (Purple, Dark Blue & Pink Twilight Sky + Warming Room & Desk Lamp)
    hour: 19.0,
    zenith: [16, 22, 62],
    upper: [52, 36, 102],
    mid: [128, 60, 116],
    horizon: [216, 104, 124],
    cloudLight: [212, 124, 146],
    cloudShadow: [44, 34, 78],
    mFar: [44, 36, 78],
    mMid: [28, 24, 58],
    mNear: [16, 16, 40],
    sunCore: [255, 184, 132],
    sunHalo: [222, 94, 122],
    ambientTint: [54, 38, 86],
    ambientAlpha: 0.33,
    sunbeamColor: [204, 138, 178],
    sunbeamAlpha: 0.17,
    starVis: 0.65,
    moonVis: 0.72,
    cityStrength: 0.82,
    ledBoost: 0.92,
    deskLamp: 0.72,
    winBright: 0.82,
  },
  {
    // 20:00 — Night Begins (Deep Navy Sky, Stars, Moonlight, Warm Desk Lamp Primary Light)
    hour: 20.0,
    zenith: [6, 12, 32],
    upper: [14, 24, 58],
    mid: [24, 38, 78],
    horizon: [36, 48, 92],
    cloudLight: [56, 72, 116],
    cloudShadow: [14, 20, 44],
    mFar: [20, 28, 56],
    mMid: [14, 20, 42],
    mNear: [9, 14, 30],
    sunCore: [255, 224, 152],
    sunHalo: [255, 160, 92],
    ambientTint: [16, 28, 62],
    ambientAlpha: 0.43,
    sunbeamColor: [156, 192, 248],
    sunbeamAlpha: 0.16,
    starVis: 0.94,
    moonVis: 0.96,
    cityStrength: 0.98,
    ledBoost: 0.98,
    deskLamp: 0.96,
    winBright: 0.74,
  },
  {
    // 22:00 — Peak Night Study (Deep Navy, Full Stars & Moonlight, Cozy Desk Lamp Spotlight)
    hour: 22.0,
    zenith: [4, 9, 24],
    upper: [8, 17, 44],
    mid: [14, 28, 64],
    horizon: [22, 40, 82],
    cloudLight: [40, 58, 98],
    cloudShadow: [9, 15, 34],
    mFar: [14, 23, 48],
    mMid: [10, 17, 36],
    mNear: [6, 11, 24],
    sunCore: [255, 224, 152],
    sunHalo: [255, 160, 92],
    ambientTint: [14, 26, 58],
    ambientAlpha: 0.45,
    sunbeamColor: [152, 188, 248],
    sunbeamAlpha: 0.16,
    starVis: 1.0,
    moonVis: 1.0,
    cityStrength: 1.0,
    ledBoost: 1.0,
    deskLamp: 1.0,
    winBright: 0.72,
  },
  {
    // 24:00 — Seamless Midnight Wrap
    hour: 24.0,
    zenith: [4, 9, 24],
    upper: [8, 17, 44],
    mid: [14, 28, 64],
    horizon: [22, 40, 82],
    cloudLight: [40, 58, 98],
    cloudShadow: [9, 15, 34],
    mFar: [14, 23, 48],
    mMid: [10, 17, 36],
    mNear: [6, 11, 24],
    sunCore: [255, 224, 152],
    sunHalo: [255, 160, 92],
    ambientTint: [14, 26, 58],
    ambientAlpha: 0.45,
    sunbeamColor: [152, 188, 248],
    sunbeamAlpha: 0.16,
    starVis: 1.0,
    moonVis: 1.0,
    cityStrength: 1.0,
    ledBoost: 1.0,
    deskLamp: 1.0,
    winBright: 0.72,
  },
];

/**
 * Computes the complete, continuously blended 24-hour atmosphere & lighting state
 * driven dynamically by real-world date/location sunrise & sunset (default Madurai, Tamil Nadu),
 * seasonal shifts, optional weather adaptation, and manual theme overrides.
 */
export function computeISTStudyAtmosphere(
  istHours: number,
  skyIntensity = 105,
  options?: StudyAtmosphereOptions
): StudyRoomAtmosphereState {
  const date = options?.date || new Date();
  const ephemeris = computeSolarEphemerisIST(
    date,
    options?.latitude ?? DEFAULT_MADURAI_COORDS.latitude,
    options?.longitude ?? DEFAULT_MADURAI_COORDS.longitude
  );

  const override = options?.themeOverride ?? 'auto';
  const isManualTheme = override !== 'auto';
  const rawH = isManualTheme
    ? getManualThemeTargetHour(override, ephemeris)
    : ((istHours % 24) + 24) % 24;

  const sat = clamp(skyIntensity / 100, 0.5, 1.5);
  const themeId = classifyISTStudyTheme(rawH, ephemeris);
  const themeDef = STUDY_ROOM_THEMES[themeId];
  const trackH = warpHourToSolarTrack(rawH, ephemeris);

  // Locate surrounding keyframes for silky-smooth zero-flicker interpolation
  let prev = IST_ATMOSPHERE_KEYFRAMES[0];
  let next = IST_ATMOSPHERE_KEYFRAMES[IST_ATMOSPHERE_KEYFRAMES.length - 1];
  for (let i = 0; i < IST_ATMOSPHERE_KEYFRAMES.length - 1; i++) {
    if (trackH >= IST_ATMOSPHERE_KEYFRAMES[i].hour && trackH <= IST_ATMOSPHERE_KEYFRAMES[i + 1].hour) {
      prev = IST_ATMOSPHERE_KEYFRAMES[i];
      next = IST_ATMOSPHERE_KEYFRAMES[i + 1];
      break;
    }
  }

  const span = Math.max(0.0001, next.hour - prev.hour);
  const rawT = clamp((trackH - prev.hour) / span, 0, 1);
  const t = rawT * rawT * (3 - 2 * rawT);

  // Real sunrise/sunset anchored solar elevation
  const dayLen = Math.max(6, ephemeris.dayLengthHours);
  const sunWindowProgress = clamp(
    (rawH - (ephemeris.sunriseHour - 0.3)) / (dayLen + 0.6),
    -0.12,
    1.12
  );
  const solarAltitudeDeg =
    rawH >= ephemeris.civilDawnHour - 0.4 && rawH <= ephemeris.civilDuskHour + 0.4
      ? Math.sin(clamp((rawH - ephemeris.sunriseHour) / dayLen, -0.18, 1.18) * Math.PI) * 64
      : -24;

  // Moon sweeps smoothly across the night window from sunset to next sunrise
  const nightSpan = 24 - dayLen;
  const hoursSinceSunset = rawH >= ephemeris.sunsetHour ? rawH - ephemeris.sunsetHour : 24 - ephemeris.sunsetHour + rawH;
  const moonWindowProgress = clamp(hoursSinceSunset / Math.max(6, nightSpan), 0, 1);

  let zenith = lerpRGB(prev.zenith, next.zenith, t);
  let upper = lerpRGB(prev.upper, next.upper, t);
  let mid = lerpRGB(prev.mid, next.mid, t);
  let horizon = lerpRGB(prev.horizon, next.horizon, t);
  let cloudLight = lerpRGB(prev.cloudLight, next.cloudLight, t);
  let cloudShadow = lerpRGB(prev.cloudShadow, next.cloudShadow, t);
  const mountainFar = lerpRGB(prev.mFar, next.mFar, t);
  const mountainMid = lerpRGB(prev.mMid, next.mMid, t);
  const mountainNear = lerpRGB(prev.mNear, next.mNear, t);
  const sunCore = lerpRGB(prev.sunCore, next.sunCore, t);
  const sunHalo = lerpRGB(prev.sunHalo, next.sunHalo, t);
  let ambientRoomTint = lerpRGB(prev.ambientTint, next.ambientTint, t);
  let ambientRoomAlpha = lerp(prev.ambientAlpha, next.ambientAlpha, t);
  let sunbeamColor = lerpRGB(prev.sunbeamColor, next.sunbeamColor, t);
  let sunbeamAlpha = lerp(prev.sunbeamAlpha, next.sunbeamAlpha, t);
  let starVisibility = lerp(prev.starVis, next.starVis, t);
  let moonVisibility = lerp(prev.moonVis, next.moonVis, t);
  const cityLightStrength = lerp(prev.cityStrength, next.cityStrength, t);
  let ledBoost = lerp(prev.ledBoost, next.ledBoost, t);
  let deskLampStrength = lerp(prev.deskLamp, next.deskLamp, t);
  let windowBrightness = lerp(prev.winBright, next.winBright, t);

  // Subtle seasonal atmospheric nuance (never alters core anime warmth)
  let seasonalFog = 0;
  let seasonalCloudBoost = 0;
  if (ephemeris.season === 'winter') {
    seasonalFog = themeId === 'early-morning' ? 0.22 : 0.06;
    horizon = lerpRGB(horizon, [238, 244, 255], 0.08);
  } else if (ephemeris.season === 'monsoon') {
    seasonalCloudBoost = 0.18;
    seasonalFog = 0.12;
  } else if (ephemeris.season === 'autumn') {
    if (themeId === 'evening' || themeId === 'early-morning') {
      horizon = lerpRGB(horizon, [255, 178, 96], 0.12);
    }
  } else if (ephemeris.season === 'summer') {
    if (themeId === 'daytime') {
      sunbeamAlpha = clamp(sunbeamAlpha * 1.12, 0, 0.45);
    }
  }

  // Resolve effective visual weather mode (optional, lightweight, automatic time-based fallback!)
  const weatherEnabled = options?.weatherEnabled ?? true;
  const wOverride = options?.weatherOverride ?? 'auto';
  let activeWeatherMode: 'clear' | 'cloudy' | 'rainy' | 'foggy' | 'storm' = 'clear';
  let cloudBoost = seasonalCloudBoost;
  let fogIntensity = seasonalFog;
  let rainIntensity = 0;
  let lightningActive = false;

  if (weatherEnabled) {
    if (wOverride !== 'auto') {
      activeWeatherMode = wOverride;
    } else if (
      options?.liveWeatherCondition &&
      options.liveWeatherCondition !== 'unavailable'
    ) {
      if (options.liveWeatherCondition === 'rainy') {
        activeWeatherMode =
          (options.liveRainIntensity ?? 0.6) >= 0.9 ? 'storm' : 'rainy';
      } else if (options.liveWeatherCondition === 'cloudy') {
        activeWeatherMode = 'cloudy';
      } else {
        activeWeatherMode = 'clear';
      }
    }

    const isNightish = themeId === 'night' || themeId === 'dusk';

    if (activeWeatherMode === 'cloudy') {
      const liveFrac =
        typeof options?.liveCloudCover === 'number'
          ? clamp(options.liveCloudCover / 100, 0.45, 0.95)
          : 0.72;
      cloudBoost = Math.max(cloudBoost, liveFrac * 0.65);
      const overcastTint: RGB = isNightish ? [28, 38, 66] : [146, 166, 192];
      zenith = lerpRGB(zenith, overcastTint, 0.34);
      upper = lerpRGB(upper, overcastTint, 0.30);
      mid = lerpRGB(mid, overcastTint, 0.24);
      cloudLight = lerpRGB(cloudLight, isNightish ? [72, 86, 122] : [228, 236, 244], 0.35);
      sunbeamAlpha *= 0.42;
      windowBrightness *= 0.94;
      starVisibility *= 0.25;
      moonVisibility *= 0.45;
    } else if (activeWeatherMode === 'foggy') {
      fogIntensity = Math.max(fogIntensity, 0.72);
      cloudBoost = Math.max(cloudBoost, 0.42);
      const fogCol: RGB = isNightish ? [42, 54, 82] : [206, 218, 232];
      mid = lerpRGB(mid, fogCol, 0.42);
      horizon = lerpRGB(horizon, fogCol, 0.62);
      sunbeamAlpha *= 0.32;
      windowBrightness *= 0.92;
      starVisibility *= 0.22;
      moonVisibility *= 0.4;
    } else if (activeWeatherMode === 'rainy' || activeWeatherMode === 'storm') {
      const isStorm = activeWeatherMode === 'storm';
      rainIntensity =
        wOverride !== 'auto'
          ? isStorm
            ? 0.96
            : 0.68
          : clamp(options?.liveRainIntensity ?? 0.68, 0.4, 1.0);
      cloudBoost = Math.max(cloudBoost, isStorm ? 0.92 : 0.76);
      fogIntensity = Math.max(fogIntensity, isStorm ? 0.46 : 0.32);
      lightningActive = isStorm && (options?.lightningEnabled ?? true);

      const rainSky: RGB = isNightish
        ? [10, 18, 38]
        : isStorm
        ? [44, 58, 86]
        : [72, 92, 122];
      zenith = lerpRGB(zenith, rainSky, isStorm ? 0.66 : 0.52);
      upper = lerpRGB(upper, rainSky, isStorm ? 0.60 : 0.46);
      mid = lerpRGB(mid, lerpRGB(rainSky, [118, 138, 166], 0.35), 0.45);
      horizon = lerpRGB(horizon, lerpRGB(rainSky, [152, 168, 190], 0.45), 0.42);
      cloudLight = lerpRGB(cloudLight, isNightish ? [54, 68, 102] : [164, 178, 198], 0.58);
      cloudShadow = lerpRGB(cloudShadow, [22, 30, 52], 0.55);
      sunbeamAlpha *= 0.14;
      ambientRoomTint = lerpRGB(ambientRoomTint, [36, 52, 86], 0.35);
      ambientRoomAlpha = clamp(ambientRoomAlpha + (isStorm ? 0.14 : 0.08), 0.05, 0.52);
      deskLampStrength = clamp(deskLampStrength + (isStorm ? 0.42 : 0.24), 0, 1);
      ledBoost = clamp(ledBoost + 0.18, 0.2, 1);
      windowBrightness *= isStorm ? 0.80 : 0.86;
      starVisibility *= 0.08;
      moonVisibility *= 0.22;
    }
  }

  // Strict guarantee: stars appear ONLY at night / deep twilight (never during morning, day, or bright evening!)
  if (solarAltitudeDeg > -3.5) {
    starVisibility = 0;
  }

  return {
    themeId,
    themeLabel: themeDef.label,
    themeDef,
    effectiveHours: rawH,
    solarAltitudeDeg,
    sunWindowProgress,
    moonWindowProgress,
    zenith: boostSaturation(zenith, sat),
    upper: boostSaturation(upper, sat),
    mid: boostSaturation(mid, sat),
    horizon: boostSaturation(horizon, sat),
    cloudLight: boostSaturation(cloudLight, sat),
    cloudShadow: boostSaturation(cloudShadow, sat),
    mountainFar,
    mountainMid,
    mountainNear,
    sunCore,
    sunHalo,
    ambientRoomTint,
    ambientRoomAlpha,
    sunbeamColor,
    sunbeamAlpha,
    starVisibility,
    moonVisibility,
    cityLightStrength,
    ledBoost,
    deskLampStrength,
    windowBrightness,
    ephemeris,
    activeWeatherMode,
    cloudBoost,
    fogIntensity,
    rainIntensity,
    lightningActive,
    isManualTheme,
  };
}

/**
 * Formats an IST hour (0..24) as a readable 12-hour string with AM/PM (e.g. "05:30 PM").
 */
export function formatISTHour12(hours: number): string {
  const norm = ((hours % 24) + 24) % 24;
  const h24 = Math.floor(norm);
  const mins = Math.floor((norm - h24) * 60);
  const h12 = h24 % 12 === 0 ? 12 : h24 % 12;
  const period = h24 >= 12 ? 'PM' : 'AM';
  return `${String(h12).padStart(2, '0')}:${String(mins).padStart(2, '0')} ${period}`;
}

/**
 * Helper used to verify theme accuracy for any simulated IST clock time (e.g. 6:00 AM, 5:30 PM, 10:00 PM).
 */
export function createSimulatedISTDate(hours: number, minutes = 0, seconds = 0): Date {
  // Construct exact UTC epoch matching Asia/Kolkata (UTC+05:30) for 2026-12-09 HH:MM:SS
  const utcMs =
    Date.UTC(2026, 11, 9, hours, minutes, seconds, 0) - 5.5 * 3600 * 1000;
  return new Date(utcMs);
}

/**
 * Smoothly blends CSS custom properties for the active theme so DOM lighting overlays
 * transition seamlessly alongside the living canvas.
 */
export function getStudyThemeCSSVariables(
  atmosphere: StudyRoomAtmosphereState
): Record<string, string> {
  const { cssVars } = atmosphere.themeDef;
  return {
    '--study-window-brightness': atmosphere.windowBrightness.toFixed(3),
    '--study-room-overlay': cssVars.roomOverlayColor,
    '--study-sun-warmth': cssVars.sunWarmthOverlay,
    '--study-lamp-glow-opacity': atmosphere.deskLampStrength.toFixed(3),
    '--study-clock-glow': cssVars.clockGlowColor,
    '--study-clock-color': cssVars.clockTextColor,
    '--study-reflection-opacity': cssVars.reflectionOpacity.toFixed(3),
  };
}

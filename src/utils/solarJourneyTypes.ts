/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type SolarJourneyTimeMode = 'auto' | 'manual' | 'accelerated';

export type SolarJourneyColorTheme =
  | 'samsung-horizon'
  | 'alpine-rose'
  | 'desert-amber'
  | 'violet-aurora';

export type SolarJourneyPresetId =
  | 'custom'
  | 'deep-focus'
  | 'natural-study'
  | 'night-study';

export type SolarJourneyPhase =
  | 'midnight'
  | 'pre-dawn'
  | 'sunrise'
  | 'morning'
  | 'midday'
  | 'afternoon'
  | 'sunset'
  | 'twilight'
  | 'night';

export interface SolarJourneyCoordinates {
  latitude: number;
  longitude: number;
  source: 'geolocation' | 'timezone-fallback';
  updatedAt?: number;
}

export interface SolarJourneySettings {
  animationSpeed: number; // 0.1 to 2.5
  sunSize: number; // 50 to 160 (%)
  sunGlow: number; // 0 to 150 (%)
  skyColorIntensity: number; // 40 to 150 (%)
  colorTheme: SolarJourneyColorTheme;
  cloudMovement: boolean;
  showMoon: boolean;
  showStars: boolean;
  starDensity: number; // 0 to 100 (%)
  brightness: number; // 35 to 130 (%)
  timeMode: SolarJourneyTimeMode;
  manualMinutes: number; // 0 to 1439 (minutes since midnight)
  activePreset: SolarJourneyPresetId;
}

export interface SolarJourneyPresetDefinition {
  id: Exclude<SolarJourneyPresetId, 'custom'>;
  name: string;
  tagline: string;
  description: string;
  accentHex: string;
  settings: Partial<SolarJourneySettings>;
}

export interface SolarJourneyAstronomicalState {
  effectiveHours: number; // 0..24
  solarAltitudeDeg: number; // -90..+90
  solarAzimuthDeg: number; // 0..360 (0=N, 90=E, 180=S, 270=W)
  sunriseHour: number;
  solarNoonHour: number;
  sunsetHour: number;
  dayProgress: number; // 0 at sunrise, 0.5 at solar noon, 1 at sunset (clamped -0.3..1.3)
  nightProgress: number; // 0 at sunset, 0.5 at midnight, 1 at sunrise
  sunXNorm: number; // 0..1 screen normalized X
  sunYNorm: number; // 0..1 screen normalized Y (0=top, 1=bottom)
  moonXNorm: number;
  moonYNorm: number;
  moonVisible: boolean;
  moonPhaseFraction: number; // 0=new, 0.5=full, 1=new
  phase: SolarJourneyPhase;
  phaseLabel: string;
  isDaytime: boolean;
}

export const SOLAR_JOURNEY_WALLPAPER_ID = 'solar-journey-24h';
export const SOLAR_JOURNEY_WALLPAPER_URL = 'live://solar-journey-24h';
export const SOLAR_JOURNEY_STORAGE_KEY = 'apes_solar_journey_settings_v1';
export const SOLAR_JOURNEY_COORDS_KEY = 'apes_solar_journey_coords_v1';

export const DEFAULT_SOLAR_JOURNEY_SETTINGS: SolarJourneySettings = {
  animationSpeed: 1.0,
  sunSize: 100,
  sunGlow: 100,
  skyColorIntensity: 100,
  colorTheme: 'samsung-horizon',
  cloudMovement: true,
  showMoon: true,
  showStars: true,
  starDensity: 65,
  brightness: 95,
  timeMode: 'auto',
  manualMinutes: 10 * 60 + 15,
  activePreset: 'custom',
};

export const SOLAR_JOURNEY_PRESETS: SolarJourneyPresetDefinition[] = [
  {
    id: 'deep-focus',
    name: 'Deep Focus',
    tagline: 'Minimal motion · Low glare · Dark comfortable tones',
    description:
      'Reduces brightness and ambient motion with muted dusk and midnight hues for sustained concentration.',
    accentHex: '#6366f1',
    settings: {
      animationSpeed: 0.2,
      sunSize: 82,
      sunGlow: 52,
      skyColorIntensity: 68,
      colorTheme: 'violet-aurora',
      cloudMovement: false,
      showMoon: true,
      showStars: true,
      starDensity: 30,
      brightness: 58,
      timeMode: 'auto',
      activePreset: 'deep-focus',
    },
  },
  {
    id: 'natural-study',
    name: 'Natural Study',
    tagline: 'Soft daylight · Gentle sunlight · Slow clouds',
    description:
      'Balanced morning-to-midday radiance with soft atmospheric scattering and slow drifting clouds.',
    accentHex: '#f59e0b',
    settings: {
      animationSpeed: 0.6,
      sunSize: 96,
      sunGlow: 76,
      skyColorIntensity: 88,
      colorTheme: 'samsung-horizon',
      cloudMovement: true,
      showMoon: true,
      showStars: true,
      starDensity: 45,
      brightness: 86,
      timeMode: 'manual',
      manualMinutes: 9 * 60 + 30,
      activePreset: 'natural-study',
    },
  },
  {
    id: 'night-study',
    name: 'Night Study',
    tagline: 'Deep navy sky · Subtle moonlight · Calm starfield',
    description:
      'Comfortable deep navy night atmosphere with gentle lunar illumination and minimal star shimmer.',
    accentHex: '#38bdf8',
    settings: {
      animationSpeed: 0.25,
      sunSize: 85,
      sunGlow: 55,
      skyColorIntensity: 80,
      colorTheme: 'violet-aurora',
      cloudMovement: false,
      showMoon: true,
      showStars: true,
      starDensity: 46,
      brightness: 72,
      timeMode: 'manual',
      manualMinutes: 22 * 60 + 30,
      activePreset: 'night-study',
    },
  },
];

export const SOLAR_JOURNEY_COLOR_THEMES: {
  id: SolarJourneyColorTheme;
  label: string;
  subtitle: string;
  swatches: [string, string, string];
}[] = [
  {
    id: 'samsung-horizon',
    label: 'Galaxy Horizon',
    subtitle: 'Warm gold, coral & deep cobalt dusk',
    swatches: ['#1d3b72', '#f97316', '#fde047'],
  },
  {
    id: 'alpine-rose',
    label: 'Alpine Rose',
    subtitle: 'Blush magenta, rose quartz & violet twilight',
    swatches: ['#2e1d54', '#ec4899', '#fdba74'],
  },
  {
    id: 'desert-amber',
    label: 'Desert Amber',
    subtitle: 'Molten saffron, burnt terracotta & dusk plum',
    swatches: ['#3b1d2e', '#ea580c', '#fbbf24'],
  },
  {
    id: 'violet-aurora',
    label: 'Violet Aurora',
    subtitle: 'Indigo mist, amethyst dusk & subtle teal horizon',
    swatches: ['#151b3b', '#7c3aed', '#f472b6'],
  },
];

export function isSolarJourneyWallpaperActive(
  activeWallpaper?: string,
  wallpaperUrl?: string
): boolean {
  return (
    activeWallpaper === SOLAR_JOURNEY_WALLPAPER_ID ||
    wallpaperUrl === SOLAR_JOURNEY_WALLPAPER_URL
  );
}

export function sanitizeSolarJourneySettings(
  raw?: Partial<SolarJourneySettings> | null
): SolarJourneySettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_SOLAR_JOURNEY_SETTINGS };
  }
  const clamp = (val: any, min: number, max: number, fallback: number) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };

  const validThemes: SolarJourneyColorTheme[] = [
    'samsung-horizon',
    'alpine-rose',
    'desert-amber',
    'violet-aurora',
  ];
  const validModes: SolarJourneyTimeMode[] = ['auto', 'manual', 'accelerated'];
  const validPresets: SolarJourneyPresetId[] = [
    'custom',
    'deep-focus',
    'natural-study',
    'night-study',
  ];

  return {
    animationSpeed: clamp(raw.animationSpeed, 0.1, 2.5, DEFAULT_SOLAR_JOURNEY_SETTINGS.animationSpeed),
    sunSize: clamp(raw.sunSize, 50, 160, DEFAULT_SOLAR_JOURNEY_SETTINGS.sunSize),
    sunGlow: clamp(raw.sunGlow, 0, 150, DEFAULT_SOLAR_JOURNEY_SETTINGS.sunGlow),
    skyColorIntensity: clamp(raw.skyColorIntensity, 40, 150, DEFAULT_SOLAR_JOURNEY_SETTINGS.skyColorIntensity),
    colorTheme: validThemes.includes(raw.colorTheme as SolarJourneyColorTheme)
      ? (raw.colorTheme as SolarJourneyColorTheme)
      : DEFAULT_SOLAR_JOURNEY_SETTINGS.colorTheme,
    cloudMovement:
      typeof raw.cloudMovement === 'boolean'
        ? raw.cloudMovement
        : DEFAULT_SOLAR_JOURNEY_SETTINGS.cloudMovement,
    showMoon:
      typeof raw.showMoon === 'boolean'
        ? raw.showMoon
        : DEFAULT_SOLAR_JOURNEY_SETTINGS.showMoon,
    showStars:
      typeof raw.showStars === 'boolean'
        ? raw.showStars
        : DEFAULT_SOLAR_JOURNEY_SETTINGS.showStars,
    starDensity: clamp(raw.starDensity, 0, 100, DEFAULT_SOLAR_JOURNEY_SETTINGS.starDensity),
    brightness: clamp(raw.brightness, 35, 130, DEFAULT_SOLAR_JOURNEY_SETTINGS.brightness),
    timeMode: validModes.includes(raw.timeMode as SolarJourneyTimeMode)
      ? (raw.timeMode as SolarJourneyTimeMode)
      : DEFAULT_SOLAR_JOURNEY_SETTINGS.timeMode,
    manualMinutes: clamp(raw.manualMinutes, 0, 1439, DEFAULT_SOLAR_JOURNEY_SETTINGS.manualMinutes),
    activePreset: validPresets.includes(raw.activePreset as SolarJourneyPresetId)
      ? (raw.activePreset as SolarJourneyPresetId)
      : DEFAULT_SOLAR_JOURNEY_SETTINGS.activePreset,
  };
}

export function loadLocalSolarJourneySettings(): SolarJourneySettings {
  if (typeof window === 'undefined') return { ...DEFAULT_SOLAR_JOURNEY_SETTINGS };
  try {
    const saved = localStorage.getItem(SOLAR_JOURNEY_STORAGE_KEY);
    if (saved) {
      return sanitizeSolarJourneySettings(JSON.parse(saved));
    }
  } catch {}
  return { ...DEFAULT_SOLAR_JOURNEY_SETTINGS };
}

export function saveLocalSolarJourneySettings(settings: SolarJourneySettings): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(SOLAR_JOURNEY_STORAGE_KEY, JSON.stringify(sanitizeSolarJourneySettings(settings)));
  } catch {}
}

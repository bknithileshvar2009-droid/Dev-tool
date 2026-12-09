/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import animeRoomMainUrl from '../assets/images/anime_study_room_main_1796480431613.jpg';
import animeRoomSunsetRefUrl from '../assets/images/anime_study_room_sunset_ref_1796480432682.jpg';
import animeStudentAvatarUrl from '../assets/images/anime_student_avatar_1796480432063.jpg';

export type AnimeRoomTimeMode = 'auto' | 'manual' | 'accelerated';

export type AnimeRoomPresetId =
  | 'live-24h'
  | 'golden-sunset'
  | 'midnight-lofi'
  | 'morning-clarity'
  | 'custom';

export type AnimeRoomPhase =
  | 'sunrise'
  | 'morning'
  | 'midday'
  | 'afternoon'
  | 'sunset'
  | 'twilight'
  | 'night';

export type AnimeRoomThemeOverride =
  | 'auto'
  | 'morning'
  | 'day'
  | 'evening'
  | 'night';

export type AnimeRoomClockStyle =
  | 'glass-modern'
  | 'minimal-editorial'
  | 'neon-glow'
  | 'classic-mono';

export type AnimeRoomWeatherOverride =
  | 'auto'
  | 'clear'
  | 'cloudy'
  | 'rainy'
  | 'foggy'
  | 'storm';

export type AnimeRoomAmbientSound = 'off' | 'rain' | 'wind' | 'nature';

export interface AnimeStudyRoomSettings {
  timeMode: AnimeRoomTimeMode;
  themeOverride: AnimeRoomThemeOverride;
  manualMinutes: number; // 0..1439
  animationSpeed: number; // 0.2..2.5
  skyIntensity: number; // 50..150 (%)
  roomLightingStrength: number; // 0..100 (%)
  ledGlowStrength: number; // 0..100 (%)
  brightness: number; // 45..125 (%)
  cloudMovement: boolean;
  showStarsAndMoon: boolean;
  cityLights: boolean;
  windowReflections: boolean;
  coffeeSteam: boolean;
  subtleWritingMotion: boolean;
  autonomousAvatar: boolean;
  showActivityLabel: boolean;
  weatherEnabled: boolean;
  weatherEffectOverride: AnimeRoomWeatherOverride;
  lightningEnabled: boolean;
  clockStyle: AnimeRoomClockStyle;
  clockOpacity: number; // 15..100 (%)
  clockUseCustomPos: boolean;
  clockPosX: number; // 0.06..0.94 normalized viewport X
  clockPosY: number; // 0.07..0.91 normalized viewport Y
  clockScale: number; // 0.35..2.2
  clockLocked: boolean;
  ambientSound: AnimeRoomAmbientSound;
  ambientVolume: number; // 0..100 (%)
  ambientMuted: boolean;
  breakReminderEnabled: boolean;
  activePreset: AnimeRoomPresetId;
  customUserPhotoUrl?: string;
  customRoomRefUrl?: string;
}

export interface AnimeRoomPresetDefinition {
  id: Exclude<AnimeRoomPresetId, 'custom'>;
  name: string;
  tagline: string;
  settings: Partial<AnimeStudyRoomSettings>;
}

export const ANIME_STUDY_ROOM_WALLPAPER_ID = 'anime-study-room-24h';
export const ANIME_STUDY_ROOM_WALLPAPER_URL = 'live://anime-study-room-24h';
export const ANIME_STUDY_ROOM_STORAGE_KEY = 'apes_anime_study_room_settings_v1';

export const ANIME_ROOM_MAIN_IMAGE: string = animeRoomMainUrl;
export const ANIME_ROOM_SUNSET_REF_IMAGE: string = animeRoomSunsetRefUrl;
export const ANIME_STUDENT_AVATAR_IMAGE: string = animeStudentAvatarUrl;

export const DEFAULT_ANIME_STUDY_ROOM_SETTINGS: AnimeStudyRoomSettings = {
  timeMode: 'auto',
  themeOverride: 'auto',
  manualMinutes: 17 * 60 + 50, // 5:50 PM default when switching to manual
  animationSpeed: 1.0,
  skyIntensity: 105,
  roomLightingStrength: 82,
  ledGlowStrength: 80,
  brightness: 96,
  cloudMovement: true,
  showStarsAndMoon: true,
  cityLights: true,
  windowReflections: true,
  coffeeSteam: true,
  subtleWritingMotion: true,
  autonomousAvatar: true,
  showActivityLabel: true,
  weatherEnabled: true,
  weatherEffectOverride: 'auto',
  lightningEnabled: true,
  clockStyle: 'glass-modern',
  clockOpacity: 78,
  clockUseCustomPos: false,
  clockPosX: 0.502,
  clockPosY: 0.398,
  clockScale: 1.0,
  clockLocked: true,
  ambientSound: 'off',
  ambientVolume: 45,
  ambientMuted: false,
  breakReminderEnabled: true,
  activePreset: 'live-24h',
  customUserPhotoUrl: '',
  customRoomRefUrl: '',
};

export const ANIME_ROOM_PRESETS: AnimeRoomPresetDefinition[] = [
  {
    id: 'live-24h',
    name: 'Real-Time 24H',
    tagline: 'Synced to your local clock, date & solar arc',
    settings: {
      timeMode: 'auto',
      animationSpeed: 1.0,
      skyIntensity: 105,
      roomLightingStrength: 82,
      ledGlowStrength: 80,
      brightness: 96,
      cloudMovement: true,
      showStarsAndMoon: true,
      cityLights: true,
      windowReflections: true,
      coffeeSteam: true,
      subtleWritingMotion: true,
      activePreset: 'live-24h',
    },
  },
  {
    id: 'golden-sunset',
    name: 'Cinematic Sunset',
    tagline: 'Amber rays, crimson clouds & mountain silhouettes',
    settings: {
      timeMode: 'manual',
      manualMinutes: 18 * 60 + 5,
      animationSpeed: 0.85,
      skyIntensity: 118,
      roomLightingStrength: 92,
      ledGlowStrength: 76,
      brightness: 95,
      cloudMovement: true,
      showStarsAndMoon: true,
      cityLights: true,
      windowReflections: true,
      coffeeSteam: true,
      subtleWritingMotion: true,
      activePreset: 'golden-sunset',
    },
  },
  {
    id: 'midnight-lofi',
    name: 'Midnight Study',
    tagline: 'Moonlit deep navy sky, stars & warm desk LEDs',
    settings: {
      timeMode: 'manual',
      manualMinutes: 22 * 60 + 45,
      animationSpeed: 0.65,
      skyIntensity: 100,
      roomLightingStrength: 88,
      ledGlowStrength: 95,
      brightness: 90,
      cloudMovement: true,
      showStarsAndMoon: true,
      cityLights: true,
      windowReflections: true,
      coffeeSteam: true,
      subtleWritingMotion: true,
      activePreset: 'midnight-lofi',
    },
  },
  {
    id: 'morning-clarity',
    name: 'Morning Focus',
    tagline: 'Fresh azure daylight & crisp drifting cumulus',
    settings: {
      timeMode: 'manual',
      manualMinutes: 8 * 60 + 40,
      animationSpeed: 0.9,
      skyIntensity: 100,
      roomLightingStrength: 72,
      ledGlowStrength: 45,
      brightness: 98,
      cloudMovement: true,
      showStarsAndMoon: true,
      cityLights: false,
      windowReflections: true,
      coffeeSteam: true,
      subtleWritingMotion: true,
      activePreset: 'morning-clarity',
    },
  },
];

export function isAnimeStudyRoomActive(
  activeWallpaper?: string,
  wallpaperUrl?: string
): boolean {
  return (
    activeWallpaper === ANIME_STUDY_ROOM_WALLPAPER_ID ||
    wallpaperUrl === ANIME_STUDY_ROOM_WALLPAPER_URL
  );
}

export function sanitizeAnimeStudyRoomSettings(
  raw?: Partial<AnimeStudyRoomSettings> | null
): AnimeStudyRoomSettings {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_ANIME_STUDY_ROOM_SETTINGS };
  }

  const clamp = (val: any, min: number, max: number, fallback: number) => {
    const n = Number(val);
    if (!Number.isFinite(n)) return fallback;
    return Math.min(max, Math.max(min, n));
  };

  const validModes: AnimeRoomTimeMode[] = ['auto', 'manual', 'accelerated'];
  const validOverrides: AnimeRoomThemeOverride[] = [
    'auto',
    'morning',
    'day',
    'evening',
    'night',
  ];
  const validClockStyles: AnimeRoomClockStyle[] = [
    'glass-modern',
    'minimal-editorial',
    'neon-glow',
    'classic-mono',
  ];
  const validWeatherOverrides: AnimeRoomWeatherOverride[] = [
    'auto',
    'clear',
    'cloudy',
    'rainy',
    'foggy',
    'storm',
  ];
  const validSounds: AnimeRoomAmbientSound[] = ['off', 'rain', 'wind', 'nature'];
  const validPresets: AnimeRoomPresetId[] = [
    'live-24h',
    'golden-sunset',
    'midnight-lofi',
    'morning-clarity',
    'custom',
  ];

  return {
    timeMode: validModes.includes(raw.timeMode as AnimeRoomTimeMode)
      ? (raw.timeMode as AnimeRoomTimeMode)
      : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.timeMode,
    themeOverride: validOverrides.includes(raw.themeOverride as AnimeRoomThemeOverride)
      ? (raw.themeOverride as AnimeRoomThemeOverride)
      : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.themeOverride,
    manualMinutes: clamp(raw.manualMinutes, 0, 1439, DEFAULT_ANIME_STUDY_ROOM_SETTINGS.manualMinutes),
    animationSpeed: clamp(raw.animationSpeed, 0.2, 2.5, DEFAULT_ANIME_STUDY_ROOM_SETTINGS.animationSpeed),
    skyIntensity: clamp(raw.skyIntensity, 50, 150, DEFAULT_ANIME_STUDY_ROOM_SETTINGS.skyIntensity),
    roomLightingStrength: clamp(
      raw.roomLightingStrength,
      0,
      100,
      DEFAULT_ANIME_STUDY_ROOM_SETTINGS.roomLightingStrength
    ),
    ledGlowStrength: clamp(
      raw.ledGlowStrength,
      0,
      100,
      DEFAULT_ANIME_STUDY_ROOM_SETTINGS.ledGlowStrength
    ),
    brightness: clamp(raw.brightness, 45, 125, DEFAULT_ANIME_STUDY_ROOM_SETTINGS.brightness),
    cloudMovement:
      typeof raw.cloudMovement === 'boolean'
        ? raw.cloudMovement
        : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.cloudMovement,
    showStarsAndMoon:
      typeof raw.showStarsAndMoon === 'boolean'
        ? raw.showStarsAndMoon
        : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.showStarsAndMoon,
    cityLights:
      typeof raw.cityLights === 'boolean'
        ? raw.cityLights
        : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.cityLights,
    windowReflections:
      typeof raw.windowReflections === 'boolean'
        ? raw.windowReflections
        : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.windowReflections,
    coffeeSteam:
      typeof raw.coffeeSteam === 'boolean'
        ? raw.coffeeSteam
        : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.coffeeSteam,
    subtleWritingMotion:
      typeof raw.subtleWritingMotion === 'boolean'
        ? raw.subtleWritingMotion
        : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.subtleWritingMotion,
    autonomousAvatar:
      typeof raw.autonomousAvatar === 'boolean'
        ? raw.autonomousAvatar
        : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.autonomousAvatar,
    showActivityLabel:
      typeof raw.showActivityLabel === 'boolean'
        ? raw.showActivityLabel
        : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.showActivityLabel,
    weatherEnabled:
      typeof raw.weatherEnabled === 'boolean'
        ? raw.weatherEnabled
        : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.weatherEnabled,
    weatherEffectOverride: validWeatherOverrides.includes(
      raw.weatherEffectOverride as AnimeRoomWeatherOverride
    )
      ? (raw.weatherEffectOverride as AnimeRoomWeatherOverride)
      : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.weatherEffectOverride,
    lightningEnabled:
      typeof raw.lightningEnabled === 'boolean'
        ? raw.lightningEnabled
        : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.lightningEnabled,
    clockStyle: validClockStyles.includes(raw.clockStyle as AnimeRoomClockStyle)
      ? (raw.clockStyle as AnimeRoomClockStyle)
      : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.clockStyle,
    clockOpacity: clamp(raw.clockOpacity, 15, 100, DEFAULT_ANIME_STUDY_ROOM_SETTINGS.clockOpacity),
    clockUseCustomPos:
      typeof raw.clockUseCustomPos === 'boolean'
        ? raw.clockUseCustomPos
        : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.clockUseCustomPos,
    clockPosX: clamp(raw.clockPosX, 0.06, 0.94, DEFAULT_ANIME_STUDY_ROOM_SETTINGS.clockPosX),
    clockPosY: clamp(raw.clockPosY, 0.07, 0.91, DEFAULT_ANIME_STUDY_ROOM_SETTINGS.clockPosY),
    clockScale: clamp(raw.clockScale, 0.35, 2.2, DEFAULT_ANIME_STUDY_ROOM_SETTINGS.clockScale),
    clockLocked:
      typeof raw.clockLocked === 'boolean'
        ? raw.clockLocked
        : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.clockLocked,
    ambientSound: validSounds.includes(raw.ambientSound as AnimeRoomAmbientSound)
      ? (raw.ambientSound as AnimeRoomAmbientSound)
      : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.ambientSound,
    ambientVolume: clamp(raw.ambientVolume, 0, 100, DEFAULT_ANIME_STUDY_ROOM_SETTINGS.ambientVolume),
    ambientMuted:
      typeof raw.ambientMuted === 'boolean'
        ? raw.ambientMuted
        : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.ambientMuted,
    breakReminderEnabled:
      typeof raw.breakReminderEnabled === 'boolean'
        ? raw.breakReminderEnabled
        : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.breakReminderEnabled,
    activePreset: validPresets.includes(raw.activePreset as AnimeRoomPresetId)
      ? (raw.activePreset as AnimeRoomPresetId)
      : DEFAULT_ANIME_STUDY_ROOM_SETTINGS.activePreset,
    customUserPhotoUrl:
      typeof raw.customUserPhotoUrl === 'string' ? raw.customUserPhotoUrl : '',
    customRoomRefUrl:
      typeof raw.customRoomRefUrl === 'string' ? raw.customRoomRefUrl : '',
  };
}

export function loadLocalAnimeStudyRoomSettings(): AnimeStudyRoomSettings {
  if (typeof window === 'undefined') return { ...DEFAULT_ANIME_STUDY_ROOM_SETTINGS };
  try {
    const saved = localStorage.getItem(ANIME_STUDY_ROOM_STORAGE_KEY);
    if (saved) {
      return sanitizeAnimeStudyRoomSettings(JSON.parse(saved));
    }
  } catch {}
  return { ...DEFAULT_ANIME_STUDY_ROOM_SETTINGS };
}

export function saveLocalAnimeStudyRoomSettings(settings: AnimeStudyRoomSettings): void {
  if (typeof window === 'undefined') return;
  try {
    const clean = sanitizeAnimeStudyRoomSettings(settings);
    localStorage.setItem(ANIME_STUDY_ROOM_STORAGE_KEY, JSON.stringify(clean));
  } catch {}
}

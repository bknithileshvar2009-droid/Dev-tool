/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type StudyWeatherCondition = 'sunny' | 'cloudy' | 'rainy' | 'unavailable';

export interface StudyRoomWeatherSnapshot {
  condition: StudyWeatherCondition;
  label: string;
  temperatureC: number | null;
  cloudCover: number; // 0..100
  rainIntensity: number; // 0..1
  locationLabel: string;
  fetchedAt: number;
  isLive: boolean;
}

export const DEFAULT_MADURAI_COORDS = {
  latitude: 9.9252,
  longitude: 78.1198,
  label: 'Madurai, Tamil Nadu',
};

const WEATHER_CACHE_KEY = 'apes_study_room_weather_cache_v1';
const WEATHER_CACHE_TTL_MS = 15 * 60 * 1000; // 15 minutes — prevents unnecessary API calls
const WEATHER_FETCH_TIMEOUT_MS = 5000;

export function createUnavailableWeatherSnapshot(
  locationLabel = DEFAULT_MADURAI_COORDS.label
): StudyRoomWeatherSnapshot {
  return {
    condition: 'unavailable',
    label: 'Time-Based Sky',
    temperatureC: null,
    cloudCover: 25,
    rainIntensity: 0,
    locationLabel,
    fetchedAt: 0,
    isLive: false,
  };
}

/**
 * Maps WMO Weather Interpretation Codes (Open-Meteo) into lightweight visual weather modes.
 */
export function classifyWmoWeatherCode(
  code: number,
  cloudCover: number
): {
  condition: Exclude<StudyWeatherCondition, 'unavailable'>;
  label: string;
  rainIntensity: number;
} {
  // Rain, drizzle, freezing rain, showers, or thunderstorms
  if (
    (code >= 51 && code <= 67) ||
    (code >= 80 && code <= 82) ||
    (code >= 95 && code <= 99)
  ) {
    if (code >= 95) {
      return { condition: 'rainy', label: 'Thunderstorm', rainIntensity: 1.0 };
    }
    if (code === 65 || code === 82) {
      return { condition: 'rainy', label: 'Heavy Rain', rainIntensity: 0.92 };
    }
    if (code === 63 || code === 81) {
      return { condition: 'rainy', label: 'Rainy', rainIntensity: 0.72 };
    }
    if (code >= 51 && code <= 57) {
      return { condition: 'rainy', label: 'Light Drizzle', rainIntensity: 0.42 };
    }
    return { condition: 'rainy', label: 'Rain Showers', rainIntensity: 0.62 };
  }

  // Overcast, foggy, or heavily clouded sky
  if (code === 3 || code === 45 || code === 48 || cloudCover >= 65) {
    return {
      condition: 'cloudy',
      label: code === 45 || code === 48 ? 'Misty' : 'Cloudy',
      rainIntensity: 0,
    };
  }

  // Partly cloudy
  if (code === 2 || cloudCover >= 38) {
    return { condition: 'cloudy', label: 'Partly Cloudy', rainIntensity: 0 };
  }

  // Clear or mainly clear
  return {
    condition: 'sunny',
    label: code === 0 ? 'Clear Sky' : 'Mainly Clear',
    rainIntensity: 0,
  };
}

function getCacheKey(lat: number, lon: number): string {
  return `${lat.toFixed(1)},${lon.toFixed(1)}`;
}

export function loadCachedStudyWeather(
  latitude: number,
  longitude: number
): StudyRoomWeatherSnapshot | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(WEATHER_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.key === getCacheKey(latitude, longitude) &&
      typeof parsed.data?.fetchedAt === 'number' &&
      Date.now() - parsed.data.fetchedAt < WEATHER_CACHE_TTL_MS
    ) {
      return parsed.data as StudyRoomWeatherSnapshot;
    }
  } catch {}
  return null;
}

function saveCachedStudyWeather(
  latitude: number,
  longitude: number,
  snapshot: StudyRoomWeatherSnapshot
): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(
      WEATHER_CACHE_KEY,
      JSON.stringify({ key: getCacheKey(latitude, longitude), data: snapshot })
    );
  } catch {}
}

/**
 * Resolves a human-friendly location label for the coordinates.
 */
export function resolveLocationLabel(
  latitude: number,
  longitude: number,
  source?: string
): string {
  const distToMadurai = Math.hypot(
    latitude - DEFAULT_MADURAI_COORDS.latitude,
    longitude - DEFAULT_MADURAI_COORDS.longitude
  );
  if (distToMadurai < 0.35 || source !== 'geolocation') {
    return DEFAULT_MADURAI_COORDS.label;
  }
  return `${latitude.toFixed(2)}°${latitude >= 0 ? 'N' : 'S'}, ${Math.abs(longitude).toFixed(2)}°${longitude >= 0 ? 'E' : 'W'}`;
}

/**
 * Fetches lightweight real-time weather using Open-Meteo (no API key required).
 * Always recovers silently to `unavailable` when offline, timed out, or blocked.
 */
export async function fetchStudyRoomWeather(
  latitude: number,
  longitude: number,
  locationLabel: string,
  forceRefresh = false
): Promise<StudyRoomWeatherSnapshot> {
  if (!forceRefresh) {
    const cached = loadCachedStudyWeather(latitude, longitude);
    if (cached) return { ...cached, locationLabel };
  }

  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return createUnavailableWeatherSnapshot(locationLabel);
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId =
    controller && typeof window !== 'undefined'
      ? window.setTimeout(() => controller.abort(), WEATHER_FETCH_TIMEOUT_MS)
      : null;

  try {
    const url =
      `https://api.open-meteo.com/v1/forecast` +
      `?latitude=${encodeURIComponent(latitude.toFixed(4))}` +
      `&longitude=${encodeURIComponent(longitude.toFixed(4))}` +
      `&current=temperature_2m,weather_code,cloud_cover` +
      `&timezone=Asia%2FKolkata`;

    const res = await fetch(url, {
      signal: controller?.signal,
      headers: { Accept: 'application/json' },
    });

    if (!res.ok) {
      return createUnavailableWeatherSnapshot(locationLabel);
    }

    const json = await res.json();
    const cur = json?.current;
    if (!cur || typeof cur.weather_code !== 'number') {
      return createUnavailableWeatherSnapshot(locationLabel);
    }

    const cloudCover =
      typeof cur.cloud_cover === 'number'
        ? Math.max(0, Math.min(100, cur.cloud_cover))
        : 25;
    const temp =
      typeof cur.temperature_2m === 'number' && Number.isFinite(cur.temperature_2m)
        ? Math.round(cur.temperature_2m)
        : null;

    const mapped = classifyWmoWeatherCode(cur.weather_code, cloudCover);
    const snapshot: StudyRoomWeatherSnapshot = {
      condition: mapped.condition,
      label: mapped.label,
      temperatureC: temp,
      cloudCover,
      rainIntensity: mapped.rainIntensity,
      locationLabel,
      fetchedAt: Date.now(),
      isLive: true,
    };

    saveCachedStudyWeather(latitude, longitude, snapshot);
    return snapshot;
  } catch {
    return createUnavailableWeatherSnapshot(locationLabel);
  } finally {
    if (timeoutId !== null && typeof window !== 'undefined') {
      window.clearTimeout(timeoutId);
    }
  }
}

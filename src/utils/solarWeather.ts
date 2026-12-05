/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface SolarTimes {
  timeHours: number; // 0 to 24
  phase: 'sunrise' | 'day' | 'sunset' | 'night';
  sunPosition: { x: number; y: number }; // normalized 0-1
  moonPosition: { x: number; y: number };
  sunAltitude: number;
  isDaytime: boolean;
  skyColors: { top: string; middle: string; bottom: string };
  starAlpha: number;
  cloudOpacity: number;
  weatherCondition: {
    code: number;
    text: string;
    cloudCover: number;
    temperature: number;
    isClear: boolean;
    isRainy: boolean;
    isCloudy: boolean;
  };
}

export function calculate24hSolarSky(
  now: Date = new Date(),
  skyMode: 'live' | 'fast' = 'live',
  fastCycleStartMs: number = Date.now()
): SolarTimes {
  let hours = now.getHours() + now.getMinutes() / 60 + now.getSeconds() / 3600;

  if (skyMode === 'fast') {
    // Complete a full 24h cycle every 2 minutes (120,000ms)
    const elapsed = (Date.now() - fastCycleStartMs) % 120000;
    hours = (elapsed / 120000) * 24;
  }

  const isDaytime = hours >= 6 && hours < 18;
  const isSunrise = hours >= 5 && hours < 7;
  const isSunset = hours >= 17 && hours < 19;
  const isNight = hours < 5 || hours >= 19;

  let phase: 'sunrise' | 'day' | 'sunset' | 'night' = 'day';
  if (isSunrise) phase = 'sunrise';
  else if (isSunset) phase = 'sunset';
  else if (isNight) phase = 'night';
  else phase = 'day';

  // Sun / Moon Parabolic Arc position (0 to 1)
  // Sunrise at 6:00 (x=0.15, y=0.85), Noon at 12:00 (x=0.5, y=0.15), Sunset at 18:00 (x=0.85, y=0.85)
  let sunX = 0.5;
  let sunY = 0.5;
  let moonX = 0.5;
  let moonY = 0.5;
  let sunAltitude = 0;

  if (isDaytime) {
    const progress = (hours - 6) / 12; // 0 at 6am, 1 at 18pm
    sunX = 0.1 + progress * 0.8;
    sunY = 0.85 - 0.7 * Math.sin(progress * Math.PI);
    sunAltitude = Math.sin(progress * Math.PI) * 90;
  } else {
    // Nighttime: sun is below, moon is visible from 18:00 to 6:00
    const nightProgress = hours >= 18 ? (hours - 18) / 12 : (hours + 6) / 12;
    moonX = 0.1 + nightProgress * 0.8;
    moonY = 0.85 - 0.6 * Math.sin(nightProgress * Math.PI);
    sunAltitude = -45;
  }

  // 4 Phase Sky Gradients
  let topColor = '#0284c7';
  let midColor = '#38bdf8';
  let botColor = '#e0f2fe';
  let starAlpha = 0;
  let cloudOpacity = 0.15;

  if (phase === 'sunrise') {
    topColor = '#1e1b4b'; // deep twilight blue
    midColor = '#f97316'; // warm gold
    botColor = '#e11d48'; // crimson
    starAlpha = 0.2;
    cloudOpacity = 0.25;
  } else if (phase === 'day') {
    topColor = '#0284c7';
    midColor = '#38bdf8';
    botColor = '#bae6fd';
    starAlpha = 0;
    cloudOpacity = 0.15;
  } else if (phase === 'sunset') {
    topColor = '#311042'; // deep purple
    midColor = '#f59e0b'; // amber
    botColor = '#ea580c'; // burnt orange
    starAlpha = 0.25;
    cloudOpacity = 0.25;
  } else {
    // Night
    topColor = '#000000'; // pure OLED void
    midColor = '#030712';
    botColor = '#0f172a';
    starAlpha = 0.85;
    cloudOpacity = 0.05;
  }

  return {
    timeHours: hours,
    phase,
    sunPosition: { x: sunX, y: sunY },
    moonPosition: { x: moonX, y: moonY },
    sunAltitude,
    isDaytime,
    skyColors: { top: topColor, middle: midColor, bottom: botColor },
    starAlpha,
    cloudOpacity,
    weatherCondition: {
      code: 0,
      text: phase === 'night' ? 'Night Sky' : phase === 'sunrise' ? 'Sunrise Horizon' : phase === 'sunset' ? 'Sunset Glow' : 'Clear Day',
      cloudCover: 15,
      temperature: 26,
      isClear: phase === 'day',
      isRainy: false,
      isCloudy: false,
    },
  };
}

export function calculateSolarTimes(
  date: Date = new Date(),
  _lat?: number,
  _lng?: number
): SolarTimes {
  return calculate24hSolarSky(date, 'live');
}

export async function fetchLiveWeather(): Promise<any> {
  return { code: 0, text: 'Live Solar Sky', cloudCover: 10, temperature: 27, isClear: true, isRainy: false, isCloudy: false };
}

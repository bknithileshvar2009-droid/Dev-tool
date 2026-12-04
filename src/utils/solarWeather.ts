/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export interface SolarTimes {
  sunrise: Date;
  sunset: Date;
  solarNoon: Date;
  isDaytime: boolean;
  sunProgress: number; // 0.0 (sunrise) to 1.0 (sunset)
  sunAltitude: number; // in degrees (-90 to 90)
  sunAzimuth: number; // in degrees (0 to 360)
  sunPosition: { x: number; y: number }; // normalized canvas coords (0-1)
  moonPhase: number; // 0 to 1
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

// High-precision astronomical NOAA solar calculation
export function calculateSolarTimes(date: Date = new Date(), lat: number = 13.0827, lng: number = 80.2707): SolarTimes {
  const year = date.getFullYear();
  const startOfYear = new Date(year, 0, 1);
  const dayOfYear = Math.floor((date.getTime() - startOfYear.getTime()) / (1000 * 60 * 60 * 24));

  // Fractional year in radians
  const gamma = ((2 * Math.PI) / 365) * (dayOfYear - 1 + (date.getHours() - 12) / 24);

  // Equation of time (minutes)
  const eqtime =
    229.18 *
    (0.000075 +
      0.001868 * Math.cos(gamma) -
      0.032077 * Math.sin(gamma) -
      0.014615 * Math.cos(2 * gamma) -
      0.040849 * Math.sin(2 * gamma));

  // Solar declination (radians)
  const decl =
    0.006918 -
    0.399912 * Math.cos(gamma) +
    0.070257 * Math.sin(gamma) -
    0.006758 * Math.cos(2 * gamma) +
    0.000907 * Math.sin(2 * gamma) -
    0.002697 * Math.cos(3 * gamma) +
    0.00148 * Math.sin(3 * gamma);

  const latRad = lat * (Math.PI / 180);

  // Time offset in minutes
  const timeOffset = eqtime + 4 * lng - (date.getTimezoneOffset());
  const trueSolarTimeMinutes = date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60 + timeOffset;

  // Solar hour angle (radians)
  const hourAngle = ((trueSolarTimeMinutes / 4) - 180) * (Math.PI / 180);

  // Solar elevation angle (altitude) in radians
  const cosZenith =
    Math.sin(latRad) * Math.sin(decl) +
    Math.cos(latRad) * Math.cos(decl) * Math.cos(hourAngle);
  const clampedZenith = Math.max(-1, Math.min(1, cosZenith));
  const solarAltitudeRad = Math.asin(clampedZenith);
  const sunAltitude = solarAltitudeRad * (180 / Math.PI); // degrees (-90 to 90)

  // Solar azimuth
  const sinAzimuth = -(Math.sin(hourAngle) * Math.cos(decl)) / Math.cos(solarAltitudeRad);
  const cosAzimuth = (Math.sin(decl) - Math.sin(latRad) * Math.cos(solarAltitudeRad)) / (Math.cos(latRad) * Math.sin(solarAltitudeRad));
  let sunAzimuth = Math.atan2(sinAzimuth, cosAzimuth) * (180 / Math.PI) + 180;
  if (isNaN(sunAzimuth)) sunAzimuth = 180;

  // Sunrise and Sunset calculation (altitude ~= -0.833° for atmospheric refraction & solar disk size)
  const cosH = (-0.01454 - Math.sin(latRad) * Math.sin(decl)) / (Math.cos(latRad) * Math.cos(decl));
  const clampedH = Math.max(-1, Math.min(1, cosH));
  const H = Math.acos(clampedH) * (180 / Math.PI);

  const solarNoonUTCMin = 720 - (lng * 4) - eqtime;
  const localOffsetMins = date.getTimezoneOffset();
  const solarNoonLocalMins = solarNoonUTCMin - localOffsetMins;

  const sunriseMin = solarNoonLocalMins - (H * 4);
  const sunsetMin = solarNoonLocalMins + (H * 4);

  const sunrise = new Date(date);
  sunrise.setHours(Math.floor(sunriseMin / 60), Math.floor(sunriseMin % 60), 0, 0);

  const sunset = new Date(date);
  sunset.setHours(Math.floor(sunsetMin / 60), Math.floor(sunsetMin % 60), 0, 0);

  const solarNoon = new Date(date);
  solarNoon.setHours(Math.floor(solarNoonLocalMins / 60), Math.floor(solarNoonLocalMins % 60), 0, 0);

  const isDaytime = sunAltitude > -0.833;

  let sunProgress = 0.5;
  const totalDayLen = sunsetMin - sunriseMin;
  const currentMin = date.getHours() * 60 + date.getMinutes() + date.getSeconds() / 60;
  if (totalDayLen > 0) {
    sunProgress = Math.max(0, Math.min(1, (currentMin - sunriseMin) / totalDayLen));
  }

  // Normalized Canvas Coordinates for Continuous 24h Arc
  // Sun goes from x=0.15 (sunrise) -> x=0.5 (solar noon) -> x=0.85 (sunset)
  // y follows parabolic trajectory from 0.85 (horizon) up to 0.15 (zenith) at noon
  let sunX = 0.5;
  let sunY = 0.5;

  if (isDaytime) {
    sunX = 0.15 + sunProgress * 0.7;
    // Parabola peaking at 0.15 (top of sky) and resting at 0.85 (horizon)
    sunY = 0.85 - 0.7 * Math.sin(sunProgress * Math.PI);
  } else {
    // Nighttime arc below horizon (representing moon or hidden sun)
    const nightProgress = currentMin < sunriseMin 
      ? (currentMin + (1440 - sunsetMin)) / ((1440 - sunsetMin) + sunriseMin)
      : (currentMin - sunsetMin) / ((1440 - sunsetMin) + sunriseMin);
    sunX = 0.1 + nightProgress * 0.8;
    sunY = 0.9 + 0.05 * Math.sin(nightProgress * Math.PI);
  }

  // Approximate moon phase (0 to 1) based on day of year
  const moonPhase = (dayOfYear % 29.53) / 29.53;

  return {
    sunrise,
    sunset,
    solarNoon,
    isDaytime,
    sunProgress,
    sunAltitude,
    sunAzimuth,
    sunPosition: { x: sunX, y: sunY },
    moonPhase,
    weatherCondition: {
      code: 0,
      text: 'Clear Sky',
      cloudCover: 10,
      temperature: 28,
      isClear: true,
      isRainy: false,
      isCloudy: false,
    },
  };
}

// Open-Meteo Weather Fetcher with caching & fallback
export async function fetchLiveWeather(lat: number = 13.0827, lng: number = 80.2707): Promise<{
  code: number;
  text: string;
  cloudCover: number;
  temperature: number;
  isClear: boolean;
  isRainy: boolean;
  isCloudy: boolean;
}> {
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lng}&current=temperature_2m,weather_code,cloud_cover,is_day`, {
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw new Error('Weather fetch failed');
    const data = await res.json();
    const code = data.current?.weather_code ?? 0;
    const cloudCover = data.current?.cloud_cover ?? 10;
    const temperature = data.current?.temperature_2m ?? 27;

    let text = 'Clear Sky';
    let isClear = true;
    let isRainy = false;
    let isCloudy = false;

    if (code >= 1 && code <= 3) {
      text = 'Partly Cloudy';
      isClear = false;
      isCloudy = true;
    } else if (code >= 45 && code <= 48) {
      text = 'Foggy / Mist';
      isClear = false;
      isCloudy = true;
    } else if (code >= 51 && code <= 67) {
      text = 'Rain Showers';
      isClear = false;
      isRainy = true;
    } else if (code >= 71 && code <= 77) {
      text = 'Snow';
      isClear = false;
      isCloudy = true;
    } else if (code >= 95) {
      text = 'Thunderstorm';
      isClear = false;
      isRainy = true;
      isCloudy = true;
    } else if (cloudCover > 60) {
      text = 'Overcast';
      isClear = false;
      isCloudy = true;
    }

    return { code, text, cloudCover, temperature, isClear, isRainy, isCloudy };
  } catch {
    return {
      code: 0,
      text: 'Clear Sky (Simulated)',
      cloudCover: 15,
      temperature: 28,
      isClear: true,
      isRainy: false,
      isCloudy: false,
    };
  }
}

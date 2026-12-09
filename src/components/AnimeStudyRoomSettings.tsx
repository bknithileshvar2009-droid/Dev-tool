/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Check,
  Clock,
  Cloud,
  CloudFog,
  CloudLightning,
  CloudRain,
  FastForward,
  Lock,
  MapPin,
  Moon,
  Move,
  RotateCcw,
  Sliders,
  Sun,
  Sunrise,
  Sunset,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  AnimeRoomAmbientSound,
  AnimeRoomClockStyle,
  AnimeRoomThemeOverride,
  AnimeRoomWeatherOverride,
  AnimeStudyRoomSettings,
} from '../utils/animeStudyRoomTypes';
import {
  computeSolarEphemerisIST,
  formatISTHour12,
  getISTClockSnapshot,
} from '../utils/istStudyThemeEngine';
import { resolveLocationLabel } from '../utils/studyRoomWeatherEngine';
import { AnimeStudyRoomPreviewCanvas } from './AnimeStudyRoomWallpaper';
import { useSolarJourneyCoordinates } from './SolarJourneyWallpaper';

interface AnimeStudyRoomSettingsProps {
  settings: AnimeStudyRoomSettings;
  isApplied: boolean;
  onChange: (next: AnimeStudyRoomSettings) => void;
  onApplyWallpaper: (settingsToApply?: AnimeStudyRoomSettings) => void;
}

export default function AnimeStudyRoomSettingsPanel({
  settings,
  isApplied,
  onChange,
  onApplyWallpaper,
}: AnimeStudyRoomSettingsProps) {
  const { coords, refreshLocation, locating } = useSolarJourneyCoordinates();
  const locationLabel = resolveLocationLabel(
    coords.latitude,
    coords.longitude,
    coords.source
  );
  const ephemeris = computeSolarEphemerisIST(
    new Date(),
    coords.latitude,
    coords.longitude
  );

  const patchSettings = (patch: Partial<AnimeStudyRoomSettings>) => {
    onChange({
      ...settings,
      ...patch,
      activePreset:
        patch.themeOverride === 'auto' && patch.timeMode === 'auto'
          ? 'live-24h'
          : 'custom',
    });
  };

  const handleResetToAuto = () => {
    const istNow = getISTClockSnapshot();
    patchSettings({
      timeMode: 'auto',
      themeOverride: 'auto',
      manualMinutes: istNow.hours * 60 + istNow.minutes,
      weatherEffectOverride: 'auto',
    });
  };

  return (
    <div className="space-y-5 max-w-4xl">
      {/* Header & Apply CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-white/10">
        <div>
          <h3 className="text-base font-bold text-white tracking-tight">
            Intelligent 24-Hour Study Room — BK NITHILESHVAR
          </h3>
          <p className="text-xs text-white/60 mt-1 max-w-xl leading-relaxed">
            Real-time sunrise & sunset atmosphere synced to {locationLabel}, movable glassmorphism IST clock, live weather effects, and calm ambient sound.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetToAuto}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/10 text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Auto</span>
          </button>

          <button
            type="button"
            onClick={() => onApplyWallpaper(settings)}
            className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0 ${
              isApplied
                ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-400/50 hover:bg-emerald-500/30'
                : 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-lg shadow-amber-500/20'
            }`}
          >
            <Check className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>{isApplied ? 'Active Wallpaper' : 'Apply Wallpaper'}</span>
          </button>
        </div>
      </div>

      {/* Live 16:9 Panoramic Room Preview */}
      <div className="rounded-2xl overflow-hidden border border-white/12 bg-slate-950">
        <div className="aspect-[16/9] w-full relative">
          <AnimeStudyRoomPreviewCanvas settings={settings} showTelemetry />
        </div>
        <div className="px-4 py-2.5 bg-white/[0.02] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/65">
          <div className="flex flex-wrap items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="font-medium text-white/85">{locationLabel}</span>
            <span className="text-white/30" aria-hidden="true">
              ·
            </span>
            <span className="font-mono tabular-nums">
              Sunrise {formatISTHour12(ephemeris.sunriseHour)} · Sunset{' '}
              {formatISTHour12(ephemeris.sunsetHour)}
            </span>
          </div>
          <button
            type="button"
            onClick={refreshLocation}
            disabled={locating}
            className="text-amber-300 hover:text-amber-200 font-medium transition cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {locating ? 'Detecting location...' : 'Use GPS location'}
          </button>
        </div>
      </div>

      {/* Lighting Theme Mode */}
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Sun className="w-4 h-4 text-amber-300 shrink-0" />
            <h4 className="text-xs font-semibold text-white">
              Automatic & Manual Lighting Theme
            </h4>
          </div>
          <span className="text-[11px] text-white/50">
            {ephemeris.seasonLabel} solar schedule
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
          {(
            [
              { id: 'auto', label: 'Automatic', Icon: Sun },
              { id: 'morning', label: 'Morning', Icon: Sunrise },
              { id: 'day', label: 'Day', Icon: Sun },
              { id: 'evening', label: 'Evening', Icon: Sunset },
              { id: 'night', label: 'Night', Icon: Moon },
            ] as {
              id: AnimeRoomThemeOverride;
              label: string;
              Icon: React.ComponentType<{ className?: string }>;
            }[]
          ).map(({ id, label, Icon }) => {
            const active = settings.themeOverride === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() =>
                  patchSettings({ themeOverride: id, timeMode: 'auto' })
                }
                className={`px-3 py-2 rounded-xl border text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-1.5 whitespace-nowrap ${
                  active
                    ? 'bg-amber-400/20 border-amber-400/70 text-amber-200'
                    : 'bg-white/[0.02] border-white/10 text-white/70 hover:text-white hover:border-white/25'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Live IST Clock Design & Placement */}
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-cyan-300 shrink-0" />
            <h4 className="text-xs font-semibold text-white">
              Live IST Clock Design & Position
            </h4>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => patchSettings({ clockLocked: !settings.clockLocked })}
              className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer flex items-center gap-1 whitespace-nowrap ${
                !settings.clockLocked
                  ? 'bg-emerald-400/20 border-emerald-400/60 text-emerald-200'
                  : 'bg-white/5 hover:bg-white/10 border-white/15 text-white/80'
              }`}
            >
              {settings.clockLocked ? (
                <>
                  <Move className="w-3 h-3" />
                  Unlock to Move
                </>
              ) : (
                <>
                  <Lock className="w-3 h-3" />
                  Lock Position
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() =>
                patchSettings({
                  clockUseCustomPos: false,
                  clockPosX: 0.502,
                  clockPosY: 0.398,
                  clockScale: 1.0,
                })
              }
              className="px-2.5 py-1 rounded-lg bg-white/5 hover:bg-white/10 border border-white/10 text-[11px] text-white/70 hover:text-white transition cursor-pointer whitespace-nowrap"
            >
              Reset Behind Boy
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
          {(
            [
              { id: 'glass-modern', label: 'Glass Modern' },
              { id: 'minimal-editorial', label: 'Minimal Editorial' },
              { id: 'neon-glow', label: 'Neon Glow' },
              { id: 'classic-mono', label: 'Classic Mono' },
            ] as { id: AnimeRoomClockStyle; label: string }[]
          ).map(opt => (
            <button
              key={opt.id}
              type="button"
              onClick={() => patchSettings({ clockStyle: opt.id })}
              className={`px-3 py-2 rounded-xl border text-xs font-medium transition cursor-pointer ${
                settings.clockStyle === opt.id
                  ? 'bg-cyan-400/20 border-cyan-400/70 text-cyan-200'
                  : 'bg-white/[0.02] border-white/10 text-white/70 hover:text-white'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-white/75">Clock Size</span>
              <span className="font-mono tabular-nums text-cyan-300 font-semibold">
                {Math.round(settings.clockScale * 100)}%
              </span>
            </div>
            <input
              type="range"
              min={35}
              max={220}
              step={2}
              value={Math.round(settings.clockScale * 100)}
              onChange={e =>
                patchSettings({ clockScale: Number(e.target.value) / 100 })
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-white/75">Clock Opacity</span>
              <span className="font-mono tabular-nums text-cyan-300 font-semibold">
                {settings.clockOpacity}%
              </span>
            </div>
            <input
              type="range"
              min={15}
              max={100}
              step={2}
              value={settings.clockOpacity}
              onChange={e =>
                patchSettings({ clockOpacity: Number(e.target.value) })
              }
              className="w-full accent-cyan-400 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Weather & Ambient Sound */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Weather */}
        <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <CloudRain className="w-4 h-4 text-sky-300 shrink-0" />
              <h4 className="text-xs font-semibold text-white">Weather Effects</h4>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() =>
                  patchSettings({ lightningEnabled: !settings.lightningEnabled })
                }
                className={`px-2 py-1 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                  settings.lightningEnabled
                    ? 'bg-sky-400/15 border-sky-400/50 text-sky-200'
                    : 'bg-white/[0.02] border-white/10 text-white/55'
                }`}
              >
                Lightning {settings.lightningEnabled ? 'ON' : 'OFF'}
              </button>
              <button
                type="button"
                onClick={() =>
                  patchSettings({ weatherEnabled: !settings.weatherEnabled })
                }
                className={`px-2.5 py-1 rounded-lg border text-[11px] font-semibold transition cursor-pointer ${
                  settings.weatherEnabled
                    ? 'bg-emerald-400/20 border-emerald-400/50 text-emerald-200'
                    : 'bg-white/[0.02] border-white/10 text-white/55'
                }`}
              >
                {settings.weatherEnabled ? 'ON' : 'OFF'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5">
            {(
              [
                { id: 'auto', label: 'Live Auto', Icon: Cloud },
                { id: 'clear', label: 'Clear', Icon: Sun },
                { id: 'cloudy', label: 'Cloudy', Icon: Cloud },
                { id: 'rainy', label: 'Rain', Icon: CloudRain },
                { id: 'foggy', label: 'Fog', Icon: CloudFog },
                { id: 'storm', label: 'Storm', Icon: CloudLightning },
              ] as {
                id: AnimeRoomWeatherOverride;
                label: string;
                Icon: React.ComponentType<{ className?: string }>;
              }[]
            ).map(({ id, label, Icon }) => (
              <button
                key={id}
                type="button"
                disabled={!settings.weatherEnabled}
                onClick={() => patchSettings({ weatherEffectOverride: id })}
                className={`px-2.5 py-1.5 rounded-lg border text-[11px] font-medium transition cursor-pointer flex items-center justify-center gap-1.5 disabled:opacity-40 ${
                  settings.weatherEffectOverride === id
                    ? 'bg-sky-400/20 border-sky-400/65 text-sky-200'
                    : 'bg-white/[0.02] border-white/10 text-white/65 hover:text-white'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                <span>{label}</span>
              </button>
            ))}
          </div>
        </div>

        {/* Ambient Sound */}
        <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              {settings.ambientMuted ? (
                <VolumeX className="w-4 h-4 text-white/50 shrink-0" />
              ) : (
                <Volume2 className="w-4 h-4 text-emerald-300 shrink-0" />
              )}
              <h4 className="text-xs font-semibold text-white">Ambient Sound</h4>
            </div>
            <button
              type="button"
              onClick={() =>
                patchSettings({ ambientMuted: !settings.ambientMuted })
              }
              className="text-[11px] text-white/70 hover:text-white cursor-pointer"
            >
              {settings.ambientMuted ? 'Unmute' : 'Mute'}
            </button>
          </div>

          <div className="grid grid-cols-4 gap-1.5">
            {(
              [
                { id: 'off', label: 'Off' },
                { id: 'rain', label: 'Rain' },
                { id: 'wind', label: 'Wind' },
                { id: 'nature', label: 'Nature' },
              ] as { id: AnimeRoomAmbientSound; label: string }[]
            ).map(snd => (
              <button
                key={snd.id}
                type="button"
                onClick={() =>
                  patchSettings({
                    ambientSound: snd.id,
                    ambientMuted: snd.id === 'off' ? settings.ambientMuted : false,
                  })
                }
                className={`py-1.5 px-2 rounded-lg border text-[11px] font-medium transition cursor-pointer ${
                  settings.ambientSound === snd.id
                    ? 'bg-emerald-400/20 border-emerald-400/70 text-emerald-200'
                    : 'bg-white/[0.02] border-white/10 text-white/65 hover:text-white'
                }`}
              >
                {snd.label}
              </button>
            ))}
          </div>

          <div className="space-y-1">
            <div className="flex justify-between text-xs">
              <span className="text-white/75">Volume</span>
              <span className="font-mono tabular-nums text-emerald-300 font-semibold">
                {settings.ambientMuted ? 'Muted' : `${settings.ambientVolume}%`}
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={2}
              value={settings.ambientVolume}
              onChange={e =>
                patchSettings({
                  ambientVolume: Number(e.target.value),
                  ambientMuted: false,
                })
              }
              className="w-full accent-emerald-400 cursor-pointer"
            />
          </div>
        </div>
      </div>

      {/* Atmosphere Tuning */}
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-amber-300 shrink-0" />
          <h4 className="text-xs font-semibold text-white">
            Animation Intensity & Brightness
          </h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-white/75 flex items-center gap-1.5">
                <FastForward className="w-3.5 h-3.5 text-white/45" />
                Animation Intensity
              </span>
              <span className="font-mono tabular-nums text-amber-300 font-semibold">
                {settings.animationSpeed.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min={0.2}
              max={2.5}
              step={0.1}
              value={settings.animationSpeed}
              onChange={e =>
                patchSettings({ animationSpeed: Number(e.target.value) })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-white/75">Background Brightness</span>
              <span className="font-mono tabular-nums text-amber-300 font-semibold">
                {settings.brightness}%
              </span>
            </div>
            <input
              type="range"
              min={45}
              max={125}
              step={1}
              value={settings.brightness}
              onChange={e =>
                patchSettings({ brightness: Number(e.target.value) })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>
        </div>
      </div>
    </div>
  );
}

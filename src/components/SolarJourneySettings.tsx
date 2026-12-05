/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import {
  Check,
  Clock,
  Cloud,
  FastForward,
  MapPin,
  Moon,
  RotateCcw,
  Sliders,
  Sparkles,
  Sun,
} from 'lucide-react';
import {
  SOLAR_JOURNEY_COLOR_THEMES,
  SOLAR_JOURNEY_PRESETS,
  SolarJourneyPresetDefinition,
  SolarJourneySettings,
} from '../utils/solarJourneyTypes';
import { formatSolarHour } from '../utils/solarJourneyEngine';
import {
  SolarJourneyPreviewCanvas,
  useSolarJourneyCoordinates,
} from './SolarJourneyWallpaper';

interface SolarJourneySettingsProps {
  settings: SolarJourneySettings;
  isApplied: boolean;
  onChange: (next: SolarJourneySettings) => void;
  onApplyWallpaper: (settingsToApply?: SolarJourneySettings) => void;
}

export default function SolarJourneySettingsPanel({
  settings,
  isApplied,
  onChange,
  onApplyWallpaper,
}: SolarJourneySettingsProps) {
  const { coords, refreshLocation, locating } = useSolarJourneyCoordinates();

  const patchSettings = (
    patch: Partial<SolarJourneySettings>,
    keepPreset = false
  ) => {
    const next: SolarJourneySettings = {
      ...settings,
      ...patch,
      activePreset: keepPreset ? (patch.activePreset ?? settings.activePreset) : 'custom',
    };
    onChange(next);
  };

  const handleSelectPreset = (preset: SolarJourneyPresetDefinition) => {
    const next: SolarJourneySettings = {
      ...settings,
      ...preset.settings,
      activePreset: preset.id,
    };
    onChange(next);
  };

  const handleResetToRealTime = () => {
    const now = new Date();
    patchSettings({
      timeMode: 'auto',
      manualMinutes: now.getHours() * 60 + now.getMinutes(),
    });
  };

  const manualHours = settings.manualMinutes / 60;

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header & Apply CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h3 className="text-base font-bold text-white tracking-tight">
            Solar Journey — 24H Live Animation
          </h3>
          <p className="text-xs text-white/60 mt-1 max-w-xl leading-relaxed">
            Samsung Galaxy-inspired 3D astronomical sky synced to your real date, local clock, and geographic coordinates.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleResetToRealTime}
            className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/10 text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Reset to Real Time</span>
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

      {/* Live Interactive 16:9 Preview Canvas */}
      <div className="rounded-2xl overflow-hidden border border-white/12 bg-black">
        <div className="aspect-[21/9] sm:aspect-[16/7] w-full relative">
          <SolarJourneyPreviewCanvas settings={settings} showTelemetry />
        </div>
        <div className="px-4 py-2.5 bg-white/[0.02] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/65">
          <div className="flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="font-mono tabular-nums">
              {coords.latitude.toFixed(2)}°{coords.latitude >= 0 ? 'N' : 'S'}, {Math.abs(coords.longitude).toFixed(2)}°{coords.longitude >= 0 ? 'E' : 'W'}
            </span>
            <span className="text-white/30" aria-hidden="true">·</span>
            <span>
              {coords.source === 'geolocation' ? 'GPS synced' : 'Timezone estimate'}
            </span>
          </div>
          <button
            type="button"
            onClick={refreshLocation}
            disabled={locating}
            className="text-amber-300 hover:text-amber-200 font-medium transition cursor-pointer disabled:opacity-50"
          >
            {locating ? 'Detecting location...' : 'Update location'}
          </button>
        </div>
      </div>

      {/* Study-Friendly Presets */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h4 className="text-xs font-semibold text-white">Study Mode Presets</h4>
          <span className="text-[11px] text-white/45">
            One-click atmosphere profiles for reading and deep work
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {SOLAR_JOURNEY_PRESETS.map(preset => {
            const active = settings.activePreset === preset.id;
            return (
              <button
                key={preset.id}
                type="button"
                onClick={() => handleSelectPreset(preset)}
                className={`text-left p-3.5 rounded-xl border transition cursor-pointer flex flex-col justify-between gap-2 ${
                  active
                    ? 'bg-white/[0.07] border-amber-400/70 shadow-sm'
                    : 'bg-white/[0.02] border-white/10 hover:bg-white/[0.05] hover:border-white/20'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-white">{preset.name}</span>
                  {active && <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />}
                </div>
                <p className="text-[11px] text-white/60 leading-snug">{preset.tagline}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Time Synchronization & 24-Hour Preview */}
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-300 shrink-0" />
            <div>
              <h4 className="text-xs font-semibold text-white">Time Synchronization</h4>
              <p className="text-[11px] text-white/50">
                Follow real local time, scrub any hour manually, or watch a fast 24-hour cycle
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1 p-1 rounded-xl bg-black/50 border border-white/10 shrink-0">
            {[
              { id: 'auto' as const, label: 'Auto Real Time' },
              { id: 'manual' as const, label: 'Manual Preview' },
              { id: 'accelerated' as const, label: 'Fast 24h' },
            ].map(mode => (
              <button
                key={mode.id}
                type="button"
                onClick={() => patchSettings({ timeMode: mode.id })}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium transition cursor-pointer whitespace-nowrap shrink-0 ${
                  settings.timeMode === mode.id
                    ? 'bg-amber-400 text-slate-950 font-semibold'
                    : 'text-white/65 hover:text-white'
                }`}
              >
                {mode.label}
              </button>
            ))}
          </div>
        </div>

        {/* Manual Time Scrubber */}
        <div className="space-y-2 pt-2 border-t border-white/5">
          <div className="flex items-center justify-between text-xs">
            <span className="text-white/70">Manual Time Preview</span>
            <span className="font-mono tabular-nums font-semibold text-amber-300">
              {formatSolarHour(manualHours)}
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={1439}
            step={5}
            value={settings.manualMinutes}
            onChange={e =>
              patchSettings({
                timeMode: 'manual',
                manualMinutes: Number(e.target.value),
              })
            }
            className="w-full accent-amber-400 cursor-pointer"
          />
          <div className="flex items-center justify-between text-[10px] font-mono tabular-nums text-white/40">
            <button type="button" onClick={() => patchSettings({ timeMode: 'manual', manualMinutes: 0 })} className="hover:text-white cursor-pointer">00:00 Midnight</button>
            <button type="button" onClick={() => patchSettings({ timeMode: 'manual', manualMinutes: 370 })} className="hover:text-white cursor-pointer">06:10 Sunrise</button>
            <button type="button" onClick={() => patchSettings({ timeMode: 'manual', manualMinutes: 720 })} className="hover:text-white cursor-pointer">12:00 Midday</button>
            <button type="button" onClick={() => patchSettings({ timeMode: 'manual', manualMinutes: 1085 })} className="hover:text-white cursor-pointer">18:05 Sunset</button>
            <button type="button" onClick={() => patchSettings({ timeMode: 'manual', manualMinutes: 1320 })} className="hover:text-white cursor-pointer">22:00 Night</button>
          </div>
        </div>
      </div>

      {/* Sunrise & Sunset Colour Themes */}
      <div className="space-y-2.5">
        <h4 className="text-xs font-semibold text-white">Sunrise & Sunset Colour Theme</h4>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {SOLAR_JOURNEY_COLOR_THEMES.map(theme => {
            const active = settings.colorTheme === theme.id;
            return (
              <button
                key={theme.id}
                type="button"
                onClick={() => patchSettings({ colorTheme: theme.id })}
                className={`p-3 rounded-xl border text-left transition cursor-pointer space-y-2 ${
                  active
                    ? 'bg-white/[0.07] border-amber-400/70'
                    : 'bg-white/[0.02] border-white/10 hover:bg-white/[0.05]'
                }`}
              >
                <div
                  className="h-3 w-full rounded-md"
                  style={{
                    background: `linear-gradient(90deg, ${theme.swatches[0]} 0%, ${theme.swatches[1]} 55%, ${theme.swatches[2]} 100%)`,
                  }}
                />
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-semibold text-white">{theme.label}</span>
                  {active && <Check className="w-3 h-3 text-amber-300 shrink-0" />}
                </div>
                <p className="text-[10px] text-white/50 leading-snug">{theme.subtitle}</p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Fine-Grained Atmospheric Sliders & Celestial Toggles */}
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-5">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-amber-300 shrink-0" />
          <h4 className="text-xs font-semibold text-white">Sun, Sky & Celestial Controls</h4>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-6 gap-y-4">
          {/* Animation Speed */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-white/75 flex items-center gap-1.5">
                <FastForward className="w-3.5 h-3.5 text-white/45" />
                Animation Speed
              </span>
              <span className="font-mono tabular-nums text-amber-300 font-semibold">
                {settings.animationSpeed.toFixed(1)}x
              </span>
            </div>
            <input
              type="range"
              min={0.1}
              max={2.5}
              step={0.1}
              value={settings.animationSpeed}
              onChange={e => patchSettings({ animationSpeed: Number(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          {/* Brightness Control */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-white/75 flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-white/45" />
                Brightness Control
              </span>
              <span className="font-mono tabular-nums text-amber-300 font-semibold">
                {settings.brightness}%
              </span>
            </div>
            <input
              type="range"
              min={35}
              max={130}
              step={1}
              value={settings.brightness}
              onChange={e => patchSettings({ brightness: Number(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          {/* Sun Size */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-white/75">Sun Size</span>
              <span className="font-mono tabular-nums text-amber-300 font-semibold">
                {settings.sunSize}%
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={160}
              step={2}
              value={settings.sunSize}
              onChange={e => patchSettings({ sunSize: Number(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          {/* Sun Glow */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-white/75">Sun Glow & Corona</span>
              <span className="font-mono tabular-nums text-amber-300 font-semibold">
                {settings.sunGlow}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={150}
              step={5}
              value={settings.sunGlow}
              onChange={e => patchSettings({ sunGlow: Number(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          {/* Sky Colour Intensity */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-white/75">Sky Colour Intensity</span>
              <span className="font-mono tabular-nums text-amber-300 font-semibold">
                {settings.skyColorIntensity}%
              </span>
            </div>
            <input
              type="range"
              min={40}
              max={150}
              step={2}
              value={settings.skyColorIntensity}
              onChange={e => patchSettings({ skyColorIntensity: Number(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          {/* Star Density */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className={settings.showStars ? 'text-white/75' : 'text-white/35'}>
                Star Density
              </span>
              <span className="font-mono tabular-nums text-amber-300 font-semibold">
                {settings.starDensity}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              disabled={!settings.showStars}
              value={settings.starDensity}
              onChange={e => patchSettings({ starDensity: Number(e.target.value) })}
              className="w-full accent-amber-400 cursor-pointer disabled:opacity-35"
            />
          </div>
        </div>

        {/* Celestial Toggles: Clouds, Moon, Stars */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-3 border-t border-white/10">
          {[
            {
              key: 'cloudMovement' as const,
              label: 'Cloud Movement',
              icon: Cloud,
              value: settings.cloudMovement,
            },
            {
              key: 'showMoon' as const,
              label: 'Moon',
              icon: Moon,
              value: settings.showMoon,
            },
            {
              key: 'showStars' as const,
              label: 'Stars',
              icon: Sparkles,
              value: settings.showStars,
            },
          ].map(toggle => {
            const Icon = toggle.icon;
            return (
              <button
                key={toggle.key}
                type="button"
                onClick={() => patchSettings({ [toggle.key]: !toggle.value })}
                className={`px-3.5 py-2.5 rounded-xl border text-xs font-medium transition cursor-pointer flex items-center justify-between ${
                  toggle.value
                    ? 'bg-amber-400/12 border-amber-400/45 text-white'
                    : 'bg-white/[0.02] border-white/10 text-white/55 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2">
                  <Icon className="w-3.5 h-3.5" />
                  <span>{toggle.label}</span>
                </span>
                <span className="font-mono text-[11px] font-semibold">
                  {toggle.value ? 'ON' : 'OFF'}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

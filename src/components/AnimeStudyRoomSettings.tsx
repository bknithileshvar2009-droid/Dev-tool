/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState } from 'react';
import {
  Building2,
  Check,
  Clock,
  Cloud,
  Coffee,
  FastForward,
  Image as ImageIcon,
  LampDesk,
  MapPin,
  Moon,
  PenTool,
  RotateCcw,
  Sliders,
  Sparkles,
  Sun,
  Upload,
  User,
} from 'lucide-react';
import {
  ANIME_ROOM_PRESETS,
  ANIME_ROOM_SUNSET_REF_IMAGE,
  ANIME_STUDENT_AVATAR_IMAGE,
  AnimeRoomPresetDefinition,
  AnimeStudyRoomSettings,
} from '../utils/animeStudyRoomTypes';
import { formatSolarHour } from '../utils/animeStudyRoomEngine';
import { AnimeStudyRoomPreviewCanvas } from './AnimeStudyRoomWallpaper';
import { useSolarJourneyCoordinates } from './SolarJourneyWallpaper';

interface AnimeStudyRoomSettingsProps {
  settings: AnimeStudyRoomSettings;
  isApplied: boolean;
  onChange: (next: AnimeStudyRoomSettings) => void;
  onApplyWallpaper: (settingsToApply?: AnimeStudyRoomSettings) => void;
}

/**
 * Safely downscales uploaded reference images into a compact JPEG data URL
 * so localStorage & Firebase config stay light and fast.
 */
function compressReferenceImage(file: File, maxDim = 512): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL('image/jpeg', 0.84));
      };
      img.onerror = () => reject(new Error('Invalid image file'));
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export default function AnimeStudyRoomSettingsPanel({
  settings,
  isApplied,
  onChange,
  onApplyWallpaper,
}: AnimeStudyRoomSettingsProps) {
  const { coords, refreshLocation, locating } = useSolarJourneyCoordinates();
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const roomRefInputRef = useRef<HTMLInputElement | null>(null);
  const [uploadNotice, setUploadNotice] = useState<string>('');

  const patchSettings = (
    patch: Partial<AnimeStudyRoomSettings>,
    keepPreset = false
  ) => {
    const next: AnimeStudyRoomSettings = {
      ...settings,
      ...patch,
      activePreset: keepPreset
        ? patch.activePreset ?? settings.activePreset
        : 'custom',
    };
    onChange(next);
  };

  const handleSelectPreset = (preset: AnimeRoomPresetDefinition) => {
    const next: AnimeStudyRoomSettings = {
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
      activePreset: 'live-24h',
    }, true);
  };

  const handleUploadPhoto = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'customUserPhotoUrl' | 'customRoomRefUrl'
  ) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const dataUrl = await compressReferenceImage(file, field === 'customUserPhotoUrl' ? 420 : 640);
      patchSettings({ [field]: dataUrl }, true);
      setUploadNotice(
        field === 'customUserPhotoUrl'
          ? 'Personal identity reference saved.'
          : 'Study room style reference saved.'
      );
      window.setTimeout(() => setUploadNotice(''), 3200);
    } catch {
      setUploadNotice('Could not read that image. Please choose a JPG or PNG file.');
      window.setTimeout(() => setUploadNotice(''), 3200);
    }
  };

  const manualHours = settings.manualMinutes / 60;
  const displayedCharacterImg =
    settings.customUserPhotoUrl || ANIME_STUDENT_AVATAR_IMAGE;
  const displayedRoomRefImg =
    settings.customRoomRefUrl || ANIME_ROOM_SUNSET_REF_IMAGE;

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header & Apply CTA */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-white/10">
        <div>
          <h3 className="text-base font-bold text-white tracking-tight">
            My 24-Hour Anime Study Room — Living Wallpaper
          </h3>
          <p className="text-xs text-white/60 mt-1 max-w-xl leading-relaxed">
            Makoto Shinkai-inspired personalized study room with a live astronomical panoramic window synced to your local time, date, and solar position.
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

      {/* Live 16:9 Panoramic Room Preview */}
      <div className="rounded-2xl overflow-hidden border border-white/12 bg-slate-950">
        <div className="aspect-[16/9] w-full relative">
          <AnimeStudyRoomPreviewCanvas settings={settings} showTelemetry />
        </div>
        <div className="px-4 py-2.5 bg-white/[0.02] border-t border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px] text-white/65">
          <div className="flex items-center gap-2">
            <MapPin className="w-3.5 h-3.5 text-amber-300 shrink-0" />
            <span className="font-mono tabular-nums">
              {coords.latitude.toFixed(2)}°{coords.latitude >= 0 ? 'N' : 'S'},{' '}
              {Math.abs(coords.longitude).toFixed(2)}°
              {coords.longitude >= 0 ? 'E' : 'W'}
            </span>
            <span className="text-white/30" aria-hidden="true">
              ·
            </span>
            <span>
              {coords.source === 'geolocation' ? 'GPS synced' : 'Timezone estimate'}
            </span>
          </div>
          <button
            type="button"
            onClick={refreshLocation}
            disabled={locating}
            className="text-amber-300 hover:text-amber-200 font-medium transition cursor-pointer disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {locating ? 'Detecting location...' : 'Update location'}
          </button>
        </div>
      </div>

      {/* Personal Character Identity & Study Room Reference */}
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="text-xs font-semibold text-white">
              Character Identity & Room Reference
            </h4>
            <p className="text-[11px] text-white/55 mt-0.5">
              Authentic dark-brown complexion preserved across every lighting phase. Upload your own photo or room reference anytime.
            </p>
          </div>
          {uploadNotice && (
            <span className="text-[11px] font-medium text-emerald-300">
              {uploadNotice}
            </span>
          )}
        </div>

        <input
          ref={photoInputRef}
          type="file"
          accept="image/*"
          onChange={e => handleUploadPhoto(e, 'customUserPhotoUrl')}
          className="hidden"
        />
        <input
          ref={roomRefInputRef}
          type="file"
          accept="image/*"
          onChange={e => handleUploadPhoto(e, 'customRoomRefUrl')}
          className="hidden"
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Character Identity Card */}
          <div className="p-3 rounded-xl bg-black/35 border border-white/10 flex items-center gap-3.5">
            <div className="w-16 h-16 rounded-xl overflow-hidden bg-slate-900 border border-white/15 shrink-0">
              <img
                src={displayedCharacterImg}
                alt="Personalized anime student portrait"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <User className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="truncate">
                    {settings.customUserPhotoUrl
                      ? 'Uploaded Personal Photo'
                      : 'Personalized Anime Portrait'}
                  </span>
                </div>
                <p className="text-[11px] text-white/50 truncate">
                  Dark-brown complexion · Sunglasses · Study attire
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => photoInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 border border-white/12 text-[11px] font-medium text-white transition cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3 h-3" />
                  <span>Upload My Photo</span>
                </button>
                {settings.customUserPhotoUrl && (
                  <button
                    type="button"
                    onClick={() => patchSettings({ customUserPhotoUrl: '' }, true)}
                    className="px-2 py-1 rounded-lg text-[11px] text-white/55 hover:text-white transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Room Style Reference Card */}
          <div className="p-3 rounded-xl bg-black/35 border border-white/10 flex items-center gap-3.5">
            <div className="w-24 h-16 rounded-xl overflow-hidden bg-slate-900 border border-white/15 shrink-0">
              <img
                src={displayedRoomRefImg}
                alt="Anime study room golden sunset style reference"
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </div>
            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <div className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <ImageIcon className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  <span className="truncate">
                    {settings.customRoomRefUrl
                      ? 'Uploaded Room Reference'
                      : 'Golden-Hour Style Reference'}
                  </span>
                </div>
                <p className="text-[11px] text-white/50 truncate">
                  Panoramic window · Oak desk · CS & AI library
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => roomRefInputRef.current?.click()}
                  className="px-2.5 py-1 rounded-lg bg-white/8 hover:bg-white/15 border border-white/12 text-[11px] font-medium text-white transition cursor-pointer flex items-center gap-1 whitespace-nowrap shrink-0"
                >
                  <Upload className="w-3 h-3" />
                  <span>Upload Room Ref</span>
                </button>
                {settings.customRoomRefUrl && (
                  <button
                    type="button"
                    onClick={() => patchSettings({ customRoomRefUrl: '' }, true)}
                    className="px-2 py-1 rounded-lg text-[11px] text-white/55 hover:text-white transition cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Reset
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Atmosphere Presets */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <h4 className="text-xs font-semibold text-white">Atmosphere Presets</h4>
          <span className="text-[11px] text-white/45">
            Instant study mood profiles or real-time 24-hour sync
          </span>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {ANIME_ROOM_PRESETS.map(preset => {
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
                  <span className="text-xs font-bold text-white">
                    {preset.name}
                  </span>
                  {active && (
                    <Check className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                  )}
                </div>
                <p className="text-[11px] text-white/60 leading-snug">
                  {preset.tagline}
                </p>
              </button>
            );
          })}
        </div>
      </div>

      {/* Time Synchronization & 24-Hour Scrubber */}
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Clock className="w-4 h-4 text-amber-300 shrink-0" />
            <div>
              <h4 className="text-xs font-semibold text-white">
                Time Synchronization
              </h4>
              <p className="text-[11px] text-white/50">
                Follow real local time automatically, inspect any hour, or run a fast 24h demonstration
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
            <span className="text-white/70">Manual 24-Hour Window Preview</span>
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
          <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono tabular-nums text-white/45">
            {[
              { label: '06:00 Sunrise', mins: 360 },
              { label: '08:30 Morning', mins: 510 },
              { label: '12:30 Midday', mins: 750 },
              { label: '15:30 Afternoon', mins: 930 },
              { label: '18:05 Sunset', mins: 1085 },
              { label: '19:30 Twilight', mins: 1170 },
              { label: '22:30 Night', mins: 1350 },
            ].map(step => (
              <button
                key={step.mins}
                type="button"
                onClick={() =>
                  patchSettings({ timeMode: 'manual', manualMinutes: step.mins })
                }
                className="hover:text-amber-200 transition cursor-pointer whitespace-nowrap"
              >
                {step.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Lighting, Sky & Living Details */}
      <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 space-y-5">
        <div className="flex items-center gap-2">
          <Sliders className="w-4 h-4 text-amber-300 shrink-0" />
          <h4 className="text-xs font-semibold text-white">
            Sky, Room Lighting & Living Details
          </h4>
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

          {/* Sky Colour Intensity */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-white/75 flex items-center gap-1.5">
                <Sun className="w-3.5 h-3.5 text-white/45" />
                Sky Colour Intensity
              </span>
              <span className="font-mono tabular-nums text-amber-300 font-semibold">
                {settings.skyIntensity}%
              </span>
            </div>
            <input
              type="range"
              min={50}
              max={150}
              step={2}
              value={settings.skyIntensity}
              onChange={e =>
                patchSettings({ skyIntensity: Number(e.target.value) })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          {/* Room Sunlight & Moonlight */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-white/75">Room Sunlight / Moonlight</span>
              <span className="font-mono tabular-nums text-amber-300 font-semibold">
                {settings.roomLightingStrength}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={2}
              value={settings.roomLightingStrength}
              onChange={e =>
                patchSettings({ roomLightingStrength: Number(e.target.value) })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          {/* Ambient Shelf & Desk LEDs */}
          <div className="space-y-1.5">
            <div className="flex justify-between text-xs">
              <span className="text-white/75 flex items-center gap-1.5">
                <LampDesk className="w-3.5 h-3.5 text-white/45" />
                Ambient Shelf LEDs
              </span>
              <span className="font-mono tabular-nums text-amber-300 font-semibold">
                {settings.ledGlowStrength}%
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={2}
              value={settings.ledGlowStrength}
              onChange={e =>
                patchSettings({ ledGlowStrength: Number(e.target.value) })
              }
              className="w-full accent-amber-400 cursor-pointer"
            />
          </div>

          {/* Overall Brightness */}
          <div className="space-y-1.5 sm:col-span-2">
            <div className="flex justify-between text-xs">
              <span className="text-white/75">Overall Brightness</span>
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

        {/* Living Environmental Toggles */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 pt-3 border-t border-white/10">
          {[
            {
              key: 'cloudMovement' as const,
              label: 'Cloud Movement',
              icon: Cloud,
              value: settings.cloudMovement,
            },
            {
              key: 'showStarsAndMoon' as const,
              label: 'Moon & Stars',
              icon: Moon,
              value: settings.showStarsAndMoon,
            },
            {
              key: 'cityLights' as const,
              label: 'Distant City Lights',
              icon: Building2,
              value: settings.cityLights,
            },
            {
              key: 'windowReflections' as const,
              label: 'Window Reflections',
              icon: Sparkles,
              value: settings.windowReflections,
            },
            {
              key: 'coffeeSteam' as const,
              label: 'Coffee Mug Steam',
              icon: Coffee,
              value: settings.coffeeSteam,
            },
            {
              key: 'subtleWritingMotion' as const,
              label: 'Subtle Writing Motion',
              icon: PenTool,
              value: settings.subtleWritingMotion,
            },
            {
              key: 'autonomousAvatar' as const,
              label: 'Day/Night Mood (Smile/Tired)',
              icon: User,
              value: settings.autonomousAvatar,
            },
            {
              key: 'showActivityLabel' as const,
              label: 'Show Mood Status',
              icon: Clock,
              value: settings.showActivityLabel,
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
                <span className="flex items-center gap-2 min-w-0">
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{toggle.label}</span>
                </span>
                <span className="font-mono text-[11px] font-semibold shrink-0 ml-2">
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

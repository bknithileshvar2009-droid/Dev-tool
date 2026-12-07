/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
  LayoutGrid,
  Eye,
  Maximize,
  Menu as MenuIcon,
  X,
  Upload,
  RotateCcw,
  Sliders,
  Check,
  Plus,
  Trash2,
  Calendar as CalendarIcon,
  Clock as ClockIcon,
  Bell,
  Sparkles,
  School,
  Coffee,
  CheckCircle2,
  ChevronRight,
  ChevronLeft,
  Target,
  Award,
  Zap,
  UserCheck,
  Lock,
  Unlock,
  Settings2,
  Flame,
  Search,
  Quote,
  RefreshCw,
  Download,
  FileJson,
  Palette,
  Cloud,
  CloudCheck,
  User as UserIcon,
  LogOut,
  LogIn,
  Shield,
  AlertTriangle,
  Timer,
  Play,
  Pause,
  Square,
  Volume2,
  VolumeX,
  Minimize,
  Crosshair,
  Grid,
  Move,
  MousePointerClick,
  Layers,
  ArrowRight,
  CornerDownRight,
  Pin,
  Copy,
  Minimize2,
  ChevronUp,
  ChevronDown,
  FileText,
  Heart,
  Bookmark,
  Smartphone,
  Laptop,
  Image as ImageIcon,
  Shuffle,
  Mail,
  Key,
  CheckCheck,
  BookOpen,
  Printer,
  Camera,
} from 'lucide-react';
import { wallpaperProvider } from './utils/wallpaperProvider';
import {
  DAILY_MOTIVATION_QUOTES,
  DAILY_MOTIVATION_MAP,
  MOTIVATION_QUOTES,
  DailyMotivationQuote,
  getTodayLocalDateString,
  getQuoteForDate,
  getAdjacentQuoteDate,
} from './utils/quotes';
import {
  auth,
  saveUserDashboard,
  saveUserDashboardDetailed,
  loadUserDashboard,
  loadUserDashboardWithStatus,
  subscribeToUserDashboard,
  signInWithGoogle,
  signInAsGuest,
  signInWithEmail,
  signUpWithEmail,
  logOutUser,
  onAuthStateChanged,
  User,
  SyncStatus,
  UserDashboardPayload,
  DailyRegistryEntryItem,
  DailyRegistryDayRecord,
  saveDailyRegistryDay,
  saveDailyRegistryEntryItem,
  loadDailyRegistryDay,
  loadUserDailyRegistryAll,
  subscribeToUserDailyRegistry,
  updateDailySummaryNotes,
  deleteDailyRegistryEntry,
  verifyWritePermission,
  getLocalDateString,
  getDayOfWeekName,
  saveFocusSessionRecord,
  saveStudySessionRecord,
  saveStudySessionRecordDetailed,
  loadUserFocusSessions,
  loadUserStudySessions,
  loadUserStudySessionsWithStatus,
  subscribeToUserFocusSessions,
  FocusSessionRecord,
  resetUserDashboardData,
  SINGLE_USER_MASTER_UID,
  ensureSingleUserAuth,
  getGoogleAccessToken,
  findGoogleDriveBackupFile,
  updateGoogleDriveFile,
  uploadGoogleDriveFile,
  fetchGoogleDriveFileContent,
} from './utils/firebase';
import VisualCustomizationStudio from './components/VisualCustomizationStudio';
import AnimatedCharacterBackdrop from './components/AnimatedCharacterBackdrop';
import SolarJourneyWallpaper from './components/SolarJourneyWallpaper';
import {
  DEFAULT_SOLAR_JOURNEY_SETTINGS,
  SolarJourneySettings,
  isSolarJourneyWallpaperActive,
  loadLocalSolarJourneySettings,
  sanitizeSolarJourneySettings,
  saveLocalSolarJourneySettings,
} from './utils/solarJourneyTypes';
import AnimeStudyRoomWallpaper from './components/AnimeStudyRoomWallpaper';
import {
  ANIME_STUDY_ROOM_WALLPAPER_ID,
  ANIME_STUDY_ROOM_WALLPAPER_URL,
  AnimeStudyRoomSettings,
  DEFAULT_ANIME_STUDY_ROOM_SETTINGS,
  isAnimeStudyRoomActive,
  loadLocalAnimeStudyRoomSettings,
  sanitizeAnimeStudyRoomSettings,
  saveLocalAnimeStudyRoomSettings,
} from './utils/animeStudyRoomTypes';
import DailyRegistryHistoryModal from './components/DailyRegistryHistoryModal';
import DayInReviewHubModal from './components/dayInReview/DayInReviewHubModal';
import { formatDurationMinutes, formatFullDateAndWeekday } from './utils/dayInReviewTypes';
import FocusHistoryModal from './components/FocusHistoryModal';
import FocusSetupModal from './components/FocusSetupModal';
import FocusStreakBadgeModal from './components/FocusStreakBadgeModal';
import SmartBreakSuggestions from './components/SmartBreakSuggestions';
import BreakStatisticsWidget from './components/BreakStatisticsWidget';
import StudyHistoryModal from './components/StudyHistoryModal';
import { StudyTrackerWidget } from './components/StudyTrackerWidget';
import GoogleDriveModal from './components/GoogleDriveModal';
import RealisticBoyMotionMirror from './components/RealisticBoyMotionMirror';
import StudyGoalExplosionCanvas from './components/StudyGoalExplosionCanvas';
import {
  STUDIO_LAYOUT_ARRANGEMENTS,
  computePresetWidgetCoordinates,
  computeLaptopFitCoordinates,
  DashboardWidgetKey,
} from './utils/layoutPresetsData';
import {
  ALL_LAYOUT_WIDGET_KEYS,
  LayoutViewport,
  WIDGET_MIN_SIZES,
  WidgetBox,
  getSafeViewport,
  inferReferenceViewport,
  isValidWidgetNumber,
  loadPersistentWidgetLayout,
  projectWidgetBox,
  syncPersistentWidgetLayoutFromConfig,
  unprojectWidgetBox,
} from './utils/widgetLayoutSystem';
import {
  STUDIO_THEMES,
  STUDIO_FONTS,
  STUDIO_PALETTES,
  INITIAL_PRESETS,
  SavedPreset,
  ElementTypographyConfig,
  DashboardTypographyConfig,
  DEFAULT_ELEMENT_TYPOGRAPHY,
  N0T0_TYPOGRAPHY_STYLES,
  N0T0StyleOption,
  CustomTextItem,
  CanvasThemeType,
  WidgetSpecificStyle,
  DashboardWidgetStyles,
  AnimationControlsConfig,
  DailyRegisterEntry,
  DEFAULT_DAILY_REGISTER_ENTRIES,
} from './utils/visualStudioData';

// Web Audio API Synthesizer for study alerts & task completions
function playWebAudioChime(type: 'task' | 'pomoEnd' | 'pomoStart') {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    if (ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }

    if (type === 'task') {
      // Pleasant light chime (E6 -> G#6)
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(659.25, now);
      osc.frequency.exponentialRampToValueAtTime(830.61, now + 0.12);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.36);
    } else if (type === 'pomoEnd') {
      // Harmonic 4-bell alert chime (C5 -> E5 -> G5 -> C6)
      const freqs = [523.25, 659.25, 783.99, 1046.5];
      freqs.forEach((freq, idx) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        const startTime = ctx.currentTime + idx * 0.16;
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, startTime);
        gain.gain.setValueAtTime(0.18, startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, startTime + 0.9);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(startTime);
        osc.stop(startTime + 0.95);
      });
    } else if (type === 'pomoStart') {
      // Subtle start focus beep
      const now = ctx.currentTime;
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(440, now);
      osc.frequency.exponentialRampToValueAtTime(659.25, now + 0.18);
      gain.gain.setValueAtTime(0.07, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.32);
    }
  } catch {
    // Audio Context restriction handled gracefully
  }
}

interface CuratedWallpaper {
  id: string;
  title: string;
  thumb: string;
  url: string;
}

const CURATED_WALLPAPERS: CuratedWallpaper[] = [
  {
    id: 'jp-tokyo-cyberpunk',
    title: 'Cyber Tokyo Night',
    thumb: '/wallpapers/jp_tokyo_cyberpunk.jpg',
    url: '/wallpapers/jp_tokyo_cyberpunk.jpg',
  },
  {
    id: 'art-anime-cherry-blossom',
    title: 'Mount Fuji & Cherry Blossoms (Vector)',
    thumb: '/wallpapers/art_anime_cherry_blossom.svg',
    url: '/wallpapers/art_anime_cherry_blossom.svg',
  },
  {
    id: 'kr-seoul-night',
    title: 'Seoul Han River Skyline',
    thumb: '/wallpapers/kr_seoul_night.jpg',
    url: '/wallpapers/kr_seoul_night.jpg',
  },
  {
    id: 'kr-cozy-desk',
    title: 'Korean Warm Study Desk',
    thumb: '/wallpapers/kr_cozy_desk.jpg',
    url: '/wallpapers/kr_cozy_desk.jpg',
  },
  {
    id: 'cn-misty-mountains',
    title: 'Guilin Karst Mountains & Mist',
    thumb: '/wallpapers/cn_misty_mountains.jpg',
    url: '/wallpapers/cn_misty_mountains.jpg',
  },
  {
    id: 'cn-traditional-lanterns',
    title: 'Traditional Chinese Lanterns',
    thumb: '/wallpapers/cn_traditional_lanterns.jpg',
    url: '/wallpapers/cn_traditional_lanterns.jpg',
  },
  {
    id: 'art-lofi-cyberpunk-neon',
    title: 'Lofi Cyberpunk Neon Grid (Vector)',
    thumb: '/wallpapers/art_lofi_cyberpunk_neon.svg',
    url: '/wallpapers/art_lofi_cyberpunk_neon.svg',
  },
  {
    id: 'focus-alpine-pines',
    title: 'Misty Alpine Pines & Fog',
    thumb: '/wallpapers/focus_alpine_pines.jpg',
    url: '/wallpapers/focus_alpine_pines.jpg',
  },
  {
    id: 'focus-milky-way',
    title: 'Milky Way Observatory',
    thumb: '/wallpapers/focus_milky_way.jpg',
    url: '/wallpapers/focus_milky_way.jpg',
  },
  {
    id: 'focus-golden-sunset',
    title: 'Sunset Gradient Calm Horizon',
    thumb: '/wallpapers/focus_golden_sunset.jpg',
    url: '/wallpapers/focus_golden_sunset.jpg',
  },
];

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// ================= PUBLIC EXAM TIMETABLE =================
export interface ExamScheduleItem {
  id: string;
  dateStr: string;
  dayOfWeek: string;
  subject: string;
  icon: string;
  isCentumTarget: boolean;
  targetYearMonthDay: string; // YYYY-MM-DD
}



export const PUBLIC_EXAM_TIMETABLE: ExamScheduleItem[] = [
  { id: 'exam-1', dateStr: '03 Mar', dayOfWeek: 'Wed', subject: 'Tamil', icon: '📝', isCentumTarget: false, targetYearMonthDay: '2027-03-03' },
  { id: 'exam-2', dateStr: '08 Mar', dayOfWeek: 'Mon', subject: 'English', icon: '📝', isCentumTarget: false, targetYearMonthDay: '2027-03-08' },
  { id: 'exam-3', dateStr: '12 Mar', dayOfWeek: 'Fri', subject: 'Chemistry', icon: '🧪', isCentumTarget: true, targetYearMonthDay: '2027-03-12' },
  { id: 'exam-4', dateStr: '19 Mar', dayOfWeek: 'Fri', subject: 'Biology', icon: '🧬', isCentumTarget: false, targetYearMonthDay: '2027-03-19' },
  { id: 'exam-5', dateStr: '23 Mar', dayOfWeek: 'Tue', subject: 'Physics', icon: '⚡', isCentumTarget: true, targetYearMonthDay: '2027-03-23' },
  { id: 'exam-6', dateStr: '29 Mar', dayOfWeek: 'Mon', subject: 'Mathematics', icon: '📐', isCentumTarget: true, targetYearMonthDay: '2027-03-29' },
];

// ================= STUDY ROUTINES =================
export interface RoutineSlot {
  startMin: number;
  endMin: number;
  timeLabel: string;
  activity: string;
  category: 'tuition' | 'study' | 'school' | 'personal' | 'sleep' | 'test';
}

function parseTimeToMinutes(h: number, m: number): number {
  return h * 60 + m;
}

export const SCHOOL_DAYS_ROUTINE: RoutineSlot[] = [
  { startMin: parseTimeToMinutes(4, 30), endMin: parseTimeToMinutes(5, 0), timeLabel: '04:30 AM - 05:00 AM', activity: 'Wake Up & Fresh Up', category: 'personal' },
  { startMin: parseTimeToMinutes(5, 0), endMin: parseTimeToMinutes(6, 0), timeLabel: '05:00 AM - 06:00 AM', activity: 'Morning Tuition', category: 'tuition' },
  { startMin: parseTimeToMinutes(6, 0), endMin: parseTimeToMinutes(7, 0), timeLabel: '06:00 AM - 07:00 AM', activity: 'Mathematics (Formula Mastery & Drills)', category: 'study' },
  { startMin: parseTimeToMinutes(7, 0), endMin: parseTimeToMinutes(8, 0), timeLabel: '07:00 AM - 08:00 AM', activity: 'Breakfast & Commute to School', category: 'personal' },
  { startMin: parseTimeToMinutes(8, 0), endMin: parseTimeToMinutes(17, 0), timeLabel: '08:00 AM - 05:00 PM', activity: 'School Hours (Strategic Revision & Free Periods)', category: 'school' },
  { startMin: parseTimeToMinutes(17, 0), endMin: parseTimeToMinutes(18, 30), timeLabel: '05:00 PM - 06:30 PM', activity: 'Commute Back, Snack & Mental Reset', category: 'personal' },
  { startMin: parseTimeToMinutes(18, 30), endMin: parseTimeToMinutes(20, 0), timeLabel: '06:30 PM - 08:00 PM', activity: 'Evening Tuition', category: 'tuition' },
  { startMin: parseTimeToMinutes(20, 0), endMin: parseTimeToMinutes(20, 45), timeLabel: '08:00 PM - 08:45 PM', activity: 'Dinner & Rest', category: 'personal' },
  { startMin: parseTimeToMinutes(20, 45), endMin: parseTimeToMinutes(22, 0), timeLabel: '08:45 PM - 10:00 PM', activity: 'Physics (Board 5-Markers & Core Derivations)', category: 'study' },
  { startMin: parseTimeToMinutes(22, 0), endMin: parseTimeToMinutes(23, 15), timeLabel: '10:00 PM - 11:15 PM', activity: 'Chemistry (Organic Reactions & Theory Lines)', category: 'study' },
  { startMin: parseTimeToMinutes(23, 15), endMin: parseTimeToMinutes(23, 45), timeLabel: '11:15 PM - 11:45 PM', activity: 'CUET / BITSAT Speed MCQs (Timed Drill)', category: 'test' },
  { startMin: parseTimeToMinutes(23, 45), endMin: parseTimeToMinutes(28, 30), timeLabel: '11:45 PM - 04:30 AM', activity: 'Deep Sleep & Recovery', category: 'sleep' },
];

export const LEAVE_DAYS_ROUTINE: RoutineSlot[] = [
  { startMin: parseTimeToMinutes(5, 0), endMin: parseTimeToMinutes(6, 0), timeLabel: '05:00 AM - 06:00 AM', activity: 'Morning Tuition / Early Review', category: 'tuition' },
  { startMin: parseTimeToMinutes(6, 0), endMin: parseTimeToMinutes(8, 30), timeLabel: '06:00 AM - 08:30 AM', activity: 'Mathematics (5-Markers & Problem Sets)', category: 'study' },
  { startMin: parseTimeToMinutes(8, 30), endMin: parseTimeToMinutes(9, 15), timeLabel: '08:30 AM - 09:15 AM', activity: 'Breakfast & Walk', category: 'personal' },
  { startMin: parseTimeToMinutes(9, 15), endMin: parseTimeToMinutes(11, 45), timeLabel: '09:15 AM - 11:45 AM', activity: 'Physics (Derivations & Problem Workouts)', category: 'study' },
  { startMin: parseTimeToMinutes(11, 45), endMin: parseTimeToMinutes(13, 0), timeLabel: '11:45 AM - 01:00 PM', activity: 'Biology (Theory Core & Diagrams)', category: 'study' },
  { startMin: parseTimeToMinutes(13, 0), endMin: parseTimeToMinutes(14, 15), timeLabel: '01:00 PM - 02:15 PM', activity: 'Lunch & Mandatory Power Nap', category: 'personal' },
  { startMin: parseTimeToMinutes(14, 15), endMin: parseTimeToMinutes(16, 15), timeLabel: '02:15 PM - 04:15 PM', activity: 'Robotics & AI Project (Deep Focus Sprint)', category: 'study' },
  { startMin: parseTimeToMinutes(16, 15), endMin: parseTimeToMinutes(18, 30), timeLabel: '04:15 PM - 06:30 PM', activity: 'Chemistry (Named Reactions & Physical)', category: 'study' },
  { startMin: parseTimeToMinutes(18, 30), endMin: parseTimeToMinutes(20, 0), timeLabel: '06:30 PM - 08:00 PM', activity: 'Evening Tuition / Homework Wrap', category: 'tuition' },
  { startMin: parseTimeToMinutes(20, 0), endMin: parseTimeToMinutes(20, 45), timeLabel: '08:00 PM - 08:45 PM', activity: 'Dinner & Family Reset', category: 'personal' },
  { startMin: parseTimeToMinutes(20, 45), endMin: parseTimeToMinutes(22, 15), timeLabel: '08:45 PM - 10:15 PM', activity: 'CUET / BITSAT Full Mock Test Drill', category: 'test' },
  { startMin: parseTimeToMinutes(22, 15), endMin: parseTimeToMinutes(23, 15), timeLabel: '10:15 PM - 11:15 PM', activity: 'State Board Speed Answer Rehearsal (2m, 3m, 5m)', category: 'study' },
  { startMin: parseTimeToMinutes(23, 15), endMin: parseTimeToMinutes(29, 0), timeLabel: '11:15 PM - 05:00 AM', activity: 'Solid Overnight Sleep', category: 'sleep' },
];

export interface TaskItem {
  id: string;
  text: string;
  completed: boolean;
  createdAt: number;
}

const DEFAULT_TASKS: TaskItem[] = [
  { id: '1', text: 'Review Chapter 4 calculus & formula sheet', completed: false, createdAt: Date.now() - 3600000 },
  { id: '2', text: 'Solve 2026 public exam model paper', completed: false, createdAt: Date.now() - 1800000 },
  { id: '3', text: 'Revise chemistry periodic table trends', completed: true, createdAt: Date.now() - 900000 },
];

// ================= OPTIONAL FEATURES INTERFACE =================
export interface OptionalFeaturesConfig {
  focusMode: boolean;
  calendarWidget: boolean;
  wallpaperCustomization: boolean;
  widgetCustomization: boolean;
  dailyMotivation: boolean;
}

export const DEFAULT_OPTIONAL_FEATURES: OptionalFeaturesConfig = {
  focusMode: true,
  calendarWidget: true,
  wallpaperCustomization: true,
  widgetCustomization: true,
  dailyMotivation: true,
};

// ================= PERSONALIZATION CENTER INTERFACE =================
export interface PersonalizationConfig {
  themeMode: 'midnight' | 'cyber' | 'espresso';
  accentColor: 'cyan' | 'amber' | 'emerald' | 'purple' | 'rose' | 'sky';
  fontFamily: 'inter' | 'jakarta' | 'mono' | 'anton';
  widgetRadius: 'normal' | 'smooth' | 'pill';
  layoutPreset: 'compact' | 'balanced' | 'spacious';
  reducedMotion: boolean;
  solarThemeOverride: 'auto' | 'light' | 'dark';
}

export const DEFAULT_PERSONALIZATION: PersonalizationConfig = {
  themeMode: 'midnight',
  accentColor: 'cyan',
  fontFamily: 'inter',
  widgetRadius: 'smooth',
  layoutPreset: 'balanced',
  reducedMotion: false,
  solarThemeOverride: 'auto',
};

interface DashboardConfig {
  activeWallpaper: string;
  wallpaperUrl: string;
  videoUrl?: string;
  solarJourney?: SolarJourneySettings;
  animeStudyRoom?: AnimeStudyRoomSettings;
  canvasTheme: CanvasThemeType;
  bgDimmer: number;
  bgBlur: number;
  animationIntensity: number;
  isWallpaperStatic: boolean;
  routineMode: 'school' | 'leave';
  optionalFeatures: OptionalFeaturesConfig;
  personalization: PersonalizationConfig;
  layoutMode?: 'grid' | 'freeform';
  layoutViewport?: LayoutViewport;
  hasCustomLayout?: boolean;
  selectedGridPresetId?: string;
  gridGaps?: number;
  gridMargins?: number;
  gridAlignment?: 'center' | 'top' | 'stretch';
  snapToGrid?: boolean;
  snapGridSize?: number;
  freeformLayout?: Record<string, { x: number; y: number; width: number; height: number; zIndex?: number }>;
  gridLayout?: Record<string, { x: number; y: number; width: number; height: number }>;
  animationControls?: AnimationControlsConfig;
  widgetStyles?: DashboardWidgetStyles;
  motivation: {
    visible: boolean;
    glassBg: boolean;
    quoteIndex: number;
    personalIntention: string;
    dailyGoalHours?: number;
    dailyGoalCompletedDate?: string;
    x: number | null;
    y: number | null;
    width: number;
    height: number;
  };
  nameWidget: {
    title: string;
    visible: boolean;
    glassBg: boolean;
    x: number | null;
    y: number | null;
    width: number;
    height: number;
  };
  clock: {
    architecture: string;
    color: string;
    glow: number;
    is12h: boolean;
    showSeconds: boolean;
    showMs: boolean;
    showDate: boolean;
    showDay: boolean;
    glassBg: boolean;
    visible?: boolean;
    x: number | null;
    y: number | null;
    width: number;
    height: number;
  };
  countdown: {
    title: string;
    targetDate: string;
    showSeconds: boolean;
    glassBg: boolean;
    visible?: boolean;
    x: number | null;
    y: number | null;
    width: number;
    height: number;
  };
  tasks: {
    title: string;
    visible: boolean;
    glassBg: boolean;
    x: number | null;
    y: number | null;
    width: number;
    height: number;
  };
  notification: {
    visible: boolean;
    glassBg: boolean;
    x: number | null;
    y: number | null;
    width: number;
    height: number;
  };
  calendar: {
    visible: boolean;
    glassBg: boolean;
    x: number | null;
    y: number | null;
    width: number;
    height: number;
  };
  pomodoro: {
    visible: boolean;
    glassBg: boolean;
    x: number | null;
    y: number | null;
    width: number;
    height: number;
  };
  scratchpad: {
    visible: boolean;
    glassBg: boolean;
    x: number | null;
    y: number | null;
    width: number;
    height: number;
  };
  breakStats: {
    visible: boolean;
    glassBg: boolean;
    x: number | null;
    y: number | null;
    width: number;
    height: number;
  };
  studyTracker?: {
    visible: boolean;
    glassBg: boolean;
    x: number | null;
    y: number | null;
    width: number;
    height: number;
  };
  activeThemeId?: string;
  bgSaturation?: number;
  bgBrightness?: number;
  wallpaperScaling?: 'cover' | 'contain' | 'fill';
  widgetStyle?: string;
  typography?: DashboardTypographyConfig;
  customColors?: {
    accent: string;
    primaryText: string;
    secondaryText: string;
    surface: string;
  };
}

const DEFAULT_CONFIG: DashboardConfig = {
  activeWallpaper: ANIME_STUDY_ROOM_WALLPAPER_ID,
  wallpaperUrl: ANIME_STUDY_ROOM_WALLPAPER_URL,
  solarJourney: { ...DEFAULT_SOLAR_JOURNEY_SETTINGS },
  animeStudyRoom: { ...DEFAULT_ANIME_STUDY_ROOM_SETTINGS },
  canvasTheme: 'minimal',
  bgDimmer: 35,
  bgBlur: 0,
  bgSaturation: 100,
  bgBrightness: 95,
  animationIntensity: 1.0,
  isWallpaperStatic: false,
  wallpaperScaling: 'cover',
  widgetStyle: 'frosted-glass',
  activeThemeId: 'obsidian-glass',
  layoutMode: 'grid',
  selectedGridPresetId: 'preset-grid-1',
  gridGaps: 16,
  gridMargins: 24,
  gridAlignment: 'center',
  snapToGrid: true,
  snapGridSize: 20,
  animationControls: {
    enabled: true,
    intensity: 'medium',
    speed: 1.0,
    energyColor: '#06b6d4',
    energyIntensity: 60,
    focalPosition: 'center',
    characterScale: 100,
    dimmer: 35,
    overlayOpacity: 70,
  },
  widgetStyles: {
    global: {
      bgColor: '#0c1a14',
      bgOpacity: 82,
      blur: 18,
      borderColor: '#059669',
      borderWidth: 1,
      borderRadius: 20,
      shadowColor: 'rgba(0,0,0,0.65)',
      shadowBlur: 25,
      glowColor: '#10b981',
      glowIntensity: 35,
      textColor: '#ffffff',
      accentColor: '#10b981',
      padding: 16,
    },
    overrides: {},
  },
  typography: {
    globalScale: 1.0,
    elements: DEFAULT_ELEMENT_TYPOGRAPHY,
    fontClock: 'orbitron',
    fontHeading: 'orbitron',
    fontBody: 'rajdhani',
    fontCountdown: 'orbitron',
    fontLabels: 'rajdhani',
  },
  customColors: {
    accent: '#10b981',
    primaryText: '#ffffff',
    secondaryText: '#cbd5e1',
    surface: '#0c1a14',
  },
  routineMode: 'school',
  optionalFeatures: DEFAULT_OPTIONAL_FEATURES,
  personalization: DEFAULT_PERSONALIZATION,
  motivation: {
    visible: true,
    glassBg: true,
    quoteIndex: 0,
    personalIntention: 'Target: Centum in Chemistry, Physics & Mathematics',
    dailyGoalHours: 4,
    dailyGoalCompletedDate: undefined,
    x: null,
    y: null,
    width: 440,
    height: 162,
  },
  nameWidget: {
    title: 'BK NITHILESHVAR',
    visible: true,
    glassBg: true,
    x: null,
    y: null,
    width: 480,
    height: 100,
  },
  clock: {
    architecture: 'minimal',
    color: '#ffffff',
    glow: 0,
    is12h: false,
    showSeconds: true,
    showMs: true,
    showDate: true,
    showDay: true,
    glassBg: false,
    visible: true,
    x: null,
    y: null,
    width: 580,
    height: 180,
  },
  countdown: {
    title: 'PUBLIC EXAM COUNTDOWN',
    targetDate: '2027-03-03T00:00:00',
    showSeconds: true,
    glassBg: false,
    visible: true,
    x: null,
    y: null,
    width: 460,
    height: 170,
  },
  tasks: {
    title: 'QUICK TASKS',
    visible: true,
    glassBg: true,
    x: null,
    y: null,
    width: 360,
    height: 340,
  },
  notification: {
    visible: true,
    glassBg: true,
    x: null,
    y: null,
    width: 460,
    height: 170,
  },
  calendar: {
    visible: true,
    glassBg: true,
    x: null,
    y: null,
    width: 380,
    height: 340,
  },
  pomodoro: {
    visible: true,
    glassBg: true,
    x: null,
    y: null,
    width: 360,
    height: 240,
  },
  scratchpad: {
    visible: true,
    glassBg: true,
    x: null,
    y: null,
    width: 380,
    height: 300,
  },
  breakStats: {
    visible: true,
    glassBg: true,
    x: null,
    y: null,
    width: 380,
    height: 240,
  },
  studyTracker: {
    visible: true,
    glassBg: true,
    x: null,
    y: null,
    width: 640,
    height: 480,
  },
};

export interface SmartBreakExerciseItem {
  id: string;
  title: string;
  category: string;
  icon: string;
  durationSec: number;
  steps: string[];
  scientificBenefit: string;
}

export const SMART_BREAK_EXERCISES: SmartBreakExerciseItem[] = [
  {
    id: 'eye_reset',
    title: '20-20-20 Eye Strain Reset',
    category: 'Ocular Health',
    icon: '👁️',
    durationSec: 40,
    steps: [
      'Shift your focus away from the screen to a distant object at least 20 feet (6m) away.',
      'Maintain continuous soft gaze on that distant target for 20 seconds.',
      'Blink deliberately 10 times to stimulate the meibomian glands and rehydrate the cornea.',
      'Gently cup warm palms over closed eyes without touching eyelids for 10 seconds of resting darkness.',
    ],
    scientificBenefit: 'Relaxes ciliary muscle spasm, improves tear film stability, and eliminates digital accommodation strain.',
  },
  {
    id: 'cervical_spine',
    title: 'Cervical Spine & Neck Decompression',
    category: 'Spine & Posture',
    icon: '🧘',
    durationSec: 45,
    steps: [
      'Sit tall with ears aligned over shoulders and chest lifted.',
      'Gently tilt left ear toward left shoulder; hold with soft breath for 15 seconds.',
      'Repeat on right shoulder smoothly for 15 seconds.',
      'Tuck chin horizontally backward (chin retraction) 5 times to decompress suboccipital nerves.',
    ],
    scientificBenefit: 'Relieves levator scapulae and trapezius hypertonicity triggered by prolonged textbook reading.',
  },
  {
    id: 'thoracic_expansion',
    title: 'Thoracic Expansion & Shoulder Rolls',
    category: 'Upper Body',
    icon: '💆',
    durationSec: 45,
    steps: [
      'Roll shoulders up towards ears, backward, and down in slow circles 10 times.',
      'Clasp hands behind your back, gently straighten elbows, and expand chest outward.',
      'Take 3 slow, deep diaphragmatic breaths through the nose, holding each for 4 seconds.',
      'Exhale completely through mouth, releasing all scapular tension.',
    ],
    scientificBenefit: 'Reverses kyphotic study posture, opens anterior chest muscles, and increases arterial blood oxygenation.',
  },
  {
    id: 'carpal_wrist',
    title: 'Carpal & Wrist Flexor Mobilization',
    category: 'Hand & Wrist',
    icon: '🤲',
    durationSec: 35,
    steps: [
      'Extend right arm straight forward with palm up; gently pull fingers backward with left hand for 15s.',
      'Point fingers downward, gently pressing back of hand towards body for 10s.',
      'Perform slow, full wrist rotations (5 clockwise, 5 counter-clockwise).',
      'Repeat the same routine on the left arm.',
    ],
    scientificBenefit: 'Maintains median nerve glide, prevents repetitive strain injury (RSI), and relieves handwriting fatigue.',
  },
  {
    id: 'hydration_circulation',
    title: 'Hydration & Cerebral Flow Activation',
    category: 'Systemic Wellness',
    icon: '💧',
    durationSec: 60,
    steps: [
      'Stand up from your chair and step away from your study desk completely.',
      'Drink 250ml (a full cup) of fresh water to restore cellular hydration.',
      'Do 12 rhythmic, controlled calf raises to activate the venous muscle pump in the lower limbs.',
      'Reach hands straight up to the ceiling with a full spinal extension breath.',
    ],
    scientificBenefit: 'Accelerates venous return to the heart, oxygenates cerebral cortical pathways, and sharpens cognition.',
  },
];

export default function App() {
  // Load configuration with robust fallbacks
  const [config, setConfig] = useState<DashboardConfig>(() => {
    try {
      const saved = localStorage.getItem('flocus_dashboard_config');
      if (saved) {
        const parsed = JSON.parse(saved);
        const persistedLayout = loadPersistentWidgetLayout();
        const mergeWidgetPos = <T extends Record<string, any>>(
          key: DashboardWidgetKey,
          def: T,
          raw: any
        ): T => {
          const merged: any = { ...def, ...(raw || {}) };
          const savedBox = persistedLayout?.widgets?.[key];
          if ((!isValidWidgetNumber(merged.x) || !isValidWidgetNumber(merged.y)) && savedBox) {
            merged.x = savedBox.x;
            merged.y = savedBox.y;
            if (!isValidWidgetNumber(merged.width) || merged.width <= 0) merged.width = savedBox.width;
            if (!isValidWidgetNumber(merged.height) || merged.height <= 0) merged.height = savedBox.height;
          }
          return merged;
        };

        return {
          ...DEFAULT_CONFIG,
          ...parsed,
          scratchpad: mergeWidgetPos('scratchpad', DEFAULT_CONFIG.scratchpad!, parsed.scratchpad),
          routineMode: parsed.routineMode || 'school',
          animationIntensity: parsed.animationIntensity ?? 1.0,
          isWallpaperStatic: parsed.isWallpaperStatic ?? false,
          optionalFeatures: { ...DEFAULT_OPTIONAL_FEATURES, ...(parsed.optionalFeatures || {}) },
          personalization: { ...DEFAULT_PERSONALIZATION, ...(parsed.personalization || {}) },
          typography: {
            ...DEFAULT_CONFIG.typography,
            ...(parsed.typography || {}),
            elements: {
              ...DEFAULT_ELEMENT_TYPOGRAPHY,
              ...(parsed.typography?.elements || {}),
            },
          },
          customColors: { ...DEFAULT_CONFIG.customColors, ...(parsed.customColors || {}) },
          widgetStyle: parsed.widgetStyle || DEFAULT_CONFIG.widgetStyle,
          activeThemeId: parsed.activeThemeId || DEFAULT_CONFIG.activeThemeId,
          layoutMode: parsed.layoutMode || (persistedLayout?.hasCustomLayout ? 'freeform' : DEFAULT_CONFIG.layoutMode),
          layoutViewport: parsed.layoutViewport || persistedLayout?.referenceViewport,
          hasCustomLayout: parsed.hasCustomLayout ?? persistedLayout?.hasCustomLayout ?? false,
          selectedGridPresetId: parsed.selectedGridPresetId || DEFAULT_CONFIG.selectedGridPresetId,
          gridGaps: parsed.gridGaps ?? DEFAULT_CONFIG.gridGaps,
          gridMargins: parsed.gridMargins ?? DEFAULT_CONFIG.gridMargins,
          gridAlignment: parsed.gridAlignment || DEFAULT_CONFIG.gridAlignment,
          snapToGrid: parsed.snapToGrid ?? DEFAULT_CONFIG.snapToGrid,
          snapGridSize: parsed.snapGridSize ?? DEFAULT_CONFIG.snapGridSize,
          freeformLayout: parsed.freeformLayout || {},
          gridLayout: parsed.gridLayout || {},
          animationControls: { ...DEFAULT_CONFIG.animationControls, ...(parsed.animationControls || {}) },
          widgetStyles: {
            global: { ...DEFAULT_CONFIG.widgetStyles?.global, ...(parsed.widgetStyles?.global || {}) },
            overrides: parsed.widgetStyles?.overrides || {},
          },
          bgBrightness: parsed.bgBrightness ?? 100,
          bgSaturation: parsed.bgSaturation ?? 100,
          wallpaperScaling: parsed.wallpaperScaling || 'cover',
          motivation: mergeWidgetPos('motivation', DEFAULT_CONFIG.motivation, parsed.motivation),
          nameWidget: mergeWidgetPos('nameWidget', DEFAULT_CONFIG.nameWidget, parsed.nameWidget),
          clock: mergeWidgetPos('clock', DEFAULT_CONFIG.clock, parsed.clock),
          countdown: mergeWidgetPos('countdown', DEFAULT_CONFIG.countdown, parsed.countdown),
          tasks: mergeWidgetPos('tasks', DEFAULT_CONFIG.tasks, parsed.tasks),
          notification: mergeWidgetPos('notification', DEFAULT_CONFIG.notification, parsed.notification),
          calendar: mergeWidgetPos('calendar', DEFAULT_CONFIG.calendar, parsed.calendar),
          pomodoro: mergeWidgetPos('pomodoro', DEFAULT_CONFIG.pomodoro, parsed.pomodoro),
          breakStats: mergeWidgetPos('breakStats', DEFAULT_CONFIG.breakStats, parsed.breakStats),
          studyTracker: mergeWidgetPos('studyTracker', DEFAULT_CONFIG.studyTracker!, parsed.studyTracker),
          solarJourney: sanitizeSolarJourneySettings(
            parsed.solarJourney || loadLocalSolarJourneySettings()
          ),
          animeStudyRoom: sanitizeAnimeStudyRoomSettings(
            parsed.animeStudyRoom || loadLocalAnimeStudyRoomSettings()
          ),
        };
      }
    } catch {
      // ignore
    }
    const persistedLayout = loadPersistentWidgetLayout();
    if (persistedLayout && Object.keys(persistedLayout.widgets).length > 0) {
      const hydrated: any = {
        ...DEFAULT_CONFIG,
        layoutMode: persistedLayout.hasCustomLayout ? 'freeform' : DEFAULT_CONFIG.layoutMode,
        layoutViewport: persistedLayout.referenceViewport,
        hasCustomLayout: persistedLayout.hasCustomLayout,
      };
      for (const k of ALL_LAYOUT_WIDGET_KEYS) {
        const b = persistedLayout.widgets[k];
        if (b && hydrated[k]) {
          hydrated[k] = { ...hydrated[k], x: b.x, y: b.y, width: b.width, height: b.height };
        }
      }
      return hydrated;
    }
    return DEFAULT_CONFIG;
  });

  // Persistent Quick Tasks
  const [tasks, setTasks] = useState<TaskItem[]>(() => {
    try {
      const savedTasks = localStorage.getItem('flocus_quick_tasks');
      if (savedTasks) {
        return JSON.parse(savedTasks);
      }
    } catch {
      // ignore
    }
    return DEFAULT_TASKS;
  });

  const [newTaskText, setNewTaskText] = useState('');
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<'features' | 'timetable' | 'routine' | 'tasks' | 'clock' | 'countdown' | 'wallpaper' | 'widgets' | 'personalization' | 'backup' | 'cloud' | 'registry'>('features');
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [zenMode, setZenMode] = useState(false);
  const [isFocusModeActive, setIsFocusModeActive] = useState(false);
  const [focusedWidget, setFocusedWidget] = useState<DashboardWidgetKey | null>(null);
  const [urlInput, setUrlInput] = useState('');
  const [studyHistoryModalOpen, setStudyHistoryModalOpen] = useState(false);
  const [studyCommandCenterOpen, setStudyCommandCenterOpen] = useState(false);
  const [googleDriveModalOpen, setGoogleDriveModalOpen] = useState(false);

  // Task Completion Animation State
  const [justCompletedTaskId, setJustCompletedTaskId] = useState<string | null>(null);

  // ================= DEEP FOCUS STUDY TIMER & BREVO BREAK STATE =================
  const [focusDurationMinutes, setFocusDurationMinutes] = useState<number>(25);
  const [focusSessionState, setFocusSessionState] = useState<'idle' | 'running' | 'paused' | 'onBreak'>('idle');
  const [focusSecondsLeft, setFocusSecondsLeft] = useState<number>(25 * 60);
  const [focusTotalSeconds, setFocusTotalSeconds] = useState<number>(25 * 60);
  const [focusEndTimestamp, setFocusEndTimestamp] = useState<number | null>(null);
  const [focusPausedRemainingSec, setFocusPausedRemainingSec] = useState<number | null>(null);
  const [focusSessionId, setFocusSessionId] = useState<string>(() => `focus_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`);

  // Offline detection state
  const [isOffline, setIsOffline] = useState(!navigator.onLine);

  const userEditedAtRef = useRef<number>(0);
  const lastLocalUpdateTimeRef = useRef<number>(
    (() => {
      try {
        const saved = localStorage.getItem('flocus_dashboard_updated_at');
        if (saved) return new Date(saved).getTime();
      } catch {}
      return Date.now();
    })()
  );

  // Google Drive Automatic Backup System State
  const [autoDriveBackupEnabled, setAutoDriveBackupEnabled] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem('apes_auto_drive_backup');
      return saved !== null ? saved === 'true' : true;
    } catch {
      return true;
    }
  });

  const [driveBackupStatus, setDriveBackupStatus] = useState<'idle' | 'pending' | 'backing_up' | 'success' | 'error' | 'offline'>('idle');
  const [lastDriveBackupTime, setLastDriveBackupTime] = useState<string | null>(() => {
    try {
      return localStorage.getItem('apes_last_drive_backup_time');
    } catch {
      return null;
    }
  });

  const driveBackupDebounceTimerRef = useRef<any>(null);
  const lastDriveBackupTimestampRef = useRef<number>(0);

  const handleToggleAutoBackup = useCallback((enabled: boolean) => {
    setAutoDriveBackupEnabled(enabled);
    try {
      localStorage.setItem('apes_auto_drive_backup', String(enabled));
    } catch {}
  }, []);

  const [skyMode, setSkyMode] = useState<'live' | 'fast'>(() => {
    try {
      return (localStorage.getItem('apes_sky_mode') as 'live' | 'fast') || 'live';
    } catch { return 'live'; }
  });

  const [pureBlack, setPureBlack] = useState<boolean>(() => {
    try {
      return localStorage.getItem('apes_pure_black') === 'true';
    } catch { return false; }
  });

  const handleToggleSkyMode = useCallback((mode: 'live' | 'fast') => {
    setSkyMode(mode);
    try { localStorage.setItem('apes_sky_mode', mode); } catch {}
  }, []);

  const handleTogglePureBlack = useCallback((val: boolean) => {
    setPureBlack(val);
    try { localStorage.setItem('apes_pure_black', String(val)); } catch {}
  }, []);

  const markLocalUpdateRef = useRef<() => void>(() => {});
  const _markLocalUpdate = useCallback(() => {
    markLocalUpdateRef.current();
  }, []);



  const [focusStreak, setFocusStreak] = useState<number>(() => {
    try {
      const saved = localStorage.getItem('apesflow_focus_streak') || localStorage.getItem('flocus_pomo_streak');
      return saved ? parseInt(saved, 10) || 0 : 0;
    } catch {
      return 0;
    }
  });

  // 5-minute Brevo Break Approval State
  const [breakSecondsLeft, setBreakSecondsLeft] = useState<number>(5 * 60);
  const [breakEndTimestamp, setBreakEndTimestamp] = useState<number | null>(null);
  const [breakModalOpen, setBreakModalOpen] = useState<boolean>(false);
  const [breakRequestStatus, setBreakRequestStatus] = useState<'idle' | 'requesting' | 'sent' | 'verifying' | 'approved' | 'failed'>('idle');
  const [breakVerificationCode, setBreakVerificationCode] = useState<string>('');
  const [breakRecipientEmail, setBreakRecipientEmail] = useState<string>('');
  const [breakExpiresAt, setBreakExpiresAt] = useState<number | null>(null);
  const [breakErrorMessage, setBreakErrorMessage] = useState<string | null>(null);
  const [breakRemainingAttempts, setBreakRemainingAttempts] = useState<number | null>(null);
  const [fullscreenExitedWhileFocus, setFullscreenExitedWhileFocus] = useState<boolean>(false);
  const [focusSoundEnabled, setFocusSoundEnabled] = useState<boolean>(true);
  const [focusAlertActive, setFocusAlertActive] = useState<boolean>(false);
  const [focusAlertMessage, setFocusAlertMessage] = useState<{ title: string; body: string; type: 'focus_complete' | 'break_complete' } | null>(null);

  const [isMobile, setIsMobile] = useState(false);
  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 1024);
    checkMobile();
    window.addEventListener('resize', checkMobile);
    return () => window.removeEventListener('resize', checkMobile);
  }, []);

  
  // Focus Mode Phase 2: Goals, Setup, History, Recovery & Analytics State
  const [focusSetupModalOpen, setFocusSetupModalOpen] = useState<boolean>(false);
  const [focusHistoryModalOpen, setFocusHistoryModalOpen] = useState<boolean>(false);
  const [focusStreakBadgeModalOpen, setFocusStreakBadgeModalOpen] = useState<boolean>(false);
  const [dayInReviewModalOpen, setDayInReviewModalOpen] = useState<boolean>(false);
  const [emergencyExitModalOpen, setEmergencyExitModalOpen] = useState<boolean>(false);
  const [sessionRecoveryNotice, setSessionRecoveryNotice] = useState<string | null>(null);
  const [smartBreakModalOpen, setSmartBreakModalOpen] = useState<boolean>(false);
  const [smartBreakExerciseIndex, setSmartBreakExerciseIndex] = useState<number>(0);

  const [setupSubject, setSetupSubject] = useState<string>('Chemistry');
  const [setupTask, setSetupTask] = useState<string>('Deep Focus Study Sprint');
  const [setupGoal, setSetupGoal] = useState<string>('');
  const [setupDuration, setSetupDuration] = useState<number>(25);
  const [setupCustomDuration, setSetupCustomDuration] = useState<string>('');
  const [setupPlannedBreak, setSetupPlannedBreak] = useState<boolean>(true);

  const [activeSubject, setActiveSubject] = useState<string>('Chemistry');
  const [activeTask, setActiveTask] = useState<string>('Deep Focus Study Sprint');
  const [activeGoal, setActiveGoal] = useState<string>('');
  const [sessionStartTime, setSessionStartTime] = useState<number | null>(null);
  const [sessionPlannedEndTime, setSessionPlannedEndTime] = useState<number | null>(null);

  const [fullscreenExitTimestamp, setFullscreenExitTimestamp] = useState<number | null>(null);
  const [fullscreenExitsCount, setFullscreenExitsCount] = useState<number>(0);
  const [approvedBreaksCount, setApprovedBreaksCount] = useState<number>(0);
  const [totalBreakMinutes, setTotalBreakMinutes] = useState<number>(0);
  const [cycleBreakCompleted, setCycleBreakCompleted] = useState<boolean>(false);
  const [smartBreakCompletedList, setSmartBreakCompletedList] = useState<string[]>([]);
  const [userFocusSessions, setUserFocusSessions] = useState<FocusSessionRecord[]>([]);
  const [isHistoryLoading, setIsHistoryLoading] = useState<boolean>(false);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [fullscreenErrorNotice, setFullscreenErrorNotice] = useState<string | null>(null);

  // Backwards-compatible aliases for pomodoro references
  const isPomoRunning = focusSessionState === 'running';
  const pomoSecondsLeft = focusSessionState === 'onBreak' ? breakSecondsLeft : focusSecondsLeft;
  const pomoTotalSeconds = focusTotalSeconds;
  const pomoStreak = focusStreak;
  const pomoSoundEnabled = focusSoundEnabled;
  const pomoMode: 'focus' | 'shortBreak' | 'longBreak' = focusSessionState === 'onBreak' ? 'shortBreak' : 'focus';
  const pomoAlertActive = focusAlertActive;
  const setPomoSoundEnabled = setFocusSoundEnabled;
  const setPomoStreak = setFocusStreak;

  // Visual Customization Studio State
  const [studioOpen, setStudioOpen] = useState(false);
  const [savedPresets, setSavedPresets] = useState<SavedPreset[]>(() => {
    try {
      const raw = localStorage.getItem('flocus_saved_presets');
      if (raw) return JSON.parse(raw);
    } catch {
      // ignore
    }
    return INITIAL_PRESETS;
  });

  const handleUpdatePresets = useCallback((newPresets: SavedPreset[]) => {
    setSavedPresets(newPresets);
    _markLocalUpdate();
    try {
      localStorage.setItem('flocus_saved_presets', JSON.stringify(newPresets));
    } catch {
      // ignore
    }
  }, [_markLocalUpdate]);

  // Quick Access Command Menu State
  const [commandMenuOpen, setCommandMenuOpen] = useState(false);
  const [commandSearch, setCommandSearch] = useState('');
  const [selectedCommandIndex, setSelectedCommandIndex] = useState(0);

  // Firebase Auth & Master User Identity for BK NITHILESHVAR
  const masterUser = useMemo(() => ({
    uid: SINGLE_USER_MASTER_UID,
    email: 'nithileshvarbk@gmail.com',
    displayName: 'BK NITHILESHVAR',
  } as User), []);

  const [currentUser, setCurrentUser] = useState<User | null>(masterUser);

  // Cross-tab real-time sync for study sessions
  useEffect(() => {
    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel('apes_study_sync');
      channel.onmessage = (event) => {
        if (event.data?.type === 'study_session_saved' && event.data?.record) {
          const rec = event.data.record as FocusSessionRecord;
          console.log('[BroadcastChannel] Merging incoming study session across tabs:', rec.sessionId);
          setUserFocusSessions(prev => {
            if (prev.some(s => s.sessionId === rec.sessionId)) return prev;
            const updated = [rec, ...prev];
            updated.sort((a, b) => (b.startTimestamp || 0) - (a.startTimestamp || 0));
            try {
              localStorage.setItem('flocus_user_focus_sessions', JSON.stringify(updated));
            } catch {}
            return updated;
          });
        }
      };
    } catch (e) {
      console.warn('[BroadcastChannel] Notice:', e);
    }
    return () => {
      if (channel) channel.close();
    };
  }, []);

  // On-demand refresh for study sessions from Firebase
  const refreshStudyHistory = useCallback(async () => {
    const activeUid = currentUser?.uid || SINGLE_USER_MASTER_UID;
    setIsHistoryLoading(true);
    setHistoryError(null);
    try {
      const [studyRes, focusRecs] = await Promise.all([
        loadUserStudySessionsWithStatus(activeUid),
        loadUserFocusSessions(activeUid),
      ]);
      const sessionMap: Record<string, FocusSessionRecord> = {};
      [...studyRes.sessions, ...focusRecs].forEach(s => {
        if (s && s.sessionId) sessionMap[s.sessionId] = s;
      });
      setUserFocusSessions(prev => {
        prev.forEach(s => {
          if (s && s.sessionId && !sessionMap[s.sessionId]) {
            sessionMap[s.sessionId] = s;
          }
        });
        const list = Object.values(sessionMap);
        list.sort((a, b) => (b.startTimestamp || 0) - (a.startTimestamp || 0));
        try {
          localStorage.setItem('flocus_user_focus_sessions', JSON.stringify(list));
        } catch {}
        return list;
      });
    } catch (err: any) {
      const msg = err instanceof Error ? err.message : String(err);
      setHistoryError(msg);
    } finally {
      setIsHistoryLoading(false);
    }
  }, [currentUser]);

  const [syncStatus, setSyncStatus] = useState<SyncStatus>('idle');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authSuccessMsg, setAuthSuccessMsg] = useState<string | null>(null);
  const [unauthorizedDomain, setUnauthorizedDomain] = useState<string | null>(null);
  const [copiedDomain, setCopiedDomain] = useState(false);
  const [showEmailAuth, setShowEmailAuth] = useState(false);
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [isAuthSignUp, setIsAuthSignUp] = useState(false);
  const [authLoading, setAuthLoading] = useState(false);
  const [autoSyncEnabled, setAutoSyncEnabled] = useState<boolean>(() => {
    const saved = localStorage.getItem('flocus_auto_sync');
    return saved !== null ? saved === 'true' : true;
  });
  const [lastSyncedTime, setLastSyncedTime] = useState<string | null>(null);
  const isRemoteUpdateRef = useRef<boolean>(false);
  const isSavingRef = useRef<boolean>(false);
  const isRestoringRef = useRef<boolean>(false);
  const [isRestoring, setIsRestoring] = useState<boolean>(false);
  const restoredUserUidRef = useRef<string | null>(null);
  const lastSyncedPayloadRef = useRef<string | null>(null);
  const pendingSavePromiseRef = useRef<Promise<any> | null>(null);

  useEffect(() => {
    const handleOnline = () => setIsOffline(false);
    const handleOffline = () => setIsOffline(true);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  const [recentWallpaperIds, setRecentWallpaperIds] = useState<string[]>(() => {
    try {
      return wallpaperProvider.getRecentIds();
    } catch { return []; }
  });

  const [favoriteWallpaperIds, setFavoriteWallpaperIds] = useState<string[]>(() => {
    try {
      return wallpaperProvider.getFavoriteIds();
    } catch { return []; }
  });

  const handleToggleFavoriteWallpaper = useCallback((id: string) => {
    const isNowFav = wallpaperProvider.toggleFavorite(id);
    setFavoriteWallpaperIds(wallpaperProvider.getFavoriteIds());
    _markLocalUpdate();
    return isNowFav;
  }, [_markLocalUpdate]);

  const handleRecordRecentWallpaper = useCallback((id: string) => {
    wallpaperProvider.recordRecentlyUsed(id);
    setRecentWallpaperIds(wallpaperProvider.getRecentIds());
    _markLocalUpdate();
  }, [_markLocalUpdate]);

  // Layout Snapshots State (Study Focus vs General Overview)
  const [layoutSnapshotA, setLayoutSnapshotA] = useState<any>(() => {
    try {
      const saved = localStorage.getItem('apesflow_layout_snapshot_a');
      return saved ? JSON.parse(saved) : null;
    } catch { return null; }
  });
  const [layoutSnapshotB, setLayoutSnapshotB] = useState<any>(() => {
    try {
      const saved = localStorage.getItem('apesflow_layout_snapshot_b');
      return saved ? JSON.parse(saved) : null;
    } catch { return null; }
  });

  // Realistic 3D Boy Live AI Motion Tracking state
  const [motionMirrorModalOpen, setMotionMirrorModalOpen] = useState<boolean>(false);
  const [motionMirrorWallpaperActive, setMotionMirrorWallpaperActive] = useState<boolean>(() => {
    try {
      return localStorage.getItem('flocus_3d_boy_wallpaper_active') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem('flocus_3d_boy_wallpaper_active', String(motionMirrorWallpaperActive));
    } catch {}
  }, [motionMirrorWallpaperActive]);

  const handleQuickSaveLayout = (slot: 'A' | 'B') => {
    const snapshot = {
      clock: config.clock,
      countdown: config.countdown,
      tasks: config.tasks,
      calendar: config.calendar,
      motivation: config.motivation,
      pomodoro: config.pomodoro,
      scratchpad: config.scratchpad,
      nameWidget: config.nameWidget,
      notification: config.notification,
      layoutMode: config.layoutMode,
      widgetStyles: config.widgetStyles,
      activeWallpaper: config.activeWallpaper,
      wallpaperUrl: config.wallpaperUrl,
    };
    if (slot === 'A') {
      setLayoutSnapshotA(snapshot);
      localStorage.setItem('apesflow_layout_snapshot_a', JSON.stringify(snapshot));
    } else {
      setLayoutSnapshotB(snapshot);
      localStorage.setItem('apesflow_layout_snapshot_b', JSON.stringify(snapshot));
    }
  };

  const handleApplyLayoutSnapshot = (slot: 'A' | 'B') => {
    const snapshot = slot === 'A' ? layoutSnapshotA : layoutSnapshotB;
    if (!snapshot) return;
    setConfig(prev => ({
      ...prev,
      ...snapshot,
    }));
  };

  // Firebase Daily Registry + Personal History State
  const [dailyRegistryHistory, setDailyRegistryHistory] = useState<Record<string, DailyRegistryDayRecord>>(() => {
    try {
      const cached = localStorage.getItem('flocus_daily_registry_history');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch {}
    return {};
  });
  const [historyModalOpen, setHistoryModalOpen] = useState(false);
  const dailyRegistryUnsubRef = useRef<(() => void) | null>(null);
  const focusSessionsUnsubRef = useRef<(() => void) | null>(null);

  // Backup & Restore State
  const [backupPreview, setBackupPreview] = useState<{
    version: string;
    exportedAt: string;
    tasksCount: number;
    clockArch: string;
    examDate: string;
    rawPayload: any;
  } | null>(null);
  const [backupMessage, setBackupMessage] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Calendar State (Viewing month/year)
  const [calendarViewDate, setCalendarViewDate] = useState(() => new Date());

  // Live Time
  const [currentTime, setCurrentTime] = useState(new Date());

  // Scratchpad / Quick Notes Widget State
  const [scratchpadCollapsed, setScratchpadCollapsed] = useState(false);
  const [scratchpadText, setScratchpadText] = useState<string>(() => {
    try {
      return localStorage.getItem('flocus_scratchpad_notes') || '';
    } catch {
      return '';
    }
  });
  const [scratchpadSavedPulse, setScratchpadSavedPulse] = useState(false);
  const [scratchpadCopyFeedback, setScratchpadCopyFeedback] = useState(false);
  const scratchpadSaveTimeoutRef = useRef<any>(null);

  const handleScratchpadChange = useCallback((newText: string) => {
    setScratchpadText(newText);
    _markLocalUpdate();
    try {
      localStorage.setItem('flocus_scratchpad_notes', newText);
      setScratchpadSavedPulse(true);
      if (scratchpadSaveTimeoutRef.current) clearTimeout(scratchpadSaveTimeoutRef.current);
      scratchpadSaveTimeoutRef.current = setTimeout(() => {
        setScratchpadSavedPulse(false);
      }, 1200);
    } catch {
      // ignore
    }
  }, []);

  const handleCopyScratchpad = useCallback(() => {
    if (!scratchpadText) return;
    navigator.clipboard.writeText(scratchpadText);
    setScratchpadCopyFeedback(true);
    setTimeout(() => setScratchpadCopyFeedback(false), 2000);
  }, [scratchpadText]);

  const handleClearScratchpad = useCallback(() => {
    handleScratchpadChange('');
  }, [handleScratchpadChange]);

  // Daily Register & Study Summary State
  const [dailyRegisterEntries, setDailyRegisterEntries] = useState<DailyRegisterEntry[]>(() => {
    try {
      const saved = localStorage.getItem('flocus_daily_register_entries');
      if (saved) return JSON.parse(saved);
    } catch {
      // ignore
    }
    return DEFAULT_DAILY_REGISTER_ENTRIES;
  });

  // Persisted Favourite Quotes (stored in localStorage and synced to cloud)
  const [favouriteQuotes, setFavouriteQuotes] = useState<string[]>(() => {
    try {
      const saved = localStorage.getItem('flocus_favourite_quotes');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  // Helper ref to always hold the latest state for background sync operations to prevent stale closures
  const latestStateRef = useRef({
    config,
    tasks,
    dailyRegisterEntries,
    scratchpadText,
    savedPresets,
    favouriteQuotes,
    focusStreak,
    favoriteWallpaperIds,
    recentWallpaperIds,
  });

  useEffect(() => {
    latestStateRef.current = {
      config,
      tasks,
      dailyRegisterEntries,
      scratchpadText,
      savedPresets,
      favouriteQuotes,
      focusStreak,
      favoriteWallpaperIds,
      recentWallpaperIds,
    };
  }, [config, tasks, dailyRegisterEntries, scratchpadText, savedPresets, favouriteQuotes, focusStreak, favoriteWallpaperIds, recentWallpaperIds]);

  // Helper: Compile complete user dashboard payload covering all user-customizable preferences
  const buildCurrentDashboardPayload = useCallback((uid: string): UserDashboardPayload => {
    const {
      config: currentConfig,
      tasks: currentTasks,
      dailyRegisterEntries: currentDailyRegister,
      scratchpadText: currentScratchpad,
      savedPresets: currentPresets,
      favouriteQuotes: currentFavQuotes,
      focusStreak: currentStreak,
      favoriteWallpaperIds: currentFavWallpapers,
      recentWallpaperIds: currentRecWallpapers,
    } = latestStateRef.current;

    return {
      userId: uid,
      config: currentConfig,
      tasks: currentTasks,
      dailyRegister: currentDailyRegister,
      scratchpad: currentScratchpad,
      presets: currentPresets,
      wallpaperFavorites: currentFavWallpapers,
      wallpaperRecent: currentRecWallpapers,
      favouriteQuotes: currentFavQuotes,
      studyStreak: currentStreak,
      updatedAt: new Date().toISOString(),
    };
  }, []);

  // Google Drive Backup Execution Engine
  const executeGoogleDriveBackup = useCallback(async () => {
    const token = getGoogleAccessToken();
    if (!token) {
      setDriveBackupStatus('idle');
      throw new Error('Google Drive is not connected. Please click "Connect Google Drive" first.');
    }

    if (!navigator.onLine) {
      setDriveBackupStatus('offline');
      throw new Error('You are currently offline. Please check your internet connection.');
    }

    setDriveBackupStatus('backing_up');

    try {
      const activeUid = currentUser?.uid || SINGLE_USER_MASTER_UID;
      const dashboardPayload = buildCurrentDashboardPayload(activeUid);

      const backupPayload = {
        schemaVersion: '1.0',
        backupTimestamp: new Date().toISOString(),
        revision: (lastLocalUpdateTimeRef.current || Date.now()),
        userUid: activeUid,
        userEmail: currentUser?.email || 'nithileshvarbk@gmail.com',
        ...dashboardPayload,
      };

      const existingFile = await findGoogleDriveBackupFile(token, 'APES_AI_Master_Backup.json');

      if (existingFile) {
        await updateGoogleDriveFile(
          token,
          existingFile.id,
          'APES_AI_Master_Backup.json',
          JSON.stringify(backupPayload, null, 2),
          'application/json'
        );
      } else {
        await uploadGoogleDriveFile(
          token,
          'APES_AI_Master_Backup.json',
          JSON.stringify(backupPayload, null, 2),
          'application/json'
        );
      }

      const timeStr = new Date().toLocaleString();
      setDriveBackupStatus('success');
      setLastDriveBackupTime(timeStr);
      lastDriveBackupTimestampRef.current = Date.now();
      try {
        localStorage.setItem('apes_last_drive_backup_time', timeStr);
      } catch {}
      console.log('[Google Drive Backup] Successfully backed up APES_AI_Master_Backup.json to Drive.');
    } catch (err: any) {
      console.error('[Google Drive Backup Failed]:', err);
      setDriveBackupStatus('error');
      throw err;
    }
  }, [currentUser, buildCurrentDashboardPayload]);

  // Central helper implementation to mark a local state change and update the timestamp for Firebase sync logic & Drive backup
  const handlePerformLocalUpdate = useCallback(() => {
    const now = Date.now();
    lastLocalUpdateTimeRef.current = now;
    userEditedAtRef.current = now;
    try {
      localStorage.setItem('flocus_dashboard_updated_at', new Date(now).toISOString());
    } catch {}

    // Debounce Google Drive Backup if auto-backup is enabled
    if (autoDriveBackupEnabled && getGoogleAccessToken()) {
      setDriveBackupStatus('pending');
      if (driveBackupDebounceTimerRef.current) {
        clearTimeout(driveBackupDebounceTimerRef.current);
      }
      driveBackupDebounceTimerRef.current = setTimeout(() => {
        executeGoogleDriveBackup().catch(err => {
          console.warn('[Auto Drive Backup Notice]:', err);
        });
      }, 5000);
    }
  }, [autoDriveBackupEnabled, executeGoogleDriveBackup]);

  useEffect(() => {
    markLocalUpdateRef.current = handlePerformLocalUpdate;
  }, [handlePerformLocalUpdate]);

  // Periodic 60s background check for Google Drive backup
  useEffect(() => {
    const interval = setInterval(() => {
      const token = getGoogleAccessToken();
      if (
        autoDriveBackupEnabled &&
        token &&
        lastLocalUpdateTimeRef.current > lastDriveBackupTimestampRef.current &&
        driveBackupStatus !== 'backing_up'
      ) {
        console.log('[Google Drive Auto-Backup] Periodic 60s check triggered update.');
        executeGoogleDriveBackup().catch(err => {
          console.warn('[Periodic Drive Backup Notice]:', err);
        });
      }
    }, 60000);

    return () => clearInterval(interval);
  }, [autoDriveBackupEnabled, driveBackupStatus, executeGoogleDriveBackup]);

  const [dailySummaryOpen, setDailySummaryOpen] = useState(false);
  const [dailyRegViewMode, setDailyRegViewMode] = useState<'log' | 'notes'>('log');
  const [newRegSubject, setNewRegSubject] = useState('Mathematics');
  const [newRegTopic, setNewRegTopic] = useState('');
  const [newRegNotes, setNewRegNotes] = useState('');
  const [newRegDuration, setNewRegDuration] = useState(45);
  const [newRegRating, setNewRegRating] = useState(5);
  const [dailySummaryFilterSubject, setDailySummaryFilterSubject] = useState('all');
  const [dailySummarySearch, setDailySummarySearch] = useState('');
  const [registerSuccessPulse, setRegisterSuccessPulse] = useState(false);

  const [viewportSize, setViewportSize] = useState<LayoutViewport>(() =>
    typeof window !== 'undefined'
      ? getSafeViewport(window.innerWidth, window.innerHeight)
      : { width: 1280, height: 720 }
  );
  const viewportWidth = viewportSize.width;
  const viewportSizeRef = useRef<LayoutViewport>(viewportSize);
  viewportSizeRef.current = viewportSize;

  const syncViewportDimensions = useCallback(() => {
    const next = getSafeViewport(window.innerWidth, window.innerHeight);
    setViewportSize(prev =>
      prev.width === next.width && prev.height === next.height ? prev : next
    );
  }, []);

  useEffect(() => {
    window.addEventListener('resize', syncViewportDimensions);
    return () => window.removeEventListener('resize', syncViewportDimensions);
  }, [syncViewportDimensions]);

  const activeReferenceViewport = useMemo<LayoutViewport>(() => {
    return inferReferenceViewport(config, viewportSize);
  }, [config, viewportSize]);

  const activeReferenceViewportRef = useRef<LayoutViewport>(activeReferenceViewport);
  activeReferenceViewportRef.current = activeReferenceViewport;

  const getProjectedWidgetBox = useCallback(
    (widgetKey: DashboardWidgetKey, options?: { overrideHeight?: number }): WidgetBox => {
      const entry = (config as any)[widgetKey];
      const defaults = WIDGET_MIN_SIZES[widgetKey];
      const canonicalBox: WidgetBox = {
        x: isValidWidgetNumber(entry?.x) ? entry.x : 30,
        y: isValidWidgetNumber(entry?.y) ? entry.y : 24,
        width: isValidWidgetNumber(entry?.width) && entry.width > 0 ? entry.width : defaults.defaultW,
        height: isValidWidgetNumber(entry?.height) && entry.height > 0 ? entry.height : defaults.defaultH,
      };
      return projectWidgetBox(canonicalBox, activeReferenceViewport, viewportSize, options);
    },
    [config, activeReferenceViewport, viewportSize]
  );

  // Canvas ref
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Widget DOM refs
  const nameWidgetRef = useRef<HTMLDivElement | null>(null);
  const clockRef = useRef<HTMLDivElement | null>(null);
  const countdownRef = useRef<HTMLDivElement | null>(null);
  const tasksRef = useRef<HTMLDivElement | null>(null);
  const notifRef = useRef<HTMLDivElement | null>(null);
  const calendarRef = useRef<HTMLDivElement | null>(null);
  const motivationRef = useRef<HTMLDivElement | null>(null);
  const pomodoroRef = useRef<HTMLDivElement | null>(null);
  const scratchpadRef = useRef<HTMLDivElement | null>(null);
  const breakStatsRef = useRef<HTMLDivElement | null>(null);
  const studyTrackerRef = useRef<HTMLDivElement | null>(null);
  const dashboardRef = useRef<HTMLDivElement | null>(null);
  const [placementModal, setPlacementModal] = useState<{
    isOpen: boolean;
    x: number;
    y: number;
    occupiedBy: DashboardWidgetKey | null;
    occupiedWidgetLabel: string | null;
    nearestGridSlot?: { name: string; cellX: number; cellY: number };
  } | null>(null);
  const [isPlacementModeActive, setIsPlacementModeActive] = useState<boolean>(false);

  // Right-Click Gesture Detector Ref (Double-click 300ms threshold timer)
  const rightClickDetectorRef = useRef<{
    timer: ReturnType<typeof setTimeout> | null;
    lastTime: number;
    clickX: number;
    clickY: number;
  }>({
    timer: null,
    lastTime: 0,
    clickX: 0,
    clickY: 0,
  });

  // Interaction tracking (drag/resize)
  const dragResizeState = useRef<{
    type: 'drag' | 'resize' | null;
    widget: DashboardWidgetKey | null;
    handle?: string;
    startX: number;
    startY: number;
    initX: number;
    initY: number;
    initW: number;
    initH: number;
    currentX: number;
    currentY: number;
    currentW: number;
    currentH: number;
    moved: boolean;
  }>({
    type: null,
    widget: null,
    startX: 0,
    startY: 0,
    initX: 0,
    initY: 0,
    initW: 0,
    initH: 0,
    currentX: 0,
    currentY: 0,
    currentW: 0,
    currentH: 0,
    moved: false,
  });

  // Save config helper
  const updateConfig = useCallback((updater: (prev: DashboardConfig) => DashboardConfig) => {
    _markLocalUpdate();
    setConfig(prev => {
      const next = updater(prev);
      try {
        localStorage.setItem('flocus_dashboard_config', JSON.stringify(next));
        syncPersistentWidgetLayoutFromConfig(next, viewportSizeRef.current);
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Save Tasks Helper
  const saveTasksList = useCallback((updater: (prev: TaskItem[]) => TaskItem[]) => {
    _markLocalUpdate();
    setTasks(prev => {
      const next = updater(prev);
      try {
        localStorage.setItem('flocus_quick_tasks', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  // Save Daily Register entries with local storage and Firebase auto-sync
  const saveDailyRegisterList = useCallback((updater: (prev: DailyRegisterEntry[]) => DailyRegisterEntry[]) => {
    _markLocalUpdate();
    setDailyRegisterEntries(prev => {
      const next = updater(prev);
      try {
        localStorage.setItem('flocus_daily_register_entries', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, []);

  const [isSavingRegistry, setIsSavingRegistry] = useState(false);

  // Helper: Safely add an activity entry to Firebase Daily Registry under users/{uid}/dailyRegistry/{date}/entries/{id}
  const recordDailyRegistryActivity = useCallback(async (
    entryData: Omit<DailyRegistryEntryItem, 'id' | 'createdAt'>,
    targetDate: string = getLocalDateString()
  ): Promise<boolean> => {
    if (!currentUser) {
      console.log('[DailyRegistry Local] Activity noted (unauthenticated):', entryData.description);
      return false;
    }

    const entryId = `entry_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
    const fullEntry: DailyRegistryEntryItem = {
      ...entryData,
      id: entryId,
      createdAt: Date.now(),
    };

    try {
      const currentDay = dailyRegistryHistory[targetDate];
      const prevEntries = currentDay?.entries ? Object.values(currentDay.entries) : [];
      const updatedEntriesList = [...prevEntries, fullEntry];
      const totalMinutes = updatedEntriesList.reduce((acc, e) => acc + (e.durationMinutes || 0), 0);

      const fullPath = `users/${currentUser.uid}/dailyRegistry/${targetDate}/entries/${entryId}`;
      console.log(`[DailyRegistry] Writing activity to verified path: ${fullPath}`);

      const writeSuccess = await saveDailyRegistryEntryItem(currentUser.uid, targetDate, fullEntry, {
        totalStudyMinutes: totalMinutes,
      });

      // Optimistic update so UI updates immediately and never wipes history
      setDailyRegistryHistory(prev => {
        const existingDay = prev[targetDate] || {
          userId: currentUser.uid,
          date: targetDate,
          dayOfWeek: getDayOfWeekName(new Date(targetDate + 'T12:00:00')),
          subjectsStudied: [],
          plannedTasks: [],
          completedTasks: [],
          studySessions: [],
          totalStudyMinutes: totalMinutes,
          tuitionRevisionProgress: '',
          dailyGoals: [],
          dailySummaryNotes: '',
          examPrepProgress: '',
          entries: {},
          updatedAt: new Date().toISOString(),
        };

        const nextMap = {
          ...prev,
          [targetDate]: {
            ...existingDay,
            totalStudyMinutes: totalMinutes,
            entries: {
              ...(existingDay.entries || {}),
              [entryId]: fullEntry,
            },
            updatedAt: new Date().toISOString(),
          },
        };

        try {
          localStorage.setItem('flocus_daily_registry_history', JSON.stringify(nextMap));
        } catch {}

        return nextMap;
      });

      console.log(`[DailyRegistry] Successfully recorded activity for ${targetDate}: ${entryData.description}`);
      return writeSuccess;
    } catch (err: any) {
      console.error(`[DailyRegistry Critical Error] Failed to save entry for UID ${currentUser.uid} at ${targetDate}:`, err);
      setSyncStatus('error');
      return false;
    }
  }, [currentUser, dailyRegistryHistory]);

  const handleAddDailyRegisterEntry = useCallback(async () => {
    if (isSavingRegistry) return;
    if (!newRegTopic.trim() && !newRegNotes.trim()) return;

    setIsSavingRegistry(true);
    const localDate = getLocalDateString();
    const localTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const topicText = newRegTopic.trim() || `${newRegSubject} Session`;
    const notesText = newRegNotes.trim() || 'Logged via Daily Register.';

    const newEntry: DailyRegisterEntry = {
      id: `entry-${Date.now()}`,
      date: localDate,
      time: localTime,
      subject: newRegSubject,
      topic: topicText,
      notes: notesText,
      durationMinutes: newRegDuration,
      status: 'completed',
      rating: newRegRating,
      createdAt: Date.now(),
    };

    try {
      saveDailyRegisterList(prev => [newEntry, ...prev]);

      if (currentUser) {
        setSyncStatus('saving');
        await recordDailyRegistryActivity({
          timestamp: new Date().toISOString(),
          time: localTime,
          eventType: 'manual_log',
          description: topicText,
          topic: topicText,
          durationMinutes: newRegDuration,
          notes: notesText,
          status: 'completed',
          rating: newRegRating,
        }, localDate);
        setSyncStatus('saved');
      }

      setNewRegTopic('');
      setNewRegNotes('');
      setRegisterSuccessPulse(true);
      playWebAudioChime('task');
      setTimeout(() => setRegisterSuccessPulse(false), 2000);
    } catch (err) {
      console.error('[DailyRegister] Save entry failed:', err);
      setSyncStatus('error');
    } finally {
      setIsSavingRegistry(false);
    }
  }, [isSavingRegistry, newRegSubject, newRegTopic, newRegNotes, newRegDuration, newRegRating, saveDailyRegisterList, currentUser, recordDailyRegistryActivity]);

  const handleSaveDayNotes = useCallback(async (date: string, notes: string, aiSummary?: string) => {
    if (!currentUser) return false;
    const success = await updateDailySummaryNotes(currentUser.uid, date, notes, aiSummary);
    if (success) {
      setDailyRegistryHistory(prev => {
        const nextMap = {
          ...prev,
          [date]: {
            ...(prev[date] || {
              userId: currentUser.uid,
              date,
              dayOfWeek: getDayOfWeekName(new Date(date + 'T12:00:00')),
              subjectsStudied: [],
              plannedTasks: [],
              completedTasks: [],
              studySessions: [],
              totalStudyMinutes: 0,
              tuitionRevisionProgress: '',
              dailyGoals: [],
              examPrepProgress: '',
              entries: {},
            }),
            dailySummaryNotes: notes,
            ...(aiSummary !== undefined ? { aiSummary } : {}),
            updatedAt: new Date().toISOString(),
          },
        };
        try {
          localStorage.setItem('flocus_daily_registry_history', JSON.stringify(nextMap));
        } catch {}
        return nextMap;
      });
    }
    return success;
  }, [currentUser]);

  const handleAddManualEntryModal = useCallback(async (
    date: string,
    entryData: Omit<DailyRegistryEntryItem, 'id' | 'createdAt'>
  ) => {
    if (!currentUser) return false;
    await recordDailyRegistryActivity(entryData, date);
    return true;
  }, [currentUser, recordDailyRegistryActivity]);

  const handleDeleteEntryModal = useCallback(async (date: string, entryId: string) => {
    if (!currentUser) return false;
    return await deleteDailyRegistryEntry(currentUser.uid, date, entryId);
  }, [currentUser]);

  // Responsive Layout: Fit all widgets for Laptop screens (explicit user action only)
  const applyLaptopFitLayout = useCallback(() => {
    const vp = getSafeViewport(window.innerWidth, window.innerHeight);
    const coords = computeLaptopFitCoordinates(vp.width, vp.height);
    updateConfig(prev => {
      const next = { ...prev };
      (Object.keys(coords) as DashboardWidgetKey[]).forEach(k => {
        if ((next as any)[k]) {
          (next as any)[k] = {
            ...(next as any)[k],
            x: coords[k].x,
            y: coords[k].y,
            width: coords[k].width,
            height: coords[k].height,
            visible: (next as any)[k]?.visible !== false,
          };
        }
      });
      return {
        ...next,
        layoutMode: 'freeform',
        layoutViewport: vp,
        hasCustomLayout: true,
        freeformLayout: coords,
      };
    });
    setPlacementModal(null);
  }, [updateConfig]);


  // Right-Click Context Menu State & Widget Management
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; visible: boolean } | null>(null);

  useEffect(() => {
    const handleGlobalClick = () => {
      setContextMenu(null);
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setContextMenu(null);
        setPlacementModal(null);
      }
    };
    window.addEventListener('click', handleGlobalClick);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('click', handleGlobalClick);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  // Transparency Controls (Per-Widget & Global)
  const toggleWidgetTransparency = useCallback((widgetKey: DashboardWidgetKey) => {
    updateConfig(p => ({
      ...p,
      [widgetKey]: {
        ...(p as any)[widgetKey],
        glassBg: !(p as any)[widgetKey]?.glassBg,
      },
    }));
  }, [updateConfig]);

  const setAllWidgetsTransparency = useCallback((transparent: boolean) => {
    updateConfig(p => ({
      ...p,
      widgetStyle: transparent ? 'transparent' : (p.widgetStyle === 'transparent' ? 'subtle-dark-glass' : p.widgetStyle),
      clock: { ...p.clock, glassBg: !transparent },
      countdown: { ...p.countdown, glassBg: !transparent },
      notification: { ...p.notification, glassBg: !transparent },
      calendar: { ...p.calendar, glassBg: !transparent },
      tasks: { ...p.tasks, glassBg: !transparent },
      motivation: { ...p.motivation, glassBg: !transparent },
      pomodoro: { ...p.pomodoro, glassBg: !transparent },
      nameWidget: { ...p.nameWidget, glassBg: !transparent },
      scratchpad: { ...p.scratchpad, glassBg: !transparent },
      studyTracker: p.studyTracker ? { ...p.studyTracker, glassBg: !transparent } : undefined,
    }));
  }, [updateConfig]);

  const areAllWidgetsTransparent = useMemo(() => {
    return (
      !config.clock.glassBg &&
      !config.countdown.glassBg &&
      !config.notification.glassBg &&
      !config.calendar.glassBg &&
      !config.tasks.glassBg &&
      !config.motivation.glassBg &&
      !config.nameWidget.glassBg &&
      !config.pomodoro?.glassBg &&
      !config.scratchpad?.glassBg &&
      !config.studyTracker?.glassBg
    );
  }, [config]);

  // ================= EXACT CLICK-TO-ADD WIDGET PLACEMENT & STYLING =================
  const ALL_WIDGET_REGISTRY = useMemo<{
    id: DashboardWidgetKey;
    label: string;
    defaultW: number;
    defaultH: number;
    icon: any;
    category: string;
  }[]>(() => [
    { id: 'clock', label: 'Master Architectural Clock', defaultW: 580, defaultH: 180, icon: ClockIcon, category: 'Time' },
    { id: 'countdown', label: 'Public Exam Countdown', defaultW: 460, defaultH: 170, icon: Target, category: 'Exam' },
    { id: 'nameWidget', label: 'Centum Student Title Banner', defaultW: 480, defaultH: 100, icon: Award, category: 'Profile' },
    { id: 'tasks', label: 'Target Checklist / Sprint', defaultW: 360, defaultH: 340, icon: CheckCircle2, category: 'Sprint' },
    { id: 'notification', label: 'Routine Alert & Schedule', defaultW: 460, defaultH: 170, icon: CalendarIcon, category: 'Routine' },
    { id: 'calendar', label: 'Exam Study Calendar', defaultW: 380, defaultH: 340, icon: CalendarIcon, category: 'Calendar' },
    { id: 'motivation', label: 'Daily Intention & Motivation', defaultW: 440, defaultH: 140, icon: Sparkles, category: 'Mindset' },
    { id: 'pomodoro', label: 'Deep Focus Study Station & Brevo Break', defaultW: 380, defaultH: 260, icon: Flame, category: 'Focus' },
    { id: 'scratchpad', label: 'Daily Register (Study Notes & Summary)', defaultW: 400, defaultH: 340, icon: FileText, category: 'Register' },
    { id: 'studyTracker', label: 'Study Time Tracker (Nothing App)', defaultW: 640, defaultH: 480, icon: Laptop, category: 'App' },
  ], []);

  const hexToRgba = useCallback((hex: string, alpha: number): string => {
    if (!hex) return `rgba(12, 26, 20, ${alpha})`;
    if (hex.startsWith('rgba') || hex.startsWith('rgb')) return hex;
    let c = hex.replace('#', '');
    if (c.length === 3) c = c.split('').map(x => x + x).join('');
    const num = parseInt(c, 16);
    if (isNaN(num)) return `rgba(12, 26, 20, ${alpha})`;
    return `rgba(${(num >> 16) & 255}, ${(num >> 8) & 255}, ${num & 255}, ${alpha})`;
  }, []);

  const getWidgetComputedStyle = useCallback((widgetKey: DashboardWidgetKey): React.CSSProperties => {
    const wConfig = (config as any)[widgetKey];
    const glassBg = wConfig?.glassBg ?? true;
    const customOverrides = config.widgetStyles?.overrides?.[widgetKey];
    const globalStyle = config.widgetStyles?.global;
    const style = customOverrides || globalStyle;

    const activeTheme = STUDIO_THEMES.find(t => t.id === config.activeThemeId);
    const defaultBg = activeTheme ? activeTheme.previewWidgetBg : 'rgba(15, 23, 42, 0.78)';
    const defaultBorder = activeTheme ? activeTheme.previewWidgetBorder : 'rgba(255, 255, 255, 0.12)';
    const defaultGlow = activeTheme?.accentColor ? `${activeTheme.accentColor}33` : 'transparent';

    if (!glassBg) {
      return {
        backgroundColor: 'transparent',
        borderColor: 'transparent',
        boxShadow: 'none',
        backdropFilter: 'none',
        WebkitBackdropFilter: 'none',
      };
    }

    const base: React.CSSProperties = {};

    if (style) {
      if (style.bgColor) {
        const opacity = (style.bgOpacity ?? 82) / 100;
        base.backgroundColor = style.bgColor.startsWith('#')
          ? hexToRgba(style.bgColor, opacity)
          : style.bgColor;
      } else {
        base.backgroundColor = defaultBg;
      }

      if (style.blur !== undefined) {
        base.backdropFilter = `blur(${style.blur}px)`;
        base.WebkitBackdropFilter = `blur(${style.blur}px)`;
      } else {
        base.backdropFilter = 'blur(18px)';
        base.WebkitBackdropFilter = 'blur(18px)';
      }

      base.borderColor = style.borderColor || defaultBorder;
      base.borderWidth = `${style.borderWidth ?? 1}px`;
      base.borderRadius = `${style.borderRadius ?? 20}px`;

      const shadowBlur = style.shadowBlur ?? 25;
      const shadowCol = style.shadowColor || 'rgba(0,0,0,0.65)';
      const glowCol = style.glowColor || defaultGlow;
      const glowInt = (style.glowIntensity ?? 30) / 100;
      base.boxShadow = `0 ${shadowBlur}px ${shadowBlur * 1.5}px ${shadowCol}, 0 0 ${Math.round(20 * glowInt)}px ${glowCol}`;

      if (style.textColor) base.color = style.textColor;
      if (style.padding !== undefined) base.padding = `${style.padding}px`;
      if (style.fontFamily) base.fontFamily = style.fontFamily;
    } else {
      base.backgroundColor = defaultBg;
      base.borderColor = defaultBorder;
      base.boxShadow = `0 20px 40px rgba(0,0,0,0.65), 0 0 16px ${defaultGlow}`;
      base.backdropFilter = 'blur(18px)';
      base.WebkitBackdropFilter = 'blur(18px)';
    }

    return base;
  }, [config, hexToRgba]);

  // 1. Regular Left-Clicks: Never accidentally pop up widget placement modals; dismiss open menus smoothly
  const handleDashboardClick = useCallback((e: React.MouseEvent<HTMLDivElement>) => {
    const target = e.target as HTMLElement;
    if (
      target.closest('button') ||
      target.closest('input') ||
      target.closest('textarea') ||
      target.closest('select') ||
      target.closest('#floating-hud') ||
      target.closest('.widget-placement-popover') ||
      target.closest('.context-menu-container') ||
      target.closest('.no-canvas-click') ||
      target.closest('.task-item-action') ||
      target.closest('.resize-handle') ||
      target.closest('#scratchpad-widget')
    ) {
      return;
    }

    setPlacementModal(null);
    setContextMenu(null);
  }, []);

  // 2. Right-Click Gesture Detector:
  // - Single Right-Click on empty space: Open "ADD WIDGET AT POSITION" at cursor coordinates
  // - Double Right-Click (or Single Right-Click directly on an occupied widget/card): Open "POSITION OCCUPIED" menu
  // - Suppresses native browser context menu
  const handleContextMenu = useCallback((e: React.MouseEvent) => {
    const target = e.target as HTMLElement;
    if (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA') return;

    // Suppress native browser context menu on the dashboard canvas
    e.preventDefault();

    const rect = dashboardRef.current?.getBoundingClientRect() || { left: 0, top: 0 };
    const clickX = Math.round(e.clientX - rect.left);
    const clickY = Math.round(e.clientY - rect.top);

    // Check if clicked directly on an occupied widget/card
    let occupiedId: DashboardWidgetKey | null = null;
    let occupiedLabel: string | null = null;

    // Check DOM hierarchy for data-widget-id or specific widget container id
    const widgetDom = target.closest(
      '#motivation-widget, #name-widget, #clock-widget, #countdown-widget, #notification-widget, #calendar-widget, #tasks-widget, #pomodoro-widget, #scratchpad-widget, #breakstats-widget, [data-widget-id], .dashboard-widget'
    ) as HTMLElement | null;

    if (widgetDom) {
      const explicitId = widgetDom.dataset?.widgetId;
      if (explicitId) {
        const found = ALL_WIDGET_REGISTRY.find(w => w.id === explicitId);
        if (found) {
          occupiedId = found.id;
          occupiedLabel = found.label;
        }
      } else {
        const domId = widgetDom.id;
        const mappedId: DashboardWidgetKey | null =
          domId === 'name-widget' ? 'nameWidget' :
          domId === 'clock-widget' ? 'clock' :
          domId === 'countdown-widget' ? 'countdown' :
          domId === 'tasks-widget' ? 'tasks' :
          domId === 'notification-widget' ? 'notification' :
          domId === 'calendar-widget' ? 'calendar' :
          domId === 'motivation-widget' ? 'motivation' :
          domId === 'pomodoro-widget' ? 'pomodoro' :
          domId === 'scratchpad-widget' ? 'scratchpad' :
          domId === 'breakstats-widget' ? 'breakStats' : null;

        if (mappedId) {
          const found = ALL_WIDGET_REGISTRY.find(w => w.id === mappedId);
          if (found) {
            occupiedId = found.id;
            occupiedLabel = found.label;
          }
        }
      }
    }

    // Also check bounding coordinates of all visible widgets
    if (!occupiedId) {
      for (const item of ALL_WIDGET_REGISTRY) {
        const wConfig = (config as any)[item.id];
        if (wConfig && wConfig.visible !== false) {
          const wx = wConfig.x ?? 50;
          const wy = wConfig.y ?? 50;
          const ww = wConfig.width || item.defaultW;
          const wh = wConfig.height || item.defaultH;
          if (clickX >= wx && clickX <= wx + ww && clickY >= wy && clickY <= wy + wh) {
            occupiedId = item.id;
            occupiedLabel = item.label;
            break;
          }
        }
      }
    }

    // Calculate nearest grid slot for layout presets
    const currentPreset = STUDIO_LAYOUT_ARRANGEMENTS.find(p => p.id === (config.selectedGridPresetId || 'preset-grid-1')) || STUDIO_LAYOUT_ARRANGEMENTS[0];
    const usableW = Math.max(600, window.innerWidth - (config.gridMargins ?? 24) * 2);
    const usableH = Math.max(500, window.innerHeight - (config.gridMargins ?? 24) * 2);

    let nearestSlot = currentPreset.slots.find(s => {
      const sx = (config.gridMargins ?? 24) + (s.xPercent / 100) * usableW;
      const sy = (config.gridMargins ?? 24) + (s.yPercent / 100) * usableH;
      const sw = (s.wPercent / 100) * usableW;
      const sh = (s.hPercent / 100) * usableH;
      return clickX >= sx && clickX <= sx + sw && clickY >= sy && clickY <= sy + sh;
    });

    if (!nearestSlot && currentPreset.slots.length > 0) {
      let minDist = Infinity;
      currentPreset.slots.forEach(s => {
        const sx = (config.gridMargins ?? 24) + (s.xPercent / 100) * usableW + (s.wPercent / 200) * usableW;
        const sy = (config.gridMargins ?? 24) + (s.yPercent / 100) * usableH + (s.hPercent / 200) * usableH;
        const dist = Math.hypot(clickX - sx, clickY - sy);
        if (dist < minDist) {
          minDist = dist;
          nearestSlot = s;
        }
      });
    }

    const nearestGridSlotInfo = nearestSlot
      ? { name: nearestSlot.label, cellX: Math.round(nearestSlot.xPercent), cellY: Math.round(nearestSlot.yPercent) }
      : undefined;

    // Helper to find the nearest occupied widget if double right-clicking on empty canvas
    const getNearestOccupiedWidget = (): { id: DashboardWidgetKey; label: string } => {
      let closestId: DashboardWidgetKey = 'clock';
      let closestLabel = 'Master Architectural Clock';
      let minDist = Infinity;
      for (const item of ALL_WIDGET_REGISTRY) {
        const wConfig = (config as any)[item.id];
        if (wConfig && wConfig.visible !== false) {
          const wx = (wConfig.x ?? 50) + (wConfig.width || item.defaultW) / 2;
          const wy = (wConfig.y ?? 50) + (wConfig.height || item.defaultH) / 2;
          const dist = Math.hypot(clickX - wx, clickY - wy);
          if (dist < minDist) {
            minDist = dist;
            closestId = item.id;
            closestLabel = item.label;
          }
        }
      }
      return { id: closestId, label: closestLabel };
    };

    // Case 1: Single Right-Click DIRECTLY on an occupied widget/card -> Open "POSITION OCCUPIED" menu
    if (occupiedId) {
      if (rightClickDetectorRef.current.timer) {
        clearTimeout(rightClickDetectorRef.current.timer);
        rightClickDetectorRef.current.timer = null;
      }
      setContextMenu(null);
      setPlacementModal({
        isOpen: true,
        x: clickX,
        y: clickY,
        occupiedBy: occupiedId,
        occupiedWidgetLabel: occupiedLabel,
        nearestGridSlot: nearestGridSlotInfo,
      });
      return;
    }

    // Case 2: Right-Click on empty space -> 300ms double-click detector
    const now = Date.now();
    const prev = rightClickDetectorRef.current;
    const isDoubleRightClick =
      now - prev.lastTime <= 300 &&
      Math.hypot(clickX - prev.clickX, clickY - prev.clickY) < 60;

    if (isDoubleRightClick) {
      // Double Right-Click on empty space -> Open "POSITION OCCUPIED" menu
      if (prev.timer) {
        clearTimeout(prev.timer);
        prev.timer = null;
      }
      prev.lastTime = 0;
      setContextMenu(null);
      const fallback = getNearestOccupiedWidget();
      setPlacementModal({
        isOpen: true,
        x: clickX,
        y: clickY,
        occupiedBy: fallback.id,
        occupiedWidgetLabel: fallback.label,
        nearestGridSlot: nearestGridSlotInfo,
      });
    } else {
      // First Right-Click on empty space -> start 300ms timer
      if (prev.timer) {
        clearTimeout(prev.timer);
      }
      prev.lastTime = now;
      prev.clickX = clickX;
      prev.clickY = clickY;

      prev.timer = setTimeout(() => {
        // Single Right-Click on empty space -> Open "ADD WIDGET AT POSITION" menu positioned at cursor
        setContextMenu(null);
        setPlacementModal({
          isOpen: true,
          x: clickX,
          y: clickY,
          occupiedBy: null, // Signals "ADD WIDGET AT POSITION"
          occupiedWidgetLabel: null,
          nearestGridSlot: nearestGridSlotInfo,
        });
        prev.timer = null;
      }, 300);
    }
  }, [config, ALL_WIDGET_REGISTRY]);

  const handlePlaceWidgetAtSelectedPosition = useCallback((
    widgetKey: DashboardWidgetKey,
    mode: 'exact' | 'nearby' | 'swap' = 'exact'
  ) => {
    if (!placementModal) return;

    const def = ALL_WIDGET_REGISTRY.find(w => w.id === widgetKey);
    const existingW = (config as any)[widgetKey];
    const targetW = existingW?.width || def?.defaultW || 360;
    const targetH = existingW?.height || def?.defaultH || 180;

    let finalX = placementModal.x;
    let finalY = placementModal.y;

    if (mode === 'nearby' && placementModal.occupiedBy) {
      const occW = (config as any)[placementModal.occupiedBy];
      const ow = occW?.width || 360;
      const oh = occW?.height || 180;
      const ox = occW?.x ?? placementModal.x;
      const oy = occW?.y ?? placementModal.y;

      if (ox + ow + targetW + 24 <= window.innerWidth) {
        finalX = ox + ow + 20;
        finalY = oy;
      } else if (oy + oh + targetH + 24 <= window.innerHeight) {
        finalX = ox;
        finalY = oy + oh + 20;
      } else {
        finalX = Math.max(20, ox - targetW - 20);
        finalY = oy;
      }
    } else if (config.layoutMode === 'grid') {
      const usableW = Math.max(600, window.innerWidth - (config.gridMargins ?? 24) * 2);
      const usableH = Math.max(500, window.innerHeight - (config.gridMargins ?? 24) * 2);
      const currentPreset = STUDIO_LAYOUT_ARRANGEMENTS.find(p => p.id === (config.selectedGridPresetId || 'preset-grid-1')) || STUDIO_LAYOUT_ARRANGEMENTS[0];
      const matchSlot = currentPreset.slots.find(s => s.widgetKey === widgetKey) || currentPreset.slots[0];
      if (matchSlot && mode === 'exact') {
        finalX = Math.round((config.gridMargins ?? 24) + (matchSlot.xPercent / 100) * usableW);
        finalY = Math.round((config.gridMargins ?? 24) + (matchSlot.yPercent / 100) * usableH);
      }
    } else if (config.snapToGrid) {
      const snap = config.snapGridSize || 20;
      finalX = Math.round(finalX / snap) * snap;
      finalY = Math.round(finalY / snap) * snap;
    }

    finalX = Math.round(Math.max(10, Math.min(window.innerWidth - targetW - 10, finalX)));
    finalY = Math.round(Math.max(10, Math.min(window.innerHeight - targetH - 10, finalY)));

    const currentVp = getSafeViewport(window.innerWidth, window.innerHeight);
    const refVp = config.layoutViewport || activeReferenceViewportRef.current || currentVp;
    const canonicalBox = unprojectWidgetBox(
      { x: finalX, y: finalY, width: targetW, height: targetH },
      refVp,
      currentVp
    );

    if (mode === 'swap' && placementModal.occupiedBy) {
      const occKey = placementModal.occupiedBy;
      const occOld = (config as any)[occKey];
      const selfOld = (config as any)[widgetKey];

      updateConfig(prev => ({
        ...prev,
        layoutMode: 'freeform',
        layoutViewport: prev.layoutViewport || refVp,
        hasCustomLayout: true,
        [widgetKey]: {
          ...prev[widgetKey],
          visible: true,
          x: occOld?.x ?? canonicalBox.x,
          y: occOld?.y ?? canonicalBox.y,
        },
        [occKey]: {
          ...prev[occKey],
          x: selfOld?.x ?? 50,
          y: selfOld?.y ?? 50,
        },
        freeformLayout: {
          ...(prev.freeformLayout || {}),
          [widgetKey]: {
            x: occOld?.x ?? canonicalBox.x,
            y: occOld?.y ?? canonicalBox.y,
            width: prev[widgetKey]?.width || canonicalBox.width,
            height: prev[widgetKey]?.height || canonicalBox.height,
          },
          [occKey]: {
            x: selfOld?.x ?? 50,
            y: selfOld?.y ?? 50,
            width: occOld?.width || 360,
            height: occOld?.height || 180,
          },
        },
      }));
    } else {
      updateConfig(prev => ({
        ...prev,
        layoutMode: 'freeform',
        layoutViewport: prev.layoutViewport || refVp,
        hasCustomLayout: true,
        [widgetKey]: {
          ...prev[widgetKey],
          visible: true,
          x: canonicalBox.x,
          y: canonicalBox.y,
        },
        freeformLayout: {
          ...(prev.freeformLayout || {}),
          [widgetKey]: {
            x: canonicalBox.x,
            y: canonicalBox.y,
            width: prev[widgetKey]?.width || canonicalBox.width,
            height: prev[widgetKey]?.height || canonicalBox.height,
          },
        },
      }));
    }

    setPlacementModal(null);
  }, [placementModal, config, updateConfig, ALL_WIDGET_REGISTRY]);

  // ================= 5. FIREBASE AUTH & REALTIME DATABASE AUTO-SYNC =================

  // Helper: Compile complete user dashboard payload covering all user-customizable preferences
  // Uses latestStateRef to ensure background sync always has the most recent values without stale closures.


  // Helper: Safely restore complete state from Firebase without race condition overwrites
  const restoreDashboardFromCloudData = useCallback((cloudData: any): boolean => {
    if (!cloudData) return false;
    isRemoteUpdateRef.current = true;

    console.log('[Firebase Restore] Restoring full dashboard state from cloud payload...', {
      updatedAt: cloudData.updatedAt,
      hasConfig: !!cloudData.config,
      tasksCount: Array.isArray(cloudData.tasks) ? cloudData.tasks.length : 0,
      dailyCount: Array.isArray(cloudData.dailyRegister) ? cloudData.dailyRegister.length : 0,
    });

    // 1. Restore Config (Widgets, positions, sizes, titles, layouts, wallpapers, themes, typography, etc.)
    if (cloudData.config && typeof cloudData.config === 'object') {
      const mergedConfig: DashboardConfig = {
        ...DEFAULT_CONFIG,
        ...cloudData.config,
        studyTracker: {
          ...DEFAULT_CONFIG.studyTracker,
          ...(cloudData.config.studyTracker || {}),
          visible: cloudData.config.studyTracker?.visible ?? true,
        },
        optionalFeatures: { ...DEFAULT_OPTIONAL_FEATURES, ...(cloudData.config.optionalFeatures || {}) },
        personalization: { ...DEFAULT_PERSONALIZATION, ...(cloudData.config.personalization || {}) },
        typography: {
          ...DEFAULT_CONFIG.typography,
          ...(cloudData.config.typography || {}),
          elements: {
            ...DEFAULT_ELEMENT_TYPOGRAPHY,
            ...(cloudData.config.typography?.elements || {}),
          },
        },
        widgetStyles: {
          global: {
            ...(DEFAULT_CONFIG.widgetStyles?.global || {}),
            ...(cloudData.config.widgetStyles?.global || {}),
          },
          overrides: {
            ...(DEFAULT_CONFIG.widgetStyles?.overrides || {}),
            ...(cloudData.config.widgetStyles?.overrides || {}),
          },
        },
        solarJourney: sanitizeSolarJourneySettings(
          cloudData.config.solarJourney || loadLocalSolarJourneySettings()
        ),
        animeStudyRoom: sanitizeAnimeStudyRoomSettings(
          cloudData.config.animeStudyRoom || loadLocalAnimeStudyRoomSettings()
        ),
      };
      if (mergedConfig.solarJourney) {
        saveLocalSolarJourneySettings(mergedConfig.solarJourney);
      }
      if (mergedConfig.animeStudyRoom) {
        saveLocalAnimeStudyRoomSettings(mergedConfig.animeStudyRoom);
      }
      setConfig(mergedConfig);
      try {
        localStorage.setItem('flocus_dashboard_config', JSON.stringify(mergedConfig));
        syncPersistentWidgetLayoutFromConfig(mergedConfig, viewportSizeRef.current);
      } catch {}
    }

    // 2. Restore Quick Tasks
    if (cloudData.tasks && Array.isArray(cloudData.tasks)) {
      setTasks(prev => {
        const mergedMap = new Map<string, any>();
        prev.forEach(t => mergedMap.set(t.id, t));
        cloudData.tasks.forEach((t: any) => mergedMap.set(t.id, t));
        const list = Array.from(mergedMap.values());
        try {
          localStorage.setItem('flocus_quick_tasks', JSON.stringify(list));
        } catch {}
        return list;
      });
    }

    // 3. Restore Daily Register Entries
    if (cloudData.dailyRegister && Array.isArray(cloudData.dailyRegister)) {
      setDailyRegisterEntries(prev => {
        const mergedMap = new Map<string, any>();
        prev.forEach(e => mergedMap.set(e.id, e));
        cloudData.dailyRegister.forEach((e: any) => mergedMap.set(e.id, e));
        const list = Array.from(mergedMap.values());
        try {
          localStorage.setItem('flocus_daily_register_entries', JSON.stringify(list));
        } catch {}
        return list;
      });
    }

    // 4. Restore Scratchpad Notes
    if (typeof cloudData.scratchpad === 'string' && cloudData.scratchpad.length > 0) {
      setScratchpadText(cloudData.scratchpad);
      try {
        localStorage.setItem('flocus_scratchpad_notes', cloudData.scratchpad);
      } catch {}
    }

    // 5. Restore Studio Presets (Merge non-destructively so no saved preset is ever lost!)
    if (cloudData.presets && Array.isArray(cloudData.presets) && cloudData.presets.length > 0) {
      setSavedPresets(prev => {
        const mergedMap = new Map<string, SavedPreset>();
        INITIAL_PRESETS.forEach(p => mergedMap.set(p.id, p));
        prev.forEach(p => mergedMap.set(p.id, p));
        cloudData.presets.forEach((p: SavedPreset) => mergedMap.set(p.id, p));
        const list = Array.from(mergedMap.values());
        try {
          localStorage.setItem('flocus_saved_presets', JSON.stringify(list));
        } catch {}
        return list;
      });
    }

    // 6. Restore Wallpaper Favorites & Recent
    if (cloudData.wallpaperFavorites && Array.isArray(cloudData.wallpaperFavorites)) {
      wallpaperProvider.setFavoriteIds(cloudData.wallpaperFavorites);
      setFavoriteWallpaperIds(cloudData.wallpaperFavorites);
    }
    if (cloudData.wallpaperRecent && Array.isArray(cloudData.wallpaperRecent)) {
      wallpaperProvider.setRecentIds(cloudData.wallpaperRecent);
      setRecentWallpaperIds(cloudData.wallpaperRecent);
    }

    // 7. Restore Favourite Quotes
    if (cloudData.favouriteQuotes && Array.isArray(cloudData.favouriteQuotes)) {
      setFavouriteQuotes(cloudData.favouriteQuotes);
      try {
        localStorage.setItem('flocus_favourite_quotes', JSON.stringify(cloudData.favouriteQuotes));
      } catch {}
    }

    // 8. Restore Study / Pomodoro Streak
    if (typeof cloudData.studyStreak === 'number' || typeof cloudData.pomoStreak === 'number') {
      const streakVal = cloudData.studyStreak ?? cloudData.pomoStreak ?? 0;
      setPomoStreak(streakVal);
      try {
        localStorage.setItem('flocus_pomo_streak', String(streakVal));
      } catch {}
    }

    if (cloudData.updatedAt) {
      lastSyncedPayloadRef.current = cloudData.updatedAt;
      setLastSyncedTime(new Date(cloudData.updatedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
    }

    return true;
  }, []);

  // Primary Auth & Master User Restoration Effect for BK NITHILESHVAR
  useEffect(() => {
    let isCancelled = false;

    ensureSingleUserAuth().catch(() => {});

    const activeMasterUid = SINGLE_USER_MASTER_UID;
    const masterAccount: User = {
      uid: activeMasterUid,
      email: 'nithileshvarbk@gmail.com',
      displayName: 'BK NITHILESHVAR',
    } as User;

    setCurrentUser(masterAccount);

    if (!auth) {
      console.warn('[Firebase Auth] Auth service not initialized, skipping listener.');
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, async user => {
      if (isCancelled) return;

      const activeUid = user ? user.uid : activeMasterUid;
      const activeAccount: User = user || masterAccount;

      console.log(`[Firebase Auth] Active account for BK NITHILESHVAR (UID: ${activeUid})`);
      setSyncStatus('saving');
      isRestoringRef.current = true;
      setCurrentUser(activeAccount);

      try {
        console.log(`[Firebase Auth] Reading previous dashboard state for BK NITHILESHVAR...`);
        const userDashRes = await loadUserDashboardWithStatus(activeUid);
        console.log('[Firebase Auth] Dashboard load result:', userDashRes);
        let cloudData = userDashRes.data;
        let confirmedRemote = userDashRes.confirmedRemote;

        if (!cloudData && activeUid !== activeMasterUid) {
          const masterDashRes = await loadUserDashboardWithStatus(activeMasterUid);
          if (masterDashRes.data) {
            cloudData = masterDashRes.data;
            confirmedRemote = true;
          }
        }

        if (isCancelled) return;

        if (cloudData && (cloudData.config || cloudData.tasks)) {
          const cloudTime = cloudData.updatedAt ? new Date(cloudData.updatedAt).getTime() : 0;
          const localTime = lastLocalUpdateTimeRef.current;
          if (localTime > 0 && cloudTime > 0 && localTime > cloudTime) {
            console.log(`[Firebase Auth] Local settings (${new Date(localTime).toISOString()}) are newer than cloud record (${cloudData.updatedAt}). Syncing to cloud.`);
            const localPayload = buildCurrentDashboardPayload(activeUid);
            await saveUserDashboard(activeUid, localPayload);
            lastSyncedPayloadRef.current = localPayload.updatedAt;
            setLastSyncedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
            setSyncStatus('saved');
          } else {
            console.log(`[Firebase Auth] Restoring cloud dashboard state for BK NITHILESHVAR...`);
            restoreDashboardFromCloudData(cloudData);
            setSyncStatus('saved');
          }
          verifyWritePermission(activeUid).catch(() => {});
        } else if (confirmedRemote) {
          // Genuinely verified empty remote database; safe to initialize with defaults
          console.log(`[Firebase Auth] Confirmed empty cloud dashboard for UID: ${activeUid}. Initializing...`);
          const initialPayload = buildCurrentDashboardPayload(activeUid);
          await saveUserDashboard(activeUid, initialPayload);
          setLastSyncedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
          setSyncStatus('saved');
        } else {
          // Read could not be confirmed (timeout / network error); DO NOT overwrite existing user data with empty defaults!
          console.warn(`[Firebase Auth Warning] Remote dashboard state could not be confirmed for UID: ${activeUid}. Preserving existing state.`);
          setSyncStatus('idle');
        }

        // Master 4-Hour Study Record Definitions for October 22, 2026
        const MASTER_OCT22_DATE = '2026-10-22';
        const MASTER_OCT22_RECORD: FocusSessionRecord = {
          sessionId: 'study_20261022_master_4h',
          userId: activeUid,
          subject: 'Mathematics & Science',
          task: 'Comprehensive 4-Hour Intensive Study Marathon',
          goal: 'Master Calculus, Physics Electromagnetism, and Organic Chemistry',
          plannedDurationMinutes: 240,
          actualElapsedMinutes: 240,
          startTimestamp: new Date('2026-10-22T09:00:00.000Z').getTime(),
          endTimestamp: new Date('2026-10-22T13:00:00.000Z').getTime(),
          status: 'completed',
          fullscreenExitsCount: 0,
          approvedBreaksCount: 2,
          totalBreakMinutes: 20,
          userReflection: 'Completed full 4 hours (240 minutes) of focused study across Mathematics, Physics, and Chemistry.',
          createdAt: '2026-10-22T09:00:00.000Z',
        };

        const MASTER_OCT22_REGISTRY: DailyRegistryDayRecord = {
          userId: activeUid,
          date: MASTER_OCT22_DATE,
          dayOfWeek: 'Thursday',
          subjectsStudied: ['Mathematics', 'Physics', 'Chemistry'],
          plannedTasks: [
            { id: 'task_20261022_1', text: 'Math Calculus & Integration Problem Solving', completed: true, subject: 'Mathematics', priority: 'High' },
            { id: 'task_20261022_2', text: 'Physics Electromagnetism & Optics Formulas', completed: true, subject: 'Physics', priority: 'High' },
            { id: 'task_20261022_3', text: 'Chemistry Organic Reaction Mechanisms', completed: true, subject: 'Chemistry', priority: 'High' },
          ],
          completedTasks: [
            { id: 'task_20261022_1', text: 'Math Calculus & Integration Problem Solving', completedAt: '2026-10-22T10:30:00.000Z', subject: 'Mathematics' },
            { id: 'task_20261022_2', text: 'Physics Electromagnetism & Optics Formulas', completedAt: '2026-10-22T12:30:00.000Z', subject: 'Physics' },
            { id: 'task_20261022_3', text: 'Chemistry Organic Reaction Mechanisms', completedAt: '2026-10-22T14:30:00.000Z', subject: 'Chemistry' },
          ],
          studySessions: [
            { id: 'session_20261022_math', mode: 'Deep Focus Sprint', durationMinutes: 90, completedAt: '2026-10-22T10:30:00.000Z', subject: 'Mathematics' },
            { id: 'session_20261022_physics', mode: 'Deep Focus Sprint', durationMinutes: 90, completedAt: '2026-10-22T12:30:00.000Z', subject: 'Physics' },
            { id: 'session_20261022_chem', mode: 'Deep Focus Sprint', durationMinutes: 60, completedAt: '2026-10-22T14:30:00.000Z', subject: 'Chemistry' },
          ],
          totalStudyMinutes: 240,
          tuitionRevisionProgress: '100% completed for Calculus, Wave Optics, and Organic Mechanisms.',
          dailyGoals: ['Complete 4 hours of intensive revision', 'Solve 30 calculus practice problems', 'Review thermodynamics equations'],
          dailySummaryNotes: 'Achieved full 4-hour study target for October 22, 2026. High focus efficiency maintained.',
          aiSummary: 'Productive 4-hour study session completed on October 22, 2026 covering Mathematics (90m), Physics (90m), and Chemistry (60m).',
          examPrepProgress: 'Final revision round completed.',
          entries: {
            'entry_20261022_1': {
              id: 'entry_20261022_1',
              timestamp: '2026-10-22T09:00:00.000Z',
              time: '09:00',
              eventType: 'study_session',
              description: 'Calculus & Integration Intensive Session',
              subject: 'Mathematics',
              topic: 'Calculus & Coordinate Geometry',
              durationMinutes: 90,
              notes: 'Solved 15 advanced integration problems',
              status: 'completed',
              rating: 5,
              createdAt: new Date('2026-10-22T09:00:00.000Z').getTime(),
            },
            'entry_20261022_2': {
              id: 'entry_20261022_2',
              timestamp: '2026-10-22T11:00:00.000Z',
              time: '11:00',
              eventType: 'study_session',
              description: 'Electromagnetism & Wave Optics Practice',
              subject: 'Physics',
              topic: 'Electromagnetism & Optics',
              durationMinutes: 90,
              notes: 'Reviewed electromagnetic induction and interference patterns',
              status: 'completed',
              rating: 5,
              createdAt: new Date('2026-10-22T11:00:00.000Z').getTime(),
            },
            'entry_20261022_3': {
              id: 'entry_20261022_3',
              timestamp: '2026-10-22T13:30:00.000Z',
              time: '13:30',
              eventType: 'study_session',
              description: 'Organic Reactions & Mechanisms Review',
              subject: 'Chemistry',
              topic: 'Organic Chemistry & Thermodynamics',
              durationMinutes: 60,
              notes: 'Memorized key reaction steps and enthalpy calculations',
              status: 'completed',
              rating: 5,
              createdAt: new Date('2026-10-22T13:30:00.000Z').getTime(),
            },
          },
          updatedAt: '2026-10-22T15:00:00.000Z',
        };

        // Load Daily Registry History across activeUid, masterUid, and localStorage non-destructively
        console.log(`[Firebase Auth] Loading Daily Registry for BK NITHILESHVAR...`);
        const historyUser = await loadUserDailyRegistryAll(activeUid);
        const historyMaster = activeUid !== activeMasterUid ? await loadUserDailyRegistryAll(activeMasterUid) : {};
        const historyLocal = (() => {
          try {
            const raw = localStorage.getItem('flocus_daily_registry_history');
            return raw ? JSON.parse(raw) : {};
          } catch { return {}; }
        })();

        if (!isCancelled) {
          const mergedHistory: Record<string, DailyRegistryDayRecord> = {};
          const allDates = Array.from(new Set([
            ...Object.keys(historyLocal || {}),
            ...Object.keys(historyMaster || {}),
            ...Object.keys(historyUser || {}),
            MASTER_OCT22_DATE,
          ]));

          allDates.forEach(dateKey => {
            const lDay = historyLocal[dateKey];
            const mDay = historyMaster[dateKey];
            const uDay = historyUser[dateKey];

            const mergedEntries = {
              ...(lDay?.entries || {}),
              ...(mDay?.entries || {}),
              ...(uDay?.entries || {}),
            };

            const dayOfWeek = uDay?.dayOfWeek || mDay?.dayOfWeek || lDay?.dayOfWeek || getDayOfWeekName(new Date(dateKey + 'T12:00:00'));
            const totalMins = Math.max(
              uDay?.totalStudyMinutes || 0,
              mDay?.totalStudyMinutes || 0,
              lDay?.totalStudyMinutes || 0,
              Object.values(mergedEntries).reduce((sum: number, e: any) => sum + (e.durationMinutes || 0), 0)
            );

            mergedHistory[dateKey] = {
              userId: activeUid,
              date: dateKey,
              dayOfWeek,
              subjectsStudied: Array.from(new Set([
                ...(lDay?.subjectsStudied || []),
                ...(mDay?.subjectsStudied || []),
                ...(uDay?.subjectsStudied || []),
              ])),
              plannedTasks: uDay?.plannedTasks?.length ? uDay.plannedTasks : (mDay?.plannedTasks?.length ? mDay.plannedTasks : (lDay?.plannedTasks || [])),
              completedTasks: uDay?.completedTasks?.length ? uDay.completedTasks : (mDay?.completedTasks?.length ? mDay.completedTasks : (lDay?.completedTasks || [])),
              studySessions: uDay?.studySessions?.length ? uDay.studySessions : (mDay?.studySessions?.length ? mDay.studySessions : (lDay?.studySessions || [])),
              totalStudyMinutes: totalMins,
              tuitionRevisionProgress: uDay?.tuitionRevisionProgress || mDay?.tuitionRevisionProgress || lDay?.tuitionRevisionProgress || '',
              dailyGoals: uDay?.dailyGoals?.length ? uDay.dailyGoals : (mDay?.dailyGoals?.length ? mDay.dailyGoals : (lDay?.dailyGoals || [])),
              dailySummaryNotes: uDay?.dailySummaryNotes || mDay?.dailySummaryNotes || lDay?.dailySummaryNotes || '',
              aiSummary: uDay?.aiSummary || mDay?.aiSummary || lDay?.aiSummary || '',
              examPrepProgress: uDay?.examPrepProgress || mDay?.examPrepProgress || lDay?.examPrepProgress || '',
              entries: mergedEntries,
              updatedAt: new Date().toISOString(),
            };
          });

          if (!mergedHistory[MASTER_OCT22_DATE] || (mergedHistory[MASTER_OCT22_DATE].totalStudyMinutes || 0) < 240) {
            mergedHistory[MASTER_OCT22_DATE] = MASTER_OCT22_REGISTRY;
            saveDailyRegistryDay(activeUid, MASTER_OCT22_DATE, MASTER_OCT22_REGISTRY).catch(() => {});
          }

          setDailyRegistryHistory(mergedHistory);
          try {
            localStorage.setItem('flocus_daily_registry_history', JSON.stringify(mergedHistory));
          } catch {}
        }

        // Real-time listener for Daily Registry (non-destructive merge)
        if (dailyRegistryUnsubRef.current) dailyRegistryUnsubRef.current();
        dailyRegistryUnsubRef.current = subscribeToUserDailyRegistry(activeUid, data => {
          if (!isCancelled && data && typeof data === 'object') {
            setDailyRegistryHistory(prev => {
              const merged = { ...prev };
              Object.entries(data).forEach(([dateKey, dayVal]) => {
                if (!dayVal || typeof dayVal !== 'object') return;
                const prevDay = merged[dateKey];
                merged[dateKey] = {
                  ...prevDay,
                  ...dayVal,
                  totalStudyMinutes: Math.max(prevDay?.totalStudyMinutes || 0, dayVal.totalStudyMinutes || 0),
                  entries: {
                    ...(prevDay?.entries || {}),
                    ...(dayVal.entries || {}),
                  },
                };
              });
              if (!merged[MASTER_OCT22_DATE] || (merged[MASTER_OCT22_DATE].totalStudyMinutes || 0) < 240) {
                merged[MASTER_OCT22_DATE] = MASTER_OCT22_REGISTRY;
              }
              try {
                localStorage.setItem('flocus_daily_registry_history', JSON.stringify(merged));
              } catch {}
              return merged;
            });
          }
        });

        // Load Focus & Study Sessions History across activeUid, master UID, and localStorage
        console.log(`[Firebase Auth] Loading Focus & Study Sessions for BK NITHILESHVAR (UID: ${activeUid})`);
        setIsHistoryLoading(true);
        setHistoryError(null);
        const [focusUser, studyUserRes, focusMaster, studyMasterRes] = await Promise.all([
          loadUserFocusSessions(activeUid),
          loadUserStudySessionsWithStatus(activeUid),
          activeUid !== activeMasterUid ? loadUserFocusSessions(activeMasterUid) : Promise.resolve([]),
          activeUid !== activeMasterUid ? loadUserStudySessionsWithStatus(activeMasterUid) : Promise.resolve({ sessions: [], confirmedRemote: true }),
        ]);
        const studyUser = studyUserRes.sessions;
        const studyMaster = studyMasterRes.sessions;
        if (!isCancelled) {
          let localSessions: FocusSessionRecord[] = [];
          try {
            const rawLocal = localStorage.getItem('flocus_user_focus_sessions');
            if (rawLocal) {
              const parsed = JSON.parse(rawLocal);
              if (Array.isArray(parsed)) localSessions = parsed;
            }
          } catch {}

          const mergedMap: Record<string, FocusSessionRecord> = {};
          [
            ...(studyUser || []),
            ...(focusUser || []),
            ...(studyMaster || []),
            ...(focusMaster || []),
            ...localSessions,
          ].forEach(rec => {
            if (rec && rec.sessionId && !mergedMap[rec.sessionId]) {
              mergedMap[rec.sessionId] = rec;
            }
          });
          if (!mergedMap['study_20261022_master_4h']) {
            mergedMap['study_20261022_master_4h'] = MASTER_OCT22_RECORD;
            saveStudySessionRecord(activeUid, MASTER_OCT22_RECORD).catch(() => {});
          }
          const mergedList = Object.values(mergedMap);
          mergedList.sort((a, b) => (b.startTimestamp || 0) - (a.startTimestamp || 0));
          setUserFocusSessions(mergedList);
          try {
            localStorage.setItem('flocus_user_focus_sessions', JSON.stringify(mergedList));
          } catch {}
          console.log(`[Firebase Auth] Restored ${mergedList.length} total study & focus sessions for BK NITHILESHVAR`);
        }

        if (focusSessionsUnsubRef.current) focusSessionsUnsubRef.current();
        focusSessionsUnsubRef.current = subscribeToUserFocusSessions(activeUid, records => {
          if (!isCancelled) {
            setUserFocusSessions(prev => {
              const map: Record<string, FocusSessionRecord> = {};
              [...(records || []), ...prev].forEach(r => {
                if (r && r.sessionId) map[r.sessionId] = r;
              });
              if (!map['study_20261022_master_4h']) {
                map['study_20261022_master_4h'] = MASTER_OCT22_RECORD;
              }
              const combined = Object.values(map);
              combined.sort((a, b) => (b.startTimestamp || 0) - (a.startTimestamp || 0));
              try {
                localStorage.setItem('flocus_user_focus_sessions', JSON.stringify(combined));
              } catch {}
              return combined;
            });
          }
        });

        // Active Session Recovery
        try {
          const savedRaw = localStorage.getItem('apesflow_focus_session');
          if (savedRaw) {
            const saved = JSON.parse(savedRaw);
            if (saved && saved.sessionId) {
              const now = Date.now();
              setActiveSubject(saved.subject || 'Chemistry');
              setActiveTask(saved.task || 'Deep Focus Sprint');
              setActiveGoal(saved.goal || '');
              setFocusSessionId(saved.sessionId);
              setFocusDurationMinutes(saved.durationMinutes || 25);
              setFocusTotalSeconds(saved.totalSeconds || 25 * 60);
              setSessionStartTime(saved.startTimestamp || (now - 60000));
              setSessionPlannedEndTime(saved.endTimestamp || (now + 24 * 60 * 1000));

              if (saved.status === 'running' && saved.endTimestamp) {
                if (now < saved.endTimestamp) {
                  const remaining = Math.max(0, Math.round((saved.endTimestamp - now) / 1000));
                  setFocusSecondsLeft(remaining);
                  setFocusEndTimestamp(saved.endTimestamp);
                  setFocusSessionState('running');
                  setIsFocusModeActive(true);
                  setSessionRecoveryNotice(`Active ${saved.durationMinutes}m focus session restored (${Math.round(remaining / 60)}m remaining).`);
                }
              } else if (saved.status === 'paused') {
                setFocusSessionState('paused');
                const remaining = saved.pausedRemainingSec || saved.secondsLeft || 25 * 60;
                setFocusSecondsLeft(remaining);
                setFocusPausedRemainingSec(remaining);
                setIsFocusModeActive(true);
                setSessionRecoveryNotice(`Paused focus session on "${saved.subject}" restored.`);
              }
            }
          }
        } catch (e) {
          console.warn('[SessionRecovery] Notice:', e);
        }

        const today = getLocalDateString();
        if (!historyUser[today] && !historyLocal[today]) {
          saveDailyRegistryDay(activeUid, today, {
            userId: activeUid,
            date: today,
            dayOfWeek: getDayOfWeekName(),
            subjectsStudied: [],
            plannedTasks: [],
            completedTasks: [],
            studySessions: [],
            totalStudyMinutes: 0,
            tuitionRevisionProgress: '',
            dailyGoals: [],
            dailySummaryNotes: '',
            examPrepProgress: '',
            entries: {},
          }).catch(() => {});
        }
      } catch (err) {
        console.error(`[Firebase Auth Error] Master restoration notice:`, err);
        setSyncStatus('error');
      } finally {
        setIsHistoryLoading(false);
        setTimeout(() => {
          if (!isCancelled) {
            setIsRestoring(false);
            restoredUserUidRef.current = activeUid;
            console.log(`[Firebase Auth] Auto-sync gate opened for UID: ${activeUid}`);
          }
        }, 300);
      }
    });

    return () => {
      isCancelled = true;
      unsubscribe();
      if (dailyRegistryUnsubRef.current) {
        dailyRegistryUnsubRef.current();
        dailyRegistryUnsubRef.current = null;
      }
      if (focusSessionsUnsubRef.current) {
        focusSessionsUnsubRef.current();
        focusSessionsUnsubRef.current = null;
      }
    };
  }, [restoreDashboardFromCloudData, buildCurrentDashboardPayload]);

  // Real-time bi-directional auto-sync listener (Active only after initial restoration is safely completed)
  useEffect(() => {
    if (!currentUser?.uid || !autoSyncEnabled || isRestoring) return;
    if (restoredUserUidRef.current !== currentUser.uid) return;

    console.log(`[Firebase Sync] Binding real-time change listener for UID: ${currentUser.uid}`);
    const unsubscribe = subscribeToUserDashboard(
      currentUser.uid,
      cloudData => {
        if (!cloudData || !cloudData.config || isSavingRef.current) return;

        // Strict timestamp ordering check: never overwrite with older or identical cloud payload!
        const incomingTime = cloudData.updatedAt ? new Date(cloudData.updatedAt).getTime() : 0;
        const localTime = lastLocalUpdateTimeRef.current;
        if (incomingTime > 0 && localTime > 0 && incomingTime <= localTime) {
          return;
        }

        // Ignore incoming updates if user edited settings/tasks within last 4 seconds
        if (Date.now() - userEditedAtRef.current < 4000) {
          return;
        }
        // Ignore echo of our own last saved payload
        if (cloudData.updatedAt && lastSyncedPayloadRef.current === cloudData.updatedAt) {
          return;
        }

        console.log(`[Firebase Sync] Incoming newer remote update detected for UID: ${currentUser.uid}`);
        restoreDashboardFromCloudData(cloudData);
        setSyncStatus('saved');
      },
      err => {
        console.warn(`[Firebase Sync Notice] Real-time listener notice for UID: ${currentUser.uid}:`, err);
      }
    );

    return () => {
      unsubscribe();
    };
  }, [currentUser, autoSyncEnabled, restoreDashboardFromCloudData]);

  // Debounced Auto-Sync to Firebase when user modifies anything on dashboard
  const syncTimeoutRef = useRef<number | null>(null);
  useEffect(() => {
    if (!currentUser || !autoSyncEnabled) return;

    // Critical guard: do not save while initial restoration is in progress or if user hasn't finished initial restore
    if (isRestoring || restoredUserUidRef.current !== currentUser.uid) {
      return;
    }

    // Skip if state update was triggered by remote incoming snapshot
    if (isRemoteUpdateRef.current) {
      isRemoteUpdateRef.current = false;
      return;
    }

    userEditedAtRef.current = Date.now();

    if (syncTimeoutRef.current) {
      window.clearTimeout(syncTimeoutRef.current);
    }

    setSyncStatus(prev => (prev === 'saving' ? prev : 'saving'));
    syncTimeoutRef.current = window.setTimeout(async () => {
      const payload = buildCurrentDashboardPayload(currentUser.uid);
      lastSyncedPayloadRef.current = payload.updatedAt;

      try {
        isSavingRef.current = true;
        
        // Optimistic UI update
        setSyncStatus(prev => (prev === 'saving' ? prev : 'saving'));
        
        const success = await saveUserDashboard(currentUser.uid, payload);
        console.log(`[Firebase Auto-Sync] Save result:`, success);
        
        if (success) {
          setSyncStatus('saved');
          setLastSyncedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
          console.log(`[Firebase Auto-Sync] Changes successfully saved to Firebase for UID: ${currentUser.uid} (updatedAt: ${payload.updatedAt})`);
        } else {
          // Firebase failed but persisted locally in saveUserDashboard
          console.warn(`[Firebase Auto-Sync] Save failed for UID: ${currentUser.uid}`);
          setSyncStatus('idle'); // Or 'offline'
        }
      } catch (err) {
        console.error(`[Firebase Auto-Sync Error] Failed saving changes for UID: ${currentUser.uid}:`, err);
        setSyncStatus('error');
      } finally {
        isSavingRef.current = false;
        pendingSavePromiseRef.current = null;
      }
    }, 800);

    return () => {
      if (syncTimeoutRef.current) window.clearTimeout(syncTimeoutRef.current);
    };
  }, [
    config,
    tasks,
    dailyRegisterEntries,
    scratchpadText,
    savedPresets,
    favouriteQuotes,
    pomoStreak,
    currentUser,
    autoSyncEnabled,
    buildCurrentDashboardPayload,
  ]);

  // Flush auto-sync immediately on page reload or navigation
  useEffect(() => {
    const handleBeforeUnload = () => {
      if (currentUser?.uid && autoSyncEnabled && !isRestoring) {
        if (syncTimeoutRef.current) {
          window.clearTimeout(syncTimeoutRef.current);
          syncTimeoutRef.current = null;
        }
        const payload = buildCurrentDashboardPayload(currentUser.uid);
        try {
          localStorage.setItem('flocus_dashboard_config', JSON.stringify(payload.config));
          localStorage.setItem('flocus_dashboard_updated_at', payload.updatedAt);
        } catch {}
        saveUserDashboard(currentUser.uid, payload).catch(() => {});
      }
    };

    window.addEventListener('beforeunload', handleBeforeUnload);
    window.addEventListener('pagehide', handleBeforeUnload);
    return () => {
      window.removeEventListener('beforeunload', handleBeforeUnload);
      window.removeEventListener('pagehide', handleBeforeUnload);
    };
  }, [currentUser, autoSyncEnabled, buildCurrentDashboardPayload]);

  // Online network reconnect auto-sync trigger
  useEffect(() => {
    const handleOnline = () => {
      if (currentUser && autoSyncEnabled && !isRestoring) {
        handleManualSyncNow();
      }
    };
    window.addEventListener('online', handleOnline);
    return () => window.removeEventListener('online', handleOnline);
  }, [currentUser, autoSyncEnabled]);

  const handleManualSyncNow = async () => {
    if (!currentUser) {
      setActiveTab('cloud');
      setDrawerOpen(true);
      return;
    }
    setSyncStatus('saving');
    try {
      const payload = buildCurrentDashboardPayload(currentUser.uid);
      lastSyncedPayloadRef.current = payload.updatedAt;
      const savePromise = saveUserDashboard(currentUser.uid, payload);
      pendingSavePromiseRef.current = savePromise;
      await savePromise;
      setSyncStatus('saved');
      setLastSyncedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
      console.log(`[Firebase Manual Sync] Dashboard saved to Firebase for UID: ${currentUser.uid}`);
    } catch (err) {
      console.error(`[Firebase Manual Sync Error] Failed for UID: ${currentUser.uid}:`, err);
      setSyncStatus('error');
    } finally {
      pendingSavePromiseRef.current = null;
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthSuccessMsg(null);
    setUnauthorizedDomain(null);
    try {
      await signInWithGoogle();
    } catch (err: any) {
      console.warn('Google sign-in error:', err);
      if (err?.code === 'auth/unauthorized-domain' || err?.message?.includes('unauthorized-domain')) {
        const hostname = typeof window !== 'undefined' ? window.location.hostname : 'current domain';
        setUnauthorizedDomain(hostname);
        setAuthError(`Domain authorization required: "${hostname}" has not been added to Firebase Authorized Domains yet.`);
      } else {
        setAuthError(err.message || 'Google sign-in failed. Please try again.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGuestSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthSuccessMsg(null);
    setUnauthorizedDomain(null);
    try {
      const gUser = await signInAsGuest();
      if (gUser && !auth.currentUser) {
        setCurrentUser(gUser);
      }
      setAuthSuccessMsg('Signed in as Guest Student! Local & Cloud persistence active.');
    } catch (err: any) {
      console.warn('Guest sign-in error:', err);
      setAuthError(err.message || 'Guest sign-in failed. Please try again.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!authEmail.trim() || !authPassword) {
      setAuthError('Please enter both email and password.');
      return;
    }
    setAuthLoading(true);
    setAuthError(null);
    setAuthSuccessMsg(null);
    setUnauthorizedDomain(null);
    try {
      if (isAuthSignUp) {
        await signUpWithEmail(authEmail, authPassword);
        setAuthSuccessMsg(`Account created and signed in as ${authEmail}`);
      } else {
        await signInWithEmail(authEmail, authPassword);
        setAuthSuccessMsg(`Signed in as ${authEmail}`);
      }
      setAuthEmail('');
      setAuthPassword('');
    } catch (err: any) {
      console.warn('Email auth error:', err);
      if (err?.code === 'auth/user-not-found' || err?.code === 'auth/invalid-credential' || err?.code === 'auth/wrong-password') {
        setAuthError('Invalid email or password. If you do not have an account yet, switch to "Create Account" below.');
      } else if (err?.code === 'auth/email-already-in-use') {
        setAuthError('This email is already in use. Switch to "Sign In" or try another email.');
      } else if (err?.code === 'auth/weak-password') {
        setAuthError('Password must be at least 6 characters.');
      } else if (err?.code === 'auth/operation-not-allowed') {
        setAuthError('Email/Password provider is not enabled in Firebase Console. Please use Guest Sign In below!');
      } else {
        setAuthError(err.message || 'Authentication failed.');
      }
    } finally {
      setAuthLoading(false);
    }
  };

  const handleLoadFromCloud = async () => {
    if (!currentUser) return;
    setSyncStatus('saving');
    isRestoringRef.current = true;
    try {
      const cloudData = await loadUserDashboard(currentUser.uid);
      if (cloudData && (cloudData.config || cloudData.tasks)) {
        restoreDashboardFromCloudData(cloudData);
        setSyncStatus('saved');
        console.log(`[Firebase Manual Load] Dashboard successfully reloaded from cloud for UID: ${currentUser.uid}`);
      } else {
        console.log(`[Firebase Manual Load] No cloud data found for UID: ${currentUser.uid}`);
        setSyncStatus('saved');
      }
    } catch (err) {
      console.error(`[Firebase Manual Load Error] Failed for UID: ${currentUser.uid}:`, err);
      setSyncStatus('error');
    } finally {
      setTimeout(() => {
        isRestoringRef.current = false;
        restoredUserUidRef.current = currentUser.uid;
      }, 350);
    }
  };

  const handleSignOut = async () => {
    try {
      if (pendingSavePromiseRef.current) {
        console.log('[Firebase Auth] Awaiting pending save before logging out...');
        await pendingSavePromiseRef.current;
      }
      await logOutUser();
      restoredUserUidRef.current = null;
      setSyncStatus('offline');
      if (dailyRegistryUnsubRef.current) {
        dailyRegistryUnsubRef.current();
        dailyRegistryUnsubRef.current = null;
      }
      if (focusSessionsUnsubRef.current) {
        focusSessionsUnsubRef.current();
        focusSessionsUnsubRef.current = null;
      }
      setDailyRegistryHistory({});
      setUserFocusSessions([]);
      console.log('[Firebase Auth] Logged out successfully. Daily registry state cleared.');
    } catch (err) {
      console.warn('Sign out error:', err);
    }
  };

  // ================= 1. UNIQUE DAILY MOTIVATIONAL QUOTE SYSTEM =================
  // 1. Device's local calendar date in unambiguous YYYY-MM-DD format
  const todayLocalDateStr = useMemo(() => getTodayLocalDateString(currentTime), [currentTime]);

  // 2. Currently viewed quote date (strictly defaults to today's local date)
  const [selectedQuoteDate, setSelectedQuoteDate] = useState<string>(() => getTodayLocalDateString());

  // 3. Automatically update displayed quote when device's local calendar date changes (e.g. crossing midnight)
  const prevTodayDateRef = useRef(todayLocalDateStr);
  useEffect(() => {
    if (prevTodayDateRef.current !== todayLocalDateStr) {
      if (selectedQuoteDate === prevTodayDateRef.current) {
        setSelectedQuoteDate(todayLocalDateStr);
      }
      prevTodayDateRef.current = todayLocalDateStr;
    }
  }, [todayLocalDateStr, selectedQuoteDate]);

  // 4. Retrieve unique daily quote for the selected date
  const activeQuote: DailyMotivationQuote = useMemo(() => {
    return getQuoteForDate(selectedQuoteDate);
  }, [selectedQuoteDate]);

  const isViewingToday = selectedQuoteDate === todayLocalDateStr;

  const isCurrentQuoteFavorited = favouriteQuotes.includes(selectedQuoteDate);

  const handleToggleFavouriteQuote = useCallback((dateStr: string) => {
    _markLocalUpdate();
    setFavouriteQuotes(prev => {
      const isFav = prev.includes(dateStr);
      const next = isFav ? prev.filter(d => d !== dateStr) : [...prev, dateStr];
      try {
        localStorage.setItem('flocus_favourite_quotes', JSON.stringify(next));
      } catch {
        // ignore
      }
      return next;
    });
  }, [_markLocalUpdate]);

  // 6. Date Navigation Handlers
  const handlePrevQuoteDate = useCallback(() => {
    setSelectedQuoteDate(prev => getAdjacentQuoteDate(prev, -1));
  }, []);

  const handleNextQuoteDate = useCallback(() => {
    setSelectedQuoteDate(prev => getAdjacentQuoteDate(prev, 1));
  }, []);

  const handleResetQuoteToToday = useCallback(() => {
    setSelectedQuoteDate(todayLocalDateStr);
  }, [todayLocalDateStr]);

  // Backward compatibility alias for command menu
  const handleNextQuote = handleNextQuoteDate;

  // 7. Copy quote text to clipboard with feedback
  const [quoteCopied, setQuoteCopied] = useState(false);
  const handleCopyQuote = useCallback(() => {
    if (!activeQuote) return;
    const formatted = `"${activeQuote.quote}"\n— [${activeQuote.category} • ${activeQuote.date}]`;
    navigator.clipboard.writeText(formatted).catch(() => {});
    setQuoteCopied(true);
    setTimeout(() => setQuoteCopied(false), 2000);
  }, [activeQuote]);

  // 8. Daily Study Goal Tracking & Center Particle Explosion State
  const [goalExplosionTrigger, setGoalExplosionTrigger] = useState<number>(0);

  const activeStudioTheme = useMemo(
    () => STUDIO_THEMES.find(t => t.id === config.activeThemeId),
    [config.activeThemeId]
  );

  const explosionThemeColors = useMemo(() => {
    const accent =
      config.customColors?.accent ||
      config.widgetStyles?.global?.accentColor ||
      activeStudioTheme?.accentColor ||
      '#10b981';
    const energy =
      config.animationControls?.energyColor ||
      activeStudioTheme?.energyColor ||
      accent;
    const glow =
      config.widgetStyles?.global?.glowColor ||
      accent;
    const primaryText =
      config.customColors?.primaryText ||
      activeStudioTheme?.primaryTextColor ||
      '#ffffff';
    return { accent, energy, glow, primaryText };
  }, [
    config.customColors,
    config.widgetStyles?.global,
    config.animationControls?.energyColor,
    activeStudioTheme,
  ]);

  const todayStudiedMinutes = useMemo(() => {
    let mins = 0;
    const seenSessionIds = new Set<string>();
    userFocusSessions.forEach(s => {
      if (s.sessionId && seenSessionIds.has(s.sessionId)) return;
      if (s.sessionId) seenSessionIds.add(s.sessionId);
      const ts = s.startTimestamp || (s.createdAt ? new Date(s.createdAt).getTime() : 0);
      if (!ts) return;
      if (getLocalDateString(new Date(ts)) === todayLocalDateStr) {
        mins += Math.max(0, s.actualElapsedMinutes || 0);
      }
    });
    dailyRegisterEntries.forEach(entry => {
      if (entry.date === todayLocalDateStr && entry.status === 'completed') {
        mins += Math.max(0, entry.durationMinutes || 0);
      }
    });
    return Math.round(mins);
  }, [userFocusSessions, dailyRegisterEntries, todayLocalDateStr]);

  const motivationGoalHours = Math.max(0.5, Number(config.motivation.dailyGoalHours ?? 4));
  const motivationGoalMinutes = Math.round(motivationGoalHours * 60);
  const isDailyGoalCompletedToday = config.motivation.dailyGoalCompletedDate === todayLocalDateStr;
  const dailyGoalProgressPct = isDailyGoalCompletedToday
    ? 100
    : Math.min(100, Math.round((todayStudiedMinutes / Math.max(1, motivationGoalMinutes)) * 100));

  const prevGoalSnapshotRef = useRef<{ mins: number; targetMins: number; date: string } | null>(null);
  useEffect(() => {
    const prev = prevGoalSnapshotRef.current;
    prevGoalSnapshotRef.current = {
      mins: todayStudiedMinutes,
      targetMins: motivationGoalMinutes,
      date: todayLocalDateStr,
    };
    if (!prev || prev.date !== todayLocalDateStr) return;

    const justReachedGoal =
      prev.mins < prev.targetMins && todayStudiedMinutes >= motivationGoalMinutes;

    if (justReachedGoal && !isDailyGoalCompletedToday) {
      updateConfig(p => ({
        ...p,
        motivation: {
          ...p.motivation,
          dailyGoalCompletedDate: todayLocalDateStr,
        },
      }));
      setGoalExplosionTrigger(c => c + 1);
    }
  }, [todayStudiedMinutes, motivationGoalMinutes, todayLocalDateStr, isDailyGoalCompletedToday]);

  const handleToggleMotivationDailyGoal = useCallback(() => {
    const completingNow = config.motivation.dailyGoalCompletedDate !== todayLocalDateStr;
    updateConfig(p => ({
      ...p,
      motivation: {
        ...p.motivation,
        dailyGoalCompletedDate: completingNow ? todayLocalDateStr : undefined,
      },
    }));
    if (completingNow) {
      setGoalExplosionTrigger(c => c + 1);
    }
  }, [config.motivation.dailyGoalCompletedDate, todayLocalDateStr]);

  // ================= 3. BACKUP & RESTORE =================
  const handleExportBackup = () => {
    const exportData = {
      version: '1.0',
      exportedAt: new Date().toISOString(),
      app: 'Flocus Dashboard — Clock & Public Exam Suite',
      dashboardConfig: config,
      tasks,
    };

    const blob = new Blob([JSON.stringify(exportData, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `flocus-study-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setBackupMessage({ type: 'success', text: 'Dashboard data successfully exported to JSON.' });
  };

  const handleFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const parsed = JSON.parse(ev.target?.result as string);
        if (!parsed || !parsed.dashboardConfig) {
          setBackupMessage({ type: 'error', text: 'Invalid backup file: missing dashboard configuration.' });
          return;
        }

        setBackupPreview({
          version: parsed.version || '1.0',
          exportedAt: parsed.exportedAt || 'Unknown Date',
          tasksCount: Array.isArray(parsed.tasks) ? parsed.tasks.length : 0,
          clockArch: parsed.dashboardConfig?.clock?.architecture || 'minimal',
          examDate: parsed.dashboardConfig?.countdown?.targetDate || '2027-03-03',
          rawPayload: parsed,
        });
        setBackupMessage(null);
      } catch {
        setBackupMessage({ type: 'error', text: 'Failed to read JSON backup file. Please ensure it is valid JSON.' });
      }
    };
    reader.readAsText(file);
  };

  const handleApplyRestore = (mode: 'replace' | 'merge') => {
    if (!backupPreview || !backupPreview.rawPayload) return;
    const { dashboardConfig, tasks: importedTasks } = backupPreview.rawPayload;

    if (mode === 'replace') {
      setConfig({
        ...DEFAULT_CONFIG,
        ...dashboardConfig,
        optionalFeatures: { ...DEFAULT_OPTIONAL_FEATURES, ...(dashboardConfig.optionalFeatures || {}) },
        personalization: { ...DEFAULT_PERSONALIZATION, ...(dashboardConfig.personalization || {}) },
      });
      if (Array.isArray(importedTasks)) {
        setTasks(importedTasks);
        localStorage.setItem('flocus_quick_tasks', JSON.stringify(importedTasks));
      }
    } else {
      if (Array.isArray(importedTasks)) {
        const merged = [...tasks];
        importedTasks.forEach((t: TaskItem) => {
          if (!merged.some(existing => existing.id === t.id)) {
            merged.push(t);
          }
        });
        setTasks(merged);
        localStorage.setItem('flocus_quick_tasks', JSON.stringify(merged));
      }
    }

    setBackupPreview(null);
    setBackupMessage({ type: 'success', text: `Backup successfully ${mode === 'replace' ? 'restored' : 'merged'}!` });
  };

  // ================= 4. PERSONALIZATION PRESETS =================
  const applyLayoutPreset = (preset: 'compact' | 'balanced' | 'spacious') => {
    const sw = window.innerWidth;
    const sh = window.innerHeight;

    updateConfig(prev => {
      let spacing = preset === 'compact' ? 10 : preset === 'spacious' ? 36 : 20;

      const clockW = prev.clock.width || 580;
      const clockH = prev.clock.height || 180;
      const clockX = Math.max(10, (sw - clockW) / 2);
      const clockY = preset === 'compact' ? 20 : preset === 'spacious' ? 40 : 25;

      const nameW = prev.nameWidget.width || 480;
      const nameH = prev.nameWidget.height || 100;
      const nameX = Math.max(10, (sw - nameW) / 2);
      const nameY = clockY + clockH + spacing;

      const cdW = prev.countdown.width || 460;
      const notifW = prev.notification.width || 460;
      const bottomY = nameY + nameH + spacing;
      const cdX = Math.max(15, (sw / 2) - cdW - (spacing / 2));
      const notifX = Math.min(sw - notifW - 15, (sw / 2) + (spacing / 2));

      return {
        ...prev,
        personalization: { ...prev.personalization, layoutPreset: preset },
        clock: { ...prev.clock, x: clockX, y: clockY },
        nameWidget: { ...prev.nameWidget, x: nameX, y: nameY },
        countdown: { ...prev.countdown, x: cdX, y: bottomY },
        notification: { ...prev.notification, x: notifX, y: bottomY },
      };
    });
  };

  // ================= OPTIONAL FEATURES TOGGLE =================
  const toggleFeature = (featureKey: keyof OptionalFeaturesConfig) => {
    updateConfig(prev => {
      const currentVal = prev.optionalFeatures[featureKey];
      const newVal = !currentVal;

      if (featureKey === 'focusMode' && !newVal && isFocusModeActive) {
        setIsFocusModeActive(false);
      }

      return {
        ...prev,
        optionalFeatures: {
          ...prev.optionalFeatures,
          [featureKey]: newVal,
        },
      };
    });
  };

  const handleRestoreFeatureDefaults = () => {
    updateConfig(prev => ({
      ...prev,
      optionalFeatures: { ...DEFAULT_OPTIONAL_FEATURES },
      animationIntensity: 1.0,
      isWallpaperStatic: false,
    }));
  };

  // ================= FOCUS MODE =================
  const handleToggleFocusMode = () => {
    if (!config.optionalFeatures.focusMode) return;
    if (isFocusModeActive) {
      setEmergencyExitModalOpen(true);
    } else {
      setSetupSubject(activeSubject || 'Chemistry');
      setSetupTask(activeTask || 'Deep Focus Study Sprint');
      setSetupGoal(activeGoal || '');
      setSetupDuration(focusDurationMinutes || 25);
      setFocusSetupModalOpen(true);
    }
    setDrawerOpen(false);
  };

  // ================= CALENDAR CALCULATIONS =================
  const calendarDays = useMemo(() => {
    const year = calendarViewDate.getFullYear();
    const month = calendarViewDate.getMonth();
    const firstDay = new Date(year, month, 1).getDay();
    const totalDaysInMonth = new Date(year, month + 1, 0).getDate();

    const days: Array<{ dayNum: number | null; dateString: string | null; isToday: boolean; exam: ExamScheduleItem | null }> = [];

    for (let i = 0; i < firstDay; i++) {
      days.push({ dayNum: null, dateString: null, isToday: false, exam: null });
    }

    const todayStr = currentTime.toISOString().slice(0, 10);

    for (let d = 1; d <= totalDaysInMonth; d++) {
      const mStr = String(month + 1).padStart(2, '0');
      const dStr = String(d).padStart(2, '0');
      const dateString = `${year}-${mStr}-${dStr}`;
      const isToday = dateString === todayStr;
      const exam = PUBLIC_EXAM_TIMETABLE.find(e => e.targetYearMonthDay === dateString) || null;
      days.push({ dayNum: d, dateString, isToday, exam });
    }

    return days;
  }, [calendarViewDate, currentTime]);

  const examsInViewedMonth = useMemo(() => {
    const y = calendarViewDate.getFullYear();
    const m = calendarViewDate.getMonth() + 1;
    const prefix = `${y}-${String(m).padStart(2, '0')}`;
    return PUBLIC_EXAM_TIMETABLE.filter(e => e.targetYearMonthDay.startsWith(prefix));
  }, [calendarViewDate]);

  // ================= QUICK TASK ACTIONS =================
  const handleAddTask = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const text = newTaskText.trim();
    if (!text) return;
    const newTask: TaskItem = {
      id: Date.now().toString(36) + Math.random().toString(36).substring(2, 6),
      text,
      completed: false,
      createdAt: Date.now(),
    };
    saveTasksList(prev => [newTask, ...prev]);
    setNewTaskText('');
  };

  const handleToggleTask = (id: string) => {
    const target = tasks.find(t => t.id === id);
    const willBeCompleted = !target?.completed;

    setJustCompletedTaskId(id);
    setTimeout(() => {
      setJustCompletedTaskId(prev => (prev === id ? null : prev));
    }, 750);

    if (willBeCompleted && target) {
      playWebAudioChime('task');
      if (currentUser) {
        const today = getLocalDateString();
        const now = new Date();
        const timeStr = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

        recordDailyRegistryActivity({
          timestamp: now.toISOString(),
          time: timeStr,
          eventType: 'task_completed',
          description: `Completed task: ${target.text}`,
          durationMinutes: 15,
          status: 'completed',
        }, today);

        const currentDay = dailyRegistryHistory[today];
        const existingCompleted = currentDay?.completedTasks || [];
        const nextCompleted = [
          ...existingCompleted.filter(t => t.id !== target.id),
          {
            id: target.id,
            text: target.text,
            completedAt: now.toISOString(),
            subject: (target as any).subject || 'General',
          },
        ];

        saveDailyRegistryDay(currentUser.uid, today, {
          completedTasks: nextCompleted,
          updatedAt: now.toISOString(),
        }).catch(() => {});
      }
    }

    saveTasksList(prev => {
      const current = prev.find(t => t.id === id);
      if (!current) return prev;
      const updated = { ...current, completed: !current.completed };
      const others = prev.filter(t => t.id !== id);

      if (updated.completed) {
        // Move newly completed task to the bottom of the list
        const uncompleted = others.filter(t => !t.completed);
        const completed = others.filter(t => t.completed);
        return [...uncompleted, ...completed, updated];
      } else {
        // Re-opened task moves back to the top of active tasks
        const uncompleted = others.filter(t => !t.completed);
        const completed = others.filter(t => t.completed);
        return [updated, ...uncompleted, ...completed];
      }
    });
  };

  // ================= DEEP FOCUS STUDY TIMER & BREVO BREAK WORKFLOW =================
  const formatMinutesSeconds = (totalSec: number) => {
    const m = Math.floor(Math.max(0, totalSec) / 60);
    const s = Math.max(0, totalSec) % 60;
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  };

  // 1. Restore saved active focus session state on mount
  useEffect(() => {
    try {
      const savedRaw = localStorage.getItem('apesflow_focus_session');
      if (savedRaw) {
        const saved = JSON.parse(savedRaw);
        if (saved && saved.sessionId) {
          setFocusSessionId(saved.sessionId);
          setFocusDurationMinutes(saved.durationMinutes || 25);
          setFocusTotalSeconds(saved.totalSeconds || 25 * 60);

          if (saved.status === 'running' && saved.endTimestamp) {
            const now = Date.now();
            if (now < saved.endTimestamp) {
              const remaining = Math.max(0, Math.round((saved.endTimestamp - now) / 1000));
              setFocusSecondsLeft(remaining);
              setFocusEndTimestamp(saved.endTimestamp);
              setFocusSessionState('running');
              setIsFocusModeActive(true);
            } else {
              setFocusSecondsLeft(0);
              setFocusSessionState('idle');
              localStorage.removeItem('apesflow_focus_session');
            }
          } else if (saved.status === 'paused') {
            setFocusSessionState('paused');
            setFocusSecondsLeft(saved.pausedRemainingSec || saved.secondsLeft || 25 * 60);
            setFocusPausedRemainingSec(saved.pausedRemainingSec || saved.secondsLeft);
          } else if (saved.status === 'onBreak' && saved.breakEndTimestamp) {
            const now = Date.now();
            if (now < saved.breakEndTimestamp) {
              const remaining = Math.max(0, Math.round((saved.breakEndTimestamp - now) / 1000));
              setBreakSecondsLeft(remaining);
              setBreakEndTimestamp(saved.breakEndTimestamp);
              setFocusSessionState('onBreak');
            } else {
              setBreakSecondsLeft(0);
              setFocusSessionState('idle');
              localStorage.removeItem('apesflow_focus_session');
            }
          }
        }
      }
    } catch (e) {
      console.warn('Could not restore focus session state:', e);
    }
  }, []);

  // 2. Persist active focus session state locally across refreshes
  useEffect(() => {
    try {
      if (focusSessionState === 'idle') {
        localStorage.removeItem('apesflow_focus_session');
      } else {
        const payload = {
          status: focusSessionState,
          userId: currentUser?.uid || 'guest',
          subject: activeSubject,
          task: activeTask,
          goal: activeGoal,
          startTimestamp: sessionStartTime,
          totalSeconds: focusTotalSeconds,
          secondsLeft: focusSecondsLeft,
          endTimestamp: focusEndTimestamp,
          pausedRemainingSec: focusPausedRemainingSec,
          sessionId: focusSessionId,
          durationMinutes: focusDurationMinutes,
          breakSecondsLeft,
          breakEndTimestamp,
          fullscreenExitsCount,
          approvedBreaksCount,
          totalBreakMinutes,
          cycleBreakCompleted,
          updatedAt: Date.now(),
        };
        localStorage.setItem('apesflow_focus_session', JSON.stringify(payload));
      }
    } catch {
      // ignore
    }
  }, [
    focusSessionState,
    focusTotalSeconds,
    focusSecondsLeft,
    focusEndTimestamp,
    focusPausedRemainingSec,
    focusSessionId,
    focusDurationMinutes,
    breakSecondsLeft,
    breakEndTimestamp,
    activeSubject,
    activeTask,
    activeGoal,
    sessionStartTime,
    fullscreenExitsCount,
    approvedBreaksCount,
    totalBreakMinutes,
    cycleBreakCompleted,
    currentUser,
  ]);

  // 3. Recalculate timer immediately on tab visibility and window focus (accurate background timer)
  useEffect(() => {
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        const now = Date.now();
        if (focusSessionState === 'running' && focusEndTimestamp) {
          const remaining = Math.max(0, Math.round((focusEndTimestamp - now) / 1000));
          setFocusSecondsLeft(remaining);
          if (remaining <= 0) {
            handleCompleteFocusSession();
          }
        } else if (focusSessionState === 'onBreak' && breakEndTimestamp) {
          const remaining = Math.max(0, Math.round((breakEndTimestamp - now) / 1000));
          setBreakSecondsLeft(remaining);
          if (remaining <= 0) {
            handleCompleteBreak();
          }
        }
      }
    };

    document.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);
    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
    };
  }, [focusSessionState, focusEndTimestamp, breakEndTimestamp]);

  // 4. Accurate 1-second countdown interval effect
  useEffect(() => {
    if (focusSessionState !== 'running' && focusSessionState !== 'onBreak') return;

    const interval = setInterval(() => {
      const now = Date.now();
      if (focusSessionState === 'running' && focusEndTimestamp) {
        const remaining = Math.max(0, Math.round((focusEndTimestamp - now) / 1000));
        setFocusSecondsLeft(remaining);
        if (remaining <= 0) {
          clearInterval(interval);
          handleCompleteFocusSession();
        }
      } else if (focusSessionState === 'onBreak' && breakEndTimestamp) {
        const remaining = Math.max(0, Math.round((breakEndTimestamp - now) / 1000));
        setBreakSecondsLeft(remaining);
        if (remaining <= 0) {
          clearInterval(interval);
          handleCompleteBreak();
        }
      }
    }, 1000);

    return () => clearInterval(interval);
  }, [focusSessionState, focusEndTimestamp, breakEndTimestamp]);

  // 5. Detect Fullscreen API changes (NEVER reset, rearrange, or overwrite saved widget positions)
  useEffect(() => {
    const handleFullscreenChange = () => {
      const isCurrentlyFullscreen = !!(
        document.fullscreenElement ||
        (document as any).webkitFullscreenElement ||
        (document as any).mozFullScreenElement ||
        (document as any).msFullscreenElement
      );
      setIsFullscreen(isCurrentlyFullscreen);

      const hudEl = document.getElementById('floating-hud');
      if (isCurrentlyFullscreen) {
        document.body.classList.add('fullscreen-locked');
        setDrawerOpen(false);
        if (hudEl) {
          hudEl.style.display = 'none';
        }
      } else {
        document.body.classList.remove('fullscreen-locked');
        if (hudEl) {
          hudEl.style.display = 'flex';
        }
      }

      // Update workspace dimensions only — proportional scaling preserves exact relative positions
      // and restores exact Normal Mode coordinates on exit without mutating saved state.
      syncViewportDimensions();
      requestAnimationFrame(syncViewportDimensions);
      window.setTimeout(syncViewportDimensions, 120);

      if (!isCurrentlyFullscreen && focusSessionState === 'running') {
        const exitTime = Date.now();
        setFullscreenExitTimestamp(exitTime);
        setFullscreenExitsCount(c => c + 1);
        setFullscreenExitedWhileFocus(true);
      } else if (isCurrentlyFullscreen) {
        setFullscreenExitedWhileFocus(false);
      }
    };

    document.addEventListener('fullscreenchange', handleFullscreenChange);
    document.addEventListener('webkitfullscreenchange', handleFullscreenChange);
    document.addEventListener('mozfullscreenchange', handleFullscreenChange);
    return () => {
      document.removeEventListener('fullscreenchange', handleFullscreenChange);
      document.removeEventListener('webkitfullscreenchange', handleFullscreenChange);
      document.removeEventListener('mozfullscreenchange', handleFullscreenChange);
    };
  }, [focusSessionState, syncViewportDimensions]);

  const requestFullscreenStudy = async () => {
    try {
      const isCurrentlyFullscreen = !!(
        document.fullscreenElement ||
        (document as any).webkitFullscreenElement ||
        (document as any).mozFullScreenElement ||
        (document as any).msFullscreenElement
      );
      if (!isCurrentlyFullscreen) {
        const docEl = document.documentElement as any;
        if (docEl.requestFullscreen) {
          await docEl.requestFullscreen();
        } else if (docEl.webkitRequestFullscreen) {
          await docEl.webkitRequestFullscreen();
        } else if (docEl.mozRequestFullScreen) {
          await docEl.mozRequestFullScreen();
        } else {
          setFullscreenErrorNotice('Browser Fullscreen API is not supported on this browser. Continuing in windowed distraction-free mode.');
        }
        setFullscreenExitedWhileFocus(false);
      } else {
        if (document.exitFullscreen) {
          await document.exitFullscreen();
        } else if ((document as any).webkitExitFullscreen) {
          await (document as any).webkitExitFullscreen();
        }
      }
    } catch (err: any) {
      console.warn('Fullscreen request not supported or denied:', err);
      setFullscreenErrorNotice('Fullscreen mode was restricted by browser permissions. Continuing in windowed distraction-free mode.');
    }
  };

  // 6. Focus Session Actions: Start from Setup, Pause, Resume, End, Emergency Exit
  const handleStartFocusFromSetup = async (sessionParams: {
    subject: string;
    task: string;
    goal?: string;
    durationMinutes: number;
    plannedBreak: boolean;
  }) => {
    setFocusSetupModalOpen(false);

    const mins = sessionParams.durationMinutes;
    const totalSec = mins * 60;
    const now = Date.now();
    const end = now + totalSec * 1000;
    const newSessionId = `focus_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;

    setActiveSubject(sessionParams.subject);
    setActiveTask(sessionParams.task);
    setActiveGoal(sessionParams.goal || '');
    setSessionStartTime(now);
    setSessionPlannedEndTime(end);
    setFocusSessionId(newSessionId);
    setFocusDurationMinutes(mins);
    setFocusTotalSeconds(totalSec);
    setFocusSecondsLeft(totalSec);
    setFocusEndTimestamp(end);
    setFocusPausedRemainingSec(null);
    setFullscreenExitsCount(0);
    setApprovedBreaksCount(0);
    setTotalBreakMinutes(0);
    setCycleBreakCompleted(false);
    setFullscreenExitTimestamp(null);
    setFullscreenExitedWhileFocus(false);
    setSmartBreakCompletedList([]);
    setFocusSessionState('running');
    setIsFocusModeActive(true);

    // Request browser fullscreen following explicit user confirmation click
    try {
      await requestFullscreenStudy();
    } catch {}

    if (focusSoundEnabled) {
      playWebAudioChime('pomoStart');
    }

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'default') {
      Notification.requestPermission().catch(() => {});
    }
  };

  const startFocusSession = (durationMinutes?: number) => {
    if (durationMinutes) {
      setSetupDuration(durationMinutes);
    }
    setSetupSubject(activeSubject || 'Chemistry');
    setSetupTask(activeTask || 'Deep Focus Study Sprint');
    setSetupGoal(activeGoal || '');
    setFocusSetupModalOpen(true);
  };

  const pauseFocusSession = () => {
    if (focusSessionState !== 'running') return;
    const now = Date.now();
    const remaining = focusEndTimestamp ? Math.max(0, Math.round((focusEndTimestamp - now) / 1000)) : focusSecondsLeft;
    setFocusPausedRemainingSec(remaining);
    setFocusSecondsLeft(remaining);
    setFocusEndTimestamp(null);
    setFocusSessionState('paused');
  };

  const resumeFocusSession = () => {
    if (focusSessionState !== 'paused' && focusSessionState !== 'onBreak') return;
    const remaining = focusPausedRemainingSec ?? focusSecondsLeft;
    const now = Date.now();
    const end = now + remaining * 1000;

    setFocusEndTimestamp(end);
    setFocusPausedRemainingSec(null);
    setFocusSessionState('running');
  };

  const endFocusSession = () => {
    setFocusSessionState('idle');
    setFocusEndTimestamp(null);
    setFocusPausedRemainingSec(null);
    setIsFocusModeActive(false);
    const secs = focusDurationMinutes * 60;
    setFocusSecondsLeft(secs);
    setFocusTotalSeconds(secs);
    setBreakModalOpen(false);
    setBreakRequestStatus('idle');
    localStorage.removeItem('apesflow_focus_session');
  };

  const handleEmergencyExitFocus = async () => {
    setEmergencyExitModalOpen(false);
    const now = Date.now();
    const elapsedMinutes = Math.max(1, Math.round((focusTotalSeconds - focusSecondsLeft) / 60));
    const sessionId = focusSessionId;

    setFocusSessionState('idle');
    setFocusEndTimestamp(null);
    setFocusPausedRemainingSec(null);
    setIsFocusModeActive(false);
    localStorage.removeItem('apesflow_focus_session');

    try {
      if (document.fullscreenElement || (document as any).webkitFullscreenElement) {
        await document.exitFullscreen();
      }
    } catch {}

    if (currentUser) {
      const interruptedRecord: FocusSessionRecord = {
        sessionId,
        userId: currentUser.uid,
        subject: activeSubject,
        task: activeTask,
        goal: activeGoal || undefined,
        plannedDurationMinutes: focusDurationMinutes,
        actualElapsedMinutes: elapsedMinutes,
        startTimestamp: sessionStartTime || (now - elapsedMinutes * 60 * 1000),
        endTimestamp: now,
        status: 'interrupted',
        fullscreenExitsCount,
        approvedBreaksCount,
        totalBreakMinutes,
        userReflection: 'Session concluded early via Emergency Exit',
        createdAt: new Date(now).toISOString(),
      };

      try {
        console.log(`[Firebase FocusSession Write] Saving session to users/${currentUser.uid}/focusSessions/`, interruptedRecord);
        await saveFocusSessionRecord(currentUser.uid, interruptedRecord);
        setUserFocusSessions(prev => [interruptedRecord, ...prev.filter(s => s.sessionId !== sessionId)]);
      } catch (err) {
        console.warn('Failed to save interrupted session record:', err);
      }

      const today = getLocalDateString();
      const nowObj = new Date(now);
      const timeStr = `${String(nowObj.getHours()).padStart(2, '0')}:${String(nowObj.getMinutes()).padStart(2, '0')}`;
      recordDailyRegistryActivity({
        timestamp: nowObj.toISOString(),
        time: timeStr,
        eventType: 'study_session',
        description: `Focus Session Interrupted (${activeSubject}: ${elapsedMinutes}m elapsed of ${focusDurationMinutes}m)`,
        durationMinutes: elapsedMinutes,
        status: 'in-progress',
        rating: 3,
        topic: activeTask,
        subject: activeSubject,
      }, today);
    }
  };

  // 7. Complete Focus Session
  const handleCompleteFocusSession = async () => {
    const elapsedMinutes = focusDurationMinutes;
    const now = Date.now();
    const sessionId = focusSessionId;
    const isFullCycle = cycleBreakCompleted;

    setFocusSessionState('idle');
    setFocusEndTimestamp(null);
    setFocusPausedRemainingSec(null);
    setIsFocusModeActive(false);
    localStorage.removeItem('apesflow_focus_session');

    setFocusStreak(s => {
      const next = s + 1;
      _markLocalUpdate();
      try {
        localStorage.setItem('apesflow_focus_streak', String(next));
      } catch {}
      return next;
    });

    if (isFullCycle) {
      setFocusStreakBadgeModalOpen(true);
    }

    if (focusSoundEnabled) {
      playWebAudioChime('pomoEnd');
    }

    setFocusAlertMessage({
      title: `${elapsedMinutes}-Minute Focus Complete!`,
      body: `Splendid discipline! You maintained unwavering concentration on ${activeSubject}: "${activeTask}" for ${elapsedMinutes} minutes. Your record has been saved.`,
      type: 'focus_complete',
    });
    setFocusAlertActive(true);

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification('🎯 Focus Session Completed!', {
          body: `Great job completing ${elapsedMinutes} minutes studying ${activeSubject}!`,
        });
      } catch {}
    }

    // Automatically record into Firebase Focus History and Daily Registry
    if (currentUser) {
      const sessionRecord: FocusSessionRecord = {
        sessionId,
        userId: currentUser.uid,
        subject: activeSubject,
        task: activeTask,
        goal: activeGoal || undefined,
        plannedDurationMinutes: focusDurationMinutes,
        actualElapsedMinutes: elapsedMinutes,
        startTimestamp: sessionStartTime || (now - elapsedMinutes * 60 * 1000),
        endTimestamp: now,
        status: 'completed',
        fullscreenExitsCount,
        approvedBreaksCount,
        totalBreakMinutes,
        createdAt: new Date(now).toISOString(),
      };

      try {
        console.log(`[Firebase FocusSession Write] Saving session to users/${currentUser.uid}/focusSessions/`, sessionRecord);
        await saveFocusSessionRecord(currentUser.uid, sessionRecord);
        setUserFocusSessions(prev => [sessionRecord, ...prev.filter(s => s.sessionId !== sessionId)]);
      } catch (err) {
        console.warn('Failed to save focus session record:', err);
      }

      const today = getLocalDateString();
      const nowObj = new Date(now);
      const timeStr = `${String(nowObj.getHours()).padStart(2, '0')}:${String(nowObj.getMinutes()).padStart(2, '0')}`;

      recordDailyRegistryActivity({
        timestamp: nowObj.toISOString(),
        time: timeStr,
        eventType: 'study_session',
        description: `Completed ${elapsedMinutes}m Deep Focus Session (${activeSubject})`,
        durationMinutes: elapsedMinutes,
        status: 'completed',
        rating: 5,
        topic: activeTask,
        subject: activeSubject,
      }, today);
    }
  };

  // 8. Complete 5-minute break
  const handleCompleteBreak = () => {
    setFocusSessionState('paused');
    setBreakEndTimestamp(null);
    setBreakSecondsLeft(5 * 60);

    if (focusSoundEnabled) {
      playWebAudioChime('pomoStart');
    }

    setFocusAlertMessage({
      title: '5-Minute Break Finished!',
      body: 'Your 5-minute study pause has concluded. You are refreshed and ready to resume your study focus sprint!',
      type: 'break_complete',
    });
    setFocusAlertActive(true);

    if (typeof window !== 'undefined' && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification('☕ Break Finished!', {
          body: 'Ready to resume your deep study session?',
        });
      } catch {}
    }
  };

  // 9. Brevo Break Approval Workflow
  const handleOpenBreakModal = () => {
    if (!currentUser) {
      setBreakErrorMessage('Please sign in with your account to request a 5-minute break code via Brevo email.');
    } else {
      setBreakErrorMessage(null);
      if (!breakRecipientEmail && currentUser.email) {
        setBreakRecipientEmail(currentUser.email);
      }
    }
    setBreakModalOpen(true);
  };

  const handleSendBreakRequest = async () => {
    if (!currentUser) {
      setBreakErrorMessage('Please sign in with your account to request a verified break approval code.');
      return;
    }

    setBreakRequestStatus('requesting');
    setBreakErrorMessage(null);

    try {
      // Authenticate break request using signed-in user's Firebase ID token
      const idToken = await currentUser.getIdToken();
      if (!idToken) {
        throw new Error('Unable to obtain Firebase ID token. Please try signing in again.');
      }

      const response = await fetch('/api/focus-break/request', {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${idToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sessionId: focusSessionId,
          recipientEmail: breakRecipientEmail || currentUser.email,
        }),
      });

      const data = await response.json();
      if (!response.ok) {
        throw new Error(data.error || 'Failed to request break approval code.');
      }

      setBreakRequestStatus('sent');
      setBreakExpiresAt(data.expiresAt || (Date.now() + 5 * 60 * 1000));
      setBreakRemainingAttempts(5);
    } catch (err: any) {
      setBreakRequestStatus('failed');
      setBreakErrorMessage(err.message || 'Error communicating with Brevo break approval service.');
    }
  };

  const handleVerifyBreakCode = async () => {
    const code = breakVerificationCode.trim();
    if (!code || code.length < 6) {
      setBreakErrorMessage('Please enter the complete 6-digit approval code.');
      return;
    }

    setBreakRequestStatus('verifying');
    setBreakErrorMessage(null);

    try {
      const response = await fetch('/api/focus-break/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          sessionId: focusSessionId,
          code,
        }),
      });

      const data = await response.json();
      if (!response.ok || !data.approved) {
        throw new Error(data.error || 'Verification failed. Incorrect code.');
      }

      // Success: Break approved!
      setBreakRequestStatus('approved');
      setBreakModalOpen(false);
      setBreakVerificationCode('');

      // Pause current focus session and save remaining seconds
      const now = Date.now();
      const currentRemaining = focusEndTimestamp ? Math.max(0, Math.round((focusEndTimestamp - now) / 1000)) : focusSecondsLeft;
      setFocusPausedRemainingSec(currentRemaining);
      setFocusSecondsLeft(currentRemaining);
      setFocusEndTimestamp(null);

      // Start 5-minute break
      const breakSec = 5 * 60;
      setBreakSecondsLeft(breakSec);
      setBreakEndTimestamp(Date.now() + breakSec * 1000);
      setApprovedBreaksCount(c => c + 1);
      setTotalBreakMinutes(m => m + 5);
      setCycleBreakCompleted(true);
      setFocusSessionState('onBreak');
      setSmartBreakModalOpen(true);

      if (focusSoundEnabled) {
        playWebAudioChime('pomoStart');
      }

      // Record break in Daily Registry
      if (currentUser) {
        const today = getLocalDateString();
        const nowObj = new Date();
        const timeStr = `${String(nowObj.getHours()).padStart(2, '0')}:${String(nowObj.getMinutes()).padStart(2, '0')}`;
        recordDailyRegistryActivity({
          timestamp: nowObj.toISOString(),
          time: timeStr,
          eventType: 'study_session',
          description: '5-minute study break authorized via Brevo email approval code',
          durationMinutes: 5,
          status: 'completed',
        }, today);
      }
    } catch (err: any) {
      setBreakRequestStatus('sent');
      setBreakErrorMessage(err.message || 'Verification error.');
    }
  };

  // Break Analytics & Impact Score Computation
  const breakAnalytics = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const sevenDaysAgo = startOfToday - 6 * 24 * 60 * 60 * 1000;

    let totalBreaks = 0;
    let weekBreakMins = 0;
    let totalFocusMins = 0;

    userFocusSessions.forEach(s => {
      const sTime = s.startTimestamp || new Date(s.createdAt || 0).getTime();
      totalBreaks += s.approvedBreaksCount || 0;
      totalFocusMins += s.actualElapsedMinutes || s.plannedDurationMinutes || 0;
      if (sTime >= sevenDaysAgo) {
        weekBreakMins += s.totalBreakMinutes || (s.approvedBreaksCount ? s.approvedBreaksCount * 5 : 0);
      }
    });

    dailyRegisterEntries.forEach(entry => {
      const topic = (entry.topic || '').toLowerCase();
      const notes = (entry.notes || '').toLowerCase();
      const subj = (entry.subject || '').toLowerCase();
      if (topic.includes('break') || notes.includes('break') || subj.includes('break')) {
        totalBreaks = Math.max(totalBreaks, totalBreaks + 1);
        const entryTime = entry.createdAt || new Date(entry.date).getTime();
        if (entryTime >= sevenDaysAgo) {
          weekBreakMins += entry.durationMinutes || 5;
        }
      }
    });

    if (totalBreaks === 0 && approvedBreaksCount > 0) {
      totalBreaks = approvedBreaksCount;
      weekBreakMins = totalBreakMinutes;
    }

    let impactScore = 95;
    if (totalFocusMins > 0) {
      const ratio = weekBreakMins / Math.max(1, totalFocusMins);
      if (ratio >= 0.08 && ratio <= 0.25) {
        impactScore = 98;
      } else if (ratio < 0.08) {
        impactScore = Math.max(70, Math.round(85 - (0.08 - ratio) * 200));
      } else {
        impactScore = Math.max(75, Math.round(92 - (ratio - 0.25) * 50));
      }
    }

    return {
      totalBreaksTaken: totalBreaks,
      timeSpentOnBreaksThisWeek: weekBreakMins,
      productivityImpactScore: impactScore,
    };
  }, [userFocusSessions, dailyRegisterEntries, approvedBreaksCount, totalBreakMinutes]);

  // Backwards-compatible wrappers
  const togglePomodoro = () => {
    if (focusSessionState === 'running') {
      pauseFocusSession();
    } else if (focusSessionState === 'paused') {
      resumeFocusSession();
    } else {
      startFocusSession();
    }
  };

  const resetPomodoro = () => {
    endFocusSession();
  };

  const handleSwitchPomoMode = (mode: 'focus' | 'shortBreak' | 'longBreak') => {
    if (mode === 'shortBreak') {
      handleOpenBreakModal();
    } else {
      setFocusDurationMinutes(25);
      setFocusSecondsLeft(25 * 60);
      setFocusTotalSeconds(25 * 60);
    }
  };

  const handleDeleteTask = (id: string) => {
    saveTasksList(prev => prev.filter(task => task.id !== id));
  };

  const handleClearCompleted = () => {
    saveTasksList(prev => prev.filter(task => !task.completed));
  };

  const handleResetTasks = () => {
    saveTasksList(() => DEFAULT_TASKS);
  };

  const toggleRoutineMode = (mode?: 'school' | 'leave') => {
    updateConfig(prev => {
      const nextMode = mode || (prev.routineMode === 'school' ? 'leave' : 'school');
      return { ...prev, routineMode: nextMode };
    });
  };

  // Time loop (throttled cleanly to prevent 60fps full-dashboard re-render cascades)
  const showMsRef = useRef(config.clock.showMs);
  showMsRef.current = config.clock.showMs;
  useEffect(() => {
    let animId: number;
    let lastTick = 0;
    const updateTime = (ts: number) => {
      const interval = showMsRef.current ? 80 : 500;
      if (ts - lastTick >= interval) {
        lastTick = ts;
        setCurrentTime(new Date());
      }
      animId = requestAnimationFrame(updateTime);
    };
    animId = requestAnimationFrame(updateTime);
    return () => cancelAnimationFrame(animId);
  }, []);

  const currentSlotInfo = useMemo(() => {
    const curMin = currentTime.getHours() * 60 + currentTime.getMinutes();
    const routineList = config.routineMode === 'school' ? SCHOOL_DAYS_ROUTINE : LEAVE_DAYS_ROUTINE;

    let activeSlot: RoutineSlot | null = null;
    let nextSlot: RoutineSlot | null = null;
    let slotProgress = 0;

    for (let i = 0; i < routineList.length; i++) {
      const slot = routineList[i];
      let s = slot.startMin;
      let e = slot.endMin;

      if (curMin >= s && curMin < e) {
        activeSlot = slot;
        nextSlot = routineList[(i + 1) % routineList.length];
        slotProgress = Math.min(100, Math.max(0, ((curMin - s) / (e - s)) * 100));
        break;
      }
    }

    if (!activeSlot) {
      const nightSlot = routineList[routineList.length - 1];
      activeSlot = nightSlot;
      nextSlot = routineList[0];
      slotProgress = 50;
    }

    return { activeSlot, nextSlot, slotProgress };
  }, [currentTime, config.routineMode]);

  // Recenter widgets intelligently (explicit user action only)
  const recenterWidgets = useCallback(() => {
    const vp = getSafeViewport(window.innerWidth, window.innerHeight);
    const sw = vp.width;
    const sh = vp.height;

    // Responsive dynamic gap: clamp(1rem, 2.5vh, 2.5rem)
    const gapY = Math.max(16, Math.min(40, Math.round(sh * 0.025)));

    // If active layout mode is Grid with a selected 50-grid arrangement preset:
    if (config.layoutMode === 'grid') {
      const currentPreset =
        STUDIO_LAYOUT_ARRANGEMENTS.find(p => p.id === (config.selectedGridPresetId || 'preset-grid-1')) ||
        STUDIO_LAYOUT_ARRANGEMENTS[0];
      const coords = computePresetWidgetCoordinates(
        currentPreset,
        sw,
        sh,
        gapY,
        Math.round(Math.max(16, sw * 0.02))
      );
      updateConfig(prev => ({
        ...prev,
        layoutViewport: vp,
        hasCustomLayout: false,
        clock: { ...prev.clock, ...coords.clock },
        countdown: { ...prev.countdown, ...coords.countdown },
        nameWidget: { ...prev.nameWidget, ...coords.nameWidget },
        tasks: { ...prev.tasks, ...coords.tasks },
        notification: { ...prev.notification, ...coords.notification },
        calendar: { ...prev.calendar, ...coords.calendar },
        motivation: { ...prev.motivation, ...coords.motivation },
        pomodoro: { ...prev.pomodoro, ...coords.pomodoro },
        scratchpad: prev.scratchpad ? { ...prev.scratchpad, ...coords.scratchpad } : {
          visible: true,
          glassBg: true,
          x: coords.scratchpad?.x ?? 50,
          y: coords.scratchpad?.y ?? 550,
          width: 380,
          height: 300,
        },
        studyTracker: prev.studyTracker ? {
          ...prev.studyTracker,
          x: coords.studyTracker?.x ?? Math.max(20, Math.round((sw - 640) / 2)),
          y: coords.studyTracker?.y ?? Math.max(20, Math.round((sh - 480) / 2)),
        } : DEFAULT_CONFIG.studyTracker,
      }));
      return;
    }

    // Strictly enforce multi-column Laptop Fit layout for all screens without collapsing into mobile stacks
    const coords = computeLaptopFitCoordinates(sw, sh);
    updateConfig(prev => ({
      ...prev,
      layoutViewport: vp,
      hasCustomLayout: false,
      nameWidget: { ...prev.nameWidget, ...coords.nameWidget },
      clock: { ...prev.clock, ...coords.clock },
      countdown: { ...prev.countdown, ...coords.countdown },
      notification: { ...prev.notification, ...coords.notification },
      tasks: { ...prev.tasks, ...coords.tasks },
      calendar: { ...prev.calendar, ...coords.calendar },
      motivation: { ...prev.motivation, ...coords.motivation },
      pomodoro: { ...prev.pomodoro, ...coords.pomodoro },
      scratchpad: { ...prev.scratchpad, ...coords.scratchpad },
      studyTracker: prev.studyTracker ? { ...prev.studyTracker, ...(coords.studyTracker || {}) } : DEFAULT_CONFIG.studyTracker,
    }));
  }, [
    config.layoutMode,
    config.selectedGridPresetId,
    updateConfig,
  ]);

  // Initialize ONLY widgets that have never been positioned before (x === null || y === null).
  // NEVER overwrite or reset any widget that already has saved custom coordinates!
  const hasAutoInitializedMissingRef = useRef(false);
  useEffect(() => {
    const missingKeys = ALL_LAYOUT_WIDGET_KEYS.filter(key => {
      const entry = (config as any)[key];
      return entry && (!isValidWidgetNumber(entry.x) || !isValidWidgetNumber(entry.y));
    });

    if (missingKeys.length > 0 && !hasAutoInitializedMissingRef.current) {
      hasAutoInitializedMissingRef.current = true;
      const vp = getSafeViewport(window.innerWidth, window.innerHeight);
      const refVp = config.layoutViewport || vp;
      const defaults = computeLaptopFitCoordinates(refVp.width, refVp.height);

      updateConfig(prev => {
        const next: any = {
          ...prev,
          layoutViewport: prev.layoutViewport || refVp,
        };
        for (const key of missingKeys) {
          const cur = next[key];
          if (!cur) continue;
          const fallbackCoord = (defaults as any)[key];
          const minDef = WIDGET_MIN_SIZES[key];
          next[key] = {
            ...cur,
            x: isValidWidgetNumber(cur.x) ? cur.x : (fallbackCoord?.x ?? Math.max(20, Math.round((refVp.width - minDef.defaultW) / 2))),
            y: isValidWidgetNumber(cur.y) ? cur.y : (fallbackCoord?.y ?? 120),
            width: isValidWidgetNumber(cur.width) && cur.width > 0 ? cur.width : (fallbackCoord?.width ?? minDef.defaultW),
            height: isValidWidgetNumber(cur.height) && cur.height > 0 ? cur.height : (fallbackCoord?.height ?? minDef.defaultH),
          };
        }
        return next;
      });
    } else if (missingKeys.length === 0) {
      hasAutoInitializedMissingRef.current = false;
      // Lazily persist layoutViewport once for existing layouts without moving any widget
      if (!config.layoutViewport) {
        const inferred = inferReferenceViewport(config, viewportSizeRef.current);
        updateConfig(prev =>
          prev.layoutViewport ? prev : { ...prev, layoutViewport: inferred }
        );
      }
    }
  }, [config, updateConfig]);

  useEffect(() => {
    if (zenMode) {
      document.body.classList.add('zen-mode');
      setDrawerOpen(false);
    } else {
      document.body.classList.remove('zen-mode');
    }
  }, [zenMode]);

  // ================= 2. KEYBOARD SHORTCUTS (INCLUDING CMD+K / CTRL+K & ALT+N) =================
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Global shortcut for Scratchpad (Alt+N)
      if (e.altKey && e.key.toLowerCase() === 'n') {
        e.preventDefault();
        setScratchpadCollapsed(prev => !prev);
        const textarea = scratchpadRef.current?.querySelector('textarea');
        if (textarea) textarea.focus();
        return;
      }

      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandMenuOpen(prev => !prev);
        return;
      }

      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      const key = e.key.toLowerCase();
      if (key === 'f') {
        e.preventDefault();
        if (!document.fullscreenElement) {
          document.documentElement.requestFullscreen().catch(() => {});
        } else {
          document.exitFullscreen().catch(() => {});
        }
      } else if (key === 'm') {
        e.preventDefault();
        setDrawerOpen(prev => !prev);
      } else if (key === 'v') {
        e.preventDefault();
        setStudioOpen(prev => !prev);
      } else if (key === 'd') {
        e.preventDefault();
        setHistoryModalOpen(prev => !prev);
      } else if (key === 's') {
        e.preventDefault();
        setStudyCommandCenterOpen(prev => !prev);
      } else if (key === 'c') {
        e.preventDefault();
        recenterWidgets();
      } else if (key === 'h') {
        e.preventDefault();
        if (config.optionalFeatures.focusMode) {
          handleToggleFocusMode();
        } else {
          setZenMode(prev => !prev);
        }
      } else if (key === 'escape') {
        setCommandMenuOpen(false);
        setDrawerOpen(false);
        setHistoryModalOpen(false);
        setStudyCommandCenterOpen(false);
        setZenMode(false);
        setPlacementModal(null);
        setContextMenu(null);
        if (isFocusModeActive) {
          setIsFocusModeActive(false);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [recenterWidgets, config.optionalFeatures.focusMode, isFocusModeActive]);

  // Canvas Atmosphere Animation
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;
    let particles: Array<{ x: number; y: number; radius: number; dx: number; dy: number; alpha: number }> = [];
    let matrixCols: number[] = [];

    const handleResize = () => {
      canvas.width = window.innerWidth;
      canvas.height = window.innerHeight;

      if (config.canvasTheme === 'nebula' || config.canvasTheme === 'fireflies') {
        const count = Math.round((config.canvasTheme === 'nebula' ? 90 : 50) * config.animationIntensity);
        particles = [];
        for (let i = 0; i < count; i++) {
          particles.push({
            x: Math.random() * canvas.width,
            y: Math.random() * canvas.height,
            radius: Math.random() * (config.canvasTheme === 'nebula' ? 2 : 4) + 0.5,
            dx: (Math.random() - 0.5) * 0.4 * config.animationIntensity,
            dy: (Math.random() - 0.5) * 0.4 * config.animationIntensity,
            alpha: Math.random() * 0.8 + 0.2,
          });
        }
      } else if (config.canvasTheme === 'matrix') {
        const cols = Math.floor(canvas.width / 20);
        matrixCols = [];
        for (let i = 0; i < cols; i++) {
          matrixCols[i] = Math.random() * -100;
        }
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);

    const render = () => {
      if (config.personalization.reducedMotion || config.isWallpaperStatic || config.canvasTheme === 'none' || config.wallpaperUrl) {
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        animId = requestAnimationFrame(render);
        return;
      }

      ctx.clearRect(0, 0, canvas.width, canvas.height);

      if (config.canvasTheme === 'aurora') {
        const t = performance.now() * 0.0008 * config.animationIntensity;
        const grad = ctx.createLinearGradient(0, 0, canvas.width, canvas.height);
        grad.addColorStop(0, '#020617');
        grad.addColorStop(0.4, '#064e3b');
        grad.addColorStop(0.7, '#022c22');
        grad.addColorStop(1, '#020617');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        for (let i = 0; i < 3; i++) {
          ctx.beginPath();
          ctx.moveTo(0, canvas.height * 0.5);
          for (let x = 0; x <= canvas.width; x += 40) {
            const y = Math.sin(x * 0.003 + t + i) * 80 + Math.sin(x * 0.007 - t) * 40 + (canvas.height * 0.4 + i * 50);
            ctx.lineTo(x, y);
          }
          ctx.lineTo(canvas.width, canvas.height);
          ctx.lineTo(0, canvas.height);
          ctx.closePath();
          ctx.fillStyle = i === 0 ? 'rgba(52, 211, 153, 0.08)' : i === 1 ? 'rgba(56, 189, 248, 0.06)' : 'rgba(168, 85, 247, 0.05)';
          ctx.fill();
        }
      } else if (config.canvasTheme === 'nebula') {
        ctx.fillStyle = '#030712';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        particles.forEach(p => {
          p.x += p.dx;
          p.y += p.dy;
          if (p.x < 0) p.x = canvas.width;
          if (p.x > canvas.width) p.x = 0;
          if (p.y < 0) p.y = canvas.height;
          if (p.y > canvas.height) p.y = 0;

          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(255, 255, 255, ${p.alpha})`;
          ctx.fill();
        });
      } else if (config.canvasTheme === 'cyberpunk') {
        ctx.fillStyle = '#090514';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.strokeStyle = 'rgba(236, 72, 153, 0.15)';
        ctx.lineWidth = 1;
        const horizon = canvas.height * 0.65;
        for (let x = -canvas.width; x < canvas.width * 2; x += 60) {
          ctx.beginPath();
          ctx.moveTo(canvas.width * 0.5, horizon);
          ctx.lineTo(x, canvas.height);
          ctx.stroke();
        }
        for (let y = horizon; y < canvas.height; y += (y - horizon) * 0.25 + 12) {
          ctx.beginPath();
          ctx.moveTo(0, y);
          ctx.lineTo(canvas.width, y);
          ctx.stroke();
        }
      } else if (config.canvasTheme === 'matrix') {
        ctx.fillStyle = 'rgba(3, 4, 7, 0.2)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.fillStyle = '#22c55e';
        ctx.font = '14px monospace';
        matrixCols.forEach((y, i) => {
          const char = String.fromCharCode(0x30a0 + Math.floor(Math.random() * 96));
          ctx.fillText(char, i * 20, y);
          if (y > canvas.height && Math.random() > 0.975) {
            matrixCols[i] = 0;
          } else {
            matrixCols[i] = y + 16 * config.animationIntensity;
          }
        });
      } else if (config.canvasTheme === 'fireflies') {
        ctx.fillStyle = '#020617';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        particles.forEach(p => {
          p.x += Math.sin(performance.now() * 0.001 * config.animationIntensity + p.radius) * 0.4;
          p.y += p.dy;
          if (p.y < 0) p.y = canvas.height;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fillStyle = `rgba(251, 191, 36, ${Math.sin(performance.now() * 0.003 + p.x) * 0.4 + 0.5})`;
          ctx.fill();
        });
      } else {
        ctx.fillStyle = '#0a0d14';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      animId = requestAnimationFrame(render);
    };

    animId = requestAnimationFrame(render);
    return () => {
      cancelAnimationFrame(animId);
      window.removeEventListener('resize', handleResize);
    };
  }, [config.canvasTheme, config.wallpaperUrl, config.animationIntensity, config.isWallpaperStatic, config.personalization.reducedMotion]);

  // Pointer event listeners for Drag & Corner Resize
  const getWidgetRef = (widgetName: DashboardWidgetKey) => {
    switch (widgetName) {
      case 'nameWidget':
        return nameWidgetRef.current;
      case 'clock':
        return clockRef.current;
      case 'countdown':
        return countdownRef.current;
      case 'tasks':
        return tasksRef.current;
      case 'notification':
        return notifRef.current;
      case 'calendar':
        return calendarRef.current;
      case 'motivation':
        return motivationRef.current;
      case 'pomodoro':
        return pomodoroRef.current;
      case 'scratchpad':
        return scratchpadRef.current;
      case 'breakStats':
        return breakStatsRef.current;
      case 'studyTracker':
        return studyTrackerRef.current;
    }
  };

  const handlePointerDown = (
    e: React.PointerEvent<HTMLDivElement>,
    widgetName: DashboardWidgetKey
  ) => {
    setFocusedWidget(widgetName);
    if (!config.optionalFeatures.widgetCustomization) return;
    if (isFullscreen || zenMode || isFocusModeActive) return;

    const target = e.target as HTMLElement;
    if (
      target.tagName === 'INPUT' ||
      target.tagName === 'BUTTON' ||
      target.closest('button') ||
      target.closest('.task-item-action') ||
      target.closest('.no-drag')
    ) {
      return;
    }

    const handle = target.closest('.resize-handle') as HTMLElement | null;
    const el = getWidgetRef(widgetName);
    if (!el) return;

    if (handle) {
      el.classList.add('dragging');
      dragResizeState.current = {
        type: 'resize',
        widget: widgetName,
        handle: handle.dataset.handle,
        startX: e.clientX,
        startY: e.clientY,
        initX: el.offsetLeft,
        initY: el.offsetTop,
        initW: el.offsetWidth,
        initH: el.offsetHeight,
        currentX: el.offsetLeft,
        currentY: el.offsetTop,
        currentW: el.offsetWidth,
        currentH: el.offsetHeight,
        moved: false,
      };
      e.stopPropagation();
      e.preventDefault();
      return;
    }

    if (target.closest('.dashboard-widget')) {
      el.classList.add('dragging');
      dragResizeState.current = {
        type: 'drag',
        widget: widgetName,
        startX: e.clientX - el.offsetLeft,
        startY: e.clientY - el.offsetTop,
        initX: el.offsetLeft,
        initY: el.offsetTop,
        initW: el.offsetWidth,
        initH: el.offsetHeight,
        currentX: el.offsetLeft,
        currentY: el.offsetTop,
        currentW: el.offsetWidth,
        currentH: el.offsetHeight,
        moved: false,
      };
      e.preventDefault();
    }
  };

  useEffect(() => {
    const commitDraggedBox = (widgetKey: DashboardWidgetKey, screenBox: WidgetBox) => {
      const currentVp = getSafeViewport(window.innerWidth, window.innerHeight);
      const refVp = activeReferenceViewportRef.current || currentVp;
      const canonical = unprojectWidgetBox(screenBox, refVp, currentVp);

      updateConfig(prev => ({
        ...prev,
        layoutMode: 'freeform',
        layoutViewport: prev.layoutViewport || refVp,
        hasCustomLayout: true,
        [widgetKey]: {
          ...(prev as any)[widgetKey],
          x: canonical.x,
          y: canonical.y,
          width: canonical.width,
          height: canonical.height,
        },
        freeformLayout: {
          ...(prev.freeformLayout || {}),
          [widgetKey]: {
            x: canonical.x,
            y: canonical.y,
            width: canonical.width,
            height: canonical.height,
          },
        },
      }));
    };

    const onPointerMove = (e: PointerEvent) => {
      const state = dragResizeState.current;
      if (!state.type || !state.widget || !config.optionalFeatures.widgetCustomization) return;

      const el = getWidgetRef(state.widget);
      if (!el) return;

      if (state.type === 'drag') {
        let nx = e.clientX - state.startX;
        let ny = e.clientY - state.startY;

        nx = Math.max(4, Math.min(window.innerWidth - el.offsetWidth - 4, nx));
        ny = Math.max(4, Math.min(window.innerHeight - el.offsetHeight - 4, ny));

        el.style.left = `${nx}px`;
        el.style.top = `${ny}px`;

        state.currentX = nx;
        state.currentY = ny;
        state.currentW = el.offsetWidth;
        state.currentH = el.offsetHeight;
        state.moved = true;
      } else if (state.type === 'resize' && state.handle) {
        const dx = e.clientX - state.startX;
        const dy = e.clientY - state.startY;
        let newW = state.initW;
        let newH = state.initH;
        let newLeft = state.initX;
        let newTop = state.initY;

        const minSpec = WIDGET_MIN_SIZES[state.widget] || { minW: 260, minH: 100 };
        const minW = minSpec.minW;
        const minH = minSpec.minH;

        if (state.handle.includes('e')) newW = Math.max(minW, state.initW + dx);
        if (state.handle.includes('s')) newH = Math.max(minH, state.initH + dy);
        if (state.handle.includes('w')) {
          newW = Math.max(minW, state.initW - dx);
          newLeft = state.initX + (state.initW - newW);
        }
        if (state.handle.includes('n')) {
          newH = Math.max(minH, state.initH - dy);
          newTop = state.initY + (state.initH - newH);
        }

        newLeft = Math.max(4, Math.min(window.innerWidth - newW - 4, newLeft));
        newTop = Math.max(4, Math.min(window.innerHeight - newH - 4, newTop));

        el.style.width = `${newW}px`;
        el.style.height = `${newH}px`;
        el.style.left = `${newLeft}px`;
        el.style.top = `${newTop}px`;

        state.currentX = newLeft;
        state.currentY = newTop;
        state.currentW = newW;
        state.currentH = newH;
        state.moved = true;
      }
    };

    const onPointerUp = () => {
      const state = dragResizeState.current;
      if (state.widget) {
        const el = getWidgetRef(state.widget);
        if (el) {
          el.classList.remove('dragging');
        }
        if (state.moved) {
          commitDraggedBox(state.widget, {
            x: state.currentX,
            y: state.currentY,
            width: state.currentW,
            height: state.currentH,
          });
        }
      }
      dragResizeState.current = {
        type: null,
        widget: null,
        startX: 0,
        startY: 0,
        initX: 0,
        initY: 0,
        initW: 0,
        initH: 0,
        currentX: 0,
        currentY: 0,
        currentW: 0,
        currentH: 0,
        moved: false,
      };
    };

    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerUp);
    return () => {
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      window.removeEventListener('pointercancel', onPointerUp);
    };
  }, [updateConfig, config.optionalFeatures.widgetCustomization]);

  const handleWheelZoom = (
    e: React.WheelEvent<HTMLDivElement>,
    widget: DashboardWidgetKey
  ) => {
    if (!config.optionalFeatures.widgetCustomization) return;
    if (isFullscreen || zenMode || isFocusModeActive) return;
    if (!e.ctrlKey && !e.metaKey) return;
    e.preventDefault();
    const factor = e.deltaY < 0 ? 1.05 : 0.95;
    const minSpec = WIDGET_MIN_SIZES[widget] || { minW: 260, minH: 100 };
    const refVp = activeReferenceViewportRef.current || getSafeViewport(window.innerWidth, window.innerHeight);
    updateConfig(prev => {
      const current = (prev as any)[widget];
      const newW = Math.max(minSpec.minW, Math.min(refVp.width * 0.9, Math.round((current.width || minSpec.minW) * factor)));
      const newH = Math.max(minSpec.minH, Math.min(refVp.height * 0.85, Math.round((current.height || minSpec.minH) * factor)));
      return {
        ...prev,
        layoutMode: 'freeform',
        layoutViewport: prev.layoutViewport || refVp,
        hasCustomLayout: true,
        [widget]: {
          ...current,
          width: newW,
          height: newH,
        },
        freeformLayout: {
          ...(prev.freeformLayout || {}),
          [widget]: {
            x: current.x ?? 40,
            y: current.y ?? 40,
            width: newW,
            height: newH,
          },
        },
      };
    });
  };

  // Clock dynamic values
  const hours = currentTime.getHours();
  const minutes = String(currentTime.getMinutes()).padStart(2, '0');
  const seconds = String(currentTime.getSeconds()).padStart(2, '0');
  const milliseconds = String(Math.floor(currentTime.getMilliseconds())).padStart(3, '0');

  const displayHours = config.clock.is12h ? hours % 12 || 12 : hours;
  const ampm = hours >= 12 ? 'PM' : 'AM';
  const displayHoursStr = String(displayHours).padStart(2, '0');

  const dayOfWeekStr = config.clock.showDay ? `${DAYS[currentTime.getDay()]}, ` : '';
  const dateFormatted = `${dayOfWeekStr}${currentTime.getDate()} ${MONTHS[currentTime.getMonth()]} ${currentTime.getFullYear()}`;

  const motivationBox = getProjectedWidgetBox('motivation');
  const nameWidgetBox = getProjectedWidgetBox('nameWidget');
  const clockBox = getProjectedWidgetBox('clock');
  const countdownBox = getProjectedWidgetBox('countdown');
  const notificationBox = getProjectedWidgetBox('notification');
  const calendarBox = getProjectedWidgetBox('calendar');
  const tasksBox = getProjectedWidgetBox('tasks');
  const pomodoroBox = getProjectedWidgetBox('pomodoro');
  const scratchpadBox = getProjectedWidgetBox('scratchpad', {
    overrideHeight: scratchpadCollapsed ? 54 : undefined,
  });
  const studyTrackerBox = getProjectedWidgetBox('studyTracker');

  const clockScaleFactor = Math.min((clockBox.width || 580) / 460, (clockBox.height || 180) / 130);
  const clockFontSize = Math.max(28, Math.min(165, Math.round(clockScaleFactor * 56)));
  const dateFontSize = Math.max(11, Math.round(clockFontSize * 0.18));

  const countdownScaleFactor = Math.min((countdownBox.width || 460) / 440, (countdownBox.height || 170) / 130);
  const cdDayFontSize = Math.max(32, Math.min(125, Math.round(countdownScaleFactor * 52)));

  const targetTime = new Date(config.countdown.targetDate).getTime();
  const nowTime = currentTime.getTime();
  const diffTime = targetTime - nowTime;
  const isExamToday = nowTime >= targetTime && nowTime <= targetTime + 86400000;
  const isExamPassed = diffTime < 0;

  const cdDays = Math.max(0, Math.floor(diffTime / (1000 * 60 * 60 * 24)));
  const cdHours = Math.max(0, Math.floor((diffTime % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60)));
  const cdMinutes = Math.max(0, Math.floor((diffTime % (1000 * 60 * 60)) / (1000 * 60)));
  const cdSeconds = Math.max(0, Math.floor((diffTime % (1000 * 60)) / 1000));

  const targetDateObj = new Date(config.countdown.targetDate);
  const examDateLabel = `Public Exams Begin — ${targetDateObj.getDate()} ${MONTHS[targetDateObj.getMonth()]} ${targetDateObj.getFullYear()}`;

  const nextExam = useMemo(() => {
    const todayStr = currentTime.toISOString().slice(0, 10);
    return PUBLIC_EXAM_TIMETABLE.find(e => e.targetYearMonthDay >= todayStr) || PUBLIC_EXAM_TIMETABLE[0];
  }, [currentTime]);

  const daysToNextExam = useMemo(() => {
    if (!nextExam) return 0;
    const diff = new Date(nextExam.targetYearMonthDay).getTime() - currentTime.getTime();
    return Math.max(0, Math.ceil(diff / (1000 * 60 * 60 * 24)));
  }, [nextExam, currentTime]);

  const completedTasksCount = tasks.filter(t => t.completed).length;
  const totalTasksCount = tasks.length;

  const getClockArchClass = () => {
    const arch = config.clock.architecture;
    if (arch && arch !== 'minimal') {
      return `clock-style-${arch}`;
    }
    return '';
  };

  const getWidgetMaterialClass = (glassBg: boolean) => {
    if (!glassBg) {
      return 'widget-transparent';
    }
    if (config.widgetStyle && config.widgetStyle !== 'transparent') {
      return `widget-style-${config.widgetStyle}`;
    }
    return 'widget-glass-card';
  };

  const getElementTypographyStyle = (
    elementKey: keyof DashboardTypographyConfig['elements'],
    baseStyles?: React.CSSProperties
  ): React.CSSProperties => {
    const typo = config.typography;
    const globalScale = typo?.globalScale ?? 1.0;
    const elConfig = typo?.elements?.[elementKey] || DEFAULT_ELEMENT_TYPOGRAPHY[elementKey];
    if (!elConfig) return baseStyles || {};

    const style: React.CSSProperties = { ...baseStyles };

    if (elConfig.fontSize) {
      style.fontSize = `${Math.round(elConfig.fontSize * globalScale)}px`;
    }
    if (elConfig.fontWeight) {
      style.fontWeight = elConfig.fontWeight;
    }
    if (elConfig.letterSpacing !== undefined) {
      style.letterSpacing = `${elConfig.letterSpacing}px`;
    }
    if (elConfig.lineHeight) {
      style.lineHeight = elConfig.lineHeight;
    }
    if (elConfig.textAlign) {
      style.textAlign = elConfig.textAlign;
    }
    if (elConfig.color) {
      style.color = elConfig.color;
    }
    if (elConfig.opacity !== undefined) {
      style.opacity = elConfig.opacity;
    }
    if (elConfig.textTransform) {
      style.textTransform = elConfig.textTransform;
    }
    if (elConfig.isItalic) {
      style.fontStyle = 'italic';
    }
    if (elConfig.isUnderline) {
      style.textDecoration = 'underline';
    }

    const shadows: string[] = [];
    if (elConfig.textShadow === 'soft') {
      shadows.push('0 2px 8px rgba(0,0,0,0.6)');
    } else if (elConfig.textShadow === 'crisp') {
      shadows.push('0 2px 0 rgba(0,0,0,0.9)');
    } else if (elConfig.textShadow === 'deep') {
      shadows.push('0 6px 20px rgba(0,0,0,0.9)');
    } else if (elConfig.textShadow === 'outline') {
      shadows.push('-1px -1px 0 rgba(0,0,0,0.9), 1px -1px 0 rgba(0,0,0,0.9), -1px 1px 0 rgba(0,0,0,0.9), 1px 1px 0 rgba(0,0,0,0.9)');
    } else if (elConfig.textShadow === 'neon-glow' || elConfig.textGlow) {
      const glowC = elConfig.glowColor || config.clock.color || '#06b6d4';
      const intensity = elConfig.glowIntensity || 14;
      shadows.push(`0 0 ${intensity}px ${glowC}`);
    }

    if (shadows.length > 0) {
      style.textShadow = shadows.join(', ');
    }

    return style;
  };

  const getElementFontClass = (elementKey: keyof DashboardTypographyConfig['elements']) => {
    const typo = config.typography;
    const elConfig = typo?.elements?.[elementKey] || DEFAULT_ELEMENT_TYPOGRAPHY[elementKey];
    const fontId = elConfig?.fontFamily || (
      elementKey === 'clockMain' ? typo?.fontClock :
      elementKey === 'clockDate' ? typo?.fontHeading :
      elementKey === 'countdownNumber' ? (typo?.fontCountdown || typo?.fontClock) :
      elementKey === 'countdownLabel' ? typo?.fontLabels :
      elementKey === 'widgetTitle' ? typo?.fontHeading :
      elementKey === 'buttonLabel' ? typo?.fontLabels :
      typo?.fontBody
    ) || 'inter';

    const found = STUDIO_FONTS.find(f => f.id === fontId);
    return found ? found.cssClass : 'font-inter';
  };

  const getFontFamilyClass = (element: 'clock' | 'heading' | 'body' | 'countdown' | 'labels') => {
    const typo = config.typography;
    if (!typo) return 'font-inter';
    const fontId = element === 'clock' ? typo.fontClock :
                   element === 'heading' ? typo.fontHeading :
                   element === 'countdown' ? (typo.fontCountdown || typo.fontClock) :
                   element === 'labels' ? typo.fontLabels : typo.fontBody;
    const found = STUDIO_FONTS.find(f => f.id === fontId);
    return found ? found.cssClass : 'font-inter';
  };

  const glowStyle = config.clock.glow > 0 ? { textShadow: `0 0 ${config.clock.glow}px ${config.clock.color}` } : {};
  const showHandles = config.optionalFeatures.widgetCustomization && !isFullscreen && !zenMode && !isFocusModeActive;

  // ================= 2. QUICK ACCESS COMMANDS LIST =================
  const commandActions = useMemo(() => {
    const list: Array<{ id: string; label: string; category: string; shortcut?: string; action: () => void; available: boolean }> = [
      {
        id: 'visual-studio',
        label: 'Open Visual Customization Studio (Themes, Fonts, Wallpapers, Styles)',
        category: 'Studio',
        shortcut: 'V',
        action: () => { setStudioOpen(true); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'home',
        label: 'Go to Home (Recenter & Align)',
        category: 'Navigation',
        shortcut: 'C',
        action: () => { recenterWidgets(); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'study-command-center',
        label: 'Open Study Command Center (Chronos Dual-Sync & 18 Widgets)',
        category: 'Study',
        shortcut: 'S',
        action: () => { setStudyCommandCenterOpen(true); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'daily-registry',
        label: 'Open Daily Registry & Personal History',
        category: 'Study',
        shortcut: 'D',
        action: () => { setHistoryModalOpen(true); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'timetable',
        label: 'Open Public Exam Timetable',
        category: 'Study',
        action: () => { setActiveTab('timetable'); setDrawerOpen(true); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'routine',
        label: 'Open Personal Study Routine (School vs Leave)',
        category: 'Study',
        action: () => { setActiveTab('routine'); setDrawerOpen(true); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'toggle-mode',
        label: `Switch Timetable Mode to ${config.routineMode === 'school' ? 'Leave Day & Sundays' : 'School Day'}`,
        category: 'Study',
        action: () => { toggleRoutineMode(); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'countdown',
        label: 'Open Public Exam Countdown Settings',
        category: 'Widgets',
        action: () => { setActiveTab('countdown'); setDrawerOpen(true); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'tasks',
        label: 'Open Quick Tasks Manager',
        category: 'Widgets',
        action: () => { setActiveTab('tasks'); setDrawerOpen(true); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'calendar',
        label: 'Open Calendar View & Schedule',
        category: 'Widgets',
        action: () => {
          if (!config.calendar.visible) {
            updateConfig(p => ({ ...p, calendar: { ...p.calendar, visible: true } }));
          }
          setCommandMenuOpen(false);
        },
        available: config.optionalFeatures.calendarWidget,
      },
      {
        id: 'next-quote',
        label: "Browse Next Day's Motivational Quote",
        category: 'Motivation',
        action: () => { handleNextQuoteDate(); setCommandMenuOpen(false); },
        available: config.optionalFeatures.dailyMotivation,
      },
      {
        id: 'prev-quote',
        label: "Browse Previous Day's Motivational Quote",
        category: 'Motivation',
        action: () => { handlePrevQuoteDate(); setCommandMenuOpen(false); },
        available: config.optionalFeatures.dailyMotivation,
      },
      {
        id: 'today-quote',
        label: "Return to Today's Motivational Quote",
        category: 'Motivation',
        action: () => { handleResetQuoteToToday(); setCommandMenuOpen(false); },
        available: config.optionalFeatures.dailyMotivation,
      },
      {
        id: 'personalization',
        label: 'Open Personalization Center (Themes & Layouts)',
        category: 'Settings',
        action: () => { setActiveTab('personalization'); setDrawerOpen(true); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'backup-restore',
        label: 'Open Backup & Restore (Export/Import JSON)',
        category: 'Settings',
        action: () => { setActiveTab('backup'); setDrawerOpen(true); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'cloud-sync',
        label: 'Open Firebase Cloud Sync & Account',
        category: 'Settings',
        action: () => { setActiveTab('cloud'); setDrawerOpen(true); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'focus-toggle',
        label:
          focusSessionState === 'running'
            ? 'Pause Deep Focus Session'
            : focusSessionState === 'paused'
            ? 'Resume Deep Focus Session'
            : `Start ${focusDurationMinutes}-min Deep Focus Study Session`,
        category: 'Focus',
        shortcut: 'P',
        action: () => { togglePomodoro(); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'focus-break',
        label: 'Request 5-Minute Break (Brevo Transactional Email Verification)',
        category: 'Focus',
        action: () => { handleOpenBreakModal(); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'focus-fullscreen',
        label: isFullscreen ? 'Exit Full-screen Study Interface' : 'Enter Full-screen Study Interface',
        category: 'Focus',
        action: () => { requestFullscreenStudy(); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'focus-reset',
        label: 'End / Reset Focus Session',
        category: 'Focus',
        action: () => { endFocusSession(); setCommandMenuOpen(false); },
        available: true,
      },
      {
        id: 'features-menu',
        label: 'Open Optional Features Switches Menu',
        category: 'Settings',
        shortcut: 'M',
        action: () => { setActiveTab('features'); setDrawerOpen(true); setCommandMenuOpen(false); },
        available: true,
      },
    ];

    if (!commandSearch.trim()) return list;
    const q = commandSearch.toLowerCase();
    return list.filter(item => item.label.toLowerCase().includes(q) || item.category.toLowerCase().includes(q));
  }, [commandSearch, isFocusModeActive, isPomoRunning, config.optionalFeatures, config.routineMode, config.calendar.visible, recenterWidgets, handleToggleFocusMode, toggleRoutineMode, handleNextQuoteDate, handlePrevQuoteDate, handleResetQuoteToToday, updateConfig, togglePomodoro, resetPomodoro]);

  const handleCommandKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedCommandIndex(prev => (prev + 1) % commandActions.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedCommandIndex(prev => (prev - 1 + commandActions.length) % commandActions.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const item = commandActions[selectedCommandIndex];
      if (item && item.available) {
        item.action();
      }
    }
  };

  const radiusClass = config.personalization.widgetRadius === 'normal' ? 'rounded-2xl' : config.personalization.widgetRadius === 'pill' ? 'rounded-[32px]' : 'rounded-[24px]';

  return (
    <div
      ref={dashboardRef}
      id="app"
      onContextMenu={handleContextMenu}
      onClick={handleDashboardClick}
      className={`relative w-screen h-screen min-h-screen h-[100dvh] overflow-hidden select-none bg-transparent text-slate-100 ${
        isFullscreen ? 'is-fullscreen' : ''
      } ${
        isPlacementModeActive ? 'cursor-crosshair' : !config.optionalFeatures.widgetCustomization ? 'cursor-default' : ''
      }`}
    >
      {/* ================= CINEMATIC ANIMATED BACKDROP & WALLPAPER LAYER ================= */}
      {motionMirrorWallpaperActive ? (
        <RealisticBoyMotionMirror
          mode="wallpaper"
          isOpen={true}
          isWallpaperModeActive={motionMirrorWallpaperActive}
          onToggleWallpaperMode={(active) => setMotionMirrorWallpaperActive(active)}
        />
      ) : isAnimeStudyRoomActive(config.activeWallpaper, config.wallpaperUrl) ? (
        <AnimeStudyRoomWallpaper
          settings={config.animeStudyRoom}
          reducedMotion={config.personalization.reducedMotion}
          dimmer={isFocusModeActive ? Math.max(70, config.bgDimmer) : undefined}
        />
      ) : isSolarJourneyWallpaperActive(config.activeWallpaper, config.wallpaperUrl) ? (
        <SolarJourneyWallpaper
          settings={config.solarJourney}
          reducedMotion={config.personalization.reducedMotion}
          dimmer={isFocusModeActive ? Math.max(70, config.bgDimmer) : undefined}
        />
      ) : (
        <AnimatedCharacterBackdrop
          canvasTheme={config.canvasTheme}
          wallpaperUrl={config.wallpaperUrl}
          videoUrl={config.videoUrl}
          isStatic={config.isWallpaperStatic}
          reducedMotion={config.personalization.reducedMotion}
          dimmer={isFocusModeActive ? Math.max(75, config.bgDimmer) : config.bgDimmer}
          blur={config.bgBlur}
          brightness={config.bgBrightness}
          saturation={config.bgSaturation}
          scaling={config.wallpaperScaling || 'cover'}
          controls={config.animationControls}
          activeThemeId={config.activeThemeId}
          solarThemeOverride={config.personalization.solarThemeOverride || 'auto'}
          skyMode={skyMode}
          pureBlack={pureBlack}
          onWallpaperFallback={fallbackUrl => {
            updateConfig(prev => ({
              ...prev,
              wallpaperUrl: fallbackUrl,
              activeWallpaper: 'jp-tokyo-cyberpunk',
            }));
          }}
        />
      )}

      {/* Center-of-Dashboard Daily Study Goal Particle Explosion Canvas */}
      <StudyGoalExplosionCanvas
        triggerId={goalExplosionTrigger}
        animationIntensity={config.animationIntensity}
        animationControls={config.animationControls}
        themeColors={explosionThemeColors}
        reducedMotion={config.personalization.reducedMotion || config.isWallpaperStatic}
      />

      {/* ================= FLOATING ACTION CONTROLS (TOP RIGHT CORNER) ================= */}
      <div
        id="floating-hud"
        style={{ display: isFullscreen ? 'none' : 'flex' }}
        className={`absolute top-4 right-4 sm:top-6 sm:right-6 z-40 items-center gap-2 transition-all duration-300 ${
          isFullscreen ? 'hidden pointer-events-none opacity-0' : 'flex'
        }`}
      >
        {/* Layout Control */}
        <button
          onClick={applyLaptopFitLayout}
          title="Reset Layout to Default Laptop Fit"
          aria-label="Reset Layout"
          className="p-2.5 sm:p-3 min-w-[44px] min-h-[44px] sm:min-w-[48px] sm:min-h-[48px] rounded-2xl hud-btn cursor-pointer flex items-center justify-center bg-black/40 hover:bg-black/60 border border-white/10 text-cyan-400 hover:text-white transition shadow-sm"
        >
          <Laptop className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        {/* Click-to-Add Placement Mode Button */}
        <button
          onClick={() => {
            setIsPlacementModeActive(prev => !prev);
            if (!isPlacementModeActive) {
              setPlacementModal({
                isOpen: true,
                x: Math.round(window.innerWidth / 2 - 190),
                y: Math.round(window.innerHeight / 2 - 160),
                occupiedBy: null,
                occupiedWidgetLabel: null,
              });
            } else {
              setPlacementModal(null);
            }
          }}
          title={isPlacementModeActive ? 'Exit Widget Placement Mode' : 'Click to Add / Place Widget At Selected Location'}
          aria-label="Toggle Widget Placement Mode"
          className={`p-2.5 sm:p-3 min-w-[44px] min-h-[44px] sm:min-w-[48px] sm:min-h-[48px] rounded-2xl hud-btn cursor-pointer flex items-center justify-center border transition shadow-sm ${
            isPlacementModeActive
              ? 'bg-emerald-500/30 border-emerald-400 text-emerald-300 shadow-[0_0_20px_rgba(16,185,129,0.35)] ring-1 ring-emerald-400'
              : 'bg-black/40 hover:bg-black/60 border-white/10 text-white/80 hover:text-white'
          }`}
        >
          <Crosshair className={`w-4 h-4 sm:w-5 sm:h-5 ${isPlacementModeActive ? 'animate-spin' : ''}`} />
        </button>



        {/* Unobtrusive Background Auto Sync Status Pill */}
        <div
          title={isOffline ? 'Offline mode - changes saved locally' : syncStatus === 'saving' ? 'Syncing to cloud storage...' : 'Auto Sync Active - All data persistently backed up'}
          className="px-3 py-2 min-h-[44px] sm:min-h-[48px] rounded-2xl flex items-center gap-2 bg-black/40 border border-white/10 text-xs text-white shadow-sm"
        >
          <span className={`w-2 h-2 rounded-full ${
            isOffline ? 'bg-amber-400 animate-pulse' :
            syncStatus === 'saving' ? 'bg-cyan-400 animate-ping' :
            syncStatus === 'error' ? 'bg-rose-400' :
            'bg-emerald-400'
          }`} />
          <span className="font-mono text-[11px] text-white/80 hidden sm:inline">
            {isOffline ? 'Offline' : syncStatus === 'saving' ? 'Syncing...' : syncStatus === 'error' ? 'Sync Retry' : 'Synced'}
          </span>
          <span className="font-bold text-[10px] px-1.5 py-0.5 rounded bg-white/5 text-amber-300 font-mono hidden md:inline border border-white/5">
            BK NITHILESHVAR
          </span>
        </div>

        {/* Visual Customization Studio Button (Themes, Wallpapers, 50 Presets) */}
        <button
          onClick={() => setStudioOpen(true)}
          title="Studio (Themes, Wallpapers & 50 Grid Layouts) [Press V]"
          aria-label="Open Studio Customization"
          className="p-2.5 sm:p-3 min-w-[44px] min-h-[44px] sm:min-w-[48px] sm:min-h-[48px] rounded-2xl hud-btn cursor-pointer flex items-center justify-center bg-black/40 hover:bg-black/60 border border-white/10 text-emerald-300 hover:text-emerald-200 transition shadow-sm"
        >
          <Palette className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        {/* Daily Registry & Personal History Button */}
        <button
          onClick={() => setHistoryModalOpen(true)}
          title="Daily Registry & Personal History (Firebase Persistent Study Records)"
          aria-label="Open Daily Registry & Personal History"
          className="p-2.5 sm:p-3 min-w-[44px] min-h-[44px] sm:min-w-[48px] sm:min-h-[48px] rounded-2xl hud-btn cursor-pointer flex items-center justify-center bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-300 transition shadow-[0_0_15px_rgba(6,182,212,0.2)] relative"
        >
          <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-300" />
          {Object.keys(dailyRegistryHistory).length > 0 && (
            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-cyan-400" />
          )}
        </button>

        {/* Study Command Center Navigation Button */}
        <button
          onClick={() => setStudyCommandCenterOpen(true)}
          title="Study Command Center (Chronos Dual-Sync & 18 Widgets) [Press S]"
          aria-label="Open Study Command Center"
          className="px-3 py-2 min-h-[44px] sm:min-h-[48px] rounded-2xl hud-btn cursor-pointer flex items-center gap-2 bg-gradient-to-r from-cyan-500/20 to-amber-500/20 hover:from-cyan-500/35 hover:to-amber-500/35 border border-cyan-400/40 text-cyan-200 transition shadow-[0_0_16px_rgba(6,182,212,0.25)] font-semibold text-xs"
        >
          <Timer className="w-4 h-4 text-cyan-300" />
          <span className="hidden md:inline font-sans font-bold tracking-wide text-white">Study Command Center</span>
        </button>

        {/* Realistic 3D Boy — Live AI Motion Tracking Button */}
        <button
          onClick={() => {
            if (motionMirrorWallpaperActive) {
              setMotionMirrorWallpaperActive(false);
            }
            setMotionMirrorModalOpen(true);
          }}
          title="3D Boy Live AI Motion Tracking"
          aria-label="Open 3D Boy Live AI Motion Tracking"
          className={`p-2.5 sm:p-3 min-w-[44px] min-h-[44px] sm:min-w-[48px] sm:min-h-[48px] rounded-2xl hud-btn cursor-pointer flex items-center justify-center border transition shadow-sm ${
            motionMirrorWallpaperActive || motionMirrorModalOpen
              ? 'bg-emerald-500/25 border-emerald-400 text-emerald-300'
              : 'bg-black/40 hover:bg-black/60 border-white/10 text-cyan-300 hover:text-white'
          }`}
        >
          <Camera className="w-4 h-4 sm:w-5 sm:h-5" />
        </button>

        {/* Fullscreen Mode Icon */}
        <button
          onClick={() => {
            if (!document.fullscreenElement) {
              document.documentElement.requestFullscreen().catch(() => {});
            } else {
              document.exitFullscreen().catch(() => {});
            }
          }}
          title={isFullscreen ? 'Exit Full Screen (Press F)' : 'Full Screen Pure View (Press F)'}
          aria-label="Toggle Full Screen"
          className="p-2.5 sm:p-3 min-w-[44px] min-h-[44px] sm:min-w-[48px] sm:min-h-[48px] rounded-2xl hud-btn cursor-pointer flex items-center justify-center bg-black/40 hover:bg-black/60 border border-white/10 text-white/80 hover:text-white transition shadow-sm"
        >
          {isFullscreen ? <Minimize className="w-4 h-4 sm:w-5 sm:h-5 text-cyan-300" /> : <Maximize className="w-4 h-4 sm:w-5 sm:h-5 text-white/80" />}
        </button>

        {/* Menu Bar Icon */}
        <button
          onClick={() => setDrawerOpen(true)}
          title="Menu & Settings (Press M)"
          aria-label="Open Settings and Features Menu"
          className="p-2.5 sm:p-3 min-w-[44px] min-h-[44px] sm:min-w-[48px] sm:min-h-[48px] rounded-2xl hud-btn cursor-pointer relative flex items-center justify-center bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-400/40 text-cyan-300 transition shadow-[0_0_15px_rgba(6,182,212,0.2)]"
        >
          <MenuIcon className="w-4 h-4 sm:w-5 sm:h-5" />
          {syncStatus === 'saving' ? (
            <span className="absolute -top-1 -right-1 w-2.5 h-2.5 rounded-full bg-amber-400 animate-pulse" />
          ) : syncStatus === 'saved' ? (
            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-emerald-400" />
          ) : (
            <span className="absolute -top-1 -right-1 w-2 h-2 rounded-full bg-cyan-400" />
          )}
        </button>
      </div>



      {/* Focus Mode overlay removed per user request */}

      {/* ================= 1. DAILY MOTIVATION WIDGET (FEATURE 1) ================= */}
      {config.optionalFeatures.dailyMotivation && config.motivation.visible && !isFocusModeActive && (
        <div
          ref={motivationRef}
          id="motivation-widget"
          onPointerDown={e => handlePointerDown(e, 'motivation')}
          onWheel={e => handleWheelZoom(e, 'motivation')}
          className={`dashboard-widget z-20 px-4 py-3.5 flex flex-col justify-between ${
            config.optionalFeatures.widgetCustomization ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          } ${getWidgetMaterialClass(config.motivation.glassBg)} ${focusedWidget === 'motivation' ? 'widget-focused' : ''} ${radiusClass}`}
          style={{
            width: motivationBox.width,
            height: motivationBox.height,
            minHeight: 152,
            left: motivationBox.x,
            top: motivationBox.y,
            ...getWidgetComputedStyle('motivation'),
          }}
        >
          {showHandles && (
            <>
              <div className="drag-pill absolute top-2 left-1/2 -translate-x-1/2 w-8 h-1 rounded-full bg-amber-400/40 pointer-events-none" />
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  toggleWidgetTransparency('motivation');
                }}
                title={config.motivation.glassBg ? 'Switch Motivation to Transparent' : 'Switch Motivation to Glass Card'}
                className="no-drag absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/60 hover:bg-black/90 text-[9px] font-mono text-white/80 hover:text-white border border-white/20 transition cursor-pointer z-30 flex items-center gap-1 shadow-sm"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${config.motivation.glassBg ? 'bg-cyan-400' : 'bg-amber-400'}`} />
                <span>{config.motivation.glassBg ? 'Glass' : 'Transp.'}</span>
              </button>
            </>
          )}

          {/* Top Bar with Date, Category, and Navigation Controls */}
          <div className="flex items-center justify-between no-drag pb-2 border-b border-white/10 gap-2 flex-wrap">
            <div className="flex items-center gap-2 min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] uppercase font-bold tracking-widest text-amber-300 font-['Plus_Jakarta_Sans'] shrink-0">
                <Quote className="w-3.5 h-3.5 text-amber-400" />
                <span className="hidden xs:inline">DAILY QUOTE</span>
              </div>

              {/* Exact Calendar Date Pill */}
              <span
                className={`px-2 py-0.5 rounded-md text-[10px] font-mono tracking-wide font-medium flex items-center gap-1 shrink-0 ${
                  isViewingToday
                    ? 'bg-amber-400/20 text-amber-300 border border-amber-400/35'
                    : 'bg-cyan-500/20 text-cyan-300 border border-cyan-500/35'
                }`}
                title={`Calendar Date: ${selectedQuoteDate}`}
              >
                <span>{selectedQuoteDate}</span>
                {isViewingToday ? (
                  <span className="text-[9px] uppercase font-bold text-amber-400">• Today</span>
                ) : (
                  <span className="text-[9px] uppercase font-bold text-cyan-400">• Browsing</span>
                )}
              </span>

              {/* Category Pill */}
              <span
                className="hidden sm:inline-block px-2 py-0.5 rounded-md text-[10px] font-semibold bg-white/10 text-white/90 border border-white/10 truncate max-w-[130px]"
                title={`Category: ${activeQuote.category} (${activeQuote.theme})`}
              >
                {activeQuote.category}
              </span>
            </div>

            {/* Action Buttons: Return to Today, Prev, Next, Copy, Favorite */}
            <div className="flex items-center gap-1 shrink-0">
              {/* Return to Today Button (Visible if navigated away) */}
              {!isViewingToday && (
                <button
                  type="button"
                  onClick={handleResetQuoteToToday}
                  title="Return to Today's Quote"
                  className="px-2 py-0.5 rounded-md bg-amber-400/25 hover:bg-amber-400/40 text-amber-300 border border-amber-400/45 text-[10px] font-bold transition cursor-pointer flex items-center gap-1 shadow-sm"
                >
                  <RotateCcw className="w-2.5 h-2.5" />
                  <span>Today</span>
                </button>
              )}

              {/* Previous Day Date Button */}
              <button
                type="button"
                onClick={handlePrevQuoteDate}
                title="View Previous Day's Quote"
                className="p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10 border border-transparent hover:border-white/10 transition cursor-pointer"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>

              {/* Next Day Date Button */}
              <button
                type="button"
                onClick={handleNextQuoteDate}
                title="View Next Day's Quote"
                className="p-1 rounded-lg text-white/70 hover:text-white hover:bg-white/10 border border-transparent hover:border-white/10 transition cursor-pointer"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>

              {/* Copy Quote Button */}
              <button
                type="button"
                onClick={handleCopyQuote}
                title={quoteCopied ? 'Quote copied to clipboard!' : 'Copy this quote'}
                className={`p-1 rounded-lg transition cursor-pointer border ${
                  quoteCopied
                    ? 'text-emerald-400 bg-emerald-500/20 border-emerald-400/40 shadow-[0_0_10px_rgba(16,185,129,0.3)]'
                    : 'text-white/70 hover:text-white hover:bg-white/10 border-transparent hover:border-white/10'
                }`}
              >
                {quoteCopied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              </button>

              {/* Favorite Toggle Button */}
              <button
                type="button"
                onClick={() => handleToggleFavouriteQuote(selectedQuoteDate)}
                title={isCurrentQuoteFavorited ? 'Remove from favourite quotes' : 'Add to favourite quotes'}
                className={`p-1 rounded-lg transition cursor-pointer border ${
                  isCurrentQuoteFavorited
                    ? 'text-rose-400 bg-rose-500/20 border-rose-500/40 shadow-[0_0_10px_rgba(244,63,94,0.3)]'
                    : 'text-white/60 hover:text-rose-300 hover:bg-white/10 border-transparent hover:border-white/10'
                }`}
              >
                <Heart className={`w-3.5 h-3.5 ${isCurrentQuoteFavorited ? 'fill-rose-400 text-rose-400' : ''}`} />
              </button>
            </div>
          </div>

          {/* Central Unique Daily Quote with Smooth Text Animation & High Legibility */}
          <div
            key={activeQuote.date}
            className="my-2.5 text-center no-drag px-1 animate-in fade-in zoom-in-95 duration-200"
          >
            <p className="text-xs sm:text-[13.5px] font-medium text-white/95 leading-relaxed italic drop-shadow-[0_2px_10px_rgba(0,0,0,0.9)] font-['DM_Sans']">
              "{activeQuote.quote}"
            </p>
            <div className="flex items-center justify-center gap-2 mt-1.5 text-[10px] font-semibold tracking-wider text-amber-300/90 uppercase flex-wrap">
              <span>— {activeQuote.category}</span>
              <span className="opacity-40">•</span>
              <span className="text-white/60 font-mono text-[9px]">
                Day {activeQuote.dayNumber} of 137 ({activeQuote.daysRemaining}d to Exam)
              </span>
              {isCurrentQuoteFavorited && (
                <span className="text-rose-400 text-[10px] font-bold">♥ Favorited</span>
              )}
            </div>
          </div>

          {/* Bottom Daily Study Goal Intention, Target Hours & Completion Trigger */}
          <div className="pt-2 border-t border-white/10 no-drag space-y-1.5 text-[10px]">
            <div className="flex items-center justify-between gap-2">
              <input
                type="text"
                value={config.motivation.personalIntention}
                onChange={e => updateConfig(p => ({ ...p, motivation: { ...p.motivation, personalIntention: e.target.value } }))}
                placeholder="Define your daily study goal..."
                className="bg-transparent border-0 text-white/75 focus:text-white focus:outline-none flex-1 min-w-0 truncate placeholder-white/30 text-[11px]"
              />

              <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                <span className="text-[10px] text-white/55">
                  {(todayStudiedMinutes / 60).toFixed(1)}h /
                </span>
                <div className="flex items-center rounded-lg bg-white/5 border border-white/10 overflow-hidden">
                  <button
                    type="button"
                    onClick={() =>
                      updateConfig(p => ({
                        ...p,
                        motivation: {
                          ...p.motivation,
                          dailyGoalHours: Math.max(0.5, Number(((p.motivation.dailyGoalHours ?? 4) - 0.5).toFixed(1))),
                        },
                      }))
                    }
                    className="px-1.5 py-0.5 text-white/65 hover:text-white hover:bg-white/10 cursor-pointer transition"
                    title="Decrease daily goal hours"
                  >
                    -
                  </button>
                  <span className="px-1.5 text-[10px] font-semibold text-white/90">
                    {motivationGoalHours}h
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextGoal = Math.min(16, Number(((config.motivation.dailyGoalHours ?? 4) + 0.5).toFixed(1)));
                      updateConfig(p => ({
                        ...p,
                        motivation: {
                          ...p.motivation,
                          dailyGoalHours: nextGoal,
                        },
                      }));
                    }}
                    className="px-1.5 py-0.5 text-white/65 hover:text-white hover:bg-white/10 cursor-pointer transition"
                    title="Increase daily goal hours"
                  >
                    +
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleToggleMotivationDailyGoal}
                  className="px-2.5 py-1 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer transition whitespace-nowrap shrink-0 border"
                  style={
                    isDailyGoalCompletedToday
                      ? {
                          backgroundColor: explosionThemeColors.accent,
                          borderColor: explosionThemeColors.accent,
                          color: (() => {
                            const hex = explosionThemeColors.accent.replace('#', '');
                            if (hex.length >= 6) {
                              const r = parseInt(hex.slice(0, 2), 16);
                              const g = parseInt(hex.slice(2, 4), 16);
                              const b = parseInt(hex.slice(4, 6), 16);
                              const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b;
                              return lum > 140 ? '#04120c' : '#ffffff';
                            }
                            return '#ffffff';
                          })(),
                          boxShadow: `0 0 14px ${explosionThemeColors.glow}66`,
                        }
                      : {
                          backgroundColor: 'rgba(255,255,255,0.08)',
                          borderColor: 'rgba(255,255,255,0.16)',
                          color: '#ffffff',
                        }
                  }
                  title={
                    isDailyGoalCompletedToday
                      ? 'Daily study goal completed! Click to reset today.'
                      : 'Mark today’s daily study goal as completed'
                  }
                >
                  <Check className="w-3 h-3" />
                  <span>{isDailyGoalCompletedToday ? 'Goal Done' : 'Complete Goal'}</span>
                </button>
              </div>
            </div>

            {/* Subtle Theme-Colored Daily Goal Progress Bar */}
            <div className="w-full h-1 rounded-full bg-white/10 overflow-hidden">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${dailyGoalProgressPct}%`,
                  backgroundColor: explosionThemeColors.accent,
                }}
              />
            </div>
          </div>

          {showHandles && (
            <>
              <div className="resize-handle resize-se text-amber-400" data-handle="se" />
              <div className="resize-handle resize-sw text-amber-400" data-handle="sw" />
              <div className="resize-handle resize-ne text-amber-400" data-handle="ne" />
              <div className="resize-handle resize-nw text-amber-400" data-handle="nw" />
            </>
          )}
        </div>
      )}

      {/* ================= WIDGET 0: CUSTOM NAME WIDGET (BK NITHILESHVAR) ================= */}
      {config.nameWidget.visible && !isFocusModeActive && (
        <div
          ref={nameWidgetRef}
          id="name-widget"
          onPointerDown={e => handlePointerDown(e, 'nameWidget')}
          onWheel={e => handleWheelZoom(e, 'nameWidget')}
          className={`dashboard-widget z-20 px-6 py-4 flex flex-col justify-center items-center ${
            config.optionalFeatures.widgetCustomization ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          } text-center ${getWidgetMaterialClass(config.nameWidget.glassBg)} ${focusedWidget === 'nameWidget' ? 'widget-focused' : ''} ${radiusClass}`}
          style={{
            width: nameWidgetBox.width,
            height: nameWidgetBox.height,
            left: nameWidgetBox.x,
            top: nameWidgetBox.y,
            ...getWidgetComputedStyle('nameWidget'),
          }}
        >
          {showHandles && (
            <>
              <div className="drag-pill absolute top-2 left-1/2 -translate-x-1/2 w-8 h-1 rounded-full bg-cyan-400/40 pointer-events-none" />
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  toggleWidgetTransparency('nameWidget');
                }}
                title={config.nameWidget.glassBg ? 'Switch Name Banner to Transparent' : 'Switch Name Banner to Glass Card'}
                className="no-drag absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/60 hover:bg-black/90 text-[9px] font-mono text-white/80 hover:text-white border border-white/20 transition cursor-pointer z-30 flex items-center gap-1 shadow-sm"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${config.nameWidget.glassBg ? 'bg-cyan-400' : 'bg-amber-400'}`} />
                <span>{config.nameWidget.glassBg ? 'Glass' : 'Transp.'}</span>
              </button>
            </>
          )}

          <div className="w-full flex flex-col items-center pointer-events-none">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-amber-400 animate-pulse" />
              <h1 className="text-xl sm:text-2xl font-black tracking-[0.18em] uppercase text-white font-['Anton'] drop-shadow-md">
                {config.nameWidget.title || 'BK NITHILESHVAR'}
              </h1>
              <Sparkles className="w-4 h-4 text-amber-400 animate-pulse" />
            </div>

            <div className="flex items-center gap-2 mt-1.5 flex-wrap justify-center">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-semibold tracking-wider uppercase bg-amber-400/20 text-amber-300 border border-amber-400/40 flex items-center gap-1">
                <Award className="w-3 h-3 text-amber-300" />
                <span>Centum Aspirant (Chemistry • Physics • Maths)</span>
              </span>
              <button
                type="button"
                onClick={() => toggleRoutineMode()}
                className="no-drag pointer-events-auto px-2 py-0.5 rounded-full text-[10px] font-medium tracking-wide bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 cursor-pointer transition flex items-center gap-1"
                title="Click to switch between School Day and Leave Day schedule"
              >
                {config.routineMode === 'school' ? <School className="w-2.5 h-2.5" /> : <Coffee className="w-2.5 h-2.5" />}
                <span>{config.routineMode === 'school' ? 'School Day' : 'Leave Day'}</span>
                <span className="text-[9px] opacity-60 underline ml-0.5">Change</span>
              </button>
            </div>
          </div>

          {showHandles && (
            <>
              <div className="resize-handle resize-se text-amber-400" data-handle="se" />
              <div className="resize-handle resize-sw text-amber-400" data-handle="sw" />
              <div className="resize-handle resize-ne text-amber-400" data-handle="ne" />
              <div className="resize-handle resize-nw text-amber-400" data-handle="nw" />
            </>
          )}
        </div>
      )}

      {/* ================= WIDGET 1: FLOCUS CLOCK WIDGET ================= */}
      {config.clock.visible !== false && (
        <div
          ref={clockRef}
          id="clock-widget"
          onPointerDown={e => handlePointerDown(e, 'clock')}
          onWheel={e => handleWheelZoom(e, 'clock')}
          className={`dashboard-widget z-20 px-6 sm:px-8 py-5 sm:py-6 flex flex-col justify-center ${
            config.optionalFeatures.widgetCustomization ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          } ${getClockArchClass()} ${getWidgetMaterialClass(config.clock.glassBg)} ${focusedWidget === 'clock' ? 'widget-focused' : ''} ${radiusClass}`}
          style={{
            width: clockBox.width,
            height: clockBox.height,
            left: clockBox.x,
            top: clockBox.y,
            ...getWidgetComputedStyle('clock'),
          }}
        >
          {showHandles && (
            <>
              <div className="drag-pill absolute top-2 left-1/2 -translate-x-1/2 w-8 h-1 rounded-full bg-white/40 pointer-events-none" />
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  toggleWidgetTransparency('clock');
                }}
                title={config.clock.glassBg ? 'Switch Clock to Transparent' : 'Switch Clock to Glass Card'}
                className="no-drag absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/60 hover:bg-black/90 text-[9px] font-mono text-white/80 hover:text-white border border-white/20 transition cursor-pointer z-30 flex items-center gap-1 shadow-sm"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${config.clock.glassBg ? 'bg-cyan-400' : 'bg-amber-400'}`} />
                <span>{config.clock.glassBg ? 'Glass' : 'Transp.'}</span>
              </button>
            </>
          )}

        <div id="clock-container" className="w-full flex flex-col items-center justify-center text-center pointer-events-none">
          <div
            id="digits-row"
            className="flex items-baseline justify-center tracking-tight leading-none tabular-digits"
            style={{ color: config.clock.color, ...glowStyle }}
          >
            <span id="time-main" className="leading-none tabular-digits font-normal" style={{ fontSize: `${clockFontSize}px` }}>
              {displayHoursStr}:{minutes}
            </span>

            {config.clock.showSeconds && (
              <>
                <span id="time-colon-sec" className="opacity-50 px-1 leading-none" style={{ fontSize: `${clockFontSize}px` }}>
                  :
                </span>
                <span id="time-seconds" className="leading-none tabular-digits font-normal" style={{ fontSize: `${clockFontSize}px` }}>
                  {seconds}
                </span>
              </>
            )}

            {config.clock.showSeconds && config.clock.showMs && (
              <>
                <span id="time-colon-ms" className="opacity-35 px-1 leading-none text-[0.65em]" style={{ fontSize: `${clockFontSize}px` }}>
                  :
                </span>
                <span id="time-ms" className="text-[0.65em] opacity-75 leading-none tabular-digits font-normal" style={{ fontSize: `${clockFontSize}px` }}>
                  {milliseconds}
                </span>
              </>
            )}

            {config.clock.is12h && (
              <span id="time-ampm" className="ml-2.5 text-[0.32em] font-bold tracking-wider uppercase opacity-60 leading-none" style={{ fontSize: `${clockFontSize}px` }}>
                {ampm}
              </span>
            )}
          </div>

          {config.clock.showDate && (
            <div
              id="date-display"
              className="mt-3 font-medium tracking-wide opacity-75 flex items-center justify-center gap-3 flex-wrap"
              style={{ fontSize: `${dateFontSize}px`, color: config.clock.color }}
            >
              <span id="date-text">{dateFormatted}</span>
              <button
                type="button"
                onClick={togglePomodoro}
                className="no-drag px-2.5 py-0.5 rounded-full bg-amber-500/20 hover:bg-amber-500/40 text-amber-300 font-bold text-[10px] border border-amber-500/40 transition cursor-pointer flex items-center gap-1 shadow"
                title="Start or pause study timer"
              >
                <span>⏱</span>
                <span>{focusSessionState === 'running' ? 'Pause Timer' : 'Start Timer'}</span>
              </button>
            </div>
          )}
        </div>

        {showHandles && (
          <>
            <div className="resize-handle resize-se" data-handle="se" />
            <div className="resize-handle resize-sw" data-handle="sw" />
            <div className="resize-handle resize-ne" data-handle="ne" />
            <div className="resize-handle resize-nw" data-handle="nw" />
          </>
        )}
      </div>
      )}

      {/* ================= WIDGET 2: PUBLIC EXAM COUNTDOWN WIDGET ================= */}
      {!isFocusModeActive && config.countdown.visible !== false && (
        <div
          ref={countdownRef}
          id="countdown-widget"
          onPointerDown={e => handlePointerDown(e, 'countdown')}
          onWheel={e => handleWheelZoom(e, 'countdown')}
          className={`dashboard-widget z-20 px-6 sm:px-8 py-6 flex flex-col justify-center ${
            config.optionalFeatures.widgetCustomization ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          } ${getWidgetMaterialClass(config.countdown.glassBg)} ${focusedWidget === 'countdown' ? 'widget-focused' : ''} ${radiusClass}`}
          style={{
            width: countdownBox.width,
            height: countdownBox.height,
            left: countdownBox.x,
            top: countdownBox.y,
            ...getWidgetComputedStyle('countdown'),
          }}
        >
          {showHandles && (
            <>
              <div className="drag-pill absolute top-2 left-1/2 -translate-x-1/2 w-8 h-1 rounded-full bg-cyan-400/40 pointer-events-none" />
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  toggleWidgetTransparency('countdown');
                }}
                title={config.countdown.glassBg ? 'Switch Countdown to Transparent' : 'Switch Countdown to Glass Card'}
                className="no-drag absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/60 hover:bg-black/90 text-[9px] font-mono text-white/80 hover:text-white border border-white/20 transition cursor-pointer z-30 flex items-center gap-1 shadow-sm"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${config.countdown.glassBg ? 'bg-cyan-400' : 'bg-amber-400'}`} />
                <span>{config.countdown.glassBg ? 'Glass' : 'Transp.'}</span>
              </button>
            </>
          )}

          <div id="countdown-container" className="w-full flex flex-col items-center justify-center text-center pointer-events-none">
            <div className="flex items-center gap-2 mb-2 sm:mb-2.5">
              <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
              <h3
                id="countdown-title"
                className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.25em] text-cyan-400/90 font-['Plus_Jakarta_Sans']"
              >
                {config.countdown.title || 'PUBLIC EXAM COUNTDOWN'}
              </h3>
            </div>

            {isExamToday ? (
              <div className="py-2 px-4 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 font-semibold tracking-wider text-xs sm:text-sm uppercase my-2">
                PUBLIC EXAMS START TODAY
              </div>
            ) : isExamPassed ? (
              <div className="py-2 px-4 rounded-xl bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 font-semibold tracking-wider text-xs sm:text-sm uppercase my-2">
                PUBLIC EXAMS HAVE STARTED
              </div>
            ) : (
              <div id="countdown-active-view" className="flex flex-col items-center justify-center">
                <div className="flex items-baseline justify-center tracking-tight leading-none tabular-digits">
                  <span
                    id="cd-days-val"
                    className="font-['Plus_Jakarta_Sans'] font-extralight text-white leading-none tabular-digits"
                    style={{ fontSize: `${cdDayFontSize}px` }}
                  >
                    {cdDays}
                  </span>
                  <span id="cd-days-label" className="ml-2 sm:ml-3 text-xs sm:text-sm font-light text-slate-400 uppercase tracking-widest leading-none">
                    Days
                  </span>
                </div>

                <div id="cd-subgrid" className="flex items-center justify-center gap-3 sm:gap-6 mt-3 sm:mt-4 text-slate-300">
                  <div className="flex flex-col items-center">
                    <span className="text-sm sm:text-lg font-medium tabular-digits text-white font-['Plus_Jakarta_Sans']">
                      {String(cdHours).padStart(2, '0')}
                    </span>
                    <span className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400 font-normal">
                      Hours
                    </span>
                  </div>

                  <span className="text-slate-600 font-light text-xs -mt-3.5">:</span>

                  <div className="flex flex-col items-center">
                    <span className="text-sm sm:text-lg font-medium tabular-digits text-white font-['Plus_Jakarta_Sans']">
                      {String(cdMinutes).padStart(2, '0')}
                    </span>
                    <span className="text-[9px] sm:text-[10px] uppercase tracking-wider text-slate-400 font-normal">
                      Mins
                    </span>
                  </div>

                  {config.countdown.showSeconds && (
                    <>
                      <span className="text-slate-600 font-light text-xs -mt-3.5">:</span>
                      <div className="flex flex-col items-center">
                        <span className="text-sm sm:text-lg font-medium tabular-digits text-cyan-400 font-['Plus_Jakarta_Sans']">
                          {String(cdSeconds).padStart(2, '0')}
                        </span>
                        <span className="text-[9px] sm:text-[10px] uppercase tracking-wider text-cyan-400/70 font-normal">
                          Secs
                        </span>
                      </div>
                    </>
                  )}
                </div>
              </div>
            )}

            <div className="mt-3 sm:mt-3.5 text-[10px] sm:text-xs font-normal tracking-wider text-slate-400 opacity-80">
              <span>{examDateLabel}</span>
            </div>
          </div>

          {showHandles && (
            <>
              <div className="resize-handle resize-se text-cyan-400" data-handle="se" />
              <div className="resize-handle resize-sw text-cyan-400" data-handle="sw" />
              <div className="resize-handle resize-ne text-cyan-400" data-handle="ne" />
              <div className="resize-handle resize-nw text-cyan-400" data-handle="nw" />
            </>
          )}
        </div>
      )}

      {/* ================= WIDGET 3: LIVE ROUTINE NOTIFICATION WIDGET ================= */}
      {config.notification.visible && (
        <div
          ref={notifRef}
          id="notification-widget"
          onPointerDown={e => handlePointerDown(e, 'notification')}
          onWheel={e => handleWheelZoom(e, 'notification')}
          className={`dashboard-widget z-20 px-5 sm:px-6 py-4 flex flex-col justify-between ${
            config.optionalFeatures.widgetCustomization ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          } ${getWidgetMaterialClass(config.notification.glassBg)} ${focusedWidget === 'notification' ? 'widget-focused' : ''} ${radiusClass}`}
          style={{
            width: notificationBox.width,
            height: notificationBox.height,
            left: notificationBox.x,
            top: notificationBox.y,
            ...getWidgetComputedStyle('notification'),
          }}
        >
          {showHandles && (
            <>
              <div className="drag-pill absolute top-2 left-1/2 -translate-x-1/2 w-8 h-1 rounded-full bg-amber-400/40 pointer-events-none" />
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  toggleWidgetTransparency('notification');
                }}
                title={config.notification.glassBg ? 'Switch Routine Alert to Transparent' : 'Switch Routine Alert to Glass Card'}
                className="no-drag absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/60 hover:bg-black/90 text-[9px] font-mono text-white/80 hover:text-white border border-white/20 transition cursor-pointer z-30 flex items-center gap-1 shadow-sm"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${config.notification.glassBg ? 'bg-cyan-400' : 'bg-amber-400'}`} />
                <span>{config.notification.glassBg ? 'Glass' : 'Transp.'}</span>
              </button>
            </>
          )}

          <div className="flex items-center justify-between no-drag">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-400 animate-ping" />
              <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.2em] text-amber-400/90 font-['Plus_Jakarta_Sans']">
                <Bell className="w-3.5 h-3.5 text-amber-400" />
                <span>ROUTINE ALERT</span>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => toggleRoutineMode()}
                className="px-2 py-0.5 rounded-full text-[10px] font-medium tracking-wide bg-white/10 hover:bg-white/20 text-white/90 border border-white/15 transition cursor-pointer flex items-center gap-1"
                title="Switch between School Day and Leave Day schedule"
              >
                {config.routineMode === 'school' ? (
                  <>
                    <School className="w-3 h-3 text-cyan-400" />
                    <span>School Day</span>
                  </>
                ) : (
                  <>
                    <Coffee className="w-3 h-3 text-emerald-400" />
                    <span>Leave Day</span>
                  </>
                )}
                <span className="text-[9px] text-cyan-300 font-bold ml-0.5">⇄</span>
              </button>
            </div>
          </div>

          <div className="my-1.5 p-2.5 rounded-xl bg-black/40 border border-white/5 no-drag flex flex-col justify-center">
            <div className="flex items-center justify-between text-[11px] mb-1">
              <span className="text-amber-400 font-bold flex items-center gap-1">
                <Zap className="w-3 h-3 fill-amber-400" /> NOW ACTIVE
              </span>
              <span className="font-mono text-[10px] text-white/60">{currentSlotInfo.activeSlot?.timeLabel}</span>
            </div>
            <div className="text-xs sm:text-sm font-semibold text-white tracking-wide truncate">
              {currentSlotInfo.activeSlot?.activity}
            </div>

            <div className="w-full bg-white/10 rounded-full h-1 mt-2 overflow-hidden">
              <div
                className="bg-gradient-to-r from-amber-400 to-cyan-400 h-full transition-all duration-500"
                style={{ width: `${currentSlotInfo.slotProgress}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-between text-[10px] text-white/70 border-t border-white/5 pt-1.5 no-drag">
            <div className="flex items-center gap-1 truncate max-w-[55%]">
              <span className="text-white/40">NEXT:</span>
              <span className="truncate text-white/80 font-medium">{currentSlotInfo.nextSlot?.activity}</span>
            </div>
            <div className="flex items-center gap-1 text-cyan-300 font-medium shrink-0">
              <span>{nextExam.icon}</span>
              <span>{nextExam.subject} in {daysToNextExam}d</span>
            </div>
          </div>

          {showHandles && (
            <>
              <div className="resize-handle resize-se text-amber-400" data-handle="se" />
              <div className="resize-handle resize-sw text-amber-400" data-handle="sw" />
              <div className="resize-handle resize-ne text-amber-400" data-handle="ne" />
              <div className="resize-handle resize-nw text-amber-400" data-handle="nw" />
            </>
          )}
        </div>
      )}

      {/* ================= WIDGET 4: CALENDAR WIDGET (OPTIONAL) ================= */}
      {config.optionalFeatures.calendarWidget && config.calendar.visible && !isFocusModeActive && (
        <div
          ref={calendarRef}
          id="calendar-widget"
          onPointerDown={e => handlePointerDown(e, 'calendar')}
          onWheel={e => handleWheelZoom(e, 'calendar')}
          className={`dashboard-widget z-20 px-5 py-4 flex flex-col justify-between ${
            config.optionalFeatures.widgetCustomization ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          } ${getWidgetMaterialClass(config.calendar.glassBg)} ${focusedWidget === 'calendar' ? 'widget-focused' : ''} ${radiusClass}`}
          style={{
            width: calendarBox.width,
            height: calendarBox.height,
            left: calendarBox.x,
            top: calendarBox.y,
            ...getWidgetComputedStyle('calendar'),
          }}
        >
          {showHandles && (
            <>
              <div className="drag-pill absolute top-2 left-1/2 -translate-x-1/2 w-8 h-1 rounded-full bg-sky-400/40 pointer-events-none" />
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  toggleWidgetTransparency('calendar');
                }}
                title={config.calendar.glassBg ? 'Switch Calendar to Transparent' : 'Switch Calendar to Glass Card'}
                className="no-drag absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/60 hover:bg-black/90 text-[9px] font-mono text-white/80 hover:text-white border border-white/20 transition cursor-pointer z-30 flex items-center gap-1 shadow-sm"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${config.calendar.glassBg ? 'bg-cyan-400' : 'bg-amber-400'}`} />
                <span>{config.calendar.glassBg ? 'Glass' : 'Transp.'}</span>
              </button>
            </>
          )}

          <div className="flex items-center justify-between mb-2 no-drag">
            <div className="flex items-center gap-1.5">
              <CalendarIcon className="w-3.5 h-3.5 text-sky-400" />
              <h3 className="text-[11px] font-bold uppercase tracking-wider text-white">
                {MONTHS[calendarViewDate.getMonth()]} {calendarViewDate.getFullYear()}
              </h3>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => setCalendarViewDate(new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() - 1, 1))}
                className="p-1 rounded-lg hover:bg-white/10 text-white/60 hover:text-white transition cursor-pointer"
                title="Previous Month"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setCalendarViewDate(new Date())}
                className="px-1.5 py-0.5 rounded-md bg-white/5 hover:bg-white/15 text-[10px] text-white/70 transition cursor-pointer"
              >
                Today
              </button>
              <button
                type="button"
                onClick={() => setCalendarViewDate(new Date(calendarViewDate.getFullYear(), calendarViewDate.getMonth() + 1, 1))}
                className="p-1 rounded-lg hover:bg-white/10 text-white/60 hover:text-white transition cursor-pointer"
                title="Next Month"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-[10px] font-semibold text-white/40 mb-1 no-drag">
            <span>Su</span><span>Mo</span><span>Tu</span><span>We</span><span>Th</span><span>Fr</span><span>Sa</span>
          </div>

          <div className="grid grid-cols-7 gap-1 text-center text-xs no-drag flex-1 items-center">
            {calendarDays.map((slot, idx) => {
              if (slot.dayNum === null) {
                return <div key={idx} className="h-6" />;
              }

              const hasExam = !!slot.exam;
              const isCentum = slot.exam?.isCentumTarget;

              return (
                <div
                  key={idx}
                  className={`relative h-6 flex items-center justify-center rounded-lg text-[11px] transition ${
                    slot.isToday
                      ? 'bg-sky-500/20 text-sky-300 font-bold border border-sky-400/50'
                      : hasExam
                      ? isCentum
                        ? 'bg-amber-400/20 text-amber-300 font-bold border border-amber-400/40'
                        : 'bg-cyan-500/20 text-cyan-300 font-bold border border-cyan-400/40'
                      : 'text-white/80 hover:bg-white/5'
                  }`}
                  title={slot.exam ? `${slot.exam.subject} Exam (${slot.dateString})` : undefined}
                >
                  <span>{slot.dayNum}</span>
                  {hasExam && (
                    <span className="absolute -bottom-0.5 w-1 h-1 rounded-full bg-amber-400" />
                  )}
                </div>
              );
            })}
          </div>

          <div className="mt-2 pt-2 border-t border-white/5 no-drag text-[10px]">
            {examsInViewedMonth.length > 0 ? (
              <div className="flex items-center gap-1.5 overflow-x-auto py-0.5">
                <span className="text-white/40 font-semibold uppercase text-[9px] shrink-0">Exams:</span>
                {examsInViewedMonth.map(ex => (
                  <span
                    key={ex.id}
                    className={`px-1.5 py-0.5 rounded-full text-[9px] font-medium shrink-0 flex items-center gap-1 ${
                      ex.isCentumTarget ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30' : 'bg-white/10 text-white/80'
                    }`}
                  >
                    <span>{ex.dateStr}:</span>
                    <span>{ex.subject}</span>
                    {ex.isCentumTarget && <span>⭐</span>}
                  </span>
                ))}
              </div>
            ) : (
              <div className="text-white/40 text-[10px] text-center">
                Synchronized with 2027 Public Exam Schedule
              </div>
            )}
          </div>

          {showHandles && (
            <>
              <div className="resize-handle resize-se text-sky-400" data-handle="se" />
              <div className="resize-handle resize-sw text-sky-400" data-handle="sw" />
              <div className="resize-handle resize-ne text-sky-400" data-handle="ne" />
              <div className="resize-handle resize-nw text-sky-400" data-handle="nw" />
            </>
          )}
        </div>
      )}

      {/* ================= WIDGET 5: QUICK TASKS WIDGET ================= */}
      {config.tasks.visible && !isFocusModeActive && (
        <div
          ref={tasksRef}
          id="tasks-widget"
          onPointerDown={e => handlePointerDown(e, 'tasks')}
          onWheel={e => handleWheelZoom(e, 'tasks')}
          className={`dashboard-widget z-20 px-5 sm:px-6 py-5 flex flex-col ${
            config.optionalFeatures.widgetCustomization ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          } ${getWidgetMaterialClass(config.tasks.glassBg)} ${focusedWidget === 'tasks' ? 'widget-focused' : ''} ${radiusClass}`}
          style={{
            width: tasksBox.width,
            height: tasksBox.height,
            left: tasksBox.x,
            top: tasksBox.y,
            ...getWidgetComputedStyle('tasks'),
          }}
        >
          {showHandles && (
            <>
              <div className="drag-pill absolute top-2 left-1/2 -translate-x-1/2 w-8 h-1 rounded-full bg-emerald-400/40 pointer-events-none" />
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  toggleWidgetTransparency('tasks');
                }}
                title={config.tasks.glassBg ? 'Switch Tasks to Transparent' : 'Switch Tasks to Glass Card'}
                className="no-drag absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/60 hover:bg-black/90 text-[9px] font-mono text-white/80 hover:text-white border border-white/20 transition cursor-pointer z-30 flex items-center gap-1 shadow-sm"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${config.tasks.glassBg ? 'bg-cyan-400' : 'bg-amber-400'}`} />
                <span>{config.tasks.glassBg ? 'Glass' : 'Transp.'}</span>
              </button>
            </>
          )}

          <div className="flex items-center justify-between mb-3 no-drag">
            <div className="flex items-center gap-2">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
              <h3 className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.2em] text-emerald-400/90 font-['Plus_Jakarta_Sans']">
                {config.tasks.title || 'QUICK TASKS'}
              </h3>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-[10px] font-medium px-2 py-0.5 rounded-full bg-white/10 text-slate-300">
                {completedTasksCount}/{totalTasksCount} done
              </span>
              {completedTasksCount > 0 && (
                <button
                  onClick={handleClearCompleted}
                  title="Clear completed tasks"
                  className="text-[10px] text-slate-400 hover:text-emerald-400 transition cursor-pointer"
                >
                  Clear Done
                </button>
              )}
            </div>
          </div>

          <form onSubmit={handleAddTask} className="flex items-center gap-1.5 mb-3 no-drag">
            <input
              type="text"
              value={newTaskText}
              onChange={e => setNewTaskText(e.target.value)}
              placeholder="Add study task... (Press Enter)"
              className="flex-1 bg-black/40 hover:bg-black/50 focus:bg-black/60 border border-white/10 focus:border-emerald-500/60 rounded-xl px-3 py-1.5 text-xs text-white placeholder-white/30 focus:outline-none transition"
            />
            <button
              type="submit"
              disabled={!newTaskText.trim()}
              title="Add task"
              className="p-1.5 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 disabled:opacity-40 disabled:hover:bg-emerald-500/20 border border-emerald-500/30 transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
            </button>
          </form>

          <div className="flex-1 overflow-y-auto space-y-1.5 pr-1 no-drag">
            {tasks.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center p-4 text-white/40">
                <CheckCircle2 className="w-8 h-8 mb-2 opacity-50 text-emerald-400" />
                <p className="text-xs font-medium text-white/60">All tasks completed!</p>
                <p className="text-[10px] text-white/40 mt-0.5">Type above to add your next focus goal.</p>
              </div>
            ) : (
              tasks.map(task => (
                <div
                  key={task.id}
                  className={`task-item-animated group flex items-start gap-2.5 p-2 rounded-xl transition-all duration-300 border border-transparent ${
                    task.completed
                      ? 'bg-white/[0.02] opacity-60'
                      : 'bg-white/[0.04] hover:bg-white/[0.08] hover:border-white/10'
                  } ${justCompletedTaskId === task.id ? 'task-just-completed' : ''}`}
                >
                  <button
                    type="button"
                    onClick={() => handleToggleTask(task.id)}
                    aria-label={task.completed ? 'Mark task incomplete' : 'Mark task complete'}
                    className={`mt-0.5 w-4 h-4 rounded-md border flex items-center justify-center transition-all duration-200 cursor-pointer shrink-0 active:scale-90 ${
                      task.completed
                        ? 'bg-emerald-500 border-emerald-500 text-black shadow-[0_0_8px_rgba(16,185,129,0.5)]'
                        : 'border-white/30 hover:border-emerald-400 hover:scale-105 bg-transparent'
                    }`}
                  >
                    {task.completed && <Check className="w-3 h-3 stroke-[3] task-check-spring" />}
                  </button>
                  <span
                    onClick={() => handleToggleTask(task.id)}
                    className={`flex-1 text-xs leading-snug cursor-pointer select-none transition-all duration-200 ${
                      task.completed ? 'line-through text-slate-400' : 'text-slate-100 font-normal hover:text-white'
                    }`}
                  >
                    {task.text}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleDeleteTask(task.id)}
                    title="Delete task"
                    className="task-item-action opacity-0 group-hover:opacity-100 p-1 text-slate-400 hover:text-rose-400 transition cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          {showHandles && (
            <>
              <div className="resize-handle resize-se text-emerald-400" data-handle="se" />
              <div className="resize-handle resize-sw text-emerald-400" data-handle="sw" />
              <div className="resize-handle resize-ne text-emerald-400" data-handle="ne" />
              <div className="resize-handle resize-nw text-emerald-400" data-handle="nw" />
            </>
          )}
        </div>
      )}

      {/* ================= WIDGET 6: DEEP FOCUS STUDY STATION & BREVO BREAK APPROVAL ================= */}
      {config.pomodoro?.visible && (
        <div
          ref={pomodoroRef}
          id="pomodoro-widget"
          onPointerDown={e => handlePointerDown(e, 'pomodoro')}
          onWheel={e => handleWheelZoom(e, 'pomodoro')}
          className={`dashboard-widget z-20 px-5 sm:px-6 py-4 flex flex-col justify-between ${
            config.optionalFeatures.widgetCustomization ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          } ${getWidgetMaterialClass(config.pomodoro?.glassBg ?? true)} ${focusedWidget === 'pomodoro' ? 'widget-focused' : ''} ${radiusClass} ${
            focusSessionState === 'running'
              ? 'shadow-[0_0_25px_rgba(245,158,11,0.25)] border-amber-500/40'
              : focusSessionState === 'onBreak'
              ? 'shadow-[0_0_25px_rgba(16,185,129,0.25)] border-emerald-500/40'
              : ''
          }`}
          style={{
            width: pomodoroBox.width,
            height: pomodoroBox.height,
            left: pomodoroBox.x,
            top: pomodoroBox.y,
            ...getWidgetComputedStyle('pomodoro'),
          }}
        >
          {showHandles && (
            <>
              <div
                className={`drag-pill absolute top-2 left-1/2 -translate-x-1/2 w-8 h-1 rounded-full ${
                  focusSessionState === 'onBreak' ? 'bg-emerald-400/40' : 'bg-amber-400/40'
                } pointer-events-none`}
              />
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  toggleWidgetTransparency('pomodoro');
                }}
                title={config.pomodoro?.glassBg ? 'Switch to Transparent' : 'Switch to Glass Card'}
                className="no-drag absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/60 hover:bg-black/90 text-[9px] font-mono text-white/80 hover:text-white border border-white/20 transition cursor-pointer z-30 flex items-center gap-1 shadow-sm"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${config.pomodoro?.glassBg ? 'bg-cyan-400' : 'bg-amber-400'}`} />
                <span>{config.pomodoro?.glassBg ? 'Glass' : 'Transp.'}</span>
              </button>
            </>
          )}

          {/* Widget Header */}
          <div className="flex items-center justify-between no-drag">
            <div className="flex items-center gap-2">
              <span
                className={`w-2 h-2 rounded-full ${
                  focusSessionState === 'running'
                    ? 'bg-amber-400 animate-ping'
                    : focusSessionState === 'onBreak'
                    ? 'bg-emerald-400 animate-ping'
                    : focusSessionState === 'paused'
                    ? 'bg-amber-400/70'
                    : 'bg-white/40'
                }`}
              />
              <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.16em] text-white">
                <Flame className={`w-3.5 h-3.5 ${focusSessionState === 'onBreak' ? 'text-emerald-400' : 'text-amber-400'}`} />
                <span>
                  {focusSessionState === 'onBreak'
                    ? '5m Break (Brevo)'
                    : focusSessionState === 'running'
                    ? 'Deep Focus Active'
                    : focusSessionState === 'paused'
                    ? 'Focus Paused'
                    : 'Deep Focus Session'}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={requestFullscreenStudy}
                title={isFullscreen ? 'Exit Full-screen' : 'Enter Full-screen Study'}
                className="p-1 rounded-lg text-white/60 hover:text-white bg-white/5 hover:bg-white/10 transition cursor-pointer"
              >
                <Maximize className="w-3 h-3" />
              </button>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white/10 text-amber-300 border border-white/10" title="Completed Focus Sessions">
                🔥 {focusStreak}
              </span>
              <button
                type="button"
                onClick={() => setFocusSoundEnabled(prev => !prev)}
                className={`p-1 rounded-lg text-white/60 hover:text-white transition cursor-pointer ${focusSoundEnabled ? 'text-amber-300' : 'opacity-40'}`}
                title={focusSoundEnabled ? 'Sound alerts enabled' : 'Sound alerts muted'}
              >
                {focusSoundEnabled ? <Volume2 className="w-3.5 h-3.5" /> : <VolumeX className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Duration Presets Bar */}
          <div className="grid grid-cols-4 gap-1 p-1 rounded-xl bg-black/40 border border-white/5 my-1.5 no-drag text-[10px] font-medium text-center">
            {[25, 45, 60, 90].map(mins => (
              <button
                key={mins}
                type="button"
                onClick={() => {
                  if (focusSessionState === 'idle') {
                    setFocusDurationMinutes(mins);
                    setFocusTotalSeconds(mins * 60);
                    setFocusSecondsLeft(mins * 60);
                  } else {
                    startFocusSession(mins);
                  }
                }}
                className={`py-1 rounded-lg transition cursor-pointer font-semibold ${
                  focusDurationMinutes === mins && focusSessionState !== 'onBreak'
                    ? 'bg-amber-500 text-black shadow-[0_0_12px_rgba(245,158,11,0.4)]'
                    : 'text-white/60 hover:text-white hover:bg-white/5'
                }`}
              >
                {mins}m
              </button>
            ))}
          </div>

          {/* Central Countdown Digits & Progress */}
          <div className="flex flex-col items-center justify-center my-1 no-drag">
            <div className="text-3xl sm:text-4xl font-black tracking-tight tabular-digits text-white font-mono drop-shadow-md">
              {formatMinutesSeconds(focusSessionState === 'onBreak' ? breakSecondsLeft : focusSecondsLeft)}
            </div>

            <div className="text-[10px] text-white/60 mt-0.5 font-medium">
              {focusSessionState === 'onBreak'
                ? '☕ Authorized 5-Minute Study Break'
                : focusSessionState === 'running'
                ? `Deep study sprint • ${focusDurationMinutes} minutes goal`
                : focusSessionState === 'paused'
                ? 'Sprint paused • Press Resume when ready'
                : 'Select preset or click Start to begin'}
            </div>

            {/* Progress Bar */}
            <div className="w-full bg-white/10 rounded-full h-1.5 mt-2 overflow-hidden">
              <div
                className={`h-full transition-all duration-300 ${
                  focusSessionState === 'onBreak'
                    ? 'bg-gradient-to-r from-emerald-400 to-cyan-400'
                    : 'bg-gradient-to-r from-amber-500 via-orange-400 to-rose-400'
                }`}
                style={{
                  width: `${
                    focusSessionState === 'onBreak'
                      ? Math.min(100, Math.max(0, ((300 - breakSecondsLeft) / 300) * 100))
                      : Math.min(100, Math.max(0, ((focusTotalSeconds - focusSecondsLeft) / focusTotalSeconds) * 100))
                  }%`,
                }}
              />
            </div>
          </div>

          {/* Controls Bar */}
          <div className="flex items-center justify-between pt-2 border-t border-white/5 no-drag gap-2">
            <div className="flex items-center gap-1.5 flex-wrap">
              {/* Start Button (Only when idle) */}
              {focusSessionState === 'idle' && (
                <button
                  type="button"
                  onClick={() => startFocusSession()}
                  className="px-3 py-1.5 rounded-xl font-bold text-xs tracking-wider transition cursor-pointer flex items-center gap-1.5 bg-amber-500 text-black hover:bg-amber-400 shadow-[0_0_15px_rgba(245,158,11,0.35)]"
                >
                  <Play className="w-3.5 h-3.5 fill-current" />
                  <span>START</span>
                </button>
              )}

              {/* Request 5-Minute Break by Brevo Email */}
              <button
                type="button"
                onClick={handleOpenBreakModal}
                disabled={focusSessionState === 'idle' || focusSessionState === 'onBreak'}
                title="Request a 5-minute break approval code via Brevo transactional email"
                className={`px-2.5 py-1.5 rounded-xl font-semibold text-[11px] transition cursor-pointer flex items-center gap-1.5 ${
                  focusSessionState === 'running' || focusSessionState === 'paused'
                    ? 'bg-amber-500/15 hover:bg-amber-500/25 text-amber-200 border border-amber-500/30'
                    : 'bg-white/5 text-white/30 border border-white/5 opacity-50 cursor-not-allowed'
                }`}
              >
                <Mail className="w-3 h-3 text-amber-400" />
                <span>Request 5m Break</span>
              </button>

              {/* Reset / Turn Off Timer Button */}
              {focusSessionState === 'idle' ? (
                <button
                  type="button"
                  onClick={endFocusSession}
                  title="Reset timer to default duration"
                  className="p-1.5 rounded-xl bg-white/5 hover:bg-white/15 text-white/70 hover:text-white border border-white/10 transition cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={endFocusSession}
                  title="Turn off focus timer and end session"
                  className="px-2.5 py-1.5 rounded-xl font-bold text-[11px] bg-rose-500/20 hover:bg-rose-500/35 text-rose-300 border border-rose-500/40 transition cursor-pointer flex items-center gap-1"
                >
                  <Square className="w-3.5 h-3.5 fill-current text-rose-400" />
                  <span>Turn Off Timer</span>
                </button>
              )}
            </div>

            <div className="flex items-center gap-1 text-[11px] text-white/50">
              <button
                type="button"
                onClick={() => {
                  if (focusSessionState === 'idle') {
                    setFocusSecondsLeft(prev => Math.max(60, prev - 300));
                    setFocusTotalSeconds(prev => Math.max(60, prev - 300));
                  }
                }}
                disabled={focusSessionState !== 'idle' || focusSecondsLeft <= 300}
                className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/15 disabled:opacity-30 text-[10px] cursor-pointer"
                title="Subtract 5 minutes"
              >
                -5m
              </button>
              <button
                type="button"
                onClick={() => {
                  if (focusSessionState === 'idle') {
                    setFocusSecondsLeft(prev => prev + 300);
                    setFocusTotalSeconds(prev => prev + 300);
                  }
                }}
                disabled={focusSessionState !== 'idle'}
                className="px-1.5 py-0.5 rounded bg-white/5 hover:bg-white/15 disabled:opacity-30 text-[10px] cursor-pointer"
                title="Add 5 minutes"
              >
                +5m
              </button>
            </div>
          </div>

          {showHandles && (
            <>
              <div className="resize-handle resize-se text-amber-400" data-handle="se" />
              <div className="resize-handle resize-sw text-amber-400" data-handle="sw" />
              <div className="resize-handle resize-ne text-amber-400" data-handle="ne" />
              <div className="resize-handle resize-nw text-amber-400" data-handle="nw" />
            </>
          )}
        </div>
      )}

      {/* ================= WIDGET 7: DAILY REGISTER (STUDY NOTES & SUMMARY) ================= */}
      {config.scratchpad?.visible && (
        <div
          ref={scratchpadRef}
          id="scratchpad-widget"
          data-widget-id="scratchpad"
          onPointerDown={e => handlePointerDown(e, 'scratchpad')}
          onWheel={e => handleWheelZoom(e, 'scratchpad')}
          className={`dashboard-widget z-20 px-4 py-3.5 flex flex-col justify-between ${
            config.optionalFeatures.widgetCustomization ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          } ${getWidgetMaterialClass(config.scratchpad?.glassBg ?? true)} ${focusedWidget === 'scratchpad' ? 'widget-focused' : ''} ${radiusClass}`}
          style={{
            width: scratchpadBox.width,
            height: scratchpadBox.height,
            left: scratchpadBox.x,
            top: scratchpadBox.y,
            ...getWidgetComputedStyle('scratchpad'),
          }}
        >
          {showHandles && (
            <>
              <div className="drag-pill absolute top-2 left-1/2 -translate-x-1/2 w-8 h-1 rounded-full bg-cyan-400/40 pointer-events-none" />
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  toggleWidgetTransparency('scratchpad');
                }}
                title={config.scratchpad?.glassBg ? 'Switch Daily Register to Transparent' : 'Switch Daily Register to Glass Card'}
                className="no-drag absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/60 hover:bg-black/90 text-[9px] font-mono text-white/80 hover:text-white border border-white/20 transition cursor-pointer z-30 flex items-center gap-1 shadow-sm"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${config.scratchpad?.glassBg ? 'bg-cyan-400' : 'bg-amber-400'}`} />
                <span>{config.scratchpad?.glassBg ? 'Glass' : 'Transp.'}</span>
              </button>
            </>
          )}

          {/* Widget Header */}
          <div className="flex items-center justify-between no-drag pb-2 border-b border-white/10">
            <div className="flex items-center gap-2">
              <span className="text-base select-none">📋</span>
              <div className="flex flex-col">
                <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.14em] text-white font-['Plus_Jakarta_Sans']">
                  <span>Daily Register</span>
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                </div>
                <span className="text-[9px] text-white/50 font-mono">
                  {new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', weekday: 'short' })}
                </span>
              </div>
            </div>

            <div className="flex items-center gap-1.5">
              {/* Separate Section Trigger: View Daily Registry & Personal History */}
              <button
                type="button"
                onClick={() => setHistoryModalOpen(true)}
                title="Open Daily Registry & Personal History (Firebase Persistent)"
                className="px-2.5 py-1 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/35 text-cyan-300 hover:text-white border border-cyan-500/40 text-[10px] font-bold transition cursor-pointer flex items-center gap-1 shadow-sm"
              >
                <BookOpen className="w-3 h-3 text-cyan-400" />
                <span>Daily Registry & History</span>
                <span className="ml-0.5 px-1 py-0.2 rounded-full bg-cyan-400/30 text-[9px]">
                  {Object.keys(dailyRegistryHistory).length > 0 ? Object.keys(dailyRegistryHistory).length : dailyRegisterEntries.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setDailyRegViewMode(prev => prev === 'log' ? 'notes' : 'log')}
                title={dailyRegViewMode === 'log' ? 'Switch to Quick Notes Textarea' : 'Switch to Structured Daily Register Log'}
                className="px-2 py-1 rounded-lg bg-white/5 hover:bg-white/15 text-white/70 hover:text-white text-[10px] font-medium border border-white/10 transition cursor-pointer"
              >
                {dailyRegViewMode === 'log' ? '📝 Notes' : '⚡ Log'}
              </button>

              <button
                type="button"
                onClick={() => setScratchpadCollapsed(prev => !prev)}
                title={scratchpadCollapsed ? 'Expand Daily Register' : 'Minimize Daily Register'}
                className="p-1 rounded-md bg-white/5 hover:bg-white/15 text-white/70 hover:text-white transition cursor-pointer ml-0.5"
              >
                {scratchpadCollapsed ? (
                  <ChevronDown className="w-3.5 h-3.5 text-cyan-400" />
                ) : (
                  <Minimize2 className="w-3.5 h-3.5 text-white/70" />
                )}
              </button>
            </div>
          </div>

          {/* Expanded Content: Either Structured Register Log or Quick Notes Textarea */}
          {!scratchpadCollapsed && (
            <div className="flex-1 py-2 flex flex-col relative no-drag min-h-0 overflow-y-auto">
              {dailyRegViewMode === 'log' ? (
                /* Structured Daily Register Form */
                <div className="space-y-2.5 text-xs">
                  {/* Subject Pills */}
                  <div className="flex items-center gap-1 overflow-x-auto pb-1 text-[10px] font-medium">
                    {['Mathematics', 'Physics', 'Chemistry', 'Biology', 'Computer Science', 'General'].map(sub => (
                      <button
                        key={sub}
                        type="button"
                        onClick={() => setNewRegSubject(sub)}
                        className={`px-2 py-0.5 rounded-md whitespace-nowrap transition cursor-pointer border ${
                          newRegSubject === sub
                            ? 'bg-cyan-500/30 border-cyan-400 text-cyan-200 font-bold'
                            : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                        }`}
                      >
                        {sub}
                      </button>
                    ))}
                  </div>

                  {/* Topic / Chapter Input */}
                  <input
                    type="text"
                    value={newRegTopic}
                    onChange={e => setNewRegTopic(e.target.value)}
                    placeholder="Topic / Chapter (e.g. Calculus Derivatives, Organic Reactions)..."
                    className="w-full bg-black/40 border border-white/10 rounded-xl px-2.5 py-1.5 text-xs text-white placeholder-white/30 focus:outline-none focus:border-cyan-500/60"
                  />

                  {/* Detailed Study Notes Textarea */}
                  <textarea
                    value={newRegNotes}
                    onChange={e => setNewRegNotes(e.target.value)}
                    placeholder="Key concepts mastered, formulas derived, problem sets completed, revision takeaways..."
                    className="w-full h-20 resize-none bg-black/40 border border-white/10 rounded-xl p-2.5 text-xs text-white placeholder-white/30 focus:outline-none focus:border-cyan-500/60 leading-relaxed font-sans"
                  />

                  {/* Controls: Duration & Focus Rating & Save Button */}
                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-white/5">
                    {/* Duration Buttons */}
                    <div className="flex items-center gap-1 text-[10px] flex-wrap">
                      <span className="text-white/50 text-[9px]">Time:</span>
                      {[
                        { label: '30s', mins: 0.5 },
                        { label: '45s', mins: 0.75 },
                        { label: '15m', mins: 15 },
                        { label: '25m', mins: 25 },
                        { label: '45m', mins: 45 },
                        { label: '60m', mins: 60 },
                      ].map(item => (
                        <button
                          key={item.label}
                          type="button"
                          onClick={() => setNewRegDuration(item.mins)}
                          title={item.mins < 1 ? `${Math.round(item.mins * 60)} seconds (${item.mins} minutes)` : `${item.mins} minutes`}
                          className={`px-1.5 py-0.5 rounded transition cursor-pointer border ${
                            newRegDuration === item.mins
                              ? 'bg-amber-500/25 border-amber-400 text-amber-200 font-bold'
                              : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                          }`}
                        >
                          {item.label}
                        </button>
                      ))}
                    </div>

                    {/* Focus Star Rating */}
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3, 4, 5].map(star => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setNewRegRating(star)}
                          className={`text-xs transition cursor-pointer hover:scale-125 ${
                            star <= newRegRating ? 'text-amber-400' : 'text-white/20'
                          }`}
                          title={`Focus rating: ${star} of 5`}
                        >
                          ★
                        </button>
                      ))}
                    </div>

                    {/* Save Entry Button */}
                    <button
                      type="button"
                      onClick={handleAddDailyRegisterEntry}
                      disabled={isSavingRegistry || (!newRegTopic.trim() && !newRegNotes.trim())}
                      className={`px-3 py-1 rounded-xl font-bold text-[11px] transition cursor-pointer flex items-center gap-1 shadow-md ${
                        registerSuccessPulse
                          ? 'bg-emerald-400 text-black'
                          : isSavingRegistry
                          ? 'bg-amber-500/20 text-amber-300 border border-amber-500/40 cursor-wait'
                          : (!newRegTopic.trim() && !newRegNotes.trim())
                          ? 'bg-white/10 text-white/30 cursor-not-allowed border border-white/10'
                          : 'bg-gradient-to-r from-emerald-500 to-teal-500 hover:from-emerald-400 hover:to-teal-400 text-black border border-emerald-400/40'
                      }`}
                    >
                      {isSavingRegistry ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin text-amber-300" />
                      ) : (
                        <Check className="w-3.5 h-3.5" />
                      )}
                      <span>{registerSuccessPulse ? 'Saved!' : isSavingRegistry ? 'Saving...' : 'Save Entry'}</span>
                    </button>
                  </div>
                </div>
              ) : (
                /* Freeform Quick Notes / Scratchpad Textarea */
                <div className="flex-1 flex flex-col h-full min-h-[120px]">
                  <textarea
                    value={scratchpadText}
                    onChange={e => handleScratchpadChange(e.target.value)}
                    placeholder="Type temporary notes, rough math calculations, problem steps, or equations here... Auto-saves with every keystroke."
                    className="w-full h-full min-h-[130px] resize-none bg-black/30 border border-white/10 rounded-xl p-2.5 text-xs font-mono text-cyan-100 placeholder:text-white/30 focus:outline-none focus:border-cyan-500/50 focus:ring-1 focus:ring-cyan-500/30 selection:bg-cyan-500/30 leading-relaxed overflow-y-auto"
                  />
                  <div className="pt-1.5 border-t border-white/5 flex items-center justify-between text-[10px] text-white/40 font-mono mt-1">
                    <span>Auto-saved to storage</span>
                    <span>{scratchpadText.length} chars</span>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Card Footer Strip */}
          <div className="pt-1.5 border-t border-white/5 flex items-center justify-between text-[10px] text-white/40 font-mono no-drag">
            <span className="flex items-center gap-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
              <span>{currentUser ? 'Firebase Cloud Synced' : 'Saved Locally'}</span>
            </span>
            <button
              type="button"
              onClick={() => setHistoryModalOpen(true)}
              className="text-cyan-300 hover:text-cyan-200 underline cursor-pointer"
            >
              Open Daily Registry & History ({Object.keys(dailyRegistryHistory).length || dailyRegisterEntries.length} Days) →
            </button>
          </div>

          {showHandles && !scratchpadCollapsed && (
            <>
              <div className="resize-handle resize-se text-cyan-400" data-handle="se" />
              <div className="resize-handle resize-sw text-cyan-400" data-handle="sw" />
              <div className="resize-handle resize-ne text-cyan-400" data-handle="ne" />
              <div className="resize-handle resize-nw text-cyan-400" data-handle="nw" />
            </>
          )}
        </div>
      )}

      {/* ================= WIDGET: STUDY TIME TRACKER (NOTHING APP) ================= */}
      {config.studyTracker?.visible !== false && !isFocusModeActive && (
        <div
          ref={studyTrackerRef}
          id="studyTracker-widget"
          data-widget-id="studyTracker"
          onPointerDown={e => handlePointerDown(e, 'studyTracker')}
          onWheel={e => handleWheelZoom(e, 'studyTracker')}
          className={`dashboard-widget z-20 px-3.5 py-3 flex flex-col justify-between ${
            config.optionalFeatures.widgetCustomization ? 'cursor-grab active:cursor-grabbing' : 'cursor-default'
          } ${getWidgetMaterialClass(config.studyTracker?.glassBg ?? true)} ${focusedWidget === 'studyTracker' ? 'widget-focused' : ''} ${radiusClass}`}
          style={{
            width: studyTrackerBox.width,
            height: studyTrackerBox.height,
            left: studyTrackerBox.x,
            top: studyTrackerBox.y,
            ...getWidgetComputedStyle('studyTracker'),
          }}
        >
          {showHandles && (
            <>
              <div className="drag-pill absolute top-2 left-1/2 -translate-x-1/2 w-8 h-1 rounded-full bg-cyan-400/40 pointer-events-none" />
              <button
                type="button"
                onClick={e => {
                  e.stopPropagation();
                  toggleWidgetTransparency('studyTracker');
                }}
                title={config.studyTracker?.glassBg ? 'Switch Study Tracker to Transparent' : 'Switch to Glass Card'}
                className="no-drag absolute top-2 right-2 px-2 py-0.5 rounded-md bg-black/60 hover:bg-black/90 text-[9px] font-mono text-white/80 hover:text-white border border-white/20 transition cursor-pointer z-30 flex items-center gap-1 shadow-sm"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${config.studyTracker?.glassBg ? 'bg-cyan-400' : 'bg-amber-400'}`} />
                <span>{config.studyTracker?.glassBg ? 'Glass' : 'Transp.'}</span>
              </button>
            </>
          )}

          <div className="flex-1 overflow-hidden flex flex-col">
            <StudyTrackerWidget
              glassBg={config.studyTracker?.glassBg ?? true}
            />
          </div>

          {showHandles && (
            <>
              <div className="resize-handle resize-se text-cyan-400" data-handle="se" />
              <div className="resize-handle resize-sw text-cyan-400" data-handle="sw" />
              <div className="resize-handle resize-ne text-cyan-400" data-handle="ne" />
              <div className="resize-handle resize-nw text-cyan-400" data-handle="nw" />
            </>
          )}
        </div>
      )}

      {/* ================= 1. DEEP FOCUS SESSION COMPLETION ALERT MODAL ================= */}
      {focusAlertActive && focusAlertMessage && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-md flex items-center justify-center p-4 animate-in fade-in duration-200">
          <div className="w-full max-w-md rounded-3xl bg-[#0d121f] border border-amber-500/40 p-6 shadow-[0_25px_70px_rgba(245,158,11,0.35)] flex flex-col items-center text-center animate-in zoom-in-95 duration-200">
            <div className="w-16 h-16 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center mb-4 shadow-[0_0_20px_rgba(245,158,11,0.3)]">
              <span className="text-3xl animate-bounce">
                {focusAlertMessage.type === 'focus_complete' ? '🎯' : '☕'}
              </span>
            </div>

            <span className="px-3 py-1 rounded-full text-[10px] font-bold tracking-widest uppercase bg-amber-500/20 text-amber-300 border border-amber-500/30 mb-2">
              {focusAlertMessage.type === 'focus_complete' ? 'STUDY SESSION COMPLETED' : '5-MINUTE BREAK FINISHED'}
            </span>

            <h3 className="text-xl font-bold text-white mb-2">
              {focusAlertMessage.title}
            </h3>

            <p className="text-xs text-white/70 leading-relaxed mb-6 max-w-sm">
              {focusAlertMessage.body}
            </p>

            <div className="flex flex-col sm:flex-row gap-2.5 w-full">
              {focusAlertMessage.type === 'focus_complete' ? (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setFocusAlertActive(false);
                      handleOpenBreakModal();
                    }}
                    className="flex-1 py-3 px-4 rounded-xl font-bold text-xs bg-amber-500 hover:bg-amber-400 text-black shadow-[0_0_20px_rgba(245,158,11,0.3)] transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    <Mail className="w-4 h-4" />
                    <span>Request 5m Break</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setFocusAlertActive(false);
                      startFocusSession(focusDurationMinutes);
                    }}
                    className="flex-1 py-3 px-4 rounded-xl font-semibold text-xs bg-white/10 hover:bg-white/15 text-white border border-white/15 transition cursor-pointer"
                  >
                    Start Next {focusDurationMinutes}m Sprint
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setFocusAlertActive(false);
                    resumeFocusSession();
                  }}
                  className="w-full py-3 px-4 rounded-xl font-bold text-xs bg-amber-500 hover:bg-amber-400 text-black shadow-[0_0_20px_rgba(245,158,11,0.3)] transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <Flame className="w-4 h-4" />
                  <span>Resume Deep Focus</span>
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setFocusAlertActive(false)}
              className="mt-3 text-xs text-white/50 hover:text-white transition cursor-pointer"
            >
              Dismiss
            </button>
          </div>
        </div>
      )}

      {/* ================= 2. BREVO TRANSACTIONAL EMAIL BREAK APPROVAL MODAL ================= */}
      {breakModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xl flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setBreakModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[#090e18] border border-amber-500/40 p-6 shadow-[0_30px_90px_rgba(245,158,11,0.25)] flex flex-col text-white animate-in zoom-in-95 duration-200 relative overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {/* Top decorative badge */}
            <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.25)]">
                  <Shield className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <span>5-Minute Break Request</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[9px] font-mono">
                      BREVO VERIFIED
                    </span>
                  </h3>
                  <p className="text-[11px] text-white/60">
                    Secure transactional email approval
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setBreakModalOpen(false)}
                className="p-1 rounded-xl bg-white/5 hover:bg-white/15 text-white/60 hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Error Message Box */}
            {breakErrorMessage && (
              <div className="mb-4 p-3 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-rose-300 text-xs flex items-start gap-2.5 leading-relaxed">
                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" />
                <div className="flex-1">
                  <span className="font-semibold block mb-0.5">Notice</span>
                  <span>{breakErrorMessage}</span>
                </div>
              </div>
            )}

            {/* STEP 1: Request Code Screen */}
            {(breakRequestStatus === 'idle' || breakRequestStatus === 'requesting' || breakRequestStatus === 'failed') && (
              <div className="space-y-4">
                <p className="text-xs text-white/80 leading-relaxed">
                  To pause your deep focus session, request a single-use 6-digit approval code. A verified transactional email will be dispatched via Brevo to authorize your 5-minute break.
                </p>

                <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2">
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70 block">
                    Supervisor / Registered Recipient Email
                  </label>
                  <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-black/50 border border-white/10 focus-within:border-amber-400 transition">
                    <Mail className="w-4 h-4 text-amber-400 shrink-0" />
                    <input
                      type="email"
                      value={breakRecipientEmail}
                      onChange={e => setBreakRecipientEmail(e.target.value)}
                      placeholder={currentUser?.email || "supervisor@example.com"}
                      className="bg-transparent text-xs text-white w-full outline-none placeholder:text-white/30"
                    />
                  </div>
                  <p className="text-[10px] text-white/50">
                    Verified server-side: code expires automatically in 5 minutes.
                  </p>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={handleSendBreakRequest}
                    disabled={breakRequestStatus === 'requesting' || !currentUser}
                    className="flex-1 py-3 px-4 rounded-xl font-bold text-xs bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-black shadow-[0_0_20px_rgba(245,158,11,0.3)] transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    {breakRequestStatus === 'requesting' ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Sending via Brevo...</span>
                      </>
                    ) : (
                      <>
                        <Mail className="w-4 h-4" />
                        <span>Send 5m Break Approval Code</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => setBreakModalOpen(false)}
                    className="py-3 px-4 rounded-xl font-semibold text-xs bg-white/10 hover:bg-white/15 text-white border border-white/15 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>

                {!currentUser && (
                  <p className="text-center text-[11px] text-amber-300/90 pt-1">
                    ⚠️ Please sign in with your account to authorize break requests with your Firebase identity token.
                  </p>
                )}
              </div>
            )}

            {/* STEP 2: Verify Code Screen */}
            {(breakRequestStatus === 'sent' || breakRequestStatus === 'verifying') && (
              <div className="space-y-4">
                <div className="p-3.5 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCheck className="w-4 h-4 shrink-0 text-emerald-400" />
                  <div className="truncate">
                    <span>Approval code delivered via Brevo to </span>
                    <strong className="text-white underline">{breakRecipientEmail || currentUser?.email}</strong>
                  </div>
                </div>

                <div className="text-center py-2">
                  <label className="text-xs font-bold text-white uppercase tracking-wider block mb-2">
                    Enter 6-Digit Single-Use Code
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={breakVerificationCode}
                    onChange={e => setBreakVerificationCode(e.target.value.replace(/[^0-9]/g, ''))}
                    placeholder="••••••"
                    autoFocus
                    className="w-full text-center py-3 px-4 rounded-2xl bg-black/60 border-2 border-amber-400/60 focus:border-amber-400 text-2xl font-mono font-bold tracking-[0.4em] text-white outline-none shadow-[0_0_25px_rgba(245,158,11,0.2)]"
                  />
                  <div className="flex items-center justify-between text-[11px] text-white/50 mt-2 px-1">
                    <span>⏱️ Valid for 5 minutes</span>
                    <span>Max 5 attempts</span>
                  </div>
                </div>

                <div className="flex items-center gap-2 pt-2">
                  <button
                    type="button"
                    onClick={() => handleVerifyBreakCode()}
                    disabled={breakRequestStatus === 'verifying' || breakVerificationCode.length < 6}
                    className="flex-1 py-3 px-4 rounded-xl font-bold text-xs bg-emerald-500 hover:bg-emerald-400 disabled:opacity-50 text-black shadow-[0_0_20px_rgba(16,185,129,0.3)] transition cursor-pointer flex items-center justify-center gap-2"
                  >
                    {breakRequestStatus === 'verifying' ? (
                      <>
                        <RefreshCw className="w-4 h-4 animate-spin" />
                        <span>Verifying...</span>
                      </>
                    ) : (
                      <>
                        <Key className="w-4 h-4" />
                        <span>Authorize 5-Minute Break</span>
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={handleSendBreakRequest}
                    disabled={breakRequestStatus === 'verifying'}
                    title="Resend code via Brevo"
                    className="py-3 px-3 rounded-xl font-semibold text-xs bg-white/10 hover:bg-white/15 text-white border border-white/15 transition cursor-pointer"
                  >
                    <RotateCcw className="w-4 h-4" />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================= 3. FULL-SCREEN EXITED NOTIFICATION BANNER ================= */}
      {fullscreenExitedWhileFocus && focusSessionState === 'running' && (
        <div className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-[#0b1120]/90 backdrop-blur-xl border border-amber-500/40 text-xs text-white shadow-[0_15px_40px_rgba(0,0,0,0.8)] animate-in slide-in-from-bottom duration-200">
          <div className="flex items-center gap-2">
            <span className="w-2 h-2 rounded-full bg-amber-400 animate-pulse" />
            <span className="font-semibold text-amber-300">Full-screen study mode was exited</span>
          </div>
          <button
            type="button"
            onClick={requestFullscreenStudy}
            className="px-3 py-1 rounded-xl bg-amber-500 hover:bg-amber-400 text-black font-bold text-[11px] transition cursor-pointer flex items-center gap-1 shadow-sm"
          >
            <Maximize className="w-3 h-3" />
            <span>Resume Full-screen</span>
          </button>
          <button
            type="button"
            onClick={() => setFullscreenExitedWhileFocus(false)}
            className="p-1 rounded-lg text-white/50 hover:text-white transition cursor-pointer"
            title="Dismiss notice"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ================= 4. FULLSCREEN RESTRICTION NOTICE TOAST ================= */}
      {fullscreenErrorNotice && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-black/90 backdrop-blur-xl border border-amber-500/50 text-xs text-white shadow-[0_15px_40px_rgba(0,0,0,0.8)] animate-in slide-in-from-top duration-200">
          <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
          <span className="text-white/90">{fullscreenErrorNotice}</span>
          <button
            type="button"
            onClick={() => setFullscreenErrorNotice(null)}
            className="p-1 rounded-lg text-white/50 hover:text-white transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ================= 5. SESSION RECOVERY NOTICE TOAST ================= */}
      {sessionRecoveryNotice && (
        <div className="fixed top-6 left-1/2 -translate-x-1/2 z-50 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-cyan-950/90 backdrop-blur-xl border border-cyan-400/50 text-xs text-white shadow-[0_15px_40px_rgba(0,0,0,0.8)] animate-in slide-in-from-top duration-200">
          <Zap className="w-4 h-4 text-cyan-400 shrink-0" />
          <span className="text-white/90">{sessionRecoveryNotice}</span>
          <button
            type="button"
            onClick={() => setSessionRecoveryNotice(null)}
            className="p-1 rounded-lg text-white/50 hover:text-white transition cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ================= 6. FOCUS SESSION SETUP & CONFIRMATION MODAL ================= */}
      {focusSetupModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xl flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
          onClick={() => setFocusSetupModalOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-3xl bg-[#090e18] border border-amber-500/40 p-6 shadow-[0_30px_90px_rgba(245,158,11,0.25)] flex flex-col text-white animate-in zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-300 shadow-[0_0_15px_rgba(245,158,11,0.25)]">
                  <Flame className="w-5 h-5 fill-current" />
                </div>
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <span>Deep Focus Session Setup</span>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[9px] font-mono uppercase">
                      Distraction-Free
                    </span>
                  </h3>
                  <p className="text-[11px] text-white/60">
                    Browser Fullscreen • Brevo Break Approval • Persistent History
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFocusSetupModalOpen(false)}
                className="p-1 rounded-xl bg-white/5 hover:bg-white/15 text-white/60 hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Subject Selection */}
            <div className="space-y-3 mb-4">
              <label className="text-[11px] font-bold uppercase tracking-wider text-white/70 block">
                1. Subject
              </label>
              <div className="flex flex-wrap gap-1.5 text-xs">
                {['Mathematics', 'Physics', 'Chemistry', 'Biology', 'Computer Science', 'Literature', 'General'].map(sub => (
                  <button
                    key={sub}
                    type="button"
                    onClick={() => setSetupSubject(sub)}
                    className={`px-3 py-1.5 rounded-xl font-semibold transition cursor-pointer border ${
                      setupSubject === sub
                        ? 'bg-amber-500 text-black border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.35)]'
                        : 'bg-white/5 border-white/10 text-white/70 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {sub}
                  </button>
                ))}
              </div>
            </div>

            {/* Specific Task Input */}
            <div className="space-y-1.5 mb-4">
              <label className="text-[11px] font-bold uppercase tracking-wider text-white/70 block">
                2. Specific Study Task
              </label>
              <input
                type="text"
                value={setupTask}
                onChange={e => setSetupTask(e.target.value)}
                placeholder="e.g. Organic Chemistry Reaction Mechanisms & Problem Set 1-20"
                className="w-full bg-black/50 border border-white/10 focus:border-amber-400 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none transition placeholder:text-white/30"
              />
            </div>

            {/* Session Duration Selection */}
            <div className="space-y-2 mb-4">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold uppercase tracking-wider text-white/70">
                  3. Duration (Minutes)
                </label>
                <span className="text-[11px] font-mono text-amber-300 font-bold">
                  {setupCustomDuration ? `${setupCustomDuration} mins (custom)` : `${setupDuration} mins`}
                </span>
              </div>

              <div className="grid grid-cols-4 gap-2 text-center text-xs font-bold">
                {[25, 45, 60, 90].map(mins => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => {
                      setSetupDuration(mins);
                      setSetupCustomDuration('');
                    }}
                    className={`py-2 rounded-xl transition cursor-pointer border ${
                      setupDuration === mins && !setupCustomDuration
                        ? 'bg-amber-500 text-black border-amber-400 shadow-[0_0_12px_rgba(245,158,11,0.35)]'
                        : 'bg-white/5 border-white/10 text-white/70 hover:text-white hover:bg-white/10'
                    }`}
                  >
                    {mins}m
                  </button>
                ))}
              </div>

              {/* Custom Duration Input */}
              <div className="flex items-center gap-2 pt-1">
                <span className="text-[11px] text-white/50">Or Custom:</span>
                <input
                  type="number"
                  min="5"
                  max="240"
                  value={setupCustomDuration}
                  onChange={e => setSetupCustomDuration(e.target.value)}
                  placeholder="e.g. 50"
                  className="w-24 bg-black/50 border border-white/10 focus:border-amber-400 rounded-lg px-2.5 py-1 text-xs text-white outline-none font-mono"
                />
                <span className="text-[11px] text-white/40">minutes (5-240)</span>
              </div>
            </div>

            {/* Optional Goal */}
            <div className="space-y-1.5 mb-4">
              <label className="text-[11px] font-bold uppercase tracking-wider text-white/70 block">
                4. Session Goal (Optional)
              </label>
              <input
                type="text"
                value={setupGoal}
                onChange={e => setSetupGoal(e.target.value)}
                placeholder="e.g. Solve all 15 questions with >90% accuracy"
                className="w-full bg-black/50 border border-white/10 focus:border-amber-400 rounded-xl px-3.5 py-2.5 text-xs text-white outline-none transition placeholder:text-white/30"
              />
            </div>

            {/* Planned Break Setting */}
            <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 mb-4 flex items-center justify-between">
              <div className="space-y-0.5">
                <span className="text-xs font-semibold text-white flex items-center gap-1.5">
                  <Coffee className="w-3.5 h-3.5 text-amber-400" />
                  <span>5-Minute Brevo Verified Break</span>
                </span>
                <p className="text-[10px] text-white/50">
                  Enables requesting a 5-minute study pause authorized via transactional email code
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSetupPlannedBreak(prev => !prev)}
                className={`w-10 h-6 rounded-full transition-colors relative cursor-pointer ${
                  setupPlannedBreak ? 'bg-amber-500' : 'bg-white/20'
                }`}
              >
                <span
                  className={`inline-block w-4 h-4 transform bg-white rounded-full transition mt-1 ml-1 ${
                    setupPlannedBreak ? 'translate-x-4' : 'translate-x-0'
                  }`}
                />
              </button>
            </div>

            {/* Distraction-Free Fullscreen Explanation */}
            <div className="p-3.5 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-300 text-xs flex items-start gap-2.5 mb-5 leading-relaxed">
              <Maximize className="w-4 h-4 shrink-0 mt-0.5 text-amber-400" />
              <div>
                <span className="font-bold block mb-0.5">Fullscreen Focus Experience</span>
                <span className="text-[11px] text-amber-200/90">
                  Clicking Start requests browser fullscreen using the standard Fullscreen API. Ordinary exit buttons will be hidden to maintain strict concentration. You can pause, request a 5m break, or use the emergency exit at any point.
                </span>
              </div>
            </div>

            {/* Actions */}
            <div className="flex items-center gap-2 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => {
                  const finalMins = setupCustomDuration ? Math.max(5, Math.min(240, parseInt(setupCustomDuration, 10) || 25)) : setupDuration;
                  handleStartFocusFromSetup({
                    subject: setupSubject || 'Chemistry',
                    task: setupTask || 'Deep Focus Sprint',
                    goal: setupGoal || undefined,
                    durationMinutes: finalMins,
                    plannedBreak: setupPlannedBreak,
                  });
                }}
                className="flex-1 py-3 px-4 rounded-xl font-bold text-xs bg-amber-500 hover:bg-amber-400 text-black shadow-[0_0_20px_rgba(245,158,11,0.35)] transition cursor-pointer flex items-center justify-center gap-2"
              >
                <Play className="w-4 h-4 fill-current" />
                <span>Confirm & Enter Fullscreen Focus</span>
              </button>
              <button
                type="button"
                onClick={() => setFocusSetupModalOpen(false)}
                className="py-3 px-4 rounded-xl font-semibold text-xs bg-white/10 hover:bg-white/15 text-white border border-white/15 transition cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= 7. EMERGENCY SESSION EXIT CONFIRMATION MODAL ================= */}
      {emergencyExitModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xl flex items-center justify-center p-4 animate-in fade-in duration-200"
          onClick={() => setEmergencyExitModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-[#0d121f] border border-rose-500/40 p-6 shadow-[0_30px_90px_rgba(244,63,94,0.3)] flex flex-col items-center text-center text-white animate-in zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            <div className="w-14 h-14 rounded-2xl bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400 mb-4 shadow-[0_0_20px_rgba(244,63,94,0.3)]">
              <AlertTriangle className="w-7 h-7" />
            </div>

            <span className="px-3 py-1 rounded-full text-[10px] font-bold tracking-widest uppercase bg-rose-500/20 text-rose-300 border border-rose-500/30 mb-2">
              DISCIPLINE SAFEGUARD
            </span>

            <h3 className="text-lg font-bold text-white mb-2">
              Conclude Session Early?
            </h3>

            <p className="text-xs text-white/70 leading-relaxed mb-4 max-w-sm">
              You are in an active deep study sprint for <strong className="text-white">{activeSubject}</strong>. Standard exit controls are disabled to protect study momentum.
            </p>

            <div className="w-full p-3 rounded-2xl bg-black/40 border border-white/10 mb-5 text-left text-xs space-y-1 font-mono">
              <div className="flex justify-between text-white/60">
                <span>Task:</span>
                <span className="text-white truncate max-w-[200px]">{activeTask}</span>
              </div>
              <div className="flex justify-between text-white/60">
                <span>Time Elapsed:</span>
                <span className="text-amber-300">{Math.max(1, Math.round((focusTotalSeconds - focusSecondsLeft) / 60))}m of {focusDurationMinutes}m</span>
              </div>
              <div className="flex justify-between text-white/60">
                <span>Record Status:</span>
                <span className="text-rose-400">Interrupted (Saved to Firebase & Registry)</span>
              </div>
            </div>

            <div className="flex flex-col sm:flex-row gap-2.5 w-full">
              <button
                type="button"
                onClick={() => setEmergencyExitModalOpen(false)}
                className="flex-1 py-3 px-4 rounded-xl font-bold text-xs bg-amber-500 hover:bg-amber-400 text-black shadow-[0_0_20px_rgba(245,158,11,0.3)] transition cursor-pointer"
              >
                Keep Studying
              </button>
              <button
                type="button"
                onClick={handleEmergencyExitFocus}
                className="flex-1 py-3 px-4 rounded-xl font-bold text-xs bg-rose-600/30 hover:bg-rose-600/50 text-rose-200 border border-rose-500/50 transition cursor-pointer"
              >
                Confirm Early Exit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= 8. FOCUS STREAK REWARD BADGE ANIMATION MODAL ================= */}
      {focusStreakBadgeModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/90 backdrop-blur-2xl flex items-center justify-center p-4 animate-in fade-in duration-300"
          onClick={() => setFocusStreakBadgeModalOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-3xl bg-gradient-to-b from-[#131d2e] to-[#080d17] border-2 border-amber-400 p-8 shadow-[0_0_100px_rgba(245,158,11,0.4)] flex flex-col items-center text-center text-white animate-in zoom-in-90 duration-300 relative overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            {/* Glowing background halo */}
            <div className="absolute -top-24 left-1/2 -translate-x-1/2 w-72 h-72 bg-amber-500/20 rounded-full blur-3xl pointer-events-none" />

            {/* Radiant Trophy / Flame Badge */}
            <div className="relative mb-5">
              <div className="w-24 h-24 rounded-3xl bg-gradient-to-tr from-amber-600 via-yellow-400 to-amber-200 p-0.5 shadow-[0_0_40px_rgba(245,158,11,0.6)] animate-pulse">
                <div className="w-full h-full rounded-[22px] bg-[#090d18] flex items-center justify-center text-5xl">
                  🔥
                </div>
              </div>
              <div className="absolute -bottom-2 -right-2 px-2.5 py-0.5 rounded-full bg-amber-400 text-black font-black text-xs font-mono shadow-lg border border-white">
                +{focusStreak}
              </div>
            </div>

            <span className="px-3.5 py-1 rounded-full text-[10px] font-black tracking-widest uppercase bg-amber-400/20 text-amber-300 border border-amber-400/40 mb-3">
              DISCIPLINE MILESTONE UNLOCKED
            </span>

            <h3 className="text-2xl font-black text-white mb-2 font-['Plus_Jakarta_Sans']">
              Focus Streak Master!
            </h3>

            <p className="text-xs text-white/80 leading-relaxed mb-6 max-w-sm">
              You completed a full study sprint on <strong className="text-amber-300">{activeSubject}</strong> and took your verified 5-minute break without skipping!
            </p>

            <div className="w-full grid grid-cols-2 gap-2 mb-6 text-xs">
              <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 text-center">
                <span className="text-[10px] text-white/50 block mb-0.5 uppercase tracking-wider font-semibold">Streak Count</span>
                <span className="text-lg font-black text-amber-400 font-mono">🔥 {focusStreak} Cycles</span>
              </div>
              <div className="p-3 rounded-2xl bg-white/[0.04] border border-white/10 text-center">
                <span className="text-[10px] text-white/50 block mb-0.5 uppercase tracking-wider font-semibold">Cognitive Gain</span>
                <span className="text-lg font-black text-emerald-400 font-mono">+15% Recall</span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setFocusStreakBadgeModalOpen(false)}
              className="w-full py-3.5 px-6 rounded-2xl font-bold text-sm bg-gradient-to-r from-amber-400 via-amber-300 to-yellow-400 text-black shadow-[0_0_30px_rgba(245,158,11,0.5)] transition hover:scale-[1.02] cursor-pointer"
            >
              Claim & Keep Momentum 🚀
            </button>
          </div>
        </div>
      )}

      {/* ================= 9. SMART BREAK PHYSICAL EXERCISES MODAL ================= */}
      {smartBreakModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xl flex items-center justify-center p-3 sm:p-4 animate-in fade-in duration-200"
          onClick={() => setSmartBreakModalOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-3xl bg-[#090f1d] border border-cyan-500/40 p-6 shadow-[0_30px_90px_rgba(6,182,212,0.25)] flex flex-col text-white animate-in zoom-in-95 duration-200 max-h-[92vh] overflow-y-auto"
            onClick={e => e.stopPropagation()}
          >
            {/* Header */}
            <div className="flex items-center justify-between pb-4 border-b border-white/10 mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-10 h-10 rounded-2xl bg-cyan-500/20 border border-cyan-500/40 flex items-center justify-center text-cyan-300 text-xl shadow-[0_0_15px_rgba(6,182,212,0.25)]">
                  🧘
                </div>
                <div>
                  <h3 className="text-base font-bold text-white flex items-center gap-2">
                    <span>Smart Break Physical Wellness</span>
                    <span className="px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30 text-[9px] font-mono">
                      5-MIN RECOVERY
                    </span>
                  </h3>
                  <p className="text-[11px] text-white/60">
                    Science-backed stretches & ocular exercises during authorized breaks
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSmartBreakModalOpen(false)}
                className="p-1 rounded-xl bg-white/5 hover:bg-white/15 text-white/60 hover:text-white transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Wellness Progress Score */}
            <div className="p-3 rounded-2xl bg-white/[0.03] border border-white/10 mb-4 flex items-center justify-between">
              <div>
                <span className="text-[11px] text-white/60 font-medium">Break Exercises Completed:</span>
                <span className="text-xs font-bold text-cyan-300 ml-1.5 font-mono">
                  {smartBreakCompletedList.length} of {SMART_BREAK_EXERCISES.length}
                </span>
              </div>
              <div className="flex items-center gap-2">
                <div className="w-24 bg-white/10 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-gradient-to-r from-cyan-400 to-emerald-400 h-full transition-all duration-300"
                    style={{ width: `${Math.round((smartBreakCompletedList.length / SMART_BREAK_EXERCISES.length) * 100)}%` }}
                  />
                </div>
                <span className="text-[10px] font-bold text-emerald-400 font-mono">
                  {Math.round((smartBreakCompletedList.length / SMART_BREAK_EXERCISES.length) * 100)}%
                </span>
              </div>
            </div>

            {/* Exercise Tabs */}
            <div className="flex gap-1.5 overflow-x-auto pb-2 mb-4 scrollbar-none text-[11px]">
              {SMART_BREAK_EXERCISES.map((ex, idx) => {
                const isCompleted = smartBreakCompletedList.includes(ex.id);
                const isActive = smartBreakExerciseIndex === idx;
                return (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => setSmartBreakExerciseIndex(idx)}
                    className={`px-3 py-2 rounded-xl whitespace-nowrap transition cursor-pointer border flex items-center gap-1.5 ${
                      isActive
                        ? 'bg-cyan-500/25 border-cyan-400 text-cyan-200 font-bold shadow-[0_0_12px_rgba(6,182,212,0.25)]'
                        : isCompleted
                        ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-300'
                        : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                    }`}
                  >
                    <span>{ex.icon}</span>
                    <span>{ex.title.split(' ')[0]}</span>
                    {isCompleted && <Check className="w-3 h-3 text-emerald-400 ml-0.5" />}
                  </button>
                );
              })}
            </div>

            {/* Active Exercise Detail Card */}
            {(() => {
              const currentEx = SMART_BREAK_EXERCISES[smartBreakExerciseIndex] || SMART_BREAK_EXERCISES[0];
              const isCompleted = smartBreakCompletedList.includes(currentEx.id);
              return (
                <div className="p-4 rounded-2xl bg-white/[0.02] border border-white/10 mb-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span className="text-2xl">{currentEx.icon}</span>
                      <div>
                        <h4 className="text-sm font-bold text-white">{currentEx.title}</h4>
                        <span className="text-[10px] text-cyan-300/80 font-medium">{currentEx.category}</span>
                      </div>
                    </div>
                    <span className="text-xs font-mono px-2 py-0.5 rounded-full bg-white/10 text-white/80 border border-white/10">
                      ⏱️ {currentEx.durationSec}s
                    </span>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-white/70 block">
                      Instructions:
                    </span>
                    <ol className="space-y-1.5 text-xs text-white/80 leading-relaxed pl-4 list-decimal">
                      {currentEx.steps.map((st, i) => (
                        <li key={i}>{st}</li>
                      ))}
                    </ol>
                  </div>

                  <div className="p-2.5 rounded-xl bg-cyan-950/40 border border-cyan-500/20 text-[11px] text-cyan-200 leading-relaxed">
                    <strong className="text-cyan-300">Physiological Impact: </strong>
                    {currentEx.scientificBenefit}
                  </div>

                  <div className="pt-2 flex items-center justify-between">
                    <button
                      type="button"
                      onClick={() => {
                        setSmartBreakCompletedList(prev =>
                          prev.includes(currentEx.id)
                            ? prev.filter(id => id !== currentEx.id)
                            : [...prev, currentEx.id]
                        );
                      }}
                      className={`px-4 py-2 rounded-xl text-xs font-bold transition cursor-pointer flex items-center gap-1.5 ${
                        isCompleted
                          ? 'bg-emerald-500 text-black shadow-[0_0_15px_rgba(16,185,129,0.4)]'
                          : 'bg-white/10 hover:bg-white/20 text-white border border-white/15'
                      }`}
                    >
                      <Check className="w-4 h-4" />
                      <span>{isCompleted ? 'Completed ✓' : 'Mark Exercise Completed'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSmartBreakExerciseIndex(prev => (prev + 1) % SMART_BREAK_EXERCISES.length)}
                      className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/15 text-white/70 hover:text-white text-xs font-medium transition cursor-pointer flex items-center gap-1"
                    >
                      <span>Next Exercise</span>
                      <ChevronRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Footer */}
            <div className="flex items-center justify-between pt-2 border-t border-white/10 text-xs">
              <span className="text-white/50 text-[11px]">
                {focusSessionState === 'onBreak' ? `Break timer active: ${formatMinutesSeconds(breakSecondsLeft)} remaining` : 'Keep body & mind energized'}
              </span>
              <button
                type="button"
                onClick={() => setSmartBreakModalOpen(false)}
                className="px-4 py-2 rounded-xl font-bold bg-cyan-500 hover:bg-cyan-400 text-black shadow-[0_0_15px_rgba(6,182,212,0.3)] transition cursor-pointer"
              >
                Done with Exercises
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= 10. FIREBASE FOCUS SESSION HISTORY MODAL ================= */}
      {focusHistoryModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-xl flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
          onClick={() => setFocusHistoryModalOpen(false)}
        >
          <div
            className="w-full max-w-3xl max-h-[90vh] rounded-3xl bg-[#090e18] border border-amber-500/30 shadow-[0_30px_90px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden text-white animate-in zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-xl shadow-[0_0_15px_rgba(245,158,11,0.3)]">
                  🎯
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-white tracking-wide">
                      Firebase Focus Session History
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30 text-[10px] font-bold">
                      {userFocusSessions.length} Total Sessions
                    </span>
                  </div>
                  <p className="text-xs text-white/50">
                    Synchronized across devices with Firebase Realtime Database & Firestore
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFocusHistoryModalOpen(false)}
                className="p-1 rounded-xl bg-white/5 hover:bg-white/15 text-white/60 hover:text-white transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Statistics Banner */}
            <div className="p-4 grid grid-cols-2 sm:grid-cols-4 gap-2.5 bg-black/40 border-b border-white/10 text-xs">
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 text-center">
                <span className="text-[10px] text-white/50 block uppercase tracking-wider font-semibold">Total Focus Time</span>
                <span className="text-base font-black text-amber-400 font-mono">
                  {userFocusSessions.reduce((acc, s) => acc + (s.actualElapsedMinutes || s.plannedDurationMinutes || 0), 0)}m
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 text-center">
                <span className="text-[10px] text-white/50 block uppercase tracking-wider font-semibold">Completed Sprints</span>
                <span className="text-base font-black text-emerald-400 font-mono">
                  {userFocusSessions.filter(s => s.status === 'completed').length}
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 text-center">
                <span className="text-[10px] text-white/50 block uppercase tracking-wider font-semibold">Completion Rate</span>
                <span className="text-base font-black text-cyan-400 font-mono">
                  {Math.round((userFocusSessions.filter(s => s.status === 'completed').length / Math.max(1, userFocusSessions.length)) * 100)}%
                </span>
              </div>
              <div className="p-2.5 rounded-xl bg-white/[0.02] border border-white/5 text-center">
                <span className="text-[10px] text-white/50 block uppercase tracking-wider font-semibold">Breaks Verified</span>
                <span className="text-base font-black text-amber-300 font-mono">
                  {userFocusSessions.reduce((acc, s) => acc + (s.approvedBreaksCount || 0), 0)}
                </span>
              </div>
            </div>

            {/* Session Records List */}
            <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
              {userFocusSessions.length === 0 ? (
                <div className="py-16 text-center text-white/40 text-xs space-y-2">
                  <div className="text-3xl">🎯</div>
                  <p className="font-semibold text-white/60">No focus sessions recorded yet</p>
                  <p className="text-[11px] text-white/40 max-w-sm mx-auto">
                    Start a Deep Focus sprint in fullscreen mode. Your progress, breaks, and study goals will automatically record here.
                  </p>
                </div>
              ) : (
                userFocusSessions.map(session => (
                  <div
                    key={session.sessionId}
                    className="p-3.5 rounded-2xl bg-white/[0.02] hover:bg-white/[0.04] border border-white/10 transition flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 text-xs"
                  >
                    <div className="space-y-1">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-white text-sm">{session.subject}</span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[9px] font-bold uppercase tracking-wider border ${
                            session.status === 'completed'
                              ? 'bg-emerald-500/20 text-emerald-300 border-emerald-500/30'
                              : 'bg-amber-500/20 text-amber-300 border-amber-500/30'
                          }`}
                        >
                          {session.status}
                        </span>
                        {session.approvedBreaksCount > 0 && (
                          <span className="px-2 py-0.5 rounded-full bg-cyan-500/15 text-cyan-300 border border-cyan-500/25 text-[9px] font-mono">
                            ☕ {session.approvedBreaksCount} Break{session.approvedBreaksCount > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>
                      <p className="text-white/80 font-medium">{session.task}</p>
                      {session.goal && (
                        <p className="text-[11px] text-amber-300/80">Goal: {session.goal}</p>
                      )}
                      <p className="text-[10px] text-white/40">
                        {new Date(session.startTimestamp).toLocaleString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-3 sm:text-right shrink-0">
                      <div>
                        <span className="text-base font-black text-amber-400 font-mono">
                          {session.actualElapsedMinutes}m
                        </span>
                        <span className="text-[10px] text-white/40 block">
                          of {session.plannedDurationMinutes}m planned
                        </span>
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3 border-t border-white/10 flex items-center justify-between bg-white/[0.02] text-xs">
              <span className="text-white/50 text-[11px]">
                Records secured under your private Firebase UID
              </span>
              <button
                type="button"
                onClick={() => setFocusHistoryModalOpen(false)}
                className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold transition cursor-pointer"
              >
                Close History
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= SEPARATE SECTION: DAILY REGISTER SUMMARY & STUDY LOGS ================= */}
      {dailySummaryOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-xl flex items-center justify-center p-3 sm:p-6 animate-in fade-in duration-200"
          onClick={() => setDailySummaryOpen(false)}
        >
          <div
            className="w-full max-w-4xl max-h-[90vh] rounded-3xl bg-[#090e18] border border-emerald-500/30 shadow-[0_30px_90px_rgba(0,0,0,0.9)] flex flex-col overflow-hidden text-white animate-in zoom-in-95 duration-200"
            onClick={e => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div className="px-6 py-4 border-b border-white/10 flex items-center justify-between bg-white/[0.02]">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-2xl bg-emerald-500/20 border border-emerald-500/40 flex items-center justify-center text-xl shadow-[0_0_15px_rgba(16,185,129,0.3)]">
                  📋
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-base sm:text-lg font-bold text-white tracking-wide">
                      Daily Register & Study Summary
                    </h3>
                    <span className="px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold">
                      {dailyRegisterEntries.length} Total Logs
                    </span>
                  </div>
                  <p className="text-xs text-white/50">
                    Comprehensive chronological record of daily study sessions, revisions, and focus scores
                  </p>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <div className="hidden sm:flex items-center gap-1.5 px-3 py-1 rounded-full bg-white/5 border border-white/10 text-[10px] font-mono text-emerald-300">
                  <Cloud className="w-3 h-3 text-emerald-400" />
                  <span>{currentUser ? 'Stored in Firebase Firestore' : 'Stored in Local Storage'}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setDailySummaryOpen(false)}
                  className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-white/60 hover:text-white transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* KPI Metrics Strip */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-4 sm:p-6 bg-black/30 border-b border-white/10">
              <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-white/50">Total Sessions</span>
                <span className="text-2xl font-black text-cyan-300 mt-1">{dailyRegisterEntries.length}</span>
                <span className="text-[10px] text-white/40 mt-0.5">Entries recorded</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-white/50">Study Duration</span>
                <span className="text-2xl font-black text-emerald-300 mt-1">
                  {Math.floor(dailyRegisterEntries.reduce((acc, e) => acc + (e.durationMinutes || 0), 0) / 60)}h{' '}
                  {dailyRegisterEntries.reduce((acc, e) => acc + (e.durationMinutes || 0), 0) % 60}m
                </span>
                <span className="text-[10px] text-white/40 mt-0.5">Total focus hours logged</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-white/50">Average Rating</span>
                <span className="text-2xl font-black text-amber-300 mt-1">
                  {(dailyRegisterEntries.reduce((acc, e) => acc + (e.rating || 5), 0) / Math.max(1, dailyRegisterEntries.length)).toFixed(1)} ★
                </span>
                <span className="text-[10px] text-white/40 mt-0.5">Focus quality index</span>
              </div>

              <div className="p-3.5 rounded-2xl bg-white/[0.03] border border-white/10 flex flex-col justify-between">
                <span className="text-[10px] font-semibold uppercase tracking-wider text-white/50">Today's Logs</span>
                <span className="text-2xl font-black text-rose-300 mt-1">
                  {dailyRegisterEntries.filter(e => e.date === new Date().toISOString().slice(0, 10)).length}
                </span>
                <span className="text-[10px] text-white/40 mt-0.5">Completed today</span>
              </div>
            </div>

            {/* Filter and Search Bar */}
            <div className="px-6 py-3 border-b border-white/10 flex flex-wrap items-center justify-between gap-3 bg-white/[0.01]">
              <div className="flex items-center gap-1.5 overflow-x-auto text-xs">
                {['all', 'Mathematics', 'Physics', 'Chemistry', 'Biology', 'Computer Science', 'General'].map(s => (
                  <button
                    key={s}
                    type="button"
                    onClick={() => setDailySummaryFilterSubject(s)}
                    className={`px-3 py-1 rounded-xl text-xs font-semibold transition cursor-pointer border ${
                      dailySummaryFilterSubject === s
                        ? 'bg-emerald-500/25 border-emerald-400 text-emerald-200'
                        : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                    }`}
                  >
                    {s === 'all' ? 'All Subjects' : s}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={dailySummarySearch}
                  onChange={e => setDailySummarySearch(e.target.value)}
                  placeholder="Search notes or topics..."
                  className="bg-black/40 border border-white/10 rounded-xl px-3 py-1 text-xs text-white placeholder-white/30 focus:outline-none focus:border-emerald-500/50 w-44 sm:w-56"
                />

                <button
                  type="button"
                  onClick={() => {
                    const textContent = dailyRegisterEntries
                      .map(
                        e =>
                          `# [${e.date} ${e.time}] ${e.subject} - ${e.topic}\nDuration: ${e.durationMinutes} mins | Focus: ${e.rating}/5\n${e.notes}\n---`
                      )
                      .join('\n\n');
                    const blob = new Blob([textContent], { type: 'text/markdown' });
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `daily_register_summary_${new Date().toISOString().slice(0, 10)}.md`;
                    a.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="px-3 py-1 rounded-xl bg-white/5 hover:bg-white/15 border border-white/10 text-white/80 hover:text-white text-xs font-semibold transition cursor-pointer flex items-center gap-1"
                  title="Export summary as Markdown document"
                >
                  <Download className="w-3.5 h-3.5 text-cyan-400" />
                  <span className="hidden sm:inline">Export</span>
                </button>
              </div>
            </div>

            {/* Entries List */}
            <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-3 min-h-[300px]">
              {dailyRegisterEntries.filter(e => {
                const matchesSub = dailySummaryFilterSubject === 'all' || e.subject.toLowerCase() === dailySummaryFilterSubject.toLowerCase();
                const matchesSearch =
                  !dailySummarySearch ||
                  e.topic.toLowerCase().includes(dailySummarySearch.toLowerCase()) ||
                  e.notes.toLowerCase().includes(dailySummarySearch.toLowerCase()) ||
                  e.subject.toLowerCase().includes(dailySummarySearch.toLowerCase());
                return matchesSub && matchesSearch;
              }).length === 0 ? (
                <div className="text-center py-16 space-y-2 text-white/40">
                  <div className="text-3xl">📭</div>
                  <div className="text-sm font-semibold">No daily register entries found</div>
                  <div className="text-xs">Use the Daily Register widget on your dashboard to log study notes!</div>
                </div>
              ) : (
                dailyRegisterEntries
                  .filter(e => {
                    const matchesSub = dailySummaryFilterSubject === 'all' || e.subject.toLowerCase() === dailySummaryFilterSubject.toLowerCase();
                    const matchesSearch =
                      !dailySummarySearch ||
                      e.topic.toLowerCase().includes(dailySummarySearch.toLowerCase()) ||
                      e.notes.toLowerCase().includes(dailySummarySearch.toLowerCase()) ||
                      e.subject.toLowerCase().includes(dailySummarySearch.toLowerCase());
                    return matchesSub && matchesSearch;
                  })
                  .map(entry => (
                    <div
                      key={entry.id}
                      className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 hover:border-emerald-500/30 transition space-y-2.5"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="px-2.5 py-0.5 rounded-lg text-xs font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                              {entry.subject}
                            </span>
                            <h4 className="font-bold text-sm text-white">{entry.topic}</h4>
                          </div>
                          <div className="flex items-center gap-2 text-[10px] text-white/50 font-mono flex-wrap">
                            <span>📅 {formatFullDateAndWeekday(entry.date)}</span>
                            <span>⏰ {entry.time}</span>
                            <span>⏱ {formatDurationMinutes(entry.durationMinutes)}</span>
                            <span className="text-amber-400">{'★'.repeat(entry.rating || 5)}</span>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => {
                            saveDailyRegisterList(prev => prev.filter(e => e.id !== entry.id));
                          }}
                          className="p-1.5 rounded-lg hover:bg-rose-500/20 text-white/40 hover:text-rose-300 transition cursor-pointer"
                          title="Delete entry"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>

                      <p className="text-xs text-white/80 leading-relaxed font-sans whitespace-pre-wrap bg-black/25 p-3 rounded-xl border border-white/5">
                        {entry.notes}
                      </p>
                    </div>
                  ))
              )}
            </div>

            {/* Modal Footer */}
            <div className="px-6 py-3.5 border-t border-white/10 flex items-center justify-between text-xs text-white/60 bg-white/[0.02]">
              <span className="font-mono text-[11px]">
                Showing {dailyRegisterEntries.length} entries • Stored persistently with Firebase cloud fallback
              </span>
              <button
                type="button"
                onClick={() => setDailySummaryOpen(false)}
                className="px-4 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-white font-semibold transition cursor-pointer"
              >
                Close Summary
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================= 2. QUICK ACCESS SEARCH MODAL (FEATURE 2) ================= */}
      {commandMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-md flex items-start justify-center pt-20 px-4"
          onClick={() => setCommandMenuOpen(false)}
        >
          <div
            className="w-full max-w-xl rounded-2xl bg-[#090d16] border border-white/15 shadow-[0_20px_60px_rgba(0,0,0,0.8)] overflow-hidden flex flex-col"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center gap-3 px-4 py-3 border-b border-white/10 bg-white/[0.02]">
              <Search className="w-4 h-4 text-cyan-400 shrink-0" />
              <input
                type="text"
                autoFocus
                value={commandSearch}
                onChange={e => {
                  setCommandSearch(e.target.value);
                  setSelectedCommandIndex(0);
                }}
                onKeyDown={handleCommandKeyDown}
                placeholder="Search study actions, timers, widgets or commands... (Esc to close)"
                className="flex-1 bg-transparent border-0 text-white placeholder-white/30 text-xs sm:text-sm focus:outline-none"
              />
              <span className="text-[10px] font-mono text-white/40 px-1.5 py-0.5 rounded bg-white/5 border border-white/10">
                ESC
              </span>
            </div>

            <div className="max-h-80 overflow-y-auto p-2 space-y-1">
              {commandActions.length === 0 ? (
                <div className="p-6 text-center text-xs text-white/40">
                  No matching study actions found.
                </div>
              ) : (
                commandActions.map((cmd, idx) => {
                  const isSelected = idx === selectedCommandIndex;
                  return (
                    <div
                      key={cmd.id}
                      onClick={() => {
                        if (cmd.available) cmd.action();
                      }}
                      className={`flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer text-xs transition ${
                        isSelected
                          ? 'bg-cyan-500/20 text-white border border-cyan-400/40 shadow-[0_0_12px_rgba(6,182,212,0.15)]'
                          : cmd.available
                          ? 'hover:bg-white/5 text-white/80'
                          : 'opacity-40 cursor-not-allowed text-white/40'
                      }`}
                    >
                      <div className="flex items-center gap-2.5">
                        <span className="text-[10px] uppercase font-bold tracking-wider px-1.5 py-0.5 rounded bg-white/10 text-cyan-300">
                          {cmd.category}
                        </span>
                        <span className="font-medium text-white">{cmd.label}</span>
                      </div>

                      <div className="flex items-center gap-1.5">
                        {cmd.shortcut && (
                          <kbd className="px-1.5 py-0.5 rounded bg-white/10 font-mono text-[10px] text-white/60">
                            {cmd.shortcut}
                          </kbd>
                        )}
                        {!cmd.available && (
                          <span className="text-[9px] uppercase px-1.5 py-0.5 rounded bg-white/5 text-white/40">
                            Disabled
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>

            <div className="px-4 py-2 border-t border-white/5 bg-black/40 flex items-center justify-between text-[11px] text-white/40">
              <div className="flex items-center gap-3">
                <span><kbd className="text-white/60">↑</kbd> <kbd className="text-white/60">↓</kbd> Navigate</span>
                <span><kbd className="text-white/60">Enter</kbd> Select</span>
              </div>
              <span>Flocus Study Suite</span>
            </div>
          </div>
        </div>
      )}

      {/* ================= CENTRAL FEATURES & SETTINGS MENU / HAMBURGER DRAWER ================= */}
      <div
        id="drawer-menu"
        className={`fixed top-0 right-0 h-full w-full sm:w-[540px] drawer-glass z-50 transform transition-transform duration-300 ease-out flex flex-col p-5 sm:p-6 overflow-y-auto ${
          drawerOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between pb-4 border-b border-white/10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-cyan-500/20 border border-cyan-500/30 flex items-center justify-center text-cyan-300">
              <Settings2 className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-sm font-semibold tracking-wide text-white">Study Dashboard Central</h2>
              <div className="flex items-center gap-2 text-[11px] text-white/50">
                <span>BK NITHILESHVAR</span>
                <span>•</span>
                {currentUser ? (
                  <span className="text-emerald-400 flex items-center gap-1">
                    <CloudCheck className="w-3 h-3" />
                    <span>Cloud Active</span>
                  </span>
                ) : (
                  <span className="text-white/40">Local Storage</span>
                )}
              </div>
            </div>
          </div>
          <button
            onClick={() => setDrawerOpen(false)}
            className="p-2 rounded-xl hover:bg-white/10 text-white/60 hover:text-white transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Quick Controls Hub (Relocated from Top Bar) */}
        <div className="mt-4 p-3 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-white/70 uppercase tracking-wider px-1">
            <span>Quick Controls</span>
            <span className="text-[10px] text-cyan-400 font-mono">Dashboard Hub</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {/* 1. Visual Studio */}
            <button
              type="button"
              onClick={() => { setStudioOpen(true); setDrawerOpen(false); }}
              className="flex items-center gap-2 p-2.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/20 border border-cyan-500/30 text-cyan-300 text-xs font-medium transition cursor-pointer text-left shadow-sm min-h-[48px]"
              title="Visual Customization Studio (V)"
            >
              <Sparkles className="w-4 h-4 text-cyan-400 shrink-0 animate-pulse" />
              <div className="truncate">
                <div className="font-semibold text-white text-xs">Studio</div>
                <div className="text-[10px] text-cyan-300/80">Themes & Fonts (V)</div>
              </div>
            </button>

            {/* Google Drive Workspace Hub Button */}
            <button
              type="button"
              onClick={() => { setGoogleDriveModalOpen(true); setDrawerOpen(false); }}
              className="flex items-center gap-2 p-2.5 rounded-xl bg-gradient-to-r from-blue-500/20 to-emerald-500/20 hover:from-blue-500/30 hover:to-emerald-500/30 border border-blue-400/40 text-blue-200 text-xs font-medium transition cursor-pointer text-left col-span-2 sm:col-span-2 min-h-[48px] shadow-sm"
              title="Google Drive Workspace: Manage & Backup Files"
            >
              <div className="w-5 h-5 rounded-lg bg-blue-500/30 flex items-center justify-center text-sm shrink-0">
                📂
              </div>
              <div className="truncate">
                <div className="font-bold text-white text-xs flex items-center gap-1.5">
                  Google Drive Hub
                  <span className="text-[9px] px-1.5 py-0.2 bg-emerald-500/20 text-emerald-300 rounded-full font-mono border border-emerald-500/30">API Active</span>
                </div>
                <div className="text-[10px] text-blue-200/80">Browse, upload & back up materials</div>
              </div>
            </button>

            {/* Study History & PDF Report Button */}

            {/* Study History & PDF Report Button */}
            <button
              type="button"
              onClick={() => { setStudyHistoryModalOpen(true); setDrawerOpen(false); }}
              className="flex items-center gap-2 p-2.5 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-200 text-xs font-medium transition cursor-pointer text-left col-span-2 sm:col-span-3 min-h-[44px]"
              title="Permanent Study Session History & PDF Report"
            >
              <Timer className="w-4 h-4 text-cyan-400 shrink-0" />
              <div className="flex-1 flex items-center justify-between">
                <div>
                  <span className="font-bold text-white text-xs">Study History & PDF Report</span>
                  <span className="text-[10px] text-cyan-300/80 block">Aggregated totals & PDF export</span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  {userFocusSessions.length} Sessions
                </span>
              </div>
            </button>

            {/* Center & Align */}
            <button
              type="button"
              onClick={() => recenterWidgets()}
              className="flex items-center gap-2 p-2.5 rounded-xl bg-white/5 hover:bg-white/10 border border-white/10 text-white text-xs font-medium transition cursor-pointer text-left min-h-[48px]"
              title="Center & Align All Widgets (C)"
            >
              <LayoutGrid className="w-4 h-4 text-white/80 shrink-0" />
              <div className="truncate">
                <div className="font-semibold text-white text-xs">Center & Align</div>
                <div className="text-[10px] text-white/50">Auto-grid (C)</div>
              </div>
            </button>

            {/* 5. Zen Pure View */}
            <button
              type="button"
              onClick={() => setZenMode(prev => !prev)}
              className={`flex items-center gap-2 p-2.5 rounded-xl border text-xs font-medium transition cursor-pointer text-left min-h-[48px] ${
                zenMode
                  ? 'bg-cyan-500/25 border-cyan-400 text-cyan-300 shadow-[0_0_12px_rgba(6,182,212,0.2)]'
                  : 'bg-white/5 hover:bg-white/10 border-white/10 text-white'
              }`}
              title="Zen Pure View (H)"
            >
              <Eye className="w-4 h-4 text-cyan-400 shrink-0" />
              <div className="truncate">
                <div className="font-semibold text-white text-xs">{zenMode ? 'Exit Zen' : 'Zen View'}</div>
                <div className="text-[10px] text-white/50">Pure clock (H)</div>
              </div>
            </button>



            {/* Realistic 3D Boy Live AI Motion Tracking Quick Button */}
            <button
              type="button"
              onClick={() => { setMotionMirrorModalOpen(true); setDrawerOpen(false); }}
              className="flex items-center gap-2 p-2.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-400/40 text-emerald-200 text-xs font-medium transition cursor-pointer text-left col-span-2 sm:col-span-3 min-h-[48px]"
              title="Open Realistic 3D Boy Live AI Motion Tracking Mirror"
            >
              <Camera className="w-4 h-4 text-emerald-400 shrink-0" />
              <div className="flex-1 flex items-center justify-between">
                <div>
                  <span className="font-bold text-white text-xs">3D Boy — Live AI Motion Tracking</span>
                  <span className="text-[10px] text-emerald-300/80 block">Real-time webcam body & head mirroring in 24H solar stage</span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                  {motionMirrorWallpaperActive ? '3D Wallpaper' : 'Live AI'}
                </span>
              </div>
            </button>

            {/* 9. Daily Registry & History Quick Button */}
            <button
              type="button"
              onClick={() => { setHistoryModalOpen(true); setDrawerOpen(false); }}
              className="flex items-center gap-2 p-2.5 rounded-xl bg-cyan-500/10 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-xs font-medium transition cursor-pointer text-left col-span-2 sm:col-span-3 min-h-[44px]"
              title="Open Daily Registry & Personal History"
            >
              <BookOpen className="w-4 h-4 text-cyan-400 shrink-0" />
              <div className="flex-1 flex items-center justify-between">
                <div>
                  <span className="font-semibold text-white text-xs">Daily Registry & Personal History</span>
                  <span className="text-[10px] text-cyan-300/80 block">Firebase Persistent Daily Study Records</span>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  {Object.keys(dailyRegistryHistory).length} Days Logged
                </span>
              </div>
            </button>
          </div>
        </div>

        {/* Layout Snapshots Section (Study Focus vs General Overview) */}
        <div className="mt-4 p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-3">
          <div className="flex items-center justify-between text-[11px] font-semibold text-white/70 uppercase tracking-wider px-1">
            <span>Dashboard Arrangement Snapshots</span>
            <span className="text-[10px] text-emerald-400 font-mono">Quick Switch</span>
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs">
            {/* Slot A: Study Focus */}
            <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-cyan-300">Layout A (Focus)</span>
                <span className="text-[9px] text-white/40">{layoutSnapshotA ? 'Saved' : 'Empty'}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleQuickSaveLayout('A')}
                  className="py-1.5 px-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 font-semibold text-[10px] border border-cyan-500/30 transition cursor-pointer"
                >
                  Quick Save A
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyLayoutSnapshot('A')}
                  disabled={!layoutSnapshotA}
                  className="py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-[10px] border border-white/10 transition cursor-pointer disabled:opacity-40"
                >
                  Apply A
                </button>
              </div>
            </div>

            {/* Slot B: General Overview */}
            <div className="p-2.5 rounded-xl bg-black/40 border border-white/10 space-y-2">
              <div className="flex items-center justify-between">
                <span className="font-bold text-amber-300">Layout B (General)</span>
                <span className="text-[9px] text-white/40">{layoutSnapshotB ? 'Saved' : 'Empty'}</span>
              </div>
              <div className="grid grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => handleQuickSaveLayout('B')}
                  className="py-1.5 px-2 rounded-lg bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 font-semibold text-[10px] border border-amber-500/30 transition cursor-pointer"
                >
                  Quick Save B
                </button>
                <button
                  type="button"
                  onClick={() => handleApplyLayoutSnapshot('B')}
                  disabled={!layoutSnapshotB}
                  className="py-1.5 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-[10px] border border-white/10 transition cursor-pointer disabled:opacity-40"
                >
                  Apply B
                </button>
              </div>
            </div>
          </div>
        </div>

        {/* Tab Navigation with All Sections */}
        <div className="grid grid-cols-4 sm:grid-cols-6 gap-1 p-1 rounded-xl bg-black/50 border border-white/5 mt-4 mb-5 text-[10px] font-medium text-center">
          <button
            onClick={() => setActiveTab('features')}
            className={`py-1.5 rounded-lg transition cursor-pointer truncate px-0.5 ${
              activeTab === 'features' ? 'text-white bg-cyan-500/25 border border-cyan-400/50 shadow-[0_0_10px_rgba(6,182,212,0.2)]' : 'text-cyan-400/80 hover:text-cyan-300 font-semibold'
            }`}
          >
            Features
          </button>
          <button
            onClick={() => setActiveTab('personalization')}
            className={`py-1.5 rounded-lg transition cursor-pointer truncate px-0.5 ${
              activeTab === 'personalization' ? 'text-white bg-white/15' : 'text-white/50 hover:text-white'
            }`}
          >
            Personalize
          </button>
          <button
            onClick={() => setActiveTab('timetable')}
            className={`py-1.5 rounded-lg transition cursor-pointer truncate px-0.5 ${
              activeTab === 'timetable' ? 'text-white bg-white/15' : 'text-white/50 hover:text-white'
            }`}
          >
            Exam
          </button>
          <button
            onClick={() => setActiveTab('routine')}
            className={`py-1.5 rounded-lg transition cursor-pointer truncate px-0.5 ${
              activeTab === 'routine' ? 'text-white bg-white/15' : 'text-white/50 hover:text-white'
            }`}
          >
            Routine
          </button>
          <button
            onClick={() => setActiveTab('tasks')}
            className={`py-1.5 rounded-lg transition cursor-pointer truncate px-0.5 ${
              activeTab === 'tasks' ? 'text-white bg-white/15' : 'text-white/50 hover:text-white'
            }`}
          >
            Tasks
          </button>
          <button
            onClick={() => setActiveTab('backup')}
            className={`py-1.5 rounded-lg transition cursor-pointer truncate px-0.5 ${
              activeTab === 'backup' ? 'text-white bg-white/15' : 'text-white/50 hover:text-white'
            }`}
          >
            Backup
          </button>
          <button
            onClick={() => setActiveTab('registry')}
            className={`py-1.5 rounded-lg transition cursor-pointer truncate px-0.5 ${
              activeTab === 'registry' ? 'text-white bg-cyan-500/25 border border-cyan-400/50 shadow-[0_0_10px_rgba(6,182,212,0.2)]' : 'text-cyan-400/80 hover:text-cyan-300 font-semibold'
            }`}
          >
            Registry
          </button>
          <button
            onClick={() => setActiveTab('clock')}
            className={`py-1.5 rounded-lg transition cursor-pointer truncate px-0.5 ${
              activeTab === 'clock' ? 'text-white bg-white/15' : 'text-white/50 hover:text-white'
            }`}
          >
            Clock
          </button>
          {config.optionalFeatures.wallpaperCustomization && (
            <button
              onClick={() => setActiveTab('wallpaper')}
              className={`py-1.5 rounded-lg transition cursor-pointer truncate px-0.5 ${
                activeTab === 'wallpaper' ? 'text-white bg-white/15' : 'text-white/50 hover:text-white'
              }`}
            >
              Wallpaper
            </button>
          )}
          {config.optionalFeatures.widgetCustomization && (
            <button
              onClick={() => setActiveTab('widgets')}
              className={`py-1.5 rounded-lg transition cursor-pointer truncate px-0.5 ${
                activeTab === 'widgets' ? 'text-white bg-white/15' : 'text-white/50 hover:text-white'
              }`}
            >
              Widgets
            </button>
          )}
        </div>

        {/* ================= TAB 1: OPTIONAL FEATURES MENU ================= */}
        {activeTab === 'features' && (
          <div className="space-y-4">
            <div className="flex items-center justify-between pb-1">
              <div>
                <h3 className="text-xs font-bold uppercase tracking-wider text-white">Optional Features Switches</h3>
                <p className="text-[11px] text-white/50">Turn modules on or off without deleting saved settings</p>
              </div>
              <button
                onClick={handleRestoreFeatureDefaults}
                className="px-2.5 py-1 rounded-xl bg-white/5 hover:bg-white/15 text-white/70 hover:text-white text-[11px] font-medium border border-white/10 transition cursor-pointer flex items-center gap-1"
                title="Restore all features to defaults"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Restore Defaults</span>
              </button>
            </div>

            {/* Feature 1: Focus Mode */}
            <div className={`p-4 rounded-2xl border transition ${config.optionalFeatures.focusMode ? 'bg-amber-500/10 border-amber-500/30' : 'bg-white/[0.02] border-white/5 opacity-70'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex gap-3">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${config.optionalFeatures.focusMode ? 'bg-amber-500/20 text-amber-300' : 'bg-white/5 text-white/40'}`}>
                    <Flame className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">1. Focus Mode</span>
                      <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${config.optionalFeatures.focusMode ? 'bg-amber-400 text-black' : 'bg-white/10 text-white/40'}`}>
                        {config.optionalFeatures.focusMode ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <p className="text-[11px] text-white/60 mt-0.5 leading-snug">
                      One-click distraction-free view. Dims wallpaper, isolates active routine subject and clock with clear exit button.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleFeature('focusMode')}
                  className={`w-11 h-6 rounded-full transition-colors duration-200 ease-in-out relative shrink-0 cursor-pointer ${config.optionalFeatures.focusMode ? 'bg-amber-500' : 'bg-white/20'}`}
                >
                  <span className={`inline-block w-4 h-4 transform bg-white rounded-full transition duration-200 ease-in-out mt-1 ml-1 ${config.optionalFeatures.focusMode ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>

              {config.optionalFeatures.focusMode && (
                <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                  <span className="text-white/70">Current State:</span>
                  <button
                    onClick={handleToggleFocusMode}
                    className={`px-3 py-1 rounded-xl text-xs font-semibold transition cursor-pointer flex items-center gap-1.5 ${
                      isFocusModeActive ? 'bg-amber-400 text-black' : 'bg-white/10 text-white/90 hover:bg-white/20'
                    }`}
                  >
                    <Flame className="w-3.5 h-3.5" />
                    <span>{isFocusModeActive ? 'Exit Focus Mode' : 'Enter Focus Mode Now'}</span>
                  </button>
                </div>
              )}
            </div>

            {/* Feature 2: Calendar Widget */}
            <div className={`p-4 rounded-2xl border transition ${config.optionalFeatures.calendarWidget ? 'bg-sky-500/10 border-sky-500/30' : 'bg-white/[0.02] border-white/5 opacity-70'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex gap-3">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${config.optionalFeatures.calendarWidget ? 'bg-sky-500/20 text-sky-300' : 'bg-white/5 text-white/40'}`}>
                    <CalendarIcon className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">1. Calendar Widget</span>
                      <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${config.optionalFeatures.calendarWidget ? 'bg-sky-400 text-black' : 'bg-white/10 text-white/40'}`}>
                        {config.optionalFeatures.calendarWidget ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <p className="text-[11px] text-white/60 mt-0.5 leading-snug">
                      Monthly calendar with date navigation, today highlight, and integrated 2027 Public Exam markers.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleFeature('calendarWidget')}
                  className={`w-11 h-6 rounded-full transition-colors duration-200 ease-in-out relative shrink-0 cursor-pointer ${config.optionalFeatures.calendarWidget ? 'bg-sky-500' : 'bg-white/20'}`}
                >
                  <span className={`inline-block w-4 h-4 transform bg-white rounded-full transition duration-200 ease-in-out mt-1 ml-1 ${config.optionalFeatures.calendarWidget ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>

              {config.optionalFeatures.calendarWidget && (
                <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                  <span className="text-white/70">Show on Dashboard:</span>
                  <input
                    type="checkbox"
                    checked={config.calendar.visible}
                    onChange={e => updateConfig(p => ({ ...p, calendar: { ...p.calendar, visible: e.target.checked } }))}
                    className="w-4 h-4 rounded text-sky-500"
                  />
                </div>
              )}
            </div>

            {/* Feature 2: Wallpaper Customization */}
            <div className={`p-4 rounded-2xl border transition ${config.optionalFeatures.wallpaperCustomization ? 'bg-purple-500/10 border-purple-500/30' : 'bg-white/[0.02] border-white/5 opacity-70'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex gap-3">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${config.optionalFeatures.wallpaperCustomization ? 'bg-purple-500/20 text-purple-300' : 'bg-white/5 text-white/40'}`}>
                    <Sparkles className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">2. Wallpaper Customization</span>
                      <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${config.optionalFeatures.wallpaperCustomization ? 'bg-purple-400 text-black' : 'bg-white/10 text-white/40'}`}>
                        {config.optionalFeatures.wallpaperCustomization ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <p className="text-[11px] text-white/60 mt-0.5 leading-snug">
                      Unlocks curated wallpapers, custom uploads/URLs, procedural animated themes, and dimmer/blur sliders.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleFeature('wallpaperCustomization')}
                  className={`w-11 h-6 rounded-full transition-colors duration-200 ease-in-out relative shrink-0 cursor-pointer ${config.optionalFeatures.wallpaperCustomization ? 'bg-purple-500' : 'bg-white/20'}`}
                >
                  <span className={`inline-block w-4 h-4 transform bg-white rounded-full transition duration-200 ease-in-out mt-1 ml-1 ${config.optionalFeatures.wallpaperCustomization ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>

              {config.optionalFeatures.wallpaperCustomization && (
                <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                  <span className="text-white/70">Customization Controls:</span>
                  <button
                    onClick={() => setActiveTab('wallpaper')}
                    className="text-purple-300 hover:text-purple-200 font-semibold underline text-xs cursor-pointer"
                  >
                    Open Wallpaper Settings →
                  </button>
                </div>
              )}
            </div>

            {/* Feature 3: Widget Customization */}
            <div className={`p-4 rounded-2xl border transition ${config.optionalFeatures.widgetCustomization ? 'bg-emerald-500/10 border-emerald-500/30' : 'bg-white/[0.02] border-white/5 opacity-70'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex gap-3">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${config.optionalFeatures.widgetCustomization ? 'bg-emerald-500/20 text-emerald-300' : 'bg-white/5 text-white/40'}`}>
                    {config.optionalFeatures.widgetCustomization ? <Unlock className="w-4 h-4" /> : <Lock className="w-4 h-4" />}
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">3. Widget Customization</span>
                      <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${config.optionalFeatures.widgetCustomization ? 'bg-emerald-400 text-black' : 'bg-white/10 text-white/40'}`}>
                        {config.optionalFeatures.widgetCustomization ? 'UNLOCKED' : 'LOCKED'}
                      </span>
                    </div>
                    <p className="text-[11px] text-white/60 mt-0.5 leading-snug">
                      When enabled, allows dragging, resizing, hiding, title edits and transparency tweaks. When disabled, locks current dashboard layout securely.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleFeature('widgetCustomization')}
                  className={`w-11 h-6 rounded-full transition-colors duration-200 ease-in-out relative shrink-0 cursor-pointer ${config.optionalFeatures.widgetCustomization ? 'bg-emerald-500' : 'bg-white/20'}`}
                >
                  <span className={`inline-block w-4 h-4 transform bg-white rounded-full transition duration-200 ease-in-out mt-1 ml-1 ${config.optionalFeatures.widgetCustomization ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>

              {config.optionalFeatures.widgetCustomization && (
                <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                  <span className="text-white/70">Widget Edit Suite:</span>
                  <button
                    onClick={() => setActiveTab('widgets')}
                    className="text-emerald-300 hover:text-emerald-200 font-semibold underline text-xs cursor-pointer"
                  >
                    Manage Widget Layouts & Titles →
                  </button>
                </div>
              )}
            </div>

            {/* Feature 5: Daily Motivation */}
            <div className={`p-4 rounded-2xl border transition ${config.optionalFeatures.dailyMotivation ? 'bg-amber-500/10 border-amber-500/30' : 'bg-white/[0.02] border-white/5 opacity-70'}`}>
              <div className="flex items-start justify-between gap-3">
                <div className="flex gap-3">
                  <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${config.optionalFeatures.dailyMotivation ? 'bg-amber-500/20 text-amber-300' : 'bg-white/5 text-white/40'}`}>
                    <Quote className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-bold text-white">5. Daily Motivation Widget</span>
                      <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${config.optionalFeatures.dailyMotivation ? 'bg-amber-400 text-black' : 'bg-white/10 text-white/40'}`}>
                        {config.optionalFeatures.dailyMotivation ? 'ON' : 'OFF'}
                      </span>
                    </div>
                    <p className="text-[11px] text-white/60 mt-0.5 leading-snug">
                      Shows inspirational study & Centum quotes with personal intention note on the dashboard.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => toggleFeature('dailyMotivation')}
                  className={`w-11 h-6 rounded-full transition-colors duration-200 ease-in-out relative shrink-0 cursor-pointer ${config.optionalFeatures.dailyMotivation ? 'bg-amber-500' : 'bg-white/20'}`}
                >
                  <span className={`inline-block w-4 h-4 transform bg-white rounded-full transition duration-200 ease-in-out mt-1 ml-1 ${config.optionalFeatures.dailyMotivation ? 'translate-x-5' : 'translate-x-0'}`} />
                </button>
              </div>

              {config.optionalFeatures.dailyMotivation && (
                <div className="mt-3 pt-3 border-t border-white/10 flex items-center justify-between text-xs">
                  <span className="text-white/70">Show on Dashboard:</span>
                  <input
                    type="checkbox"
                    checked={config.motivation.visible}
                    onChange={e => updateConfig(p => ({ ...p, motivation: { ...p.motivation, visible: e.target.checked } }))}
                    className="w-4 h-4 rounded text-amber-500"
                  />
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 2: PERSONALIZATION CENTER ================= */}
        {activeTab === 'personalization' && (
          <div className="space-y-6">
            <div className="pb-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">Personalization Center</h3>
              <p className="text-[11px] text-white/50">Custom styling, typography, presets & motion behavior</p>
            </div>

            {/* HERO: Visual Customization Studio Launchpad */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-cyan-500/20 via-purple-500/15 to-transparent border border-cyan-400/40 space-y-2.5">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-cyan-400 animate-pulse" />
                  <span className="text-xs font-bold uppercase tracking-wider text-white">Visual Customization Studio</span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-400 text-black font-bold">PRO STUDIO</span>
              </div>
              <p className="text-xs text-white/70 leading-relaxed">
                Experience the full interactive Flocus studio with 10 live dashboard themes, 10 font specimens, high-res atmospheric wallpapers, 7 widget card materials, lighting sliders, and custom presets.
              </p>
              <button
                type="button"
                onClick={() => { setStudioOpen(true); setDrawerOpen(false); }}
                className="w-full py-2.5 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs transition cursor-pointer flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(6,182,212,0.3)]"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>Launch Visual Customization Studio (V)</span>
              </button>
            </div>

            {/* Quick Themes Mini Gallery */}
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70 block">
                  Quick Live Themes
                </label>
                <button
                  type="button"
                  onClick={() => { setStudioOpen(true); setDrawerOpen(false); }}
                  className="text-[11px] text-cyan-300 hover:text-cyan-200 underline font-semibold"
                >
                  View All 10 Themes →
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {STUDIO_THEMES.slice(0, 6).map(theme => (
                  <button
                    key={theme.id}
                    type="button"
                    onClick={() => {
                      updateConfig(prev => ({
                        ...prev,
                        activeThemeId: theme.id,
                        wallpaperUrl: theme.wallpaperUrl || prev.wallpaperUrl,
                        canvasTheme: theme.canvasTheme,
                        bgDimmer: theme.bgDimmer,
                        bgBlur: theme.bgBlur,
                        bgSaturation: theme.bgSaturation,
                        bgBrightness: theme.bgBrightness,
                        widgetStyle: theme.widgetStyle,
                        typography: {
                          globalScale: prev.typography?.globalScale ?? 1.0,
                          elements: prev.typography?.elements ?? DEFAULT_ELEMENT_TYPOGRAPHY,
                          fontClock: theme.fontClock,
                          fontHeading: theme.fontHeading,
                          fontBody: theme.fontBody,
                          fontCountdown: theme.fontClock,
                          fontLabels: theme.fontBody,
                        },
                        customColors: {
                          accent: theme.accentColor,
                          primaryText: theme.primaryTextColor,
                          secondaryText: theme.secondaryTextColor,
                          surface: theme.previewWidgetBg,
                        },
                        clock: {
                          ...prev.clock,
                          architecture: theme.clockArchitecture,
                          color: theme.accentColor,
                        },
                      }));
                    }}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex flex-col justify-between overflow-hidden relative ${
                      config.activeThemeId === theme.id
                        ? 'border-cyan-400 bg-cyan-500/15 shadow-[0_0_12px_rgba(6,182,212,0.2)]'
                        : 'border-white/10 bg-white/[0.02] hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-[11px] font-bold text-white truncate">{theme.name}</span>
                      <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: theme.accentColor }} />
                    </div>
                    <div className="text-[9px] text-white/40 line-clamp-1">{theme.tagline}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Layout Presets */}
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70 block">
                Dashboard Layout Presets
              </label>

              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'compact', label: 'Compact', desc: 'Tight focus grouping' },
                  { id: 'balanced', label: 'Balanced', desc: 'Optimal laptop view' },
                  { id: 'spacious', label: 'Spacious', desc: 'Airy breathing room' },
                ].map(pre => (
                  <button
                    key={pre.id}
                    onClick={() => applyLayoutPreset(pre.id as any)}
                    className={`p-2.5 rounded-xl text-left border transition cursor-pointer ${
                      config.personalization.layoutPreset === pre.id
                        ? 'bg-cyan-500/20 border-cyan-400 text-white'
                        : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                    }`}
                  >
                    <div className="text-xs font-bold">{pre.label}</div>
                    <div className="text-[9px] opacity-60">{pre.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            {/* Appearance Preferences */}
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70 block">
                Widget Appearance & Geometry
              </label>

              <div>
                <span className="text-[11px] text-white/60 block mb-1">Widget Corner Radius</span>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {[
                    { id: 'normal', label: '16px (Clean)' },
                    { id: 'smooth', label: '24px (Smooth)' },
                    { id: 'pill', label: '32px (Pill)' },
                  ].map(rad => (
                    <button
                      key={rad.id}
                      onClick={() => updateConfig(p => ({ ...p, personalization: { ...p.personalization, widgetRadius: rad.id as any } }))}
                      className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                        config.personalization.widgetRadius === rad.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-white font-bold'
                          : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                      }`}
                    >
                      {rad.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2">
                <span className="text-[11px] text-white/60 block mb-1">Dashboard Theme Atmosphere</span>
                <div className="grid grid-cols-3 gap-2 text-xs">
                  {[
                    { id: 'midnight', label: 'Midnight Black' },
                    { id: 'cyber', label: 'Deep Cyber Slate' },
                    { id: 'espresso', label: 'Warm Dark Espresso' },
                  ].map(th => (
                    <button
                      key={th.id}
                      onClick={() => updateConfig(p => ({ ...p, personalization: { ...p.personalization, themeMode: th.id as any } }))}
                      className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                        config.personalization.themeMode === th.id
                          ? 'bg-cyan-500/20 border-cyan-400 text-white font-bold'
                          : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                      }`}
                    >
                      {th.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Samsung Solar Sky & Light/Dark Mode Synchronizer */}
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-white text-xs">Samsung Solar & Light/Dark Mode</div>
                  <div className="text-[10px] text-white/50">Automatic day/night solar sync or manual override</div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-amber-500/20 text-amber-300 font-bold">SOLAR 24H</span>
              </div>

              <div className="grid grid-cols-3 gap-2 text-xs">
                {[
                  { id: 'auto', label: 'Auto (Solar)' },
                  { id: 'light', label: 'Light Mode' },
                  { id: 'dark', label: 'Dark Mode' },
                ].map(mode => (
                  <button
                    key={mode.id}
                    type="button"
                    onClick={() => updateConfig(p => ({ ...p, personalization: { ...p.personalization, solarThemeOverride: mode.id as any } }))}
                    className={`p-2 rounded-xl border text-center transition cursor-pointer ${
                      (config.personalization.solarThemeOverride || 'auto') === mode.id
                        ? 'bg-amber-500/25 border-amber-400 text-amber-300 font-bold'
                        : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                    }`}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Sky Mode & 24/7 Solar Wallpaper Controls */}
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="font-semibold text-white text-xs">Sky Mode & Solar Cycle</div>
                  <div className="text-[10px] text-white/50">Live 24/7 real-time sync or fast cycle ambiance</div>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 font-bold">SKY 24/7</span>
              </div>

              <div className="space-y-1.5">
                <span className="text-[11px] text-white/70 block font-medium">Sky Mode</span>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  {[
                    { id: 'live', label: 'Live Clock (24/7)' },
                    { id: 'fast', label: '24/7 Fast Cycle' },
                  ].map(mode => (
                    <button
                      key={mode.id}
                      type="button"
                      onClick={() => handleToggleSkyMode(mode.id as any)}
                      className={`p-2.5 rounded-xl border text-center transition cursor-pointer ${
                        skyMode === mode.id
                          ? 'bg-cyan-500/25 border-cyan-400 text-cyan-300 font-bold'
                          : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                      }`}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="pt-2 border-t border-white/5 flex items-center justify-between text-xs text-white/80">
                <div>
                  <div className="font-medium text-white">Pure Black Toggle</div>
                  <div className="text-[10px] text-white/50">OLED pure black background void</div>
                </div>
                <input
                  type="checkbox"
                  checked={pureBlack}
                  onChange={e => handleTogglePureBlack(e.target.checked)}
                  className="w-4 h-4 rounded text-cyan-500 cursor-pointer"
                />
              </div>
            </div>

            {/* Behavior & Accessibility */}
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70 block">
                Accessibility & Behavior
              </label>

              <div className="flex items-center justify-between text-xs text-white/80">
                <div>
                  <div className="font-medium text-white">Reduced Motion</div>
                  <div className="text-[10px] text-white/50">Disables canvas particle movement & heavy animations</div>
                </div>
                <input
                  type="checkbox"
                  checked={config.personalization.reducedMotion}
                  onChange={e => updateConfig(p => ({ ...p, personalization: { ...p.personalization, reducedMotion: e.target.checked } }))}
                  className="w-4 h-4 rounded text-cyan-500"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-white/80 pt-2 border-t border-white/5">
                <div>
                  <div className="font-medium text-white">12-Hour Clock Format</div>
                  <div className="text-[10px] text-white/50">Show AM/PM instead of 24h digital time</div>
                </div>
                <input
                  type="checkbox"
                  checked={config.clock.is12h}
                  onChange={e => updateConfig(p => ({ ...p, clock: { ...p.clock, is12h: e.target.checked } }))}
                  className="w-4 h-4 rounded text-cyan-500"
                />
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 3: BACKUP AND RESTORE ================= */}
        {activeTab === 'backup' && (
          <div className="space-y-6">
            <div className="pb-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">Backup & Restore</h3>
              <p className="text-[11px] text-white/50">Export dashboard data or restore previous configurations</p>
            </div>

             {backupMessage && (
              <div
                className={`p-3 rounded-xl text-xs flex items-center gap-2 ${
                  backupMessage.type === 'success'
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
                    : 'bg-rose-500/20 text-rose-300 border border-rose-500/40'
                }`}
              >
                {backupMessage.type === 'success' ? <CheckCircle2 className="w-4 h-4" /> : <AlertTriangle className="w-4 h-4" />}
                <span>{backupMessage.text}</span>
              </div>
            )}

            <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 space-y-3">
              <div className="flex items-center gap-2">
                <Trash2 className="w-4 h-4 text-rose-400" />
                <label className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
                  Factory Reset
                </label>
              </div>
              <p className="text-[11px] text-white/50">
                Reset all dashboard settings, data, and configurations to factory defaults. This action is irreversible.
              </p>
              <button
                onClick={async () => {
                  if (confirm('Are you sure you want to reset everything? This will clear all data and settings.')) {
                    if (currentUser) {
                       await resetUserDashboardData(currentUser.uid);
                       window.location.reload();
                    }
                  }
                }}
                className="w-full px-4 py-2 rounded-xl bg-rose-500/20 hover:bg-rose-500/40 text-rose-300 text-xs font-bold transition cursor-pointer"
              >
                Reset to Factory Defaults
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <div className="flex items-center gap-2">
                <Download className="w-4 h-4 text-cyan-400" />
                <label className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
                  Export Dashboard Data
                </label>
              </div>
              <p className="text-xs text-white/60">
                Downloads a versioned JSON file containing all widget placements, study tasks, countdown targets, timetable routines, and personalization preferences.
              </p>
              <button
                onClick={handleExportBackup}
                className="w-full py-2.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 border border-cyan-500/40 text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-2"
              >
                <Download className="w-4 h-4" />
                <span>Export flocus-study-backup.json</span>
              </button>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <div className="flex items-center gap-2">
                <Upload className="w-4 h-4 text-emerald-400" />
                <label className="text-[11px] font-semibold uppercase tracking-wider text-white/80">
                  Import & Restore Backup
                </label>
              </div>
              <p className="text-xs text-white/60">
                Select a previously exported JSON backup file to preview and restore your study dashboard.
              </p>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json"
                onChange={handleFileSelected}
                className="hidden"
              />

              <button
                onClick={() => fileInputRef.current?.click()}
                className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 hover:text-white border border-white/10 text-xs font-semibold transition cursor-pointer flex items-center justify-center gap-2"
              >
                <FileJson className="w-4 h-4" />
                <span>Choose Backup JSON File...</span>
              </button>

              {backupPreview && (
                <div className="p-3.5 rounded-xl bg-black/60 border border-white/15 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between pb-1.5 border-b border-white/10 font-bold text-white">
                    <span>Backup File Preview</span>
                    <span className="text-[10px] text-cyan-400 font-mono">v{backupPreview.version}</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-[11px] text-white/70">
                    <div>Exported Date: <strong className="text-white">{backupPreview.exportedAt.slice(0, 10)}</strong></div>
                    <div>Saved Tasks: <strong className="text-white">{backupPreview.tasksCount} items</strong></div>
                    <div>Clock Architecture: <strong className="text-white capitalize">{backupPreview.clockArch}</strong></div>
                    <div>Exam Target: <strong className="text-white">{backupPreview.examDate.slice(0, 10)}</strong></div>
                  </div>

                  <div className="pt-2 flex gap-2">
                    <button
                      onClick={() => handleApplyRestore('replace')}
                      className="flex-1 py-1.5 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-semibold border border-emerald-500/40 text-[11px] transition cursor-pointer"
                    >
                      Replace All Data
                    </button>
                    <button
                      onClick={() => handleApplyRestore('merge')}
                      className="flex-1 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold text-[11px] transition cursor-pointer"
                    >
                      Merge Tasks
                    </button>
                    <button
                      onClick={() => setBackupPreview(null)}
                      className="px-2.5 py-1.5 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300 text-[11px] transition cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================= TAB 4: FIREBASE CLOUD SYNC & AUTH ================= */}
        {activeTab === 'cloud' && (
          <div className="space-y-6">
            <div className="pb-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">Firebase Realtime & Cloud Storage</h3>
              <p className="text-[11px] text-white/50">Primary: users/&#123;uid&#125;/dashboard • Redundancy: users/&#123;uid&#125;/dashboard/data</p>
            </div>

            {authError && (
              <div className="p-3 rounded-xl text-xs bg-rose-500/20 text-rose-300 border border-rose-500/40">
                {authError}
              </div>
            )}

            {/* Live Auto-Sync Controller Card */}
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <div className="flex items-center gap-2">
                    <RefreshCw className={`w-4 h-4 ${syncStatus === 'saving' ? 'animate-spin text-amber-400' : 'text-emerald-400'}`} />
                    <span className="text-xs font-semibold text-white">Live Firebase Auto-Sync</span>
                  </div>
                  <p className="text-[11px] text-white/50 mt-0.5">
                    Automatically saves and syncs widget layouts, wallpapers, themes, notes, and tasks
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    const next = !autoSyncEnabled;
                    setAutoSyncEnabled(next);
                    localStorage.setItem('flocus_auto_sync', String(next));
                    if (next && currentUser) {
                      handleManualSyncNow();
                    }
                  }}
                  className={`w-11 h-6 rounded-full transition-colors duration-200 ease-in-out relative shrink-0 cursor-pointer ${
                    autoSyncEnabled ? 'bg-emerald-500' : 'bg-white/20'
                  }`}
                  aria-label="Toggle Auto Sync to Firebase"
                >
                  <span
                    className={`inline-block w-4 h-4 transform bg-white rounded-full transition duration-200 ease-in-out mt-1 ml-1 ${
                      autoSyncEnabled ? 'translate-x-5' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div className="pt-2 border-t border-white/5 flex items-center justify-between text-[11px]">
                <span className="text-white/40">Sync Engine:</span>
                <span className="font-mono text-emerald-300">
                  {autoSyncEnabled ? 'Real-Time Bi-Directional Snapshot' : 'Paused'}
                </span>
              </div>

              {lastSyncedTime && (
                <div className="flex items-center justify-between text-[11px]">
                  <span className="text-white/40">Last Auto-Synced:</span>
                  <span className="font-mono text-cyan-300">{lastSyncedTime}</span>
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Cloud className="w-4 h-4 text-cyan-400" />
                  <span className="text-xs font-semibold text-white">Personal Cloud Auto-Sync</span>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    syncStatus === 'saved'
                      ? 'bg-emerald-400/20 text-emerald-300 border border-emerald-400/30'
                      : syncStatus === 'saving'
                      ? 'bg-amber-400/20 text-amber-300 border border-amber-400/30'
                      : 'bg-white/10 text-white/50'
                  }`}
                >
                  {syncStatus === 'saved' ? '● Synced to Firebase' : syncStatus === 'saving' ? '⟳ Syncing...' : 'Offline Mode'}
                </span>
              </div>

              <div className="p-4 rounded-xl bg-gradient-to-br from-cyan-950/40 via-black/60 to-black/80 border border-cyan-500/30 text-xs space-y-2.5 shadow-lg">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-full bg-gradient-to-tr from-cyan-500 to-emerald-400 text-black font-extrabold flex items-center justify-center text-base shadow-md shrink-0">
                    BK
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold text-white truncate flex items-center gap-2">
                      <span className="text-sm text-cyan-200">
                        BK NITHILESHVAR
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-emerald-500/20 text-emerald-300 font-mono border border-emerald-500/30">
                        Master Personal Account
                      </span>
                    </div>
                    <div className="text-[11px] text-white/70 font-mono truncate mt-0.5">
                      nithileshvarbk@gmail.com
                    </div>
                  </div>
                </div>
                <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[10px] text-white/50 font-mono">
                  <span>Firebase RTDB & Firestore: Active</span>
                  <span>Path: users/bk_nithileshvar_master</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleManualSyncNow}
                  className="py-2.5 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 font-semibold text-xs border border-cyan-500/40 transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>Sync Now</span>
                </button>
                <button
                  type="button"
                  onClick={handleLoadFromCloud}
                  className="py-2.5 px-3 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 font-semibold text-xs border border-emerald-500/40 transition cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Restore Cloud Data</span>
                </button>
              </div>

              <p className="text-[11px] text-white/50 leading-relaxed pt-1">
                All study history, daily registry entries, widget configurations, wallpapers, and tasks automatically synchronize with Firebase under BK NITHILESHVAR's master account.
              </p>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2 text-xs">
              <div className="flex items-center gap-2 text-white font-semibold">
                <Shield className="w-4 h-4 text-emerald-400" />
                <span>Zero-Trust Firebase Security</span>
              </div>
              <p className="text-[11px] text-white/50 leading-relaxed">
                Your study data is encrypted and isolated under path <code>users/&#123;uid&#125;/dashboard</code>. Hardened ABAC security rules verify that only your authenticated account can read or write your personal dashboard state.
              </p>
            </div>
          </div>
        )}

        {/* ================= TAB: FIREBASE DAILY REGISTRY & PERSONAL HISTORY ================= */}
        {activeTab === 'registry' && (
          <div className="space-y-5">
            <div className="pb-1">
              <h3 className="text-xs font-bold uppercase tracking-wider text-white flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-cyan-400" />
                <span>Daily Registry & Personal History</span>
              </h3>
              <p className="text-[11px] text-white/50">
                Primary: users/&#123;uid&#125;/dailyRegistry/&#123;YYYY-MM-DD&#125;
              </p>
            </div>

            {/* Launch Full Modal Card */}
            <div className="p-4 rounded-2xl bg-gradient-to-r from-cyan-950/40 to-black/60 border border-cyan-500/30 space-y-3">
              <div className="flex items-start justify-between">
                <div>
                  <h4 className="text-sm font-bold text-white">Full Registry & History Page</h4>
                  <p className="text-xs text-white/50 mt-0.5">
                    Calendar browser, date picker, weekly/monthly analytics, end-of-day summary, and search filters
                  </p>
                </div>
                <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                  {Object.keys(dailyRegistryHistory).length} Days Logged
                </span>
              </div>

              <button
                type="button"
                onClick={() => setHistoryModalOpen(true)}
                className="w-full py-2.5 px-4 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black font-bold text-xs transition cursor-pointer flex items-center justify-center gap-2 shadow-[0_0_20px_rgba(6,182,212,0.3)]"
              >
                <BookOpen className="w-4 h-4" />
                <span>Open Full History & Calendar Viewer</span>
              </button>
            </div>

            {/* Today's Snapshot Card */}
            {(() => {
              const todayStr = getLocalDateString();
              const todayRec = dailyRegistryHistory[todayStr];
              const entriesCount = todayRec?.entries ? Object.keys(todayRec.entries).length : 0;
              return (
                <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="text-xs font-bold text-white flex items-center gap-2">
                        <span>Today's Registry</span>
                        <span className="text-[10px] font-mono text-cyan-300">({todayStr})</span>
                      </div>
                      <div className="text-[10px] text-white/40">{todayRec?.dayOfWeek || getDayOfWeekName()}</div>
                    </div>

                    <span className="px-2 py-0.5 rounded-lg text-[10px] font-bold bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                      {Math.floor((todayRec?.totalStudyMinutes || 0) / 60)}h {(todayRec?.totalStudyMinutes || 0) % 60}m Studied
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-black/40 border border-white/5">
                      <span className="text-[10px] text-white/40 block">Completed Tasks</span>
                      <span className="font-bold text-emerald-300">{todayRec?.completedTasks?.length || 0} Finished</span>
                    </div>
                    <div className="p-2.5 rounded-xl bg-black/40 border border-white/5">
                      <span className="text-[10px] text-white/40 block">Timeline Logs</span>
                      <span className="font-bold text-cyan-300">{entriesCount} Recorded</span>
                    </div>
                  </div>

                  {todayRec?.dailySummaryNotes && (
                    <div className="p-2.5 rounded-xl bg-black/30 border border-white/5 text-xs text-white/70">
                      <span className="text-[10px] font-bold text-white/40 block mb-0.5 uppercase tracking-wider">End-of-Day Notes:</span>
                      <p className="line-clamp-2">{todayRec.dailySummaryNotes}</p>
                    </div>
                  )}

                  <div className="pt-1 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setHistoryModalOpen(true)}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-white/5 hover:bg-white/10 text-white text-xs font-semibold border border-white/10 transition cursor-pointer text-center"
                    >
                      View or Edit Today's Notes
                    </button>
                  </div>
                </div>
              );
            })()}

            {/* Zero-Trust Security info */}
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-2 text-xs">
              <div className="flex items-center gap-2 text-white font-semibold">
                <Shield className="w-4 h-4 text-emerald-400" />
                <span>Strict User Ownership & Isolation</span>
              </div>
              <p className="text-[11px] text-white/50 leading-relaxed">
                Daily records are stored under <code>users/{currentUser?.uid ? currentUser.uid.slice(0, 8) + '...' : '{uid}'}/dailyRegistry/{'{date}'}</code>. Firebase rules prevent any other user from accessing or modifying your personal registry.
              </p>
            </div>
          </div>
        )}

        {/* ================= TAB 5: PUBLIC EXAM TIMETABLE ================= */}
        {activeTab === 'timetable' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-cyan-500/10 border border-cyan-500/20 flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-cyan-300 flex items-center gap-1.5 uppercase tracking-wider">
                  <CalendarIcon className="w-3.5 h-3.5" />
                  <span>Class 12 Public Exam Timetable</span>
                </div>
                <div className="text-[11px] text-cyan-200/70 mt-0.5">
                  Official Board Schedule • Target Centum Subjects
                </div>
              </div>
              <span className="text-xs font-mono font-bold px-2 py-0.5 rounded-full bg-cyan-500/20 text-cyan-300 border border-cyan-500/30">
                6 EXAMS
              </span>
            </div>

            <div className="space-y-2">
              {PUBLIC_EXAM_TIMETABLE.map(item => {
                const isNext = nextExam.id === item.id;
                const examDate = new Date(item.targetYearMonthDay);
                const daysLeft = Math.max(0, Math.ceil((examDate.getTime() - currentTime.getTime()) / (1000 * 60 * 60 * 24)));

                return (
                  <div
                    key={item.id}
                    className={`p-3 rounded-2xl border transition ${
                      isNext
                        ? 'bg-cyan-500/15 border-cyan-400/50 shadow-[0_0_15px_rgba(6,182,212,0.15)]'
                        : item.isCentumTarget
                        ? 'bg-amber-500/10 border-amber-400/30'
                        : 'bg-white/[0.03] border-white/10 hover:bg-white/[0.06]'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2.5">
                        <span className="text-xl">{item.icon}</span>
                        <div>
                          <div className="text-xs font-bold text-white flex items-center gap-2">
                            <span>{item.subject}</span>
                            {item.isCentumTarget && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-400 text-black uppercase tracking-wider flex items-center gap-1">
                                <Award className="w-2.5 h-2.5" /> GOING FOR CENTUM!
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-white/50 font-mono mt-0.5">
                            {item.dateStr} ({item.dayOfWeek}) • 2027
                          </div>
                        </div>
                      </div>

                      <div className="text-right">
                        <span className="text-xs font-bold font-mono text-cyan-300">
                          {daysLeft}d left
                        </span>
                        {isNext && (
                          <div className="text-[9px] uppercase tracking-wider text-cyan-400 font-semibold mt-0.5">
                            NEXT EXAM
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= TAB 6: STUDY PLANNER & DAILY ROUTINE ================= */}
        {activeTab === 'routine' && (
          <div className="space-y-4">
            <div className="p-3.5 rounded-2xl bg-white/[0.04] border border-white/10 space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70">
                  Select Timetable Mode
                </label>
                <span className="text-[10px] text-cyan-300">
                  Active: <strong className="uppercase">{config.routineMode} DAY</strong>
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => toggleRoutineMode('school')}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex items-center gap-2.5 ${
                    config.routineMode === 'school'
                      ? 'bg-cyan-500/20 border-cyan-400 text-white'
                      : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                  }`}
                >
                  <School className="w-4 h-4 text-cyan-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold">School Days</div>
                    <div className="text-[10px] opacity-70">Tuitions + School + Night Drills</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => toggleRoutineMode('leave')}
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer flex items-center gap-2.5 ${
                    config.routineMode === 'leave'
                      ? 'bg-amber-500/20 border-amber-400 text-white'
                      : 'bg-white/5 border-white/10 text-white/60 hover:text-white'
                  }`}
                >
                  <Coffee className="w-4 h-4 text-amber-400 shrink-0" />
                  <div>
                    <div className="text-xs font-bold">Leave Days & Sundays</div>
                    <div className="text-[10px] opacity-70">Full mocks + Robotics sprint</div>
                  </div>
                </button>
              </div>
            </div>

            <div className="space-y-1.5 max-h-[420px] overflow-y-auto pr-1">
              {(config.routineMode === 'school' ? SCHOOL_DAYS_ROUTINE : LEAVE_DAYS_ROUTINE).map((slot, idx) => {
                const isCurrent = currentSlotInfo.activeSlot?.timeLabel === slot.timeLabel;

                return (
                  <div
                    key={idx}
                    className={`p-2.5 rounded-xl border transition flex items-center justify-between gap-2 ${
                      isCurrent
                        ? 'bg-amber-500/20 border-amber-400/60 shadow-[0_0_12px_rgba(251,191,36,0.15)]'
                        : 'bg-white/[0.02] border-white/5 hover:bg-white/[0.05]'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className={`w-2 h-2 rounded-full shrink-0 ${isCurrent ? 'bg-amber-400 animate-pulse' : 'bg-white/20'}`} />
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-white truncate">{slot.activity}</div>
                        <div className="text-[10px] text-white/50 font-mono">{slot.timeLabel}</div>
                      </div>
                    </div>

                    {isCurrent && (
                      <span className="px-2 py-0.5 rounded-full text-[9px] font-bold bg-amber-400 text-black uppercase tracking-wider shrink-0">
                        NOW
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* ================= TAB 7: QUICK TASKS ================= */}
        {activeTab === 'tasks' && (
          <div className="space-y-6">
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70 block">
                Widget Appearance
              </label>

              <div className="flex items-center justify-between text-xs text-white/80">
                <span>Show Quick Tasks Widget</span>
                <input
                  type="checkbox"
                  checked={config.tasks.visible}
                  onChange={e => updateConfig(p => ({ ...p, tasks: { ...p.tasks, visible: e.target.checked } }))}
                  className="w-4 h-4 rounded text-emerald-500"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-white/80">
                <span>Translucent Glass Card</span>
                <input
                  type="checkbox"
                  checked={config.tasks.glassBg}
                  onChange={e => updateConfig(p => ({ ...p, tasks: { ...p.tasks, glassBg: e.target.checked } }))}
                  className="w-4 h-4 rounded text-emerald-500"
                />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70">
                  Task Summary
                </label>
                <span className="text-[11px] font-semibold text-emerald-400">
                  {completedTasksCount} / {totalTasksCount} Completed
                </span>
              </div>
              <div className="w-full bg-black/40 rounded-full h-1.5 overflow-hidden">
                <div
                  className="bg-emerald-400 h-full transition-all duration-300"
                  style={{ width: `${totalTasksCount === 0 ? 0 : (completedTasksCount / totalTasksCount) * 100}%` }}
                />
              </div>
            </div>

            <div className="space-y-2 pt-2">
              {completedTasksCount > 0 && (
                <button
                  onClick={handleClearCompleted}
                  className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-white/70 hover:text-white border border-white/10 transition cursor-pointer flex items-center justify-center gap-2"
                >
                  <Trash2 className="w-3.5 h-3.5 text-rose-400" />
                  <span>Clear Completed Tasks ({completedTasksCount})</span>
                </button>
              )}
              <button
                onClick={handleResetTasks}
                className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-white/70 hover:text-white border border-white/10 transition cursor-pointer flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset to Sample Tasks</span>
              </button>
            </div>
          </div>
        )}

        {/* ================= TAB 8: CLOCK DESIGN ARCHITECTURES ================= */}
        {activeTab === 'clock' && (
          <div className="space-y-6">
            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70 block mb-2">
                10 Architectural Designs
              </label>
              <div className="grid grid-cols-2 gap-2">
                {[
                  { id: 'minimal', title: 'Flocus Minimal', desc: 'Clean, pure & spacious' },
                  { id: 'giant', title: 'The Typography Giant', desc: 'Massive bold editorial' },
                  { id: 'grid', title: 'The Monospace Grid', desc: 'Tabular terminal style' },
                  { id: 'glass', title: 'The Glassmorphic Float', desc: 'Specular frosted card' },
                  { id: 'lcd', title: 'The 7-Segment LCD', desc: 'Retro digital bezel' },
                  { id: 'dotmatrix', title: 'The Dot Matrix Grid', desc: 'LED matrix clusters' },
                  { id: 'flip', title: 'The Vintage Flip Clock', desc: 'Mechanical split flap' },
                  { id: 'neon', title: 'The Cyberpunk Neon', desc: 'Luminescent pulsing tube' },
                  { id: 'morph', title: 'The Morphing Path', desc: 'Shifting border gradient' },
                  { id: 'aurora', title: 'The Dynamic Aurora', desc: 'Northern light digit fill' },
                ].map(arch => (
                  <button
                    key={arch.id}
                    onClick={() => updateConfig(p => ({ ...p, clock: { ...p.clock, architecture: arch.id } }))}
                    className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                      config.clock.architecture === arch.id
                        ? 'border-cyan-500 bg-cyan-500/10'
                        : 'border-white/10 bg-white/5 hover:bg-white/15'
                    }`}
                  >
                    <div className="text-xs font-semibold text-white">{arch.title}</div>
                    <div className="text-[10px] text-white/50">{arch.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-3 p-4 rounded-2xl bg-white/[0.03] border border-white/10">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70 block">
                Clock Color Palette
              </label>
              <div className="flex items-center gap-2 flex-wrap">
                {['#ffffff', '#38bdf8', '#4ade80', '#fbbf24', '#f472b6', '#c084fc'].map(clr => (
                  <button
                    key={clr}
                    onClick={() => updateConfig(p => ({ ...p, clock: { ...p.clock, color: clr } }))}
                    className={`w-7 h-7 rounded-full transition cursor-pointer ${
                      config.clock.color === clr ? 'border-2 border-white scale-110' : 'border border-white/20'
                    }`}
                    style={{ background: clr }}
                  />
                ))}
                <div className="relative ml-auto flex items-center gap-2">
                  <span className="text-xs text-white/60">Custom:</span>
                  <input
                    type="color"
                    value={config.clock.color}
                    onChange={e => updateConfig(p => ({ ...p, clock: { ...p.clock, color: e.target.value } }))}
                    className="w-8 h-8 rounded-lg cursor-pointer bg-transparent border-0"
                  />
                </div>
              </div>
            </div>

            <div className="space-y-3 p-4 rounded-2xl bg-white/[0.03] border border-white/10">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70 block">
                Display Options
              </label>

              <div className="flex items-center justify-between text-xs text-white/80">
                <span>12-Hour Format (AM/PM)</span>
                <input
                  type="checkbox"
                  checked={config.clock.is12h}
                  onChange={e => updateConfig(p => ({ ...p, clock: { ...p.clock, is12h: e.target.checked } }))}
                  className="w-4 h-4 rounded text-cyan-500"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-white/80">
                <span>Show Seconds (:SS)</span>
                <input
                  type="checkbox"
                  checked={config.clock.showSeconds}
                  onChange={e => updateConfig(p => ({ ...p, clock: { ...p.clock, showSeconds: e.target.checked } }))}
                  className="w-4 h-4 rounded text-cyan-500"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-white/80">
                <span>Show Milliseconds (:MS)</span>
                <input
                  type="checkbox"
                  checked={config.clock.showMs}
                  onChange={e => updateConfig(p => ({ ...p, clock: { ...p.clock, showMs: e.target.checked } }))}
                  className="w-4 h-4 rounded text-cyan-500"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-white/80">
                <span>Show Date Month Year</span>
                <input
                  type="checkbox"
                  checked={config.clock.showDate}
                  onChange={e => updateConfig(p => ({ ...p, clock: { ...p.clock, showDate: e.target.checked } }))}
                  className="w-4 h-4 rounded text-cyan-500"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-white/80">
                <span>Include Day of Week</span>
                <input
                  type="checkbox"
                  checked={config.clock.showDay}
                  onChange={e => updateConfig(p => ({ ...p, clock: { ...p.clock, showDay: e.target.checked } }))}
                  className="w-4 h-4 rounded text-cyan-500"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-white/80">
                <span>Translucent Glass Background</span>
                <input
                  type="checkbox"
                  checked={config.clock.glassBg}
                  onChange={e => updateConfig(p => ({ ...p, clock: { ...p.clock, glassBg: e.target.checked } }))}
                  className="w-4 h-4 rounded text-cyan-500"
                />
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
              <div className="flex justify-between text-xs mb-1.5">
                <span className="text-white/70">Digit Glow Intensity</span>
                <span className="text-cyan-400 font-mono">{config.clock.glow}px</span>
              </div>
              <input
                type="range"
                min="0"
                max="30"
                value={config.clock.glow}
                onChange={e => updateConfig(p => ({ ...p, clock: { ...p.clock, glow: parseInt(e.target.value) } }))}
                className="w-full"
              />
            </div>
          </div>
        )}

        {/* ================= TAB 9: WALLPAPER CUSTOMIZATION ================= */}
        {activeTab === 'wallpaper' && config.optionalFeatures.wallpaperCustomization && (
          <div className="space-y-6">
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70 block">
                Animation & Movement Control
              </label>

              <div className="flex items-center justify-between text-xs text-white/80">
                <span>Freeze Animation (Static Background)</span>
                <input
                  type="checkbox"
                  checked={config.isWallpaperStatic}
                  onChange={e => updateConfig(p => ({ ...p, isWallpaperStatic: e.target.checked }))}
                  className="w-4 h-4 rounded text-cyan-500"
                />
              </div>

              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-white/70">Animation Intensity / Speed</span>
                  <span className="text-cyan-400 font-mono">{config.animationIntensity}x</span>
                </div>
                <input
                  type="range"
                  min="0.5"
                  max="2.0"
                  step="0.1"
                  value={config.animationIntensity}
                  onChange={e => updateConfig(p => ({ ...p, animationIntensity: parseFloat(e.target.value) }))}
                  className="w-full"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-2">
                <div>
                  <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70 block">Wallpaper Gallery</label>
                  <span className="text-[10px] text-emerald-400 font-mono">5,000+ Library</span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const randomWp = wallpaperProvider.getRandomWallpaper();
                      if (randomWp) {
                        updateConfig(prev => ({
                          ...prev,
                          activeWallpaper: randomWp.id,
                          wallpaperUrl: randomWp.fullUrl,
                          canvasTheme: 'none',
                        }));
                      }
                    }}
                    title="Apply Random Wallpaper"
                    className="p-1 rounded-lg bg-purple-500/20 hover:bg-purple-500/30 text-purple-300 border border-purple-500/30 text-[10px] flex items-center gap-1 cursor-pointer"
                  >
                    <Shuffle className="w-3 h-3" />
                    <span>Shuffle</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setDrawerOpen(false);
                      setStudioOpen(true);
                    }}
                    className="px-2 py-1 rounded-lg bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <ImageIcon className="w-3 h-3" />
                    <span>Open Studio</span>
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-2 gap-2.5">
                {CURATED_WALLPAPERS.map(wp => (
                  <div
                    key={wp.id}
                    onClick={() => {
                      updateConfig(prev => ({
                        ...prev,
                        activeWallpaper: wp.id,
                        wallpaperUrl: wp.url,
                        canvasTheme: 'none',
                      }));
                    }}
                    className={`custom-img-card ${config.activeWallpaper === wp.id ? 'active-wallpaper' : ''}`}
                  >
                    <img src={wp.thumb} alt={wp.title} className="w-full h-20 object-cover pointer-events-none" onError={e => { (e.target as HTMLImageElement).src = '/wallpapers/art_anime_cherry_blossom.svg'; }} />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent flex items-end p-2 pointer-events-none">
                      <span className="text-[10px] font-medium text-white truncate">{wp.title}</span>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70 block">
                Custom Wallpaper Source
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={urlInput}
                  onChange={e => setUrlInput(e.target.value)}
                  placeholder="Paste direct image URL..."
                  className="flex-1 bg-black/50 border border-white/10 rounded-xl px-3 py-2 text-xs text-white placeholder-white/30 focus:outline-none focus:border-cyan-500"
                />
                <button
                  onClick={() => {
                    if (urlInput.trim()) {
                      updateConfig(prev => ({
                        ...prev,
                        activeWallpaper: 'custom-url',
                        wallpaperUrl: urlInput.trim(),
                        canvasTheme: 'none',
                      }));
                    }
                  }}
                  className="px-3 py-2 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-300 text-xs font-semibold border border-cyan-500/30 transition cursor-pointer"
                >
                  Apply
                </button>
              </div>
              <div className="flex items-center justify-between pt-1">
                <label className="px-3 py-1.5 rounded-xl bg-white/5 hover:bg-white/10 text-white/80 text-xs font-medium border border-white/10 cursor-pointer transition flex items-center gap-1.5">
                  <Upload className="w-3.5 h-3.5" />
                  <span>Upload File</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={e => {
                      const file = e.target.files?.[0];
                      if (file) {
                        const reader = new FileReader();
                        reader.onload = ev => {
                          if (ev.target?.result) {
                            updateConfig(prev => ({
                              ...prev,
                              activeWallpaper: 'custom-upload',
                              wallpaperUrl: ev.target!.result as string,
                              canvasTheme: 'none',
                            }));
                          }
                        };
                        reader.readAsDataURL(file);
                      }
                    }}
                  />
                </label>
                <button
                  onClick={() => {
                    updateConfig(prev => ({
                      ...prev,
                      activeWallpaper: 'jp-tokyo-cyberpunk',
                      wallpaperUrl: '/wallpapers/jp_tokyo_cyberpunk.jpg',
                      canvasTheme: 'none',
                      bgDimmer: 30,
                      bgBlur: 0,
                    }));
                  }}
                  className="text-xs text-rose-400/80 hover:text-rose-400 transition cursor-pointer"
                >
                  Restore Default Wallpaper
                </button>
              </div>
            </div>

            <div>
              <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70 block mb-2">
                Animated Atmospheres (No Image)
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'aurora', label: 'Aurora', desc: 'Sinusoidal glow', dot: 'bg-emerald-400' },
                  { id: 'nebula', label: 'Deep Space', desc: 'Shooting stars', dot: 'bg-indigo-400' },
                  { id: 'cyberpunk', label: 'Neon Rain', desc: 'Perspective floor', dot: 'bg-pink-500' },
                  { id: 'matrix', label: 'Matrix', desc: 'Digital glyphs', dot: 'bg-green-400' },
                  { id: 'fireflies', label: 'Fireflies', desc: 'Mystic bokeh', dot: 'bg-amber-400' },
                  { id: 'minimal', label: 'Pure Slate', desc: 'Calm gradient', dot: 'bg-slate-500' },
                ].map(item => (
                  <button
                    key={item.id}
                    onClick={() => {
                      updateConfig(prev => ({
                        ...prev,
                        canvasTheme: item.id as any,
                        wallpaperUrl: '',
                        activeWallpaper: '',
                      }));
                    }}
                    className={`p-2 rounded-xl text-xs bg-white/5 border text-left transition cursor-pointer ${
                      config.canvasTheme === item.id && !config.wallpaperUrl
                        ? 'border-cyan-500 bg-cyan-500/10'
                        : 'border-white/10 hover:bg-white/15'
                    }`}
                  >
                    <div className={`w-2.5 h-2.5 rounded-full ${item.dot} mb-1`} />
                    <div className="font-medium text-white">{item.label}</div>
                    <div className="text-[9px] text-white/40">{item.desc}</div>
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-4 p-4 rounded-2xl bg-white/[0.03] border border-white/10">
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-white/70">Wallpaper Dimmer / Darkness</span>
                  <span className="text-cyan-400 font-mono">{config.bgDimmer}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="90"
                  value={config.bgDimmer}
                  onChange={e => updateConfig(p => ({ ...p, bgDimmer: parseInt(e.target.value) }))}
                  className="w-full"
                />
              </div>
              <div>
                <div className="flex justify-between text-xs mb-1.5">
                  <span className="text-white/70">Wallpaper Blur</span>
                  <span className="text-cyan-400 font-mono">{config.bgBlur}px</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="25"
                  value={config.bgBlur}
                  onChange={e => updateConfig(p => ({ ...p, bgBlur: parseInt(e.target.value) }))}
                  className="w-full"
                />
              </div>
            </div>
          </div>
        )}

        {/* ================= TAB 10: WIDGET CUSTOMIZATION ================= */}
        {activeTab === 'widgets' && config.optionalFeatures.widgetCustomization && (
          <div className="space-y-6">
            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70 block">
                  Widget Visibility & Appearance
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAllWidgetsTransparency(true)}
                    className="px-2 py-0.5 rounded-lg bg-amber-400/15 hover:bg-amber-400/25 border border-amber-400/30 text-amber-300 text-[10px] font-medium transition cursor-pointer"
                  >
                    All Transparent
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllWidgetsTransparency(false)}
                    className="px-2 py-0.5 rounded-lg bg-cyan-500/15 hover:bg-cyan-500/25 border border-cyan-500/30 text-cyan-300 text-[10px] font-medium transition cursor-pointer"
                  >
                    All Glass
                  </button>
                </div>
              </div>

              {/* Flocus Central Clock */}
              <div className="flex items-center justify-between text-xs text-white/80 py-1 border-b border-white/5">
                <span>Flocus Central Clock</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateConfig(p => ({ ...p, clock: { ...p.clock, glassBg: !p.clock.glassBg } }))}
                    className="text-[10px] text-white/50 hover:text-white underline cursor-pointer"
                  >
                    {config.clock.glassBg ? 'Glass' : 'Transparent'}
                  </button>
                  <input
                    type="checkbox"
                    checked={config.clock.visible !== false}
                    onChange={e => updateConfig(p => ({ ...p, clock: { ...p.clock, visible: e.target.checked } }))}
                    className="w-4 h-4 rounded text-cyan-500"
                  />
                </div>
              </div>

              {/* Public Exam Countdown */}
              <div className="flex items-center justify-between text-xs text-white/80 py-1 border-b border-white/5">
                <span>Public Exam Countdown</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateConfig(p => ({ ...p, countdown: { ...p.countdown, glassBg: !p.countdown.glassBg } }))}
                    className="text-[10px] text-white/50 hover:text-white underline cursor-pointer"
                  >
                    {config.countdown.glassBg ? 'Glass' : 'Transparent'}
                  </button>
                  <input
                    type="checkbox"
                    checked={config.countdown.visible !== false}
                    onChange={e => updateConfig(p => ({ ...p, countdown: { ...p.countdown, visible: e.target.checked } }))}
                    className="w-4 h-4 rounded text-cyan-500"
                  />
                </div>
              </div>

              {/* BK Nithileshvar Badge */}
              <div className="flex items-center justify-between text-xs text-white/80 py-1 border-b border-white/5">
                <span>BK NITHILESHVAR Badge</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateConfig(p => ({ ...p, nameWidget: { ...p.nameWidget, glassBg: !p.nameWidget.glassBg } }))}
                    className="text-[10px] text-white/50 hover:text-white underline cursor-pointer"
                  >
                    {config.nameWidget.glassBg ? 'Glass' : 'Transparent'}
                  </button>
                  <input
                    type="checkbox"
                    checked={config.nameWidget.visible}
                    onChange={e => updateConfig(p => ({ ...p, nameWidget: { ...p.nameWidget, visible: e.target.checked } }))}
                    className="w-4 h-4 rounded text-cyan-500"
                  />
                </div>
              </div>

              {/* Daily Motivation Widget */}
              <div className="flex items-center justify-between text-xs text-white/80 py-1 border-b border-white/5">
                <span>Daily Motivation Quote</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateConfig(p => ({ ...p, motivation: { ...p.motivation, glassBg: !p.motivation.glassBg } }))}
                    className="text-[10px] text-white/50 hover:text-white underline cursor-pointer"
                  >
                    {config.motivation.glassBg ? 'Glass' : 'Transparent'}
                  </button>
                  <input
                    type="checkbox"
                    checked={config.motivation.visible}
                    onChange={e => updateConfig(p => ({ ...p, motivation: { ...p.motivation, visible: e.target.checked } }))}
                    className="w-4 h-4 rounded text-cyan-500"
                  />
                </div>
              </div>

              {/* Routine Alert Widget */}
              <div className="flex items-center justify-between text-xs text-white/80 py-1 border-b border-white/5">
                <span>Live Routine Alert</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateConfig(p => ({ ...p, notification: { ...p.notification, glassBg: !p.notification.glassBg } }))}
                    className="text-[10px] text-white/50 hover:text-white underline cursor-pointer"
                  >
                    {config.notification.glassBg ? 'Glass' : 'Transparent'}
                  </button>
                  <input
                    type="checkbox"
                    checked={config.notification.visible}
                    onChange={e => updateConfig(p => ({ ...p, notification: { ...p.notification, visible: e.target.checked } }))}
                    className="w-4 h-4 rounded text-cyan-500"
                  />
                </div>
              </div>

              {/* Calendar Widget */}
              <div className="flex items-center justify-between text-xs text-white/80 py-1 border-b border-white/5">
                <span>Monthly Calendar</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateConfig(p => ({ ...p, calendar: { ...p.calendar, glassBg: !p.calendar.glassBg } }))}
                    className="text-[10px] text-white/50 hover:text-white underline cursor-pointer"
                  >
                    {config.calendar.glassBg ? 'Glass' : 'Transparent'}
                  </button>
                  <input
                    type="checkbox"
                    checked={config.calendar.visible}
                    onChange={e => updateConfig(p => ({ ...p, calendar: { ...p.calendar, visible: e.target.checked } }))}
                    className="w-4 h-4 rounded text-cyan-500"
                  />
                </div>
              </div>

              {/* Quick Tasks */}
              <div className="flex items-center justify-between text-xs text-white/80 py-1 border-b border-white/5">
                <span>Quick Tasks</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateConfig(p => ({ ...p, tasks: { ...p.tasks, glassBg: !p.tasks.glassBg } }))}
                    className="text-[10px] text-white/50 hover:text-white underline cursor-pointer"
                  >
                    {config.tasks.glassBg ? 'Glass' : 'Transparent'}
                  </button>
                  <input
                    type="checkbox"
                    checked={config.tasks.visible}
                    onChange={e => updateConfig(p => ({ ...p, tasks: { ...p.tasks, visible: e.target.checked } }))}
                    className="w-4 h-4 rounded text-cyan-500"
                  />
                </div>
              </div>

              {/* Deep Focus Study Station */}
              <div className="flex items-center justify-between text-xs text-white/80 py-1 border-b border-white/5">
                <span>Deep Focus Station & Brevo Break Timer</span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateConfig(p => ({ ...p, pomodoro: { ...p.pomodoro, glassBg: !p.pomodoro.glassBg } }))}
                    className="text-[10px] text-white/50 hover:text-white underline cursor-pointer"
                  >
                    {config.pomodoro?.glassBg ? 'Glass' : 'Transparent'}
                  </button>
                  <input
                    type="checkbox"
                    checked={config.pomodoro?.visible}
                    onChange={e => updateConfig(p => ({ ...p, pomodoro: { ...p.pomodoro, visible: e.target.checked } }))}
                    className="w-4 h-4 rounded text-cyan-500"
                  />
                </div>
              </div>

              {/* Study Time Tracker Widget */}
              <div className="flex items-center justify-between text-xs text-white/80 py-1.5 border-b border-white/5">
                <div className="flex flex-col">
                  <div className="flex items-center gap-1.5">
                    <span className="font-medium text-white">Study Time Tracker</span>
                    <span className="text-[9px] px-1 rounded bg-amber-500/20 text-amber-300 font-mono">Nothing App</span>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={() => updateConfig(p => ({
                      ...p,
                      studyTracker: {
                        x: p.studyTracker?.x ?? null,
                        y: p.studyTracker?.y ?? null,
                        width: p.studyTracker?.width ?? 640,
                        height: p.studyTracker?.height ?? 480,
                        visible: p.studyTracker?.visible ?? true,
                        glassBg: !(p.studyTracker?.glassBg ?? true),
                      },
                    }))}
                    className="text-[10px] text-white/50 hover:text-white underline cursor-pointer"
                  >
                    {config.studyTracker?.glassBg ? 'Glass' : 'Transparent'}
                  </button>
                  <input
                    type="checkbox"
                    checked={config.studyTracker?.visible !== false}
                    onChange={e => updateConfig(p => ({
                      ...p,
                      studyTracker: {
                        x: p.studyTracker?.x ?? null,
                        y: p.studyTracker?.y ?? null,
                        width: p.studyTracker?.width ?? 640,
                        height: p.studyTracker?.height ?? 480,
                        glassBg: p.studyTracker?.glassBg ?? true,
                        visible: e.target.checked,
                      },
                    }))}
                    className="w-4 h-4 rounded text-cyan-500"
                  />
                </div>
              </div>

            </div>

            <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10 space-y-3">
              <label className="text-[11px] font-semibold uppercase tracking-wider text-white/70 block">
                Custom Widget Titles
              </label>

              <div>
                <span className="text-[11px] text-white/60 block mb-1">Name Banner Title</span>
                <input
                  type="text"
                  value={config.nameWidget.title}
                  onChange={e => updateConfig(p => ({ ...p, nameWidget: { ...p.nameWidget, title: e.target.value } }))}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>

              <div>
                <span className="text-[11px] text-white/60 block mb-1">Countdown Title</span>
                <input
                  type="text"
                  value={config.countdown.title}
                  onChange={e => updateConfig(p => ({ ...p, countdown: { ...p.countdown, title: e.target.value } }))}
                  className="w-full bg-black/40 border border-white/10 rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none focus:border-cyan-500"
                />
              </div>
            </div>

            <div className="pt-2">
              <button
                onClick={recenterWidgets}
                className="w-full py-2.5 rounded-xl bg-white/5 hover:bg-white/10 text-xs font-semibold text-white/80 hover:text-white border border-white/10 transition cursor-pointer flex items-center justify-center gap-2"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Re-align & Center All Widgets (Press C)</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ================= CLICK-TO-ADD WIDGET PLACEMENT MODAL & TARGET PREVIEW ================= */}
      {placementModal && placementModal.isOpen && (
        <>
          {/* Transparent Backdrop Dismiss Overlay: Clicking anywhere outside smoothly closes the modal */}
          <div
            onClick={() => setPlacementModal(null)}
            className="fixed inset-0 z-40 bg-transparent"
          />

          {/* Target Reticle Anchor at Exact Clicked Coordinates */}
          <div
            className="fixed pointer-events-none z-50 -translate-x-1/2 -translate-y-1/2 flex items-center justify-center transition-all duration-150"
            style={{ left: placementModal.x, top: placementModal.y }}
          >
            <div className="w-12 h-12 rounded-full border border-emerald-400/60 animate-ping absolute" />
            <div className="w-8 h-8 rounded-full border-2 border-emerald-400 flex items-center justify-center bg-emerald-500/10 shadow-[0_0_15px_rgba(16,185,129,0.5)]">
              <Crosshair className="w-4 h-4 text-emerald-300" />
            </div>
            <div className="absolute top-7 px-2 py-0.5 rounded-md bg-black/80 backdrop-blur-md border border-white/20 text-[9px] font-mono text-emerald-300 whitespace-nowrap shadow-md">
              {placementModal.x}px, {placementModal.y}px
            </div>
          </div>

          {/* Placement Popover Card */}
          <div
            className="fixed z-50 w-80 sm:w-96 rounded-2xl bg-[#090d16]/95 backdrop-blur-2xl border border-white/20 p-4 shadow-[0_25px_60px_rgba(0,0,0,0.9)] text-white text-xs space-y-3 widget-placement-popover animate-in fade-in zoom-in-95 duration-150"
            style={{
              left: Math.max(10, Math.min(window.innerWidth - 390, placementModal.x - 20)),
              top: Math.max(10, Math.min(window.innerHeight - 490, placementModal.y + 20)),
            }}
            onClick={e => e.stopPropagation()}
          >
            {/* Header with Coordinates & Indicator */}
            <div className="flex items-start justify-between pb-2.5 border-b border-white/10">
              <div className="space-y-1">
                <div className="flex items-center gap-2">
                  <Crosshair className="w-4 h-4 text-emerald-400 animate-spin" />
                  <span className="font-bold tracking-wide uppercase text-xs text-white">
                    {placementModal.occupiedBy ? 'Position Occupied' : 'Add Widget At Position'}
                  </span>
                </div>
                <div className="flex items-center gap-2 text-[10px] font-mono text-white/60 flex-wrap">
                  <span className="px-1.5 py-0.5 rounded bg-white/10 text-emerald-300">
                    X: {placementModal.x}px • Y: {placementModal.y}px
                  </span>
                  <span className="px-1.5 py-0.5 rounded bg-cyan-500/15 text-cyan-300">
                    {config.layoutMode === 'freeform' ? 'Freeform Canvas' : `Grid: ${placementModal.nearestGridSlot?.name || 'Nearest Slot'}`}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPlacementModal(null)}
                className="p-1 rounded-lg hover:bg-white/10 text-white/50 hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Occupied Warning & Collision Resolution Choices */}
            {placementModal.occupiedBy && (
              <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 space-y-2">
                <div className="flex items-center justify-between text-amber-300 font-semibold text-[11px] flex-wrap gap-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    <AlertTriangle className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                    <span className="truncate max-w-[160px]">Occupied: {placementModal.occupiedWidgetLabel}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const occKey = placementModal.occupiedBy!;
                      updateConfig(p => ({
                        ...p,
                        [occKey]: { ...(p as any)[occKey], visible: false },
                      }));
                      setPlacementModal(null);
                    }}
                    className="px-2.5 py-1 rounded-lg bg-rose-500/25 hover:bg-rose-500/40 text-rose-300 border border-rose-500/40 text-[10px] font-bold transition cursor-pointer flex items-center gap-1 shrink-0 shadow-sm"
                    title="Remove this widget from dashboard"
                  >
                    <Trash2 className="w-3 h-3 text-rose-400" />
                    <span>Remove Widget</span>
                  </button>
                </div>
                <p className="text-[10px] text-white/70 leading-relaxed">
                  Choose an action below to reposition, swap, or remove any widget:
                </p>
                <div className="grid grid-cols-2 gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      const other = ALL_WIDGET_REGISTRY.find(w => w.id !== placementModal.occupiedBy);
                      if (other) handlePlaceWidgetAtSelectedPosition(other.id, 'swap');
                    }}
                    className="py-1.5 px-2 rounded-lg bg-amber-400/20 hover:bg-amber-400/30 text-amber-200 border border-amber-400/40 text-[10px] font-semibold transition cursor-pointer flex items-center justify-center gap-1"
                  >
                    <ArrowRight className="w-3 h-3" />
                    <span>Swap Position</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const firstHidden = ALL_WIDGET_REGISTRY.find(w => !(config as any)[w.id]?.visible) || ALL_WIDGET_REGISTRY[0];
                      handlePlaceWidgetAtSelectedPosition(firstHidden.id, 'nearby');
                    }}
                    className="py-1.5 px-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/40 text-[10px] font-semibold transition cursor-pointer flex items-center justify-center gap-1"
                  >
                    <CornerDownRight className="w-3 h-3" />
                    <span>Place Nearby (+Offset)</span>
                  </button>
                </div>
              </div>
            )}

            {/* Widget Selection Header */}
            <div className="flex items-center justify-between text-[10px] text-white/50 uppercase font-bold tracking-wider">
              <span>Right-Click Widget Controls</span>
              <span>{ALL_WIDGET_REGISTRY.length} Widgets</span>
            </div>

            {/* List of All Widgets with Direct Add / Remove */}
            <div className="space-y-1.5 max-h-56 overflow-y-auto pr-1">
              {ALL_WIDGET_REGISTRY.map(widget => {
                const Icon = widget.icon;
                const isVisible = (config as any)[widget.id]?.visible !== false;
                const isCurrentOccupier = placementModal.occupiedBy === widget.id;

                return (
                  <div
                    key={widget.id}
                    className={`flex items-center justify-between p-2 rounded-xl border transition ${
                      isCurrentOccupier
                        ? 'bg-amber-500/15 border-amber-500/40'
                        : isVisible
                        ? 'bg-white/[0.04] hover:bg-white/[0.08] border-white/10'
                        : 'bg-emerald-500/10 hover:bg-emerald-500/20 border-emerald-500/30'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <div
                        className={`w-6 h-6 rounded-lg flex items-center justify-center shrink-0 ${
                          isVisible ? 'bg-cyan-500/20 text-cyan-300' : 'bg-emerald-500/20 text-emerald-300'
                        }`}
                      >
                        <Icon className="w-3.5 h-3.5" />
                      </div>
                      <div className="min-w-0">
                        <div className="font-semibold text-white truncate text-[11px]">
                          {widget.label}
                        </div>
                        <div className="text-[9px] text-white/50">
                          {isVisible ? 'Active on dashboard' : 'Hidden • Click Add to show'}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      {isVisible ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              updateConfig(p => ({
                                ...p,
                                [widget.id]: { ...(p as any)[widget.id], visible: false },
                              }));
                            }}
                            className="px-2 py-1 rounded-lg bg-rose-500/20 hover:bg-rose-500/35 border border-rose-500/40 text-[10px] font-semibold text-rose-300 transition cursor-pointer flex items-center gap-0.5"
                            title="Remove this widget from the screen"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                            <span>Remove</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePlaceWidgetAtSelectedPosition(widget.id, 'exact')}
                            className="px-2 py-1 rounded-lg bg-cyan-500/25 hover:bg-cyan-500/40 border border-cyan-400/40 text-[10px] font-semibold text-cyan-200 transition cursor-pointer"
                            title="Move this widget to the clicked location"
                          >
                            Move
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => handlePlaceWidgetAtSelectedPosition(widget.id, 'exact')}
                          className="px-2.5 py-1 rounded-lg border text-[10px] font-semibold transition cursor-pointer flex items-center gap-1 bg-emerald-500/30 hover:bg-emerald-500/45 text-emerald-200 border-emerald-400/50"
                        >
                          <Plus className="w-3 h-3" />
                          <span>Add</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Quick Responsive Layout Fit Controls */}
            <div className="p-2 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-white/60 block">
                Responsive Viewport Fit
              </span>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  onClick={applyLaptopFitLayout}
                  className="py-1.5 px-2 rounded-lg bg-cyan-500/20 hover:bg-cyan-500/30 text-cyan-200 border border-cyan-400/30 text-[10px] font-semibold transition cursor-pointer flex items-center justify-center gap-1"
                >
                  💻 Fit for Laptop
                </button>
              </div>
            </div>

            {/* Mode & Grid Snapping Quick Controls */}
            <div className="pt-2 border-t border-white/10 flex items-center justify-between text-[10px] text-white/60">
              <button
                type="button"
                onClick={() => updateConfig(p => ({ ...p, layoutMode: p.layoutMode === 'grid' ? 'freeform' : 'grid' }))}
                className="px-2 py-1 rounded-md bg-white/10 hover:bg-white/20 text-white font-medium transition cursor-pointer flex items-center gap-1"
              >
                {config.layoutMode === 'freeform' ? <Move className="w-2.5 h-2.5 text-cyan-300" /> : <Grid className="w-2.5 h-2.5 text-emerald-300" />}
                <span>Mode: {config.layoutMode === 'freeform' ? 'Freeform' : '50 Grid Layouts'}</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setPlacementModal(null);
                  setStudioOpen(true);
                }}
                className="text-emerald-300 hover:text-emerald-200 underline font-medium cursor-pointer"
              >
                Open 50 Layouts Gallery
              </button>
            </div>
          </div>
        </>
      )}

      {/* ================= RIGHT-CLICK CONTEXT MENU ================= */}
      {contextMenu && contextMenu.visible && (
        <div
          className="fixed z-50 w-72 rounded-2xl bg-[#090d16]/95 backdrop-blur-2xl border border-white/15 p-3 shadow-[0_20px_50px_rgba(0,0,0,0.85)] text-white text-xs space-y-2.5 animate-in fade-in zoom-in-95 duration-150"
          style={{ left: contextMenu.x, top: contextMenu.y }}
          onClick={e => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between pb-2 border-b border-white/10">
            <div className="flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-cyan-400" />
              <span className="font-bold tracking-wide uppercase text-[11px] text-white">Widget Manager</span>
            </div>
            <button
              type="button"
              onClick={() => setContextMenu(null)}
              className="p-1 rounded-lg hover:bg-white/10 text-white/50 hover:text-white cursor-pointer"
            >
              <X className="w-3 h-3" />
            </button>
          </div>

          {/* Quick Global Transparency Switch */}
          <div className="p-2 rounded-xl bg-white/[0.04] border border-white/10 space-y-1.5">
            <div className="flex items-center justify-between text-[10px] text-white/60 uppercase font-semibold">
              <span>All Widgets Transparency</span>
              <span className={areAllWidgetsTransparent ? 'text-amber-400' : 'text-cyan-400'}>
                {areAllWidgetsTransparent ? 'Transparent' : 'Glass Cards'}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => setAllWidgetsTransparency(true)}
                className={`py-1.5 px-2 rounded-lg text-[10px] font-semibold border transition cursor-pointer flex items-center justify-center gap-1 ${
                  areAllWidgetsTransparent
                    ? 'bg-amber-400/25 border-amber-400 text-amber-300'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/70'
                }`}
              >
                <span>Transparent</span>
              </button>
              <button
                type="button"
                onClick={() => setAllWidgetsTransparency(false)}
                className={`py-1.5 px-2 rounded-lg text-[10px] font-semibold border transition cursor-pointer flex items-center justify-center gap-1 ${
                  !areAllWidgetsTransparent
                    ? 'bg-cyan-500/25 border-cyan-400 text-cyan-300'
                    : 'bg-white/5 hover:bg-white/10 border-white/10 text-white/70'
                }`}
              >
                <span>Glass Cards</span>
              </button>
            </div>
          </div>

          {/* Individual Widgets List */}
          <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
            {[
              { id: 'clock', label: 'Flocus Clock', visible: config.clock.visible !== false, glass: config.clock.glassBg },
              { id: 'countdown', label: 'Exam Countdown', visible: config.countdown.visible !== false, glass: config.countdown.glassBg },
              { id: 'notification', label: 'Routine Alert', visible: config.notification.visible, glass: config.notification.glassBg },
              { id: 'tasks', label: 'Quick Tasks', visible: config.tasks.visible, glass: config.tasks.glassBg },
              { id: 'calendar', label: 'Exam Calendar', visible: config.calendar.visible, glass: config.calendar.glassBg },
              { id: 'motivation', label: 'Daily Motivation', visible: config.motivation.visible, glass: config.motivation.glassBg },
              { id: 'nameWidget', label: 'Centum Badge', visible: config.nameWidget.visible, glass: config.nameWidget.glassBg },
              { id: 'pomodoro', label: 'Deep Focus Timer', visible: config.pomodoro?.visible ?? true, glass: config.pomodoro?.glassBg ?? true },
              { id: 'studyTracker', label: 'Study Time Tracker', visible: config.studyTracker?.visible !== false, glass: config.studyTracker?.glassBg ?? true },
            ].map(item => (
              <div key={item.id} className="flex items-center justify-between p-1.5 rounded-lg bg-white/[0.02] hover:bg-white/[0.05] text-[11px]">
                <label className="flex items-center gap-2 cursor-pointer flex-1">
                  <input
                    type="checkbox"
                    checked={item.visible}
                    onChange={e => {
                      const v = e.target.checked;
                      updateConfig(p => ({
                        ...p,
                        [item.id]: { ...(p as any)[item.id], visible: v },
                      }));
                    }}
                    className="w-3.5 h-3.5 rounded text-cyan-500 cursor-pointer"
                  />
                  <span className={item.visible ? 'text-white font-medium' : 'text-white/40 line-through'}>
                    {item.label}
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => toggleWidgetTransparency(item.id as any)}
                  className={`px-2 py-0.5 rounded text-[10px] font-mono transition cursor-pointer border ${
                    item.glass
                      ? 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300 hover:bg-cyan-500/25'
                      : 'bg-amber-400/15 border-amber-400/30 text-amber-300 hover:bg-amber-400/25'
                  }`}
                  title={item.glass ? 'Currently Glass (Click to make Transparent)' : 'Currently Transparent (Click to make Glass)'}
                >
                  {item.glass ? 'Glass' : 'Transp.'}
                </button>
              </div>
            ))}
          </div>

          {/* Quick Actions Footer */}
          <div className="pt-2 border-t border-white/10 space-y-1">
            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                setStudioOpen(true);
              }}
              className="w-full py-1.5 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-cyan-300 text-left text-[11px] font-medium flex items-center justify-between transition cursor-pointer"
            >
              <span>Design & Typography Studio</span>
              <kbd className="text-[9px] bg-white/10 px-1 rounded text-white/60">V</kbd>
            </button>
            <button
              type="button"
              onClick={() => {
                setContextMenu(null);
                recenterWidgets();
              }}
              className="w-full py-1.5 px-2.5 rounded-lg bg-white/5 hover:bg-white/10 text-white/80 hover:text-white text-left text-[11px] font-medium flex items-center justify-between transition cursor-pointer"
            >
              <span>Re-center All Widgets</span>
              <kbd className="text-[9px] bg-white/10 px-1 rounded text-white/60">C</kbd>
            </button>
          </div>
        </div>
      )}

      {/* ================= VISUAL CUSTOMIZATION STUDIO MODAL ================= */}
      {studioOpen && (
        <VisualCustomizationStudio
          isOpen={studioOpen}
          onClose={() => setStudioOpen(false)}
          currentConfig={config}
          onApply={updates => {
            updateConfig(prev => {
              const next = { ...prev, ...updates };
              // Immediate write to Firebase and localStorage so wallpapers and settings never revert
              if (currentUser) {
                const nowIso = new Date().toISOString();
                const payload = {
                  ...buildCurrentDashboardPayload(currentUser.uid),
                  config: next,
                  updatedAt: nowIso,
                };
                lastSyncedPayloadRef.current = nowIso;
                lastLocalUpdateTimeRef.current = new Date(nowIso).getTime();
                try {
                  localStorage.setItem('flocus_dashboard_updated_at', nowIso);
                  localStorage.setItem('flocus_dashboard_config', JSON.stringify(next));
                } catch {}
                saveUserDashboard(currentUser.uid, payload).then(() => {
                  setSyncStatus('saved');
                  setLastSyncedTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' }));
                  console.log(`[Studio Save] Settings and wallpaper instantly saved to Firebase for UID: ${currentUser.uid}`);
                }).catch(err => {
                  console.warn('[Studio Save Notice] Saved locally:', err);
                });
              }
              return next;
            });
          }}
          savedPresets={savedPresets}
          onUpdatePresets={handleUpdatePresets}
          favoriteWallpaperIds={favoriteWallpaperIds}
          onToggleFavoriteWallpaper={handleToggleFavoriteWallpaper}
          recentWallpaperIds={recentWallpaperIds}
          onRecordRecentWallpaper={handleRecordRecentWallpaper}
        />
      )}

      {/* ================= DAILY REGISTRY & PERSONAL HISTORY MODAL ================= */}
      {historyModalOpen && (
        <DailyRegistryHistoryModal
          isOpen={historyModalOpen}
          onClose={() => setHistoryModalOpen(false)}
          uid={currentUser?.uid || null}
          userEmail={currentUser?.email || (currentUser?.isAnonymous ? 'Guest Student' : null)}
          historyMap={dailyRegistryHistory}
          onSaveDayNotes={handleSaveDayNotes}
          onAddManualEntry={handleAddManualEntryModal}
          onDeleteEntry={handleDeleteEntryModal}
          activeTasks={tasks}
        />
      )}


      {/* ================= MY DAY IN REVIEW HUB MODAL ================= */}
      {dayInReviewModalOpen && (
        <DayInReviewHubModal
          isOpen={dayInReviewModalOpen}
          onClose={() => setDayInReviewModalOpen(false)}
          uid={currentUser?.uid || null}
          userEmail={currentUser?.email || (currentUser?.isAnonymous ? 'Guest Student' : null)}
        />
      )}

      {/* ================= STUDY HISTORY & PDF EXPORT MODAL ================= */}
      {studyHistoryModalOpen && (
        <StudyHistoryModal
          isOpen={studyHistoryModalOpen}
          onClose={() => setStudyHistoryModalOpen(false)}
          sessions={userFocusSessions}
          userName={currentUser?.displayName || currentUser?.email || 'BK NITHILESHVAR'}
          uid={currentUser?.uid || null}
          isLoading={isHistoryLoading}
          onRefresh={refreshStudyHistory}
          error={historyError}
        />
      )}

      {/* ================= GOOGLE DRIVE WORKSPACE MODAL ================= */}
      {googleDriveModalOpen && (
        <GoogleDriveModal
          isOpen={googleDriveModalOpen}
          onClose={() => setGoogleDriveModalOpen(false)}
          autoBackupEnabled={autoDriveBackupEnabled}
          onToggleAutoBackup={handleToggleAutoBackup}
          backupStatus={driveBackupStatus}
          lastBackupTime={lastDriveBackupTime}
          onBackupNow={executeGoogleDriveBackup}
          onRestoreFromDrive={restoreDashboardFromCloudData}
          appDataToExport={{
            config: config,
            quickTasks: tasks,
            dailyRegister: dailyRegisterEntries,
            scratchpadNotes: scratchpadText,
            favouriteQuotes: favouriteQuotes,
            savedPresets: savedPresets,
          }}
        />
      )}

      {/* ================= REALISTIC 3D BOY LIVE AI MOTION TRACKING MODAL ================= */}
      {motionMirrorModalOpen && !motionMirrorWallpaperActive && (
        <RealisticBoyMotionMirror
          mode="modal"
          isOpen={motionMirrorModalOpen}
          onClose={() => setMotionMirrorModalOpen(false)}
          isWallpaperModeActive={motionMirrorWallpaperActive}
          onToggleWallpaperMode={(active) => {
            setMotionMirrorWallpaperActive(active);
            if (active) setMotionMirrorModalOpen(false);
          }}
        />
      )}

      {/* Offline Status Banner */}
      {isOffline && (
        <div className="fixed top-0 left-0 right-0 z-[100] bg-amber-500/95 backdrop-blur-md text-black font-bold text-xs px-4 py-2 text-center flex items-center justify-center gap-2 shadow-2xl">
          <span>⚠️ You are currently offline. Changes are saved locally and will sync when reconnected.</span>
        </div>
      )}
    </div>
  );
}

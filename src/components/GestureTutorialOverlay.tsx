/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Eye,
  Hand,
  ShieldAlert,
  Sparkles,
  Sun,
  X,
} from 'lucide-react';
import type { DetectedHandGesture } from '../utils/cameraAnalytics';

export interface GestureTutorialOverlayProps {
  isOpen: boolean;
  onClose: () => void;
  lastDetectedGesture: DetectedHandGesture;
  gestureTimestamp: number;
  handTrackingReady: boolean;
}

interface TutorialStep {
  id: 'pinch' | 'swipe' | 'focus_guard';
  title: string;
  subtitle: string;
  instruction: string;
  actionSummary: string;
}

const TUTORIAL_STEPS: TutorialStep[] = [
  {
    id: 'pinch',
    title: 'Pinch to Toggle & Confirm',
    subtitle: 'Thumb + Index Finger · 1-Second Cooldown',
    instruction:
      'Hold your hand cleanly inside the camera frame and bring your thumb tip and index fingertip together until they lightly touch, then release.',
    actionSummary: 'During live tracking, pinching toggles accessories or confirms quick studio controls without touching your mouse.',
  },
  {
    id: 'swipe',
    title: 'Swipe Left or Right',
    subtitle: 'Open Palm Lateral Sweep · Mirror-Calibrated',
    instruction:
      'Raise an open palm in front of your torso and sweep smoothly left or right across the frame at normal conversational speed.',
    actionSummary: 'Swiping cycles lighting atmospheres (24H Sun · Studio Rim · OLED Black) and lets you step through this tutorial hands-free.',
  },
  {
    id: 'focus_guard',
    title: 'Posture Tips, Focus Guard & Auto-Light',
    subtitle: 'Low-Light Boost · Slouch Detection · Mobile Guard',
    instruction:
      'Sit facing your study book naturally. Auto-Adjust Lighting lifts dark rooms automatically, gentle tips nudge you if you slouch for too long, and Focus Alert rises prominently if you look away or pick up your phone.',
    actionSummary: 'All camera frames stay strictly in your browser memory — zero video leaves your device.',
  },
];

export default function GestureTutorialOverlay({
  isOpen,
  onClose,
  lastDetectedGesture,
  gestureTimestamp,
  handTrackingReady,
}: GestureTutorialOverlayProps) {
  const [stepIndex, setStepIndex] = useState(0);
  const [pinchPracticed, setPinchPracticed] = useState(false);
  const [swipePracticed, setSwipePracticed] = useState(false);

  // Reset step state each time user opens the tutorial
  useEffect(() => {
    if (isOpen) {
      setStepIndex(0);
      setPinchPracticed(false);
      setSwipePracticed(false);
    }
  }, [isOpen]);

  // Listen to live camera gesture detection so user gets immediate interactive feedback
  useEffect(() => {
    if (!isOpen || !lastDetectedGesture || gestureTimestamp === 0) return;
    if (lastDetectedGesture === 'pinch') {
      setPinchPracticed(true);
    } else if (lastDetectedGesture === 'swipe_left' || lastDetectedGesture === 'swipe_right') {
      setSwipePracticed(true);
    }
  }, [isOpen, lastDetectedGesture, gestureTimestamp]);

  // Esc key dismissal
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const step = TUTORIAL_STEPS[stepIndex];
  const isLastStep = stepIndex === TUTORIAL_STEPS.length - 1;
  const isPracticedCurrent =
    (step.id === 'pinch' && pinchPracticed) ||
    (step.id === 'swipe' && swipePracticed);

  return (
    <div
      className="fixed inset-0 z-[125] flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-labelledby="gesture-tutorial-title"
    >
      <div className="w-full max-w-xl rounded-2xl bg-[#0a0f18] border border-cyan-500/35 shadow-2xl overflow-hidden text-white">
        {/* Top Header */}
        <div className="flex items-center justify-between px-5 py-4 border-b border-white/10 bg-[#0d1522]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-cyan-500/15 border border-cyan-400/30 flex items-center justify-center text-cyan-300 shrink-0">
              <Hand className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="text-[11px] font-medium uppercase tracking-wider text-cyan-300 tabular-nums">
                Camera Gesture Guide · Step {stepIndex + 1} of {TUTORIAL_STEPS.length}
              </div>
              <h2
                id="gesture-tutorial-title"
                className="text-base font-bold text-white truncate"
              >
                {step.title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="p-2 rounded-xl bg-white/5 hover:bg-white/15 text-white/70 hover:text-white transition cursor-pointer shrink-0"
            aria-label="Close gesture tutorial"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Visual Interactive Stage */}
        <div className="p-5 sm:p-6 space-y-5">
          <div className="relative rounded-xl bg-[#060a12] border border-white/10 p-5 flex flex-col items-center justify-center min-h-[196px] overflow-hidden">
            {/* Keyframed visual guides respecting reduced-motion automatically via Tailwind/CSS */}
            <style>{`
              @keyframes tutorialPinchThumb {
                0%, 100% { transform: translate(0px, 0px); }
                45%, 60% { transform: translate(16px, -14px); }
              }
              @keyframes tutorialPinchIndex {
                0%, 100% { transform: translate(0px, 0px); }
                45%, 60% { transform: translate(-14px, 14px); }
              }
              @keyframes tutorialPinchRipple {
                0%, 35% { opacity: 0; transform: scale(0.4); }
                50% { opacity: 0.9; transform: scale(1.1); }
                80%, 100% { opacity: 0; transform: scale(1.7); }
              }
              @keyframes tutorialSwipeHand {
                0% { transform: translateX(-46px); opacity: 0.55; }
                50% { transform: translateX(46px); opacity: 1; }
                100% { transform: translateX(-46px); opacity: 0.55; }
              }
              @media (prefers-reduced-motion: reduce) {
                .tut-anim { animation: none !important; }
              }
            `}</style>

            {step.id === 'pinch' && (
              <svg
                viewBox="0 0 240 130"
                className="w-56 h-32 text-cyan-300"
                aria-hidden="true"
              >
                {/* Frame corner guides */}
                <path
                  d="M22 28 V16 H34 M206 16 H218 V28 M22 102 V114 H34 M206 114 H218 V102"
                  stroke="rgba(148,163,184,0.35)"
                  strokeWidth="2"
                  fill="none"
                  strokeLinecap="round"
                />
                {/* Palm base */}
                <path
                  d="M104 114 C98 92, 102 72, 118 68 C134 65, 146 78, 142 114"
                  fill="rgba(56,189,248,0.12)"
                  stroke="rgba(56,189,248,0.55)"
                  strokeWidth="2.2"
                />
                {/* Contact target ring */}
                <circle
                  cx="106"
                  cy="54"
                  r="14"
                  fill="none"
                  stroke="#34d399"
                  strokeWidth="2"
                  className="tut-anim"
                  style={{
                    transformOrigin: '106px 54px',
                    animation: 'tutorialPinchRipple 2.2s ease-in-out infinite',
                  }}
                />
                {/* Thumb closing upward-right */}
                <g
                  className="tut-anim"
                  style={{ animation: 'tutorialPinchThumb 2.2s ease-in-out infinite' }}
                >
                  <path
                    d="M104 86 L86 68"
                    stroke="#38bdf8"
                    strokeWidth="7"
                    strokeLinecap="round"
                  />
                  <circle cx="86" cy="68" r="5" fill="#fde047" />
                </g>
                {/* Index finger closing downward-left */}
                <g
                  className="tut-anim"
                  style={{ animation: 'tutorialPinchIndex 2.2s ease-in-out infinite' }}
                >
                  <path
                    d="M124 72 L120 38"
                    stroke="#38bdf8"
                    strokeWidth="7"
                    strokeLinecap="round"
                  />
                  <circle cx="120" cy="38" r="5" fill="#fde047" />
                </g>
              </svg>
            )}

            {step.id === 'swipe' && (
              <svg
                viewBox="0 0 240 130"
                className="w-56 h-32 text-cyan-300"
                aria-hidden="true"
              >
                {/* Sweep track arrows */}
                <line
                  x1="38"
                  y1="66"
                  x2="202"
                  y2="66"
                  stroke="rgba(56,189,248,0.28)"
                  strokeWidth="2"
                  strokeDasharray="5 5"
                />
                <path
                  d="M46 58 L34 66 L46 74 M194 58 L206 66 L194 74"
                  stroke="#38bdf8"
                  strokeWidth="2.4"
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
                {/* Moving Open Palm */}
                <g
                  className="tut-anim"
                  style={{ animation: 'tutorialSwipeHand 2.4s ease-in-out infinite' }}
                >
                  <rect
                    x="105"
                    y="54"
                    width="30"
                    height="36"
                    rx="10"
                    fill="rgba(56,189,248,0.2)"
                    stroke="#38bdf8"
                    strokeWidth="2.2"
                  />
                  {/* Fingers */}
                  <line x1="109" y1="54" x2="108" y2="33" stroke="#7dd3fc" strokeWidth="4" strokeLinecap="round" />
                  <line x1="116" y1="53" x2="116" y2="28" stroke="#7dd3fc" strokeWidth="4" strokeLinecap="round" />
                  <line x1="124" y1="53" x2="125" y2="30" stroke="#7dd3fc" strokeWidth="4" strokeLinecap="round" />
                  <line x1="131" y1="55" x2="134" y2="37" stroke="#7dd3fc" strokeWidth="3.8" strokeLinecap="round" />
                  <circle cx="120" cy="68" r="4" fill="#fde047" />
                </g>
              </svg>
            )}

            {step.id === 'focus_guard' && (
              <div className="grid grid-cols-3 gap-3 w-full text-left">
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                  <Sparkles className="w-4 h-4 text-emerald-400" />
                  <div className="text-xs font-semibold text-white">Subtle Posture Tip</div>
                  <p className="text-[11px] text-white/60 leading-snug">
                    Calmly nudges you if you slouch forward for 4.5+ seconds.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                  <ShieldAlert className="w-4 h-4 text-rose-400" />
                  <div className="text-xs font-semibold text-white">Big Focus Alert</div>
                  <p className="text-[11px] text-white/60 leading-snug">
                    Raises prominently when you check a phone or turn away from your book.
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-white/[0.03] border border-white/10 space-y-1.5">
                  <Sun className="w-4 h-4 text-amber-300" />
                  <div className="text-xs font-semibold text-white">Auto-Lighting</div>
                  <p className="text-[11px] text-white/60 leading-snug">
                    Detects dim rooms and lifts brightness &amp; contrast automatically.
                  </p>
                </div>
              </div>
            )}

            {/* Live Gesture Try-It Feedback Banner inside Step 1 & 2 */}
            {step.id !== 'focus_guard' && (
              <div className="mt-3 flex items-center gap-2 text-xs">
                {isPracticedCurrent ? (
                  <span className="inline-flex items-center gap-1.5 text-emerald-300 font-semibold">
                    <CheckCircle2 className="w-4 h-4" />
                    Great job — live {step.id === 'pinch' ? 'Pinch' : 'Swipe'} detected on camera!
                  </span>
                ) : (
                  <span className="text-white/55 inline-flex items-center gap-1.5">
                    <Eye className="w-3.5 h-3.5 text-cyan-400" />
                    {handTrackingReady
                      ? `Try performing a ${step.id === 'pinch' ? 'Pinch' : 'Swipe'} in front of the camera right now`
                      : 'Hand gesture detector warming up — or step through below'}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Copy Details */}
          <div className="space-y-1.5">
            <div className="text-[11px] font-medium text-cyan-300">{step.subtitle}</div>
            <p className="text-sm text-white/90 leading-relaxed">{step.instruction}</p>
            <p className="text-xs text-white/55 leading-relaxed">{step.actionSummary}</p>
          </div>
        </div>

        {/* Footer Step Dots + Actions */}
        <div className="px-5 py-4 border-t border-white/10 bg-[#0d1522] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {TUTORIAL_STEPS.map((s, idx) => (
              <button
                key={s.id}
                type="button"
                onClick={() => setStepIndex(idx)}
                className={`h-2 rounded-full transition-all cursor-pointer ${
                  idx === stepIndex
                    ? 'w-6 bg-cyan-400'
                    : idx < stepIndex
                      ? 'w-2 bg-emerald-400/70'
                      : 'w-2 bg-white/20 hover:bg-white/40'
                }`}
                aria-label={`Go to step ${idx + 1}: ${s.title}`}
              />
            ))}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 min-h-[40px] rounded-xl text-xs font-medium text-white/65 hover:text-white hover:bg-white/5 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              Skip Tutorial
            </button>

            {stepIndex > 0 && (
              <button
                type="button"
                onClick={() => setStepIndex((i) => Math.max(0, i - 1))}
                className="px-3 py-2 min-h-[40px] rounded-xl bg-white/10 hover:bg-white/15 text-xs font-semibold text-white flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
                Back
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (isLastStep) {
                  onClose();
                } else {
                  setStepIndex((i) => Math.min(TUTORIAL_STEPS.length - 1, i + 1));
                }
              }}
              className="px-4 py-2 min-h-[40px] rounded-xl bg-cyan-500 hover:bg-cyan-400 text-black text-xs font-bold flex items-center gap-1 transition cursor-pointer whitespace-nowrap shrink-0"
            >
              <span>{isLastStep ? 'Start Studying' : 'Next Guide'}</span>
              {!isLastStep && <ChevronRight className="w-3.5 h-3.5" />}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

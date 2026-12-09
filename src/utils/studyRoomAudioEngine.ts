/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

export type AmbientSoundMode = 'off' | 'rain' | 'wind' | 'nature';

/**
 * Lightweight procedural Web Audio ambient sound engine (Rain, Wind, Nature).
 * - Requires zero external audio assets (100% offline-safe).
 * - Never auto-plays: AudioContext is created/resumed ONLY after explicit user interaction.
 * - Cleanly suspends when muted, set to 'off', or when the browser tab is hidden.
 */
export class StudyRoomAmbientAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private activeSourceNodes: AudioNode[] = [];
  private activeTimers: number[] = [];
  private currentMode: AmbientSoundMode = 'off';
  private volume = 0.45;
  private muted = false;
  private userUnlocked = false;
  private pausedForHidden = false;

  public unlockFromUserGesture(): void {
    this.userUnlocked = true;
    try {
      if (!this.ctx && typeof window !== 'undefined') {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext })
            .webkitAudioContext;
        if (!AudioCtx) return;
        this.ctx = new AudioCtx();
        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 0;
        this.masterGain.connect(this.ctx.destination);
      }
      if (this.ctx && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
    } catch {
      // Graceful recovery: audio failure never breaks the study room
    }
  }

  public applySettings(
    mode: AmbientSoundMode,
    volumePercent: number,
    muted: boolean,
    fromUserGesture = false
  ): void {
    this.volume = Math.max(0, Math.min(1, volumePercent / 100));
    this.muted = muted;

    if (fromUserGesture && mode !== 'off') {
      this.unlockFromUserGesture();
    }

    if (!this.userUnlocked) {
      this.currentMode = mode;
      return;
    }

    if (mode !== this.currentMode) {
      this.stopGraph();
      this.currentMode = mode;
      if (mode !== 'off') {
        this.startGraph(mode);
      }
    }

    this.updateGain();
  }

  public setTabHidden(hidden: boolean): void {
    this.pausedForHidden = hidden;
    if (!this.ctx || !this.masterGain) return;
    try {
      if (hidden) {
        this.masterGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.15);
        if (this.ctx.state === 'running') {
          this.ctx.suspend().catch(() => {});
        }
      } else if (this.currentMode !== 'off' && !this.muted && this.userUnlocked) {
        this.ctx.resume().catch(() => {});
        this.updateGain();
      }
    } catch {}
  }

  private updateGain(): void {
    if (!this.ctx || !this.masterGain) return;
    try {
      const target =
        this.currentMode === 'off' || this.muted || this.pausedForHidden
          ? 0
          : this.volume * 0.42;
      if (target > 0 && this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      this.masterGain.gain.setTargetAtTime(target, this.ctx.currentTime, 0.25);
    } catch {}
  }

  private createNoiseBuffer(type: 'pink' | 'brown'): AudioBuffer | null {
    if (!this.ctx) return null;
    const sampleRate = this.ctx.sampleRate;
    const length = sampleRate * 4; // 4-second seamless noise buffer
    const buffer = this.ctx.createBuffer(2, length, sampleRate);

    for (let ch = 0; ch < 2; ch++) {
      const out = buffer.getChannelData(ch);
      if (type === 'pink') {
        let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          b0 = 0.99886 * b0 + white * 0.0555179;
          b1 = 0.99332 * b1 + white * 0.0750759;
          b2 = 0.96900 * b2 + white * 0.1538520;
          b3 = 0.86650 * b3 + white * 0.3104856;
          b4 = 0.55000 * b4 + white * 0.5329522;
          b5 = -0.7616 * b5 - white * 0.0168980;
          out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + white * 0.5362) * 0.055;
          b6 = white * 0.115926;
        }
      } else {
        let lastOut = 0;
        for (let i = 0; i < length; i++) {
          const white = Math.random() * 2 - 1;
          out[i] = (lastOut + 0.02 * white) / 1.02;
          lastOut = out[i];
          out[i] *= 1.45;
        }
      }
    }
    return buffer;
  }

  private startGraph(mode: Exclude<AmbientSoundMode, 'off'>): void {
    if (!this.ctx || !this.masterGain) return;
    try {
      if (mode === 'rain') {
        const pinkBuf = this.createNoiseBuffer('pink');
        const brownBuf = this.createNoiseBuffer('brown');
        if (!pinkBuf || !brownBuf) return;

        // Soft steady rainfall on glass
        const rainSrc = this.ctx.createBufferSource();
        rainSrc.buffer = pinkBuf;
        rainSrc.loop = true;

        const bp = this.ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = 1350;
        bp.Q.value = 0.55;

        const rainGain = this.ctx.createGain();
        rainGain.gain.value = 0.72;

        // Warm distant outdoor rumble bed
        const bedSrc = this.ctx.createBufferSource();
        bedSrc.buffer = brownBuf;
        bedSrc.loop = true;

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 340;

        const bedGain = this.ctx.createGain();
        bedGain.gain.value = 0.42;

        rainSrc.connect(bp).connect(rainGain).connect(this.masterGain);
        bedSrc.connect(lp).connect(bedGain).connect(this.masterGain);

        rainSrc.start();
        bedSrc.start();
        this.activeSourceNodes.push(rainSrc, bedSrc, bp, lp, rainGain, bedGain);
      } else if (mode === 'wind') {
        const pinkBuf = this.createNoiseBuffer('pink');
        if (!pinkBuf) return;

        const windSrc = this.ctx.createBufferSource();
        windSrc.buffer = pinkBuf;
        windSrc.loop = true;

        const filter = this.ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 380;
        filter.Q.value = 1.65;

        // Slow LFO modulating breeze swell
        const lfo = this.ctx.createOscillator();
        lfo.type = 'sine';
        lfo.frequency.value = 0.11;
        const lfoDepth = this.ctx.createGain();
        lfoDepth.gain.value = 190;
        lfo.connect(lfoDepth).connect(filter.frequency);

        const gain = this.ctx.createGain();
        gain.gain.value = 0.85;

        windSrc.connect(filter).connect(gain).connect(this.masterGain);
        windSrc.start();
        lfo.start();
        this.activeSourceNodes.push(windSrc, filter, lfo, lfoDepth, gain);
      } else if (mode === 'nature') {
        const pinkBuf = this.createNoiseBuffer('pink');
        if (!pinkBuf) return;

        // Soft rustling foliage air bed
        const airSrc = this.ctx.createBufferSource();
        airSrc.buffer = pinkBuf;
        airSrc.loop = true;

        const lp = this.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 780;

        const airGain = this.ctx.createGain();
        airGain.gain.value = 0.42;

        airSrc.connect(lp).connect(airGain).connect(this.masterGain);
        airSrc.start();
        this.activeSourceNodes.push(airSrc, lp, airGain);

        // Occasional delicate pentatonic wind-chime / harmonic nature shimmer
        const notes = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
        const triggerChime = () => {
          if (!this.ctx || !this.masterGain || this.currentMode !== 'nature' || this.muted || this.pausedForHidden) {
            return;
          }
          try {
            const now = this.ctx.currentTime;
            const osc = this.ctx.createOscillator();
            const g = this.ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = notes[Math.floor(Math.random() * notes.length)];
            g.gain.setValueAtTime(0.0001, now);
            g.gain.linearRampToValueAtTime(0.055, now + 0.08);
            g.gain.exponentialRampToValueAtTime(0.0001, now + 2.8);
            osc.connect(g).connect(this.masterGain);
            osc.start(now);
            osc.stop(now + 2.9);
          } catch {}
        };

        if (typeof window !== 'undefined') {
          const id = window.setInterval(triggerChime, 4800);
          this.activeTimers.push(id);
        }
      }
    } catch {
      this.stopGraph();
    }
  }

  private stopGraph(): void {
    for (const id of this.activeTimers) {
      if (typeof window !== 'undefined') window.clearInterval(id);
    }
    this.activeTimers = [];

    for (const node of this.activeSourceNodes) {
      try {
        if ('stop' in node && typeof (node as AudioScheduledSourceNode).stop === 'function') {
          (node as AudioScheduledSourceNode).stop();
        }
        node.disconnect();
      } catch {}
    }
    this.activeSourceNodes = [];
  }

  public dispose(): void {
    this.stopGraph();
    if (this.ctx) {
      this.ctx.close().catch(() => {});
      this.ctx = null;
      this.masterGain = null;
    }
  }
}

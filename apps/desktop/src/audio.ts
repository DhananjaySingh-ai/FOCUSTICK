import type { NoisePreset } from '@focustick/core';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private noiseNode: AudioNode | null = null;
  private gainNode: GainNode | null = null;
  private alarmTimer: number | null = null;

  private ensureContext(): AudioContext {
    if (!this.ctx) {
      this.ctx = new AudioContext();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  startWhiteNoise(preset: NoisePreset, volume = 0.25): void {
    this.stopWhiteNoise();
    if (preset === 'none') return;

    const ctx = this.ensureContext();
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const output = buffer.getChannelData(0);

    let lastOut = 0;
    for (let i = 0; i < bufferSize; i += 1) {
      const white = Math.random() * 2 - 1;
      if (preset === 'brown' || preset === 'cafe') {
        output[i] = (lastOut + 0.02 * white) / 1.02;
        lastOut = output[i];
        output[i] *= 3.2;
      } else {
        output[i] = white * 0.4;
      }
    }

    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = preset === 'rain' ? 'bandpass' : 'lowpass';
    filter.frequency.value =
      preset === 'rain' ? 1100 : preset === 'forest' ? 650 : preset === 'cafe' ? 420 : 280;

    const gain = ctx.createGain();
    gain.gain.value = Math.min(1, Math.max(0, volume));

    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();

    this.noiseNode = source;
    this.gainNode = gain;
  }

  setVolume(volume: number): void {
    if (this.gainNode) {
      this.gainNode.gain.value = Math.min(1, Math.max(0, volume));
    }
  }

  stopWhiteNoise(): void {
    if (this.noiseNode && 'stop' in this.noiseNode) {
      try {
        (this.noiseNode as AudioBufferSourceNode).stop();
      } catch {
        // ignore
      }
    }
    this.noiseNode?.disconnect();
    this.gainNode?.disconnect();
    this.noiseNode = null;
    this.gainNode = null;
  }

  playBeep(): void {
    const ctx = this.ensureContext();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(740, ctx.currentTime);
    osc.frequency.exponentialRampToValueAtTime(980, ctx.currentTime + 0.25);
    gain.gain.setValueAtTime(0.18, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.45);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.45);
  }

  startAlarmLoop(): void {
    if (this.alarmTimer !== null) return;
    this.playBeep();
    this.alarmTimer = window.setInterval(() => this.playBeep(), 1800);
  }

  stopAlarmLoop(): void {
    if (this.alarmTimer !== null) {
      clearInterval(this.alarmTimer);
      this.alarmTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();

/**
 * The meadow's sound, synthesised: wind in the grass that rises with the
 * gusts, rain when it rains, birds now and then by day, crickets by night,
 * and small sounds for what a hand does. Off until asked for, never
 * remembered, and gone the moment it's turned off or the meadow closes.
 */

export interface Weather {
  /** How much of a gust is passing, 0–1. */
  gust: number;
  rain: number;
  /** 0 by day, 1 at night. */
  night: number;
  birds: number;
}

type Kind = "brush" | "ripple" | "tree" | "cloud" | "pond" | "breeze";

function noiseBuffer(ctx: AudioContext, brown: boolean): AudioBuffer {
  const length = ctx.sampleRate * 3;
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else data[i] = white;
  }
  return buffer;
}

export class Ambience {
  private ctx: AudioContext;
  private master: GainNode;
  private windGain: GainNode;
  private windFilter: BiquadFilterNode;
  private rainGain: GainNode;
  private white: AudioBuffer;
  private sources: AudioScheduledSourceNode[] = [];
  private weather: Weather = { gust: 0, rain: 0, night: 0, birds: 0 };
  private timers: number[] = [];
  private lastTouch = 0;
  private breeze = 0;

  constructor() {
    const Ctx =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    this.ctx = new Ctx();
    const ctx = this.ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0;
    this.master.connect(ctx.destination);
    this.master.gain.setTargetAtTime(0.55, ctx.currentTime, 1.2);

    // wind: brown noise through a band that opens as a gust passes
    const brown = noiseBuffer(ctx, true);
    this.white = noiseBuffer(ctx, false);
    const wind = ctx.createBufferSource();
    wind.buffer = brown;
    wind.loop = true;
    this.windFilter = ctx.createBiquadFilter();
    this.windFilter.type = "bandpass";
    this.windFilter.frequency.value = 420;
    this.windFilter.Q.value = 0.6;
    this.windGain = ctx.createGain();
    this.windGain.gain.value = 0.05;
    wind.connect(this.windFilter).connect(this.windGain).connect(this.master);
    wind.start();

    // rain: white noise, its edges taken off
    const rain = ctx.createBufferSource();
    rain.buffer = this.white;
    rain.loop = true;
    const hp = ctx.createBiquadFilter();
    hp.type = "highpass";
    hp.frequency.value = 1200;
    const lp = ctx.createBiquadFilter();
    lp.type = "lowpass";
    lp.frequency.value = 5200;
    this.rainGain = ctx.createGain();
    this.rainGain.gain.value = 0;
    rain.connect(hp).connect(lp).connect(this.rainGain).connect(this.master);
    rain.start();
    this.sources.push(wind, rain);

    this.later(() => this.creature(), 2500);
  }

  set(weather: Weather) {
    this.weather = weather;
    const now = this.ctx.currentTime;
    const gust = Math.min(1, weather.gust + this.breeze);
    this.windGain.gain.setTargetAtTime(0.035 + 0.11 * gust + 0.04 * weather.rain, now, 0.6);
    this.windFilter.frequency.setTargetAtTime(320 + 520 * gust, now, 0.8);
    this.rainGain.gain.setTargetAtTime(0.07 * weather.rain, now, 1.5);
    this.breeze *= 0.6;
  }

  /** A small sound for what the hand did. */
  touch(kind: Kind, amount: number) {
    const ctx = this.ctx;
    const now = ctx.currentTime;
    if (kind === "breeze") {
      this.breeze = Math.min(0.6, this.breeze + amount * 0.3);
      return;
    }
    if (kind === "brush") {
      if (now - this.lastTouch < 0.09 || amount < 0.15) return;
      this.lastTouch = now;
      this.burst(2400 + Math.random() * 1200, 1.2, 0.025 * amount, 0.14);
      return;
    }
    if (kind === "tree") {
      for (let i = 0; i < 5; i++) this.burst(3200 + Math.random() * 2000, 0.9, 0.03, 0.18, now + i * 0.07);
      return;
    }
    if (kind === "cloud") {
      this.burst(700, 0.5, 0.04, 0.9);
      return;
    }
    if (kind === "pond") {
      this.tone(620, 300, 0.05, 0.16);
      this.tone(930, 520, 0.02, 0.1, now + 0.05);
      return;
    }
    // a ring through the grass: a soft hush that spreads
    this.burst(1600, 0.7, 0.045, 0.5);
  }

  stop() {
    this.timers.forEach((t) => window.clearTimeout(t));
    this.timers = [];
    const ctx = this.ctx;
    this.master.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
    window.setTimeout(() => {
      this.sources.forEach((s) => {
        try {
          s.stop();
        } catch {
          // already stopped
        }
      });
      void ctx.close().catch(() => {});
    }, 900);
  }

  private later(fn: () => void, ms: number) {
    this.timers.push(window.setTimeout(fn, ms));
  }

  /** A bird by day, crickets by night, now and then. */
  private creature() {
    const w = this.weather;
    if (w.night > 0.6 && w.rain < 0.5) this.crickets(w.night);
    else if (w.birds > 0.2 && Math.random() < 0.7) this.bird(w.birds);
    this.later(
      () => this.creature(),
      (w.night > 0.6 ? 900 : 4000) + Math.random() * (w.night > 0.6 ? 1600 : 9000),
    );
  }

  private bird(level: number) {
    const now = this.ctx.currentTime;
    const notes = 2 + Math.floor(Math.random() * 4);
    const base = 2600 + Math.random() * 1600;
    for (let i = 0; i < notes; i++) {
      const at = now + i * (0.09 + Math.random() * 0.06);
      const f = base * (0.9 + Math.random() * 0.3);
      this.tone(f, f * (1.2 + Math.random() * 0.4), 0.018 * level, 0.07, at);
    }
  }

  private crickets(level: number) {
    const now = this.ctx.currentTime;
    for (let i = 0; i < 3; i++) this.tone(4400, 4300, 0.008 * level, 0.03, now + i * 0.05);
  }

  private tone(from: number, to: number, gain: number, length: number, at = this.ctx.currentTime) {
    const ctx = this.ctx;
    const osc = ctx.createOscillator();
    osc.type = "sine";
    osc.frequency.setValueAtTime(from, at);
    osc.frequency.exponentialRampToValueAtTime(to, at + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + Math.min(0.012, length / 4));
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    osc.connect(g).connect(this.master);
    osc.start(at);
    osc.stop(at + length + 0.05);
  }

  private burst(freq: number, q: number, gain: number, length: number, at = this.ctx.currentTime) {
    const ctx = this.ctx;
    const src = ctx.createBufferSource();
    src.buffer = this.white;
    const f = ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0, at);
    g.gain.linearRampToValueAtTime(gain, at + length * 0.3);
    g.gain.exponentialRampToValueAtTime(0.0001, at + length);
    src.connect(f).connect(g).connect(this.master);
    src.start(at, Math.random() * 2);
    src.stop(at + length + 0.05);
  }
}

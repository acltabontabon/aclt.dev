import type { Chime } from "./engine";

/**
 * Every sound the focus timer makes, synthesised on the spot: no files, no
 * streams. The chimes only ever play once the visitor has chosen one, and
 * the ambient sound only once they have switched it on in this visit, with
 * a click: nothing here starts by itself.
 */

type Ctx = AudioContext;
let shared: Ctx | null = null;

function audio(): Ctx | null {
  try {
    if (!shared) {
      const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Context) return null;
      shared = new Context();
    }
    if (shared.state === "suspended") void shared.resume();
    return shared;
  } catch {
    return null;
  }
}

/** A sine partial with a soft attack and an exponential tail. */
function partial(ctx: Ctx, out: AudioNode, freq: number, at: number, peak: number, decay: number, type: OscillatorType = "sine") {
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0, at);
  gain.gain.linearRampToValueAtTime(peak, at + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + decay);
  osc.connect(gain).connect(out);
  osc.start(at);
  osc.stop(at + decay + 0.05);
}

/** The chime at the end of a phase. `soft` is for previews and breaks ending. */
export function chime(kind: Chime, soft = false): void {
  if (kind === "off") return;
  const ctx = audio();
  if (!ctx) return;
  try {
    const out = ctx.createGain();
    out.gain.value = soft ? 0.6 : 1;
    out.connect(ctx.destination);
    const t = ctx.currentTime + 0.03;
    if (kind === "bell") {
      // two clear notes, a fifth and a bit apart
      partial(ctx, out, 659.25, t, 0.11, 1.1);
      partial(ctx, out, 987.77, t + 0.18, 0.09, 1.4);
      partial(ctx, out, 1975.5, t + 0.18, 0.015, 0.6);
    } else if (kind === "bowl") {
      // a singing bowl: a low fundamental and inharmonic partials that beat slowly as they fade
      const f = 196;
      partial(ctx, out, f, t, 0.12, 6);
      partial(ctx, out, f * 1.003, t, 0.06, 5.5);
      partial(ctx, out, f * 2.71, t, 0.05, 4);
      partial(ctx, out, f * 2.72, t, 0.03, 3.6);
      partial(ctx, out, f * 5.1, t, 0.015, 2.2);
    } else {
      // two knocks on wood: a short pitched tap with a breath of filtered noise
      [0, 0.32].forEach((d, i) => {
        partial(ctx, out, i ? 740 : 880, t + d, 0.16, 0.16, "triangle");
        partial(ctx, out, i ? 1480 : 1760, t + d, 0.03, 0.06);
        const noise = ctx.createBufferSource();
        noise.buffer = noiseBuffer(ctx, 0.08, "white");
        const band = ctx.createBiquadFilter();
        band.type = "bandpass";
        band.frequency.value = 2200;
        band.Q.value = 1.2;
        const g = ctx.createGain();
        g.gain.setValueAtTime(0.05, t + d);
        g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.06);
        noise.connect(band).connect(g).connect(out);
        noise.start(t + d);
      });
    }
    window.setTimeout(() => out.disconnect(), 7000);
  } catch {
    // no audio: the timer is still right
  }
}

function noiseBuffer(ctx: Ctx, seconds: number, colour: "white" | "pink" | "brown"): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let last = 0;
  for (let i = 0; i < length; i++) {
    const white = Math.random() * 2 - 1;
    if (colour === "white") data[i] = white;
    else if (colour === "pink") {
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      data[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
    } else {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.2;
    }
  }
  // a loop shouldn't click where it joins
  const fade = Math.min(length / 2, Math.floor(ctx.sampleRate * 0.05));
  for (let i = 0; i < fade; i++) {
    const k = i / fade;
    data[i] *= k;
    data[length - 1 - i] *= k;
  }
  return buffer;
}

export type Ambient = "none" | "rain" | "brown";
export const AMBIENTS: Ambient[] = ["none", "rain", "brown"];

/**
 * Optional sound while a phase runs: rain on a window, or brown noise. It
 * plays only after a click chose it in this visit, follows the timer (quiet
 * while paused, gone when it stops) and is never remembered.
 */
class Atmosphere {
  kind: Ambient = "none";
  private nodes: { stop: () => void; out: GainNode } | null = null;
  private playing = false;
  private listeners = new Set<() => void>();

  /** Chosen with a click: that click is what lets it play. */
  choose(kind: Ambient, running: boolean) {
    this.kind = kind;
    this.stopNow();
    this.follow(running);
    this.listeners.forEach((fn) => fn());
  }

  subscribe(fn: () => void) {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  }

  /** Called whenever the timer changes. */
  follow(running: boolean) {
    const want = running && this.kind !== "none";
    if (want === this.playing) return;
    if (want) this.start();
    else this.fadeOut();
  }

  private start() {
    const ctx = audio();
    if (!ctx) return;
    this.playing = true;
    const out = ctx.createGain();
    out.gain.setValueAtTime(0, ctx.currentTime);
    out.gain.linearRampToValueAtTime(1, ctx.currentTime + 3);
    out.connect(ctx.destination);
    const sources: AudioScheduledSourceNode[] = [];
    if (this.kind === "rain") {
      // a steady wash, and a slow swell in it
      const wash = ctx.createBufferSource();
      wash.buffer = noiseBuffer(ctx, 6, "pink");
      wash.loop = true;
      const low = ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = 2600;
      const high = ctx.createBiquadFilter();
      high.type = "highpass";
      high.frequency.value = 380;
      const level = ctx.createGain();
      level.gain.value = 0.055;
      const swell = ctx.createOscillator();
      swell.frequency.value = 0.07;
      const depth = ctx.createGain();
      depth.gain.value = 0.015;
      swell.connect(depth).connect(level.gain);
      wash.connect(low).connect(high).connect(level).connect(out);
      // and drops, close to the glass
      const drops = ctx.createBufferSource();
      drops.buffer = dropsBuffer(ctx, 7);
      drops.loop = true;
      const dropLevel = ctx.createGain();
      dropLevel.gain.value = 0.05;
      drops.connect(dropLevel).connect(out);
      sources.push(wash, swell, drops);
    } else {
      const hum = ctx.createBufferSource();
      hum.buffer = noiseBuffer(ctx, 6, "brown");
      hum.loop = true;
      const low = ctx.createBiquadFilter();
      low.type = "lowpass";
      low.frequency.value = 520;
      const level = ctx.createGain();
      level.gain.value = 0.11;
      hum.connect(low).connect(level).connect(out);
      sources.push(hum);
    }
    sources.forEach((s) => s.start());
    this.nodes = {
      out,
      stop: () => {
        sources.forEach((s) => {
          try {
            s.stop();
          } catch {
            // already stopped
          }
        });
        out.disconnect();
      },
    };
  }

  private fadeOut() {
    const nodes = this.nodes;
    this.playing = false;
    this.nodes = null;
    if (!nodes) return;
    const ctx = shared;
    if (ctx) {
      nodes.out.gain.cancelScheduledValues(ctx.currentTime);
      nodes.out.gain.setValueAtTime(nodes.out.gain.value, ctx.currentTime);
      nodes.out.gain.linearRampToValueAtTime(0, ctx.currentTime + 1.5);
      window.setTimeout(() => nodes.stop(), 1700);
    } else nodes.stop();
  }

  private stopNow() {
    this.nodes?.stop();
    this.nodes = null;
    this.playing = false;
  }
}

/** Single drops scattered through a loop: short, bright, quiet, at random places. */
function dropsBuffer(ctx: Ctx, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const count = Math.floor(seconds * 9);
  for (let n = 0; n < count; n++) {
    const at = Math.floor(Math.random() * (length - 2000));
    const pitch = 2400 + Math.random() * 3200;
    const amp = 0.15 + Math.random() * 0.5;
    const len = Math.floor(ctx.sampleRate * (0.006 + Math.random() * 0.012));
    for (let i = 0; i < len; i++) {
      const env = Math.exp(-i / (len * 0.25));
      data[at + i] += Math.sin((2 * Math.PI * pitch * i) / ctx.sampleRate) * env * amp * (0.6 + 0.4 * Math.random());
    }
  }
  return buffer;
}

export const ambient = new Atmosphere();

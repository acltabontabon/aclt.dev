import type { Ambient, Chime, Phase } from "./engine";

/**
 * Every sound the focus timer makes, synthesised on the spot: no files, no
 * streams, nothing downloaded. The ambient sound is on by default but only
 * ever starts with the click (or Space) that begins a session, which is what
 * browsers ask for; a timer found running after a reload waits for the first
 * touch or key. Focus gets the chosen sound (music by default, or rain, a
 * stream, brown noise); rests get birdsong over a quiet stream instead, so a
 * rest sounds like one.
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
    if (shared.state === "suspended") {
      void shared.resume().catch(() => {});
      wakeOnTouch();
    }
    return shared;
  } catch {
    return null;
  }
}

/** A context made without a click (a timer still running after a reload) is suspended: the first touch or key wakes it. */
let waiting = false;
function wakeOnTouch() {
  if (waiting) return;
  waiting = true;
  const wake = () => {
    waiting = false;
    window.removeEventListener("pointerdown", wake, true);
    window.removeEventListener("keydown", wake, true);
    if (shared?.state === "suspended") void shared.resume().catch(() => {});
  };
  window.addEventListener("pointerdown", wake, true);
  window.addEventListener("keydown", wake, true);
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

/**
 * Noise of a colour, as a buffer that loops without a seam. A loop must
 * never fade to silence where it joins (that dip, every few seconds, is
 * heard as a stutter): instead a little extra is generated past the end and
 * crossfaded, at equal power, into the start, so the last sample flows into
 * the first.
 */
function noiseBuffer(ctx: Ctx, seconds: number, colour: "white" | "pink" | "brown"): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const overlap = Math.min(Math.floor(length / 4), Math.floor(ctx.sampleRate * 0.5));
  const raw = new Float32Array(length + overlap);
  let b0 = 0;
  let b1 = 0;
  let b2 = 0;
  let last = 0;
  for (let i = 0; i < raw.length; i++) {
    const white = Math.random() * 2 - 1;
    if (colour === "white") raw[i] = white;
    else if (colour === "pink") {
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      raw[i] = (b0 + b1 + b2 + white * 0.1848) * 0.18;
    } else {
      last = (last + 0.02 * white) / 1.02;
      raw[i] = last * 3.2;
    }
  }
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  data.set(raw.subarray(0, length));
  // a single short sound (a knock) needs no loop: just don't let it click at the ends
  if (seconds < 1) {
    const edge = Math.min(length / 2, Math.floor(ctx.sampleRate * 0.004));
    for (let i = 0; i < edge; i++) {
      data[i] *= i / edge;
      data[length - 1 - i] *= i / edge;
    }
    return buffer;
  }
  for (let i = 0; i < overlap; i++) {
    const k = i / overlap;
    data[i] = raw[i] * Math.sin((k * Math.PI) / 2) + raw[length + i] * Math.cos((k * Math.PI) / 2);
  }
  return buffer;
}

/** What is playing: one of the focus sounds, or the rest. */
type Scape = Exclude<Ambient, "none"> | "rest";

interface Playing {
  out: GainNode;
  stop: () => void;
}

/** Rain on a window: a steady wash with a slow swell in it, and drops close to the glass. */
function rain(ctx: Ctx, out: AudioNode): Playing["stop"] {
  const wash = loop(ctx, noiseBuffer(ctx, 14, "pink"));
  const low = filter(ctx, "lowpass", 2600);
  const high = filter(ctx, "highpass", 380);
  const level = gain(ctx, 0.055);
  const swell = lfo(ctx, 0.07, 0.015, level.gain);
  wash.connect(low).connect(high).connect(level).connect(out);
  const drops = loop(ctx, dropsBuffer(ctx, 13));
  drops.connect(gain(ctx, 0.05)).connect(out);
  return starts([wash, swell, drops]);
}

/** Brown noise: a low, even hum that covers a room's chatter. */
function brown(ctx: Ctx, out: AudioNode): Playing["stop"] {
  const hum = loop(ctx, noiseBuffer(ctx, 14, "brown"));
  hum.connect(filter(ctx, "lowpass", 520)).connect(gain(ctx, 0.11)).connect(out);
  return starts([hum]);
}

/** A stream over stones: two bands of water whose pitch wanders, and small bubbles. `level` is how close it is. */
function stream(ctx: Ctx, out: AudioNode, level = 1): Playing["stop"] {
  const body = loop(ctx, noiseBuffer(ctx, 16, "pink"));
  const low = filter(ctx, "bandpass", 700, 0.7);
  const high = filter(ctx, "bandpass", 2200, 1.1);
  const lowLevel = gain(ctx, 0.07 * level);
  const highLevel = gain(ctx, 0.03 * level);
  body.connect(low).connect(lowLevel).connect(out);
  body.connect(high).connect(highLevel).connect(out);
  const wanderLow = lfo(ctx, 0.11, 260, low.frequency);
  const wanderHigh = lfo(ctx, 0.17, 700, high.frequency);
  const surge = lfo(ctx, 0.05, 0.02 * level, lowLevel.gain);
  const bubbles = loop(ctx, bubblesBuffer(ctx, 17));
  bubbles.connect(filter(ctx, "highpass", 300)).connect(gain(ctx, 0.05 * level)).connect(out);
  return starts([body, wanderLow, wanderHigh, surge, bubbles]);
}

/** Birds in no hurry: a short phrase every few seconds, somewhere to the left or right. */
function birds(ctx: Ctx, out: AudioNode): Playing["stop"] {
  let timer = 0;
  const phrase = () => {
    const t = ctx.currentTime + 0.05;
    const pan = typeof ctx.createStereoPanner === "function" ? ctx.createStereoPanner() : null;
    if (pan) pan.pan.value = Math.random() * 1.4 - 0.7;
    const bus = gain(ctx, 0.5 + Math.random() * 0.5);
    if (pan) bus.connect(pan).connect(out);
    else bus.connect(out);
    const base = 2400 + Math.random() * 2000;
    const notes = 2 + Math.floor(Math.random() * 5);
    const kind = Math.random();
    let at = t;
    for (let n = 0; n < notes; n++) {
      const dur = 0.05 + Math.random() * 0.07;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      const from = base * (0.9 + Math.random() * 0.2);
      osc.frequency.setValueAtTime(from, at);
      // some birds rise, some fall, some trill
      osc.frequency.exponentialRampToValueAtTime(kind < 0.4 ? from * 1.4 : kind < 0.75 ? from * 0.7 : from * 1.08, at + dur);
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(0.012 + Math.random() * 0.016, at + 0.01);
      env.gain.exponentialRampToValueAtTime(0.0001, at + dur);
      osc.connect(env).connect(bus);
      osc.start(at);
      osc.stop(at + dur + 0.02);
      at += dur + 0.03 + Math.random() * 0.09;
    }
    window.setTimeout(() => bus.disconnect(), (at - ctx.currentTime + 0.5) * 1000);
    timer = window.setTimeout(phrase, 1800 + Math.random() * 5200);
  };
  timer = window.setTimeout(phrase, 900);
  return () => window.clearTimeout(timer);
}

/** A rest: birdsong over the stream, further off. */
function rest(ctx: Ctx, out: AudioNode): Playing["stop"] {
  const water = stream(ctx, out, 0.45);
  const song = birds(ctx, out);
  return () => {
    water();
    song();
  };
}

/**
 * Music to work to, written by rules rather than recorded, so it never
 * loops and never repeats exactly. What it is follows what the studies say
 * background music should be while you think (see Science in View.tsx):
 * no words; slow and soft; no beat to tap along to; consonant (the melody
 * keeps to a pentatonic scale, so no two notes ever clash); harmony that
 * changes once every fourteen seconds or so, so nothing surprises; and,
 * in Eno's phrase for ambient music, as ignorable as it is interesting.
 *
 * Four chords drift over a low root (D major, mostly sevenths and ninths),
 * each fading in over seconds and out over more; now and then a single soft
 * bell-like note from the scale, walking a step or two from the last one,
 * with a long echo. A slow filter sweep keeps it breathing.
 */
const CHORDS = [
  { root: 38, tones: [62, 66, 69, 73, 76] }, // Dmaj9
  { root: 35, tones: [62, 66, 69, 71, 74] }, // Bm7
  { root: 31, tones: [59, 62, 66, 69, 71] }, // Gmaj9
  { root: 33, tones: [61, 64, 66, 69, 71] }, // A6/9
];
/** D major pentatonic, for the melody: D E F# A B, across two octaves. */
const SCALE = [74, 76, 78, 81, 83, 86, 88, 90, 93, 95];
const CHORD_SECONDS = 14;
const hz = (midi: number) => 440 * Math.pow(2, (midi - 69) / 12);

let hall: AudioBuffer | null = null;
/** A large, soft room: two channels of noise dying away over a few seconds. */
function room(ctx: Ctx): AudioBuffer {
  if (hall && hall.sampleRate === ctx.sampleRate) return hall;
  const seconds = 4.5;
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const data = buffer.getChannelData(c);
    for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / length, 3.2);
  }
  hall = buffer;
  return buffer;
}

function music(ctx: Ctx, out: AudioNode): Playing["stop"] {
  const sources = new Set<AudioScheduledSourceNode>();
  const track = (node: AudioScheduledSourceNode) => {
    sources.add(node);
    node.onended = () => sources.delete(node);
  };
  // everything through one room; the pads through a slowly sweeping filter first
  // as loud as the other sounds at the same volume setting
  const level = gain(ctx, 2.6);
  level.connect(out);
  const verb = ctx.createConvolver();
  verb.buffer = room(ctx);
  verb.connect(gain(ctx, 0.6)).connect(level);
  const dry = gain(ctx, 0.75);
  dry.connect(level);
  const padTone = filter(ctx, "lowpass", 1300, 0.4);
  padTone.connect(dry);
  padTone.connect(verb);
  const sweep = lfo(ctx, 1 / 47, 450, padTone.frequency);
  sweep.start();
  // the melody, with an echo that answers it a little quieter each time
  const bell = gain(ctx, 1);
  const echo = ctx.createDelay(2);
  echo.delayTime.value = 0.62;
  const feedback = gain(ctx, 0.38);
  bell.connect(dry);
  bell.connect(verb);
  bell.connect(echo);
  echo.connect(feedback).connect(echo);
  echo.connect(filter(ctx, "lowpass", 2400)).connect(verb);

  const chordAt = (chord: (typeof CHORDS)[number], t: number) => {
    const tone = (freq: number, level: number, type: OscillatorType, detune: number) => {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(level, t + 4.5);
      env.gain.setValueAtTime(level, t + CHORD_SECONDS);
      env.gain.setTargetAtTime(0, t + CHORD_SECONDS, 2.2);
      osc.connect(env).connect(padTone);
      osc.start(t);
      osc.stop(t + CHORD_SECONDS + 12);
      track(osc);
    };
    for (const m of chord.tones) {
      // two voices a few cents apart: the slow beating between them is what makes a pad feel alive
      tone(hz(m), 0.011, "sine", -4);
      tone(hz(m), 0.007, "triangle", 5);
    }
    tone(hz(chord.root + 12), 0.03, "sine", 0);
    tone(hz(chord.root), 0.018, "sine", 0);
  };

  let step = 2;
  const noteAt = (t: number) => {
    // a step or two from the last note, rarely a leap; kept inside the scale
    const move = Math.random() < 0.15 ? (Math.random() < 0.5 ? -3 : 3) : Math.random() < 0.5 ? -1 : 1;
    step = Math.max(0, Math.min(SCALE.length - 1, step + move));
    const f = hz(SCALE[step]);
    const level = 0.018 + Math.random() * 0.012;
    // a soft bell: the note, and two quiet overtones that die sooner
    [
      [1, 1, 3.2],
      [2, 0.22, 1.6],
      [3.01, 0.07, 0.9],
    ].forEach(([mult, amp, decay]) => {
      const osc = ctx.createOscillator();
      osc.frequency.value = f * mult;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(level * amp, t + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      osc.connect(env).connect(bell);
      osc.start(t);
      osc.stop(t + decay + 0.1);
      track(osc);
    });
  };

  // schedule a little ahead, on the audio clock, so nothing a busy page does can make it stumble
  let index = 0;
  let nextChord = ctx.currentTime + 0.1;
  let nextNote = ctx.currentTime + 5;
  const ahead = () => {
    const horizon = ctx.currentTime + 2;
    while (nextChord < horizon) {
      chordAt(CHORDS[index++ % CHORDS.length], nextChord);
      nextChord += CHORD_SECONDS;
    }
    while (nextNote < horizon) {
      noteAt(nextNote);
      // sparse: a few seconds between notes, sometimes a pair, sometimes a long silence
      nextNote += Math.random() < 0.2 ? 0.7 + Math.random() * 0.5 : 3.5 + Math.random() * 7;
    }
  };
  ahead();
  const timer = window.setInterval(ahead, 500);
  return () => {
    window.clearInterval(timer);
    sweep.stop();
    sources.forEach((source) => {
      try {
        source.stop();
      } catch {
        // already stopped
      }
    });
    sources.clear();
    echo.disconnect();
  };
}

const SCAPES: Record<Scape, (ctx: Ctx, out: AudioNode) => Playing["stop"]> = { music, rain, brown, stream, rest };

function loop(ctx: Ctx, buffer: AudioBuffer): AudioBufferSourceNode {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  return source;
}

function filter(ctx: Ctx, type: BiquadFilterType, frequency: number, q?: number): BiquadFilterNode {
  const node = ctx.createBiquadFilter();
  node.type = type;
  node.frequency.value = frequency;
  if (q !== undefined) node.Q.value = q;
  return node;
}

function gain(ctx: Ctx, value: number): GainNode {
  const node = ctx.createGain();
  node.gain.value = value;
  return node;
}

/** A slow oscillator moving `target` by `depth` either way. */
function lfo(ctx: Ctx, frequency: number, depth: number, target: AudioParam): OscillatorNode {
  const osc = ctx.createOscillator();
  osc.frequency.value = frequency;
  osc.connect(gain(ctx, depth)).connect(target);
  return osc;
}

function starts(sources: AudioScheduledSourceNode[]): Playing["stop"] {
  sources.forEach((source) => source.start());
  return () =>
    sources.forEach((source) => {
      try {
        source.stop();
      } catch {
        // already stopped
      }
    });
}

/**
 * The sound while a phase runs. It follows the timer (clock.ts calls
 * `follow` on every change): the chosen sound while focusing, the rest's
 * while resting, quiet while paused, gone when it stops. A change of phase
 * crossfades; a change of volume glides.
 */
class Atmosphere {
  private scape: Scape | null = null;
  private playing: Playing | null = null;
  private trial: Playing | null = null;
  private trialTimer = 0;
  private volume = 0.35;

  follow(running: boolean, phase: Phase | null, kind: Ambient, volume: number) {
    const want: Scape | null = running && phase && kind !== "none" ? (phase === "focus" ? kind : "rest") : null;
    if (volume !== this.volume) {
      this.volume = volume;
      if (this.playing && shared) glide(this.playing.out.gain, level(volume), 0.4);
    }
    if (want === this.scape) return;
    this.scape = want;
    if (this.playing) fade(this.playing, 2);
    this.playing = want ? this.start(want, 3) : null;
    if (this.playing) this.endTrial();
  }

  /** Wakes the audio inside a click, for a session that will begin a little later (after breathing). */
  prime() {
    audio();
  }

  /** A few seconds of a sound, when it's chosen while nothing runs: choosing is a click, so it may play. */
  preview(kind: Ambient | "rest", volume: number) {
    this.endTrial();
    if (kind === "none" || this.playing) return;
    this.volume = volume;
    this.trial = this.start(kind, 0.6);
    this.trialTimer = window.setTimeout(() => this.endTrial(), 4500);
  }

  private endTrial() {
    window.clearTimeout(this.trialTimer);
    if (this.trial) fade(this.trial, 1.2);
    this.trial = null;
  }

  private start(scape: Scape, fadeIn: number): Playing | null {
    const ctx = audio();
    if (!ctx) return null;
    try {
      const out = ctx.createGain();
      out.gain.setValueAtTime(0, ctx.currentTime);
      out.gain.linearRampToValueAtTime(level(this.volume), ctx.currentTime + fadeIn);
      out.connect(ctx.destination);
      const stop = SCAPES[scape](ctx, out);
      return { out, stop };
    } catch {
      return null;
    }
  }
}

/** The volume setting as a gain: loudness is roughly logarithmic, so the steps are squared. */
const level = (volume: number) => Math.min(1.6, volume * volume * 2.2);

function glide(param: AudioParam, to: number, seconds: number) {
  if (!shared) return;
  const now = shared.currentTime;
  param.cancelScheduledValues(now);
  param.setValueAtTime(param.value, now);
  param.linearRampToValueAtTime(to, now + seconds);
}

function fade(playing: Playing, seconds: number) {
  glide(playing.out.gain, 0, seconds);
  window.setTimeout(() => {
    playing.stop();
    playing.out.disconnect();
  }, seconds * 1000 + 200);
}

/** Bubbles in running water: tiny rising whistles at random places in a loop. */
function bubblesBuffer(ctx: Ctx, seconds: number): AudioBuffer {
  const length = Math.floor(ctx.sampleRate * seconds);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  const count = Math.floor(seconds * 7);
  for (let n = 0; n < count; n++) {
    const len = Math.floor(ctx.sampleRate * (0.015 + Math.random() * 0.03));
    const at = Math.floor(Math.random() * (length - len - 1));
    const from = 350 + Math.random() * 700;
    const to = from * (1.6 + Math.random() * 0.8);
    const amp = 0.1 + Math.random() * 0.35;
    let phase = 0;
    for (let i = 0; i < len; i++) {
      const k = i / len;
      phase += (2 * Math.PI * (from + (to - from) * k)) / ctx.sampleRate;
      data[at + i] += Math.sin(phase) * Math.sin(Math.PI * k) * amp;
    }
  }
  return buffer;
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

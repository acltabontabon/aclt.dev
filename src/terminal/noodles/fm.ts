/**
 * Noodle FM: the shop's sound, made in the browser with the Web Audio API.
 * No files to download or license. A handful of layers (rain, the simmer,
 * the city, wind, the kitchen, a few sleepy chords, a cat) mixed
 * differently per station, plus the small sounds of things being touched.
 *
 * It only ever starts from a click. By default it suspends while the tab
 * is hidden (unless the visitor asks it to keep playing), and stop() closes
 * everything.
 *
 * Every layer is made of noise and oscillators, with slow random drift on
 * top, so nothing comes round on an audible loop: the noise beds are long,
 * different per layer, and the drops, bubbles and clinks are scheduled at
 * random.
 */

export type Layer = "roof" | "window" | "simmer" | "city" | "kitchen" | "wind" | "keys" | "purr";

/** The layers, in the order the mixer shows them, with what to call them. */
export const LAYERS: readonly [Layer, string][] = [
  ["roof", "rain on the roof"],
  ["window", "rain on the window"],
  ["simmer", "the broth"],
  ["kitchen", "the kitchen"],
  ["city", "the city"],
  ["wind", "wind"],
  ["keys", "music"],
  ["purr", "the cat"],
];

export interface Station {
  id: string;
  name: string;
  mix: Record<Layer, number>;
}

/** A few balanced starting points. The mixer adjusts any of them. */
export const STATIONS: Station[] = [
  { id: "rainy", name: "Rainy Night at the Noodle Shop", mix: { roof: 1, window: 0.6, simmer: 0.6, city: 0.45, wind: 0.2, kitchen: 0.6, keys: 0, purr: 0 } },
  { id: "window", name: "By the Window", mix: { roof: 0.4, window: 1, simmer: 0.3, city: 0.25, wind: 0.3, kitchen: 0.2, keys: 0, purr: 0 } },
  { id: "broth", name: "Broth After Midnight", mix: { roof: 0.3, window: 0.2, simmer: 1, city: 0.2, wind: 0, kitchen: 1, keys: 0, purr: 0 } },
  { id: "meetings", name: "Zero Meetings per Hour", mix: { roof: 0.45, window: 0.35, simmer: 0.3, city: 0.2, wind: 0, kitchen: 0.2, keys: 1, purr: 0 } },
  { id: "backlog", name: "Somewhere Beyond the Backlog", mix: { roof: 0, window: 0.2, simmer: 0.2, city: 0.3, wind: 0.6, kitchen: 0, keys: 0.8, purr: 0 } },
  { id: "cat", name: "The Cat Is Still Asleep", mix: { roof: 0.4, window: 0.3, simmer: 0.25, city: 0.1, wind: 0, kitchen: 0, keys: 0, purr: 1 } },
  { id: "nothing", name: "Absolutely Nothing Happening", mix: { roof: 0, window: 0, simmer: 0, city: 0.6, wind: 0.8, kitchen: 0, keys: 0, purr: 0 } },
];

/** The visitor's own adjustments on top of a station: 0 silences a layer, 1 leaves it be, up to 1.6 brings it forward. */
export type Mix = Partial<Record<Layer, number>>;

export interface Radio {
  tune: (station: string) => void;
  /** 0 to 1. */
  volume: (level: number) => void;
  /** The visitor's own mix on top of the station. */
  blend: (mix: Mix) => void;
  /** Sitting inside at the counter: the window is nearer, the city further away. */
  inside: (on: boolean) => void;
  /** Keep playing while the tab is in the background. */
  background: (on: boolean) => void;
  /** How hard it is raining (0 dry, 1 steady, more for a storm), and whether the birds are up. */
  weather: (rain: number, dawn: boolean) => void;
  bell: () => void;
  /** Tea poured into a small ceramic cup: the note rises as it fills. */
  tea: () => void;
  /** Two wooden taps. */
  chopsticks: () => void;
  /** A spoon drawn slowly through broth. */
  stir: () => void;
  /** Paper and a wire, touched: the lantern. */
  rustle: () => void;
  clink: () => void;
  slurp: () => void;
  pour: () => void;
  purr: () => void;
  squeak: () => void;
  steps: () => void;
  stop: () => void;
}

function noise(ctx: AudioContext, seconds: number, kind: "brown" | "white"): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    if (kind === "white") {
      data[i] = white;
    } else {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    }
  }
  return buffer;
}

/** Fmaj7, Em7, Dm7, Cmaj7: four chords that have never hurried anyone. */
const CHORDS = [
  [174.61, 220, 261.63, 329.63],
  [164.81, 196, 246.94, 293.66],
  [146.83, 174.61, 220, 261.63],
  [130.81, 164.81, 196, 246.94],
];
const MELODY = [523.25, 587.33, 659.25, 783.99, 880];
const BAR = 3.7;

export function startRadio(station: string, level: number, rain: number, dawn: boolean, personal: Mix = {}, keepAwake = false): Radio | null {
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return null;
  const ctx = new Context();
  const out = ctx.createDynamicsCompressor();
  out.threshold.value = -18;
  out.ratio.value = 4;
  const master = ctx.createGain();
  master.gain.value = 0;
  out.connect(master).connect(ctx.destination);
  master.gain.linearRampToValueAtTime(level, ctx.currentTime + 2.5);

  const sources: (AudioBufferSourceNode | OscillatorNode)[] = [];
  const timers = new Set<number>();
  const later = (fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };
  const loop = (buffer: AudioBuffer, to: AudioNode) => {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(to);
    source.start();
    sources.push(source);
  };
  const lfo = (hz: number, depth: number, to: AudioParam) => {
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.frequency.value = hz;
    gain.gain.value = depth;
    osc.connect(gain).connect(to);
    osc.start();
    sources.push(osc);
  };
  const filter = (type: BiquadFilterType, hz: number, q = 0.7) => {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = q;
    return node;
  };

  // long, separate noise beds, so no two layers share a loop and none repeats audibly
  const brown = noise(ctx, 11, "brown");
  const brown2 = noise(ctx, 13, "brown");
  const white = noise(ctx, 9, "white");
  const white2 = noise(ctx, 12, "white");

  // one gain per layer; a station is just where these sit
  const layers = {} as Record<Layer, GainNode>;
  for (const [name] of LAYERS) {
    layers[name] = ctx.createGain();
    layers[name].gain.value = 0;
    layers[name].connect(out);
  }

  // rain on the roof: a low, full patter, swelling and easing on its own
  const roof = ctx.createGain();
  roof.gain.value = 0.06;
  const roofBand = filter("bandpass", 520, 0.5);
  roofBand.connect(filter("lowpass", 2400)).connect(roof).connect(layers.roof);
  loop(brown2, roofBand);
  lfo(0.043, 0.018, roof.gain);
  const roofHiss = ctx.createGain();
  roofHiss.gain.value = 0.02;
  const roofHigh = filter("bandpass", 1800, 0.4);
  roofHigh.connect(roofHiss).connect(layers.roof);
  loop(white2, roofHigh);
  lfo(0.061, 0.008, roofHiss.gain);

  // rain on the window: a soft, high wash, and single drops tapping the glass
  const glass = ctx.createGain();
  glass.gain.value = 0.04;
  const glassHigh = filter("highpass", 1700);
  glassHigh.connect(filter("lowpass", 7000)).connect(glass).connect(layers.window);
  loop(white, glassHigh);
  lfo(0.07, 0.012, glass.gain);
  const drop = () => {
    const at = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const base = 2600 + Math.random() * 2600;
    osc.frequency.setValueAtTime(base, at);
    osc.frequency.exponentialRampToValueAtTime(base * 0.62, at + 0.03);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(0.006 + Math.random() * 0.01, at + 0.002);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.04);
    osc.connect(env).connect(layers.window);
    osc.start(at);
    osc.stop(at + 0.05);
  };
  let wet = rain;
  const dripping = () => {
    if (wet > 0 && layers.window.gain.value > 0.01) drop();
    // heavier rain, more drops; a gap now and then
    later(dripping, (Math.random() < 0.1 ? 900 : 60 + Math.random() * 380) / Math.max(0.4, wet));
  };
  later(dripping, 1200);

  // the simmer: a low, slow rumble, with bubbles
  const simmer = ctx.createGain();
  simmer.gain.value = 0.24;
  const simmerLow = filter("lowpass", 420);
  simmerLow.connect(simmer).connect(layers.simmer);
  loop(brown, simmerLow);
  const pop = (to: AudioNode, loud = 1) => {
    const at = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const base = 260 + Math.random() * 420;
    osc.frequency.setValueAtTime(base, at);
    osc.frequency.exponentialRampToValueAtTime(base * 2.4, at + 0.07);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime((0.022 + Math.random() * 0.02) * loud, at + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
    osc.connect(env).connect(to);
    osc.start(at);
    osc.stop(at + 0.13);
  };
  const bubbling = () => {
    pop(layers.simmer);
    later(bubbling, 130 + Math.random() * (Math.random() < 0.2 ? 1500 : 560));
  };
  later(bubbling, 700);

  // the city: a hum, and now and then something driving through it
  const hum = ctx.createGain();
  hum.gain.value = 0.2;
  const humLow = filter("lowpass", 130);
  humLow.connect(hum).connect(layers.city);
  loop(brown, humLow);
  const passing = () => {
    const at = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = white;
    const band = filter("bandpass", 380, 0.8);
    const env = ctx.createGain();
    band.frequency.setValueAtTime(300, at);
    band.frequency.linearRampToValueAtTime(520, at + 3);
    band.frequency.linearRampToValueAtTime(260, at + 6.5);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(0.03, at + 3);
    env.gain.linearRampToValueAtTime(0, at + 6.5);
    source.connect(band).connect(env).connect(layers.city);
    source.start(at);
    source.stop(at + 6.6);
    later(passing, 26000 + Math.random() * 50000);
  };
  later(passing, 12000 + Math.random() * 20000);

  // wind: a breath that comes and goes
  const wind = ctx.createGain();
  wind.gain.value = 0.07;
  const windBand = filter("bandpass", 430, 0.6);
  windBand.connect(wind).connect(layers.wind);
  loop(white, windBand);
  lfo(0.05, 0.045, wind.gain);
  lfo(0.031, 110, windBand.frequency);

  // the kitchen: ceramic, now and then
  const clinkAt = (to: AudioNode, loud = 1, pitch = 1) => {
    const at = ctx.currentTime;
    for (const [freq, gain, decay] of [
      [2350, 0.045, 0.5],
      [3870, 0.022, 0.32],
      [5600, 0.01, 0.18],
    ]) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.frequency.value = freq * pitch;
      env.gain.setValueAtTime(gain * loud, at);
      env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
      osc.connect(env).connect(to);
      osc.start(at);
      osc.stop(at + decay + 0.02);
    }
  };
  const pottering = () => {
    clinkAt(layers.kitchen, 0.35, 0.8 + Math.random() * 0.5);
    if (Math.random() < 0.4) later(() => clinkAt(layers.kitchen, 0.25, 0.9 + Math.random() * 0.4), 180 + Math.random() * 200);
    later(pottering, 9000 + Math.random() * 22000);
  };
  later(pottering, 6000);

  // the keys: four chords, slowly, through a blanket
  const blanket = filter("lowpass", 1250);
  const keys = ctx.createGain();
  keys.gain.value = 0.5;
  blanket.connect(keys).connect(layers.keys);
  const note = (freq: number, at: number, loud: number, long: number) => {
    const env = ctx.createGain();
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(loud, at + 0.05);
    env.gain.exponentialRampToValueAtTime(0.0001, at + long);
    env.connect(blanket);
    for (const [type, detune, gain] of [
      ["sine", 0, 1],
      ["triangle", 5, 0.35],
    ] as const) {
      const osc = ctx.createOscillator();
      const part = ctx.createGain();
      osc.type = type;
      osc.frequency.value = freq;
      osc.detune.value = detune + (Math.random() - 0.5) * 9;
      part.gain.value = gain;
      osc.connect(part).connect(env);
      osc.start(at);
      osc.stop(at + long + 0.05);
    }
  };
  let bar = 0;
  let nextBar = ctx.currentTime + 1.5;
  const conductor = window.setInterval(() => {
    // only write the music while somebody is tuned to it
    if (layers.keys.gain.value < 0.01) {
      nextBar = Math.max(nextBar, ctx.currentTime + 0.4);
      return;
    }
    while (nextBar < ctx.currentTime + 1) {
      const chord = CHORDS[bar % CHORDS.length];
      chord.forEach((freq, i) => note(freq, nextBar + i * 0.045 + Math.random() * 0.02, 0.05 + Math.random() * 0.015, BAR * 0.95));
      if (bar % 2 === 1 || Math.random() < 0.3) {
        const beat = nextBar + BAR * (0.5 + 0.25 * Math.floor(Math.random() * 2));
        note(MELODY[Math.floor(Math.random() * MELODY.length)], beat, 0.03, 1.6);
        if (Math.random() < 0.4) note(MELODY[Math.floor(Math.random() * MELODY.length)], beat + BAR * 0.125, 0.022, 1.3);
      }
      bar += 1;
      nextBar += BAR;
    }
  }, 300);

  // the cat: low, steady, pleased with itself
  const purrBed = ctx.createGain();
  purrBed.gain.value = 0;
  const purrLow = filter("lowpass", 170);
  purrLow.connect(purrBed).connect(out);
  loop(brown, purrLow);
  const purrLayer = ctx.createGain();
  purrLayer.gain.value = 0.5;
  const purrLow2 = filter("lowpass", 170);
  purrLow2.connect(purrLayer).connect(layers.purr);
  loop(brown, purrLow2);
  lfo(23, 0.35, purrLayer.gain);
  const purrDepth = ctx.createGain();
  purrDepth.gain.value = 0;
  const purrOsc = ctx.createOscillator();
  purrOsc.frequency.value = 24;
  purrOsc.connect(purrDepth).connect(purrBed.gain);
  purrOsc.start();
  sources.push(purrOsc);

  // birds, if it is that time
  let birds = dawn;
  const chirp = () => {
    if (birds) {
      const count = 2 + Math.floor(Math.random() * 3);
      for (let i = 0; i < count; i++) {
        const at = ctx.currentTime + i * 0.14;
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        const base = 2300 + Math.random() * 900;
        osc.frequency.setValueAtTime(base, at);
        osc.frequency.exponentialRampToValueAtTime(base * 1.3, at + 0.07);
        env.gain.setValueAtTime(0, at);
        env.gain.linearRampToValueAtTime(0.012, at + 0.015);
        env.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
        osc.connect(env).connect(out);
        osc.start(at);
        osc.stop(at + 0.1);
      }
    }
    later(chirp, 3500 + Math.random() * 8000);
  };
  later(chirp, 4000);

  let current = STATIONS.find((s) => s.id === station) ?? STATIONS[0];
  let own = personal;
  let indoors = false;
  const mix = (seconds: number) => {
    const at = ctx.currentTime;
    for (const name of Object.keys(layers) as Layer[]) {
      let to = current.mix[name];
      if (name === "roof" || name === "window") to *= wet;
      // a dry night gives the wind a little more room
      if (name === "wind" && wet === 0) to = Math.max(to, 0.3);
      // inside, the glass is right there and the street is further away
      if (indoors) to *= name === "window" ? 1.45 : name === "city" || name === "wind" ? 0.55 : name === "roof" ? 0.8 : 1;
      to *= own[name] ?? 1;
      const param = layers[name].gain;
      param.cancelScheduledValues(at);
      param.setValueAtTime(param.value, at);
      param.linearRampToValueAtTime(to, at + seconds);
    }
  };
  mix(2.5);

  let awake = keepAwake;
  const onVisibility = () => void (document.visibilityState === "hidden" && !awake ? ctx.suspend() : ctx.resume());
  document.addEventListener("visibilitychange", onVisibility);

  /** A short burst of shaped noise: the raw material of slurps, pours and footsteps. */
  const burst = (shape: (band: BiquadFilterNode, env: GainNode, at: number) => number, type: BiquadFilterType = "bandpass", q = 1.2) => {
    const at = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = white;
    const band = filter(type, 800, q);
    const env = ctx.createGain();
    env.gain.value = 0;
    const length = shape(band, env, at);
    source.connect(band).connect(env).connect(out);
    source.start(at, Math.random() * 2);
    source.stop(at + length + 0.05);
  };

  return {
    tune(id) {
      current = STATIONS.find((s) => s.id === id) ?? current;
      mix(2);
    },
    blend(next) {
      own = next;
      mix(0.6);
    },
    inside(on) {
      indoors = on;
      mix(2.2);
    },
    background(on) {
      awake = on;
      onVisibility();
    },
    tea() {
      // the pour itself, then the cup answering higher as it fills
      burst((band, env, at) => {
        band.frequency.setValueAtTime(1900, at);
        band.frequency.exponentialRampToValueAtTime(3300, at + 1.5);
        env.gain.linearRampToValueAtTime(0.028, at + 0.12);
        env.gain.linearRampToValueAtTime(0.022, at + 1.3);
        env.gain.linearRampToValueAtTime(0, at + 1.6);
        return 1.6;
      }, "bandpass", 3);
      later(() => clinkAt(out, 0.4, 1.35), 1700);
    },
    chopsticks() {
      for (const [delay, pitch] of [
        [0, 1],
        [70, 1.12],
      ]) {
        later(() => {
          const at = ctx.currentTime;
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.value = 1450 * pitch;
          env.gain.setValueAtTime(0.03, at);
          env.gain.exponentialRampToValueAtTime(0.0001, at + 0.05);
          osc.connect(env).connect(out);
          osc.start(at);
          osc.stop(at + 0.06);
        }, delay);
      }
    },
    stir() {
      burst((band, env, at) => {
        band.frequency.setValueAtTime(320, at);
        band.frequency.linearRampToValueAtTime(560, at + 0.5);
        band.frequency.linearRampToValueAtTime(300, at + 1);
        env.gain.linearRampToValueAtTime(0.03, at + 0.25);
        env.gain.linearRampToValueAtTime(0, at + 1.05);
        return 1.05;
      }, "bandpass", 0.9);
      later(() => pop(out, 0.8), 500);
    },
    rustle() {
      burst((band, env, at) => {
        band.frequency.value = 3200;
        env.gain.linearRampToValueAtTime(0.012, at + 0.03);
        env.gain.linearRampToValueAtTime(0, at + 0.22);
        return 0.22;
      }, "highpass", 0.5);
    },
    volume(next) {
      const at = ctx.currentTime;
      master.gain.cancelScheduledValues(at);
      master.gain.setValueAtTime(master.gain.value, at);
      master.gain.linearRampToValueAtTime(next, at + 0.15);
    },
    weather(nextRain, nextDawn) {
      // rain stopping takes a while; starting, a little less
      const easing = nextRain < wet ? 9 : 5;
      wet = nextRain;
      birds = nextDawn;
      mix(easing);
    },
    bell() {
      const at = ctx.currentTime;
      for (const [freq, gain, decay] of [
        [1318.5, 0.07, 1.8],
        [2637, 0.03, 1.1],
        [3955, 0.012, 0.6],
      ]) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.frequency.value = freq;
        env.gain.setValueAtTime(0, at);
        env.gain.linearRampToValueAtTime(gain, at + 0.004);
        env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
        osc.connect(env).connect(out);
        osc.start(at);
        osc.stop(at + decay + 0.05);
      }
    },
    clink: () => clinkAt(out),
    slurp() {
      burst((band, env, at) => {
        band.frequency.setValueAtTime(500, at);
        band.frequency.exponentialRampToValueAtTime(2600, at + 0.42);
        env.gain.linearRampToValueAtTime(0.045, at + 0.08);
        env.gain.linearRampToValueAtTime(0.03, at + 0.3);
        env.gain.linearRampToValueAtTime(0, at + 0.46);
        return 0.46;
      });
    },
    pour() {
      burst((band, env, at) => {
        band.frequency.setValueAtTime(1100, at);
        band.frequency.exponentialRampToValueAtTime(480, at + 1.2);
        env.gain.linearRampToValueAtTime(0.04, at + 0.15);
        env.gain.linearRampToValueAtTime(0.03, at + 0.9);
        env.gain.linearRampToValueAtTime(0, at + 1.3);
        return 1.3;
      });
      later(() => pop(out, 1.4), 400);
      later(() => pop(out, 1.2), 760);
    },
    purr() {
      const at = ctx.currentTime;
      for (const param of [purrBed.gain, purrDepth.gain]) {
        param.cancelScheduledValues(at);
        param.setValueAtTime(param.value, at);
        param.linearRampToValueAtTime(0.2, at + 0.5);
        param.linearRampToValueAtTime(0.2, at + 2.8);
        param.linearRampToValueAtTime(0, at + 4);
      }
    },
    squeak() {
      const at = ctx.currentTime;
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(820, at);
      osc.frequency.exponentialRampToValueAtTime(1500, at + 0.07);
      osc.frequency.exponentialRampToValueAtTime(1050, at + 0.17);
      env.gain.setValueAtTime(0, at);
      env.gain.linearRampToValueAtTime(0.04, at + 0.02);
      env.gain.exponentialRampToValueAtTime(0.0001, at + 0.2);
      osc.connect(env).connect(out);
      osc.start(at);
      osc.stop(at + 0.22);
    },
    steps() {
      for (let i = 0; i < 4; i++) {
        later(
          () =>
            burst(
              (band, env, at) => {
                band.frequency.value = 240;
                env.gain.linearRampToValueAtTime(0.035, at + 0.008);
                env.gain.exponentialRampToValueAtTime(0.0001, at + 0.09);
                return 0.1;
              },
              "lowpass",
              0.7,
            ),
          i * 520,
        );
      }
    },
    stop() {
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      window.clearInterval(conductor);
      document.removeEventListener("visibilitychange", onVisibility);
      const at = ctx.currentTime;
      master.gain.cancelScheduledValues(at);
      master.gain.setValueAtTime(master.gain.value, at);
      master.gain.linearRampToValueAtTime(0, at + 0.5);
      window.setTimeout(() => {
        sources.forEach((source) => {
          try {
            source.stop();
          } catch {
            // already stopped
          }
        });
        void ctx.close();
      }, 600);
    },
  };
}

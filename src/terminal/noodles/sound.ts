import type { Primed } from "./unlock";

/**
 * The bowl's sound: a few quiet instrumental pieces (public/audio/noodles,
 * provenance in its README), streamed one at a time with long stretches of
 * plain ambience between them; under them, distant rain and the broth
 * simmering, made in the browser with the Web Audio API; and the small
 * sounds of things being touched. One volume, one switch.
 */

const TRACKS = ["somewhere-outside-production", "the-last-train-home", "another-bowl-please", "one-more-cup-of-tea", "everyone-has-gone-home", "midnight-without-an-agenda"];

export interface Sound {
  volume: (level: number) => void;
  tap: () => void;
  slurp: () => void;
  plop: () => void;
  splash: (strength: number) => void;
  clink: () => void;
  pour: () => void;
  /** Broth moved by chopsticks, 0 (still) to 1 (briskly). */
  swish: (speed: number) => void;
  stop: () => void;
}

function noise(ctx: AudioContext, seconds: number, brown: boolean): AudioBuffer {
  const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
  const data = buffer.getChannelData(0);
  let last = 0;
  for (let i = 0; i < data.length; i++) {
    const white = Math.random() * 2 - 1;
    if (brown) {
      last = (last + 0.02 * white) / 1.02;
      data[i] = last * 3.5;
    } else data[i] = white;
  }
  return buffer;
}

export function startSound(level: number, primed: Primed | null, onBlocked: () => void): Sound | null {
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return null;
  const ctx = primed?.ctx ?? new Context();
  void ctx.resume();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  // never sudden: everything comes up slowly from nothing
  const risen = ctx.currentTime + 5;
  let target = level;
  master.gain.linearRampToValueAtTime(level, risen);
  const fx = ctx.createDynamicsCompressor();
  fx.threshold.value = -20;
  fx.connect(master);

  const sources: AudioScheduledSourceNode[] = [];
  const timers = new Set<number>();
  // set by stop(), which may be called more than once (switching off, then the bowl going away)
  let stopped = false;
  const later = (fn: () => void, ms: number) => {
    if (stopped) return;
    const id = window.setTimeout(() => {
      timers.delete(id);
      fn();
    }, ms);
    timers.add(id);
  };
  const filter = (type: BiquadFilterType, hz: number, q = 0.7) => {
    const node = ctx.createBiquadFilter();
    node.type = type;
    node.frequency.value = hz;
    node.Q.value = q;
    return node;
  };
  const loop = (buffer: AudioBuffer, to: AudioNode) => {
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    source.connect(to);
    source.start();
    sources.push(source);
  };
  const brown = noise(ctx, 11, true);
  const white = noise(ctx, 9, false);

  // distant rain: a low patter and a soft high wash, far off
  const rain = ctx.createGain();
  rain.gain.value = 0.05;
  const rainBand = filter("bandpass", 600, 0.5);
  rainBand.connect(filter("lowpass", 2200)).connect(rain).connect(fx);
  loop(brown, rainBand);
  const wash = ctx.createGain();
  wash.gain.value = 0.012;
  const washBand = filter("highpass", 1800);
  washBand.connect(filter("lowpass", 6000)).connect(wash).connect(fx);
  loop(white, washBand);

  // the broth: a low simmer, and small bubbles
  const simmer = ctx.createGain();
  simmer.gain.value = 0.11;
  const simmerLow = filter("lowpass", 380);
  simmerLow.connect(simmer).connect(fx);
  loop(brown, simmerLow);
  const pop = (loud = 1, pitch = 1) => {
    const at = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const base = (260 + Math.random() * 380) * pitch;
    osc.frequency.setValueAtTime(base, at);
    osc.frequency.exponentialRampToValueAtTime(base * 2.3, at + 0.07);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime((0.016 + Math.random() * 0.014) * loud, at + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
    osc.connect(env).connect(fx);
    osc.start(at);
    osc.stop(at + 0.13);
  };
  const bubbling = () => {
    pop(0.7);
    later(bubbling, 300 + Math.random() * (Math.random() < 0.2 ? 2400 : 900));
  };
  later(bubbling, 900);

  /** A short burst of shaped noise: slurps, pours, splashes, swishes. */
  const burst = (shape: (band: BiquadFilterNode, env: GainNode, at: number) => number, type: BiquadFilterType = "bandpass", q = 1.2) => {
    const at = ctx.currentTime;
    const source = ctx.createBufferSource();
    source.buffer = white;
    const band = filter(type, 800, q);
    const env = ctx.createGain();
    env.gain.value = 0;
    const length = shape(band, env, at);
    source.connect(band).connect(env).connect(fx);
    source.start(at, Math.random() * 2);
    source.stop(at + length + 0.05);
  };
  const clink = (loud = 1, pitch = 1) => {
    const at = ctx.currentTime;
    for (const [freq, gain, decay] of [
      [2350, 0.04, 0.5],
      [3870, 0.02, 0.32],
      [5600, 0.009, 0.18],
    ]) {
      const osc = ctx.createOscillator();
      const env = ctx.createGain();
      osc.frequency.value = freq * pitch;
      env.gain.setValueAtTime(gain * loud, at);
      env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
      osc.connect(env).connect(fx);
      osc.start(at);
      osc.stop(at + decay + 0.02);
    }
  };

  // the music: one piece, then the rain and the broth for a while, then another
  const element = primed?.music ?? new Audio();
  element.preload = "auto";
  const musicGain = ctx.createGain();
  musicGain.gain.value = 0;
  ctx.createMediaElementSource(element).connect(musicGain).connect(master);
  const order = [TRACKS[0], ...TRACKS.slice(1).sort(() => Math.random() - 0.5)];
  let next = 0;
  const play = () => {
    element.src = `/audio/noodles/${order[next % order.length]}.m4a`;
    next++;
    element.currentTime = 0;
    element.play().then(
      () => {
        musicGain.gain.cancelScheduledValues(ctx.currentTime);
        musicGain.gain.setValueAtTime(0, ctx.currentTime);
        musicGain.gain.linearRampToValueAtTime(0.85, ctx.currentTime + 4);
      },
      (error: unknown) => {
        // stop() pausing a track that was still loading rejects it: that is not a reason to play another
        if (stopped) return;
        if (error instanceof DOMException && error.name === "NotAllowedError") onBlocked();
        else later(play, 30000);
      },
    );
  };
  const ended = () => later(play, 20000 + Math.random() * 45000);
  element.addEventListener("ended", ended);
  later(play, 1500);

  let swishing = 0;
  return {
    volume(next) {
      // the bowl sets the level it started with as soon as it has a sound: that must not cut the fade-in short
      if (stopped || next === target) return;
      target = next;
      const at = ctx.currentTime;
      master.gain.cancelScheduledValues(at);
      master.gain.setValueAtTime(master.gain.value, at);
      master.gain.linearRampToValueAtTime(next, Math.max(at + 0.2, risen));
    },
    tap() {
      // two wooden taps, chopsticks finding each other
      for (const [delay, pitch] of [
        [0, 1],
        [55, 1.1],
      ]) {
        later(() => {
          const at = ctx.currentTime;
          const osc = ctx.createOscillator();
          const env = ctx.createGain();
          osc.type = "triangle";
          osc.frequency.value = 1500 * pitch;
          env.gain.setValueAtTime(0.025, at);
          env.gain.exponentialRampToValueAtTime(0.0001, at + 0.045);
          osc.connect(env).connect(fx);
          osc.start(at);
          osc.stop(at + 0.06);
        }, delay);
      }
    },
    slurp() {
      burst((band, env, at) => {
        band.frequency.setValueAtTime(420, at);
        band.frequency.exponentialRampToValueAtTime(2400, at + 0.5);
        env.gain.linearRampToValueAtTime(0.05, at + 0.08);
        env.gain.linearRampToValueAtTime(0.03, at + 0.35);
        env.gain.linearRampToValueAtTime(0, at + 0.55);
        return 0.55;
      });
    },
    plop() {
      pop(1.6, 0.7);
      later(() => pop(0.8, 1.2), 90);
    },
    splash(strength) {
      if (Date.now() - swishing < 120) return;
      swishing = Date.now();
      burst((band, env, at) => {
        band.frequency.setValueAtTime(900, at);
        band.frequency.exponentialRampToValueAtTime(500, at + 0.2);
        env.gain.linearRampToValueAtTime(Math.min(0.03, 0.01 + strength * 0.2), at + 0.01);
        env.gain.exponentialRampToValueAtTime(0.0001, at + 0.22);
        return 0.22;
      });
    },
    clink: () => clink(1, 0.95 + Math.random() * 0.1),
    pour() {
      burst((band, env, at) => {
        band.frequency.setValueAtTime(1100, at);
        band.frequency.exponentialRampToValueAtTime(480, at + 1.4);
        env.gain.linearRampToValueAtTime(0.035, at + 0.2);
        env.gain.linearRampToValueAtTime(0.025, at + 1.1);
        env.gain.linearRampToValueAtTime(0, at + 1.5);
        return 1.5;
      });
      later(() => clink(0.6, 0.8), 1500);
    },
    swish(speed) {
      if (speed < 0.15 || Math.random() > 0.08) return;
      burst((band, env, at) => {
        band.frequency.setValueAtTime(300, at);
        band.frequency.linearRampToValueAtTime(560, at + 0.4);
        env.gain.linearRampToValueAtTime(0.018 * Math.min(1, speed), at + 0.15);
        env.gain.linearRampToValueAtTime(0, at + 0.6);
        return 0.6;
      }, "bandpass", 0.9);
    },
    stop() {
      if (stopped) return;
      stopped = true;
      timers.forEach((id) => window.clearTimeout(id));
      timers.clear();
      element.removeEventListener("ended", ended);
      const at = ctx.currentTime;
      master.gain.cancelScheduledValues(at);
      master.gain.setValueAtTime(master.gain.value, at);
      master.gain.linearRampToValueAtTime(0, at + 0.5);
      window.setTimeout(() => {
        element.pause();
        element.removeAttribute("src");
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

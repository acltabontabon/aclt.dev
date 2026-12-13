/**
 * The noodle shop's sound, made in the browser with the Web Audio API: no
 * files to download or license. A low simmer with bubbles, rain on a window,
 * and a ceramic clink when the chopsticks touch the bowl.
 *
 * Only ever started by a click (browsers require it, and so do we). It
 * suspends while the tab is hidden and closes completely on stop().
 */

export interface Ambience {
  clink: () => void;
  /** One bubble, now: the bowl was touched. */
  bubble: () => void;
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

function loop(ctx: AudioContext, buffer: AudioBuffer, to: AudioNode): AudioBufferSourceNode {
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  source.connect(to);
  source.start();
  return source;
}

export function startAmbience(): Ambience | null {
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return null;
  const ctx = new Context();
  const master = ctx.createGain();
  master.gain.value = 0;
  master.connect(ctx.destination);
  master.gain.linearRampToValueAtTime(0.85, ctx.currentTime + 2.5);

  // the simmer: a low, slow rumble
  const simmer = ctx.createBiquadFilter();
  simmer.type = "lowpass";
  simmer.frequency.value = 420;
  const simmerGain = ctx.createGain();
  simmerGain.gain.value = 0.22;
  simmer.connect(simmerGain).connect(master);
  const sources = [loop(ctx, noise(ctx, 4, "brown"), simmer)];

  // rain: soft, high, never quite still
  const rainHigh = ctx.createBiquadFilter();
  rainHigh.type = "highpass";
  rainHigh.frequency.value = 1400;
  const rainLow = ctx.createBiquadFilter();
  rainLow.type = "lowpass";
  rainLow.frequency.value = 7000;
  const rainGain = ctx.createGain();
  rainGain.gain.value = 0.035;
  rainHigh.connect(rainLow).connect(rainGain).connect(master);
  sources.push(loop(ctx, noise(ctx, 3, "white"), rainHigh));
  const sway = ctx.createOscillator();
  const swayDepth = ctx.createGain();
  sway.frequency.value = 0.07;
  swayDepth.gain.value = 0.012;
  sway.connect(swayDepth).connect(rainGain.gain);
  sway.start();

  // bubbles: a small rising pop now and then
  let timer = 0;
  const pop = () => {
    const at = ctx.currentTime;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    const base = 260 + Math.random() * 420;
    osc.type = "sine";
    osc.frequency.setValueAtTime(base, at);
    osc.frequency.exponentialRampToValueAtTime(base * 2.4, at + 0.07);
    env.gain.setValueAtTime(0, at);
    env.gain.linearRampToValueAtTime(0.025 + Math.random() * 0.02, at + 0.01);
    env.gain.exponentialRampToValueAtTime(0.0001, at + 0.11);
    osc.connect(env).connect(master);
    osc.start(at);
    osc.stop(at + 0.13);
  };
  const bubble = () => {
    pop();
    timer = window.setTimeout(bubble, 120 + Math.random() * (Math.random() < 0.2 ? 1400 : 520));
  };
  timer = window.setTimeout(bubble, 600);

  const onVisibility = () => void (document.visibilityState === "hidden" ? ctx.suspend() : ctx.resume());
  document.addEventListener("visibilitychange", onVisibility);

  return {
    bubble() {
      pop();
      window.setTimeout(pop, 90);
    },
    clink() {
      const at = ctx.currentTime;
      for (const [freq, gain, decay] of [
        [2350, 0.05, 0.5],
        [3870, 0.025, 0.32],
        [5600, 0.012, 0.18],
      ]) {
        const osc = ctx.createOscillator();
        const env = ctx.createGain();
        osc.frequency.value = freq;
        env.gain.setValueAtTime(gain, at);
        env.gain.exponentialRampToValueAtTime(0.0001, at + decay);
        osc.connect(env).connect(master);
        osc.start(at);
        osc.stop(at + decay + 0.02);
      }
    },
    stop() {
      window.clearTimeout(timer);
      document.removeEventListener("visibilitychange", onVisibility);
      const at = ctx.currentTime;
      master.gain.cancelScheduledValues(at);
      master.gain.setValueAtTime(master.gain.value, at);
      master.gain.linearRampToValueAtTime(0, at + 0.5);
      window.setTimeout(() => {
        sources.forEach((source) => source.stop());
        sway.stop();
        void ctx.close();
      }, 600);
    },
  };
}

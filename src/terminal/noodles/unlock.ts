/**
 * Sound may only start from something the visitor did. When they type
 * /noodles (or press "another bowl"), this runs inside that keypress or
 * click, before the bowl has even loaded: it wakes an audio context and an
 * audio element with a moment of silence, and keeps them for the bowl to
 * take. Opened from a link nobody clicked, there is nothing here, and the
 * bowl waits to be asked.
 *
 * Kept tiny and free of imports: it is part of the terminal's main bundle.
 */

export interface Primed {
  ctx: AudioContext;
  music: HTMLAudioElement;
  at: number;
}

let primed: Primed | null = null;

// a few milliseconds of silence, to play inside the gesture
const SILENCE = "data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=";

export function unlockSound() {
  try {
    const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return;
    primed?.ctx.close().catch(() => undefined);
    const ctx = new Context();
    void ctx.resume();
    const blank = ctx.createBufferSource();
    blank.buffer = ctx.createBuffer(1, 1, ctx.sampleRate);
    blank.connect(ctx.destination);
    blank.start(0);
    const music = new Audio();
    music.preload = "none";
    music.src = SILENCE;
    void music.play().catch(() => undefined);
    primed = { ctx, music, at: Date.now() };
  } catch {
    primed = null;
  }
}

/** What the last gesture woke, if it was recent enough to be the one that opened the bowl. */
export function takeSound(): Primed | null {
  const taken = primed;
  primed = null;
  if (taken && Date.now() - taken.at < 30000) return taken;
  taken?.ctx.close().catch(() => undefined);
  return null;
}

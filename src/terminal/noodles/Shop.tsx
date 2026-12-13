import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { isRecord, read, write } from "../../skills/lib/storage";
import { prefersReducedMotion } from "../art/motion";
import { useTerminal } from "../context";
import { P } from "../present";
import type { CatMood, ChefAct, Walker, WalkerKind } from "./Cast";
import Counter from "./Counter";
import { LAYERS, startRadio, STATIONS, type Layer, type Mix, type Radio } from "./fm";
import { LINES } from "./lines";
import { BITES, dish as dishOf, MENU } from "./menu";
import Rain from "./Rain";
import { REGULARS, speaker } from "./regulars";
import Scene, { FRAME } from "./Scene";
import { POOLS } from "./stories/pools";
import { createBook, lines, wording, type Book } from "./talk";
import type { Choice, DishId, Effect, EventId, Face, Line, RegularId, Scenario, Sky, Who } from "./types";
import { beats, createVoice } from "./voice";
import n from "./noodles.module.css";
import s from "../terminal.module.css";

/**
 * /noodles: the Midnight Noodle Shop. A small place that goes on living
 * whether or not anyone does anything: the chef works, people walk past,
 * regulars drop in, the weather changes its mind. Nothing here is a task.
 *
 * This file is the shop's clockwork: who does what, when, and what gets
 * said about it, including the conversations (the stories are data in
 * stories/, the rules for picking them in talk.ts). The drawing is
 * Scene.tsx, the one-liners lines.ts, the sound fm.ts.
 *
 * A conversation never waits on the visitor. Unanswered, it fades, then
 * rests on the counter (three dots by the chef) until the visitor picks it
 * up again or lets it go. Silence is never read as anything.
 */

const KEY = "act.noodles";

interface Kept {
  visits: number;
  heard: string[];
  volume: number;
  station: string;
  /** Ids of conversations already had, so new ones come first. */
  stories: string[];
  /** How far along each regular's small story is. */
  met: Partial<Record<RegularId, number>>;
  /** The visitor's own sound mix on top of the station. */
  mix: Mix;
  /** Keep Noodle FM playing in a background tab. */
  awake: boolean;
}

const FRESH: Kept = { visits: 0, heard: [], volume: 0.7, station: STATIONS[0].id, stories: [], met: {}, mix: {}, awake: false };

const strings = (raw: unknown, keep: number) => (Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string").slice(-keep) : []);

function clean(raw: unknown): Kept | undefined {
  if (!isRecord(raw)) return undefined;
  const met: Kept["met"] = {};
  if (isRecord(raw.met)) {
    for (const id of Object.keys(REGULARS) as RegularId[]) {
      const at = raw.met[id];
      if (typeof at === "number" && at >= 0 && at < 20) met[id] = Math.floor(at);
    }
  }
  return {
    visits: typeof raw.visits === "number" && raw.visits >= 0 ? Math.floor(raw.visits) : 0,
    heard: strings(raw.heard, 300),
    volume: typeof raw.volume === "number" && raw.volume >= 0 && raw.volume <= 1 ? raw.volume : FRESH.volume,
    station: STATIONS.some((st) => st.id === raw.station) ? (raw.station as string) : FRESH.station,
    stories: strings(raw.stories, 200),
    met,
    mix: Object.fromEntries(
      LAYERS.flatMap(([layer]) => {
        const level = isRecord(raw.mix) ? raw.mix[layer] : undefined;
        return typeof level === "number" && level >= 0 && level <= 1.6 ? [[layer, level]] : [];
      }),
    ),
    awake: raw.awake === true,
  };
}

const SKIES: Sky[] = ["rain", "clear", "storm", "dawn"];
/** How much rain each sky drops on the canvas, and into the radio. */
const WET: Record<Sky, number> = { rain: 0.85, clear: 0, storm: 2, dawn: 0 };

function firstSky(): Sky {
  const hour = new Date().getHours();
  const roll = Math.random();
  if (hour >= 5 && hour < 8 && roll < 0.6) return "dawn";
  if (roll < 0.74) return "rain";
  if (roll < 0.88) return "clear";
  return "storm";
}

interface Order {
  dish: DishId;
  left: number;
  bite: number;
  served: number;
  big: boolean;
}

/** One line on the screen. */
interface Caption {
  id: number;
  who: Who | "passer" | "note";
  words: string;
}

/** A beat about to be shown. */
interface Shown {
  who: Caption["who"];
  words: string;
  face?: Face;
}

/** A conversation in progress: the chef (or a regular) is talking, or waiting for an answer. */
interface Chat {
  story: Scenario;
  node: string;
  phase: "speaking" | "asking";
  /** The answers have sat there a while and stepped back. */
  faded: boolean;
  /** The chef started it (declining it counts towards asking less often). */
  invited: boolean;
  /** The last thing said, to say again when it's picked back up. */
  question?: Shown;
}

/** How long a conjured prop stays before it's quietly put away. */
const PROP_MS: Partial<Record<Effect, number>> = {
  rack: 120000,
  cloud: 9000,
  outage: 45000,
  robot: 90000,
  diagram: 45000,
  sign: 180000,
  dashboard: 90000,
  rival: 150000,
  eggMoon: 60000,
  glow: 45000,
  chefBowl: 40000,
  catHat: 70000,
};

// pools drawn from two places are one bag each
const CAT_LINES: Line[] = [...LINES.cat, ...POOLS.cat];
const DUCK_LINES: Line[] = [...LINES.events.duck, ...POOLS.duck];

const between = (low: number, high: number) => low + Math.random() * (high - low);

/** Long enough to read without hurrying, never a race. */
const readTime = (beat: Shown) => (beat.who === "you" ? 1100 + beat.words.length * 28 : Math.max(1900, 1500 + beat.words.length * 58 + (beat.who === "stage" ? 500 : 0)));

const asShown = (line: Line, note = false): Shown[] => beats(line).map(([who, words]) => ({ who: note ? "note" : who, words }));

function useTall() {
  const [tall, setTall] = useState(() => window.matchMedia("(max-aspect-ratio: 1/1)").matches);
  useEffect(() => {
    const query = window.matchMedia("(max-aspect-ratio: 1/1)");
    const onChange = () => setTall(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return tall;
}

function Shop({ secret, onLeave }: { secret: boolean; onLeave: (parting: string) => void }) {
  const still = useMemo(prefersReducedMotion, []);
  const kept = useMemo(() => read(KEY, FRESH, clean), []);
  const voice = useMemo(() => createVoice(kept.heard), [kept]);
  // the stories are a chunk of their own, fetched once the shop is already on screen
  const [book, setBook] = useState<Book | null>(null);
  useEffect(() => {
    let open = true;
    void import("./stories").then(({ STORIES }) => open && setBook(createBook(STORIES, kept.stories, kept.met)));
    return () => {
      open = false;
    };
  }, [kept]);
  const tall = useTall();

  const [sky, setSky] = useState<Sky>(firstSky);
  const [lamp, setLamp] = useState(1);
  const [power, setPower] = useState(true);
  const [odd, setOdd] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [chef, setChef] = useState<ChefAct>("rest");
  const [face, setFace] = useState<Face | null>(null);
  const [cat, setCat] = useState<{ spot: "counter" | "stool" | "street"; mood: CatMood }>({ spot: "counter", mood: "sleep" });
  const [things, setThings] = useState<ReadonlySet<string>>(() => new Set());
  const [walkers, setWalkers] = useState<Walker[]>([]);
  const [paused, setPaused] = useState<number | null>(null);
  const [rung, setRung] = useState(0);
  const [said, setSaid] = useState<Caption[]>([]);
  const [chat, setChat] = useState<Chat | null>(null);
  /** A conversation left hanging, kept for whenever. */
  const [parked, setParked] = useState<Chat | null>(null);
  const [guest, setGuest] = useState<RegularId | null>(null);
  const [quiet, setQuiet] = useState(false);
  const [hold, setHold] = useState(false);
  const [menu, setMenu] = useState(false);
  const [intro, setIntro] = useState(true);
  // said once, to a first-time visitor, then never again
  const [hint, setHint] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [radio, setRadio] = useState<Radio | null>(null);
  const [station, setStation] = useState(kept.station);
  const [volume, setVolume] = useState(kept.volume);
  const [mix, setMix] = useState<Mix>(kept.mix);
  const [awake, setAwake] = useState(kept.awake);
  const [mixing, setMixing] = useState(false);
  // where the visitor is: out on the street looking in, or sitting at the counter
  const [view, setView] = useState<"street" | "counter">("street");
  const [inside, setInside] = useState(false);
  // a cup of tea: how full, and when it was poured (it cools)
  const [tea, setTea] = useState({ level: 0, at: 0 });
  const [warm, setWarm] = useState(0);
  const [pouring, setPouring] = useState(false);
  // later in the night, one lantern goes out
  const [late, setLate] = useState(false);
  const [full, setFull] = useState(false);

  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  // what the clockwork needs to know right now, without being rebuilt every render
  const live = useRef({ sky, order, cat, chef, power, things, said, menu, radio, tall, chat, parked, guest, quiet, hold, view, tea, late });
  live.current = { sky, order, cat, chef, power, things, said, menu, radio, tall, chat, parked, guest, quiet, hold, view, tea, late };
  const arrived_at = useRef(Date.now());
  const pouringNow = useRef(false);
  const timers = useRef(new Set<number>());
  const spoke = useRef(Date.now());
  const touched = useRef(Date.now());
  const acting = useRef(0);
  const busy = useRef(false);
  const ids = useRef(0);
  const pokes = useRef<Record<string, number[]>>({});
  const counts = useRef({ eats: 0, pets: 0, bells: 0, petting: 0 });
  const done = useRef(new Set<string>());
  // conversations: what the visitor said this visit (never stored), how often they'd rather not, when the last one ended
  const flags = useRef(new Set<string>());
  const declines = useRef(0);
  const lastTalk = useRef(Date.now());
  const asking = useRef(0);
  /** He has acknowledged the visitor sitting quietly once already. */
  const hushed = useRef(false);
  const seq = useRef<{ token: number; rest: Shown[]; done?: () => void; timer: number } | null>(null);

  const after = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  }, []);

  // ——— words on the screen, one beat at a time ———

  /** Show a beat: it joins the one before it, which steps back. */
  const show = useCallback((beat: Shown) => {
    const id = ++ids.current;
    setSaid((now) => [...now.slice(-1), { id, who: beat.who, words: beat.words }]);
    setFace(beat.face ?? null);
  }, []);

  const step = useCallback(
    function next(token: number) {
      const run = seq.current;
      if (!run || run.token !== token) return;
      window.clearTimeout(run.timer);
      const beat = run.rest.shift();
      if (!beat) {
        seq.current = null;
        run.done?.();
        return;
      }
      show(beat);
      run.timer = window.setTimeout(() => next(token), readTime(beat));
    },
    [show],
  );

  /** Play a run of beats, then do something (or clear the words away). */
  const play = useCallback(
    (list: Shown[], then?: () => void) => {
      if (seq.current) window.clearTimeout(seq.current.timer);
      const token = (seq.current?.token ?? 0) + 1;
      seq.current = { token, rest: [...list], done: then, timer: 0 };
      spoke.current = Date.now() + list.reduce((sum, beat) => sum + readTime(beat), 0);
      step(token);
    },
    [step],
  );

  /** Clicking the words: on to the next beat now, no waiting. */
  const skip = () => {
    if (seq.current) step(seq.current.token);
  };

  const clear = useCallback(() => {
    setSaid([]);
    setFace(null);
  }, []);

  /**
   * One remark, or a short exchange. Dropped while a conversation holds the
   * floor, and while the visitor is sitting quietly, unless they asked for
   * it (reading a note is not the chef talking).
   */
  const speak = useCallback(
    (line: Line, how: { note?: boolean; asked?: boolean } = {}) => {
      const now = live.current;
      if (!how.asked && (now.quiet || now.chat)) return;
      play(asShown(line, how.note), () => {
        const talking = live.current.chat;
        // a note read mid-question gives the question back afterwards
        if (talking?.phase === "asking" && talking.question) after(() => show(talking.question as Shown), 300);
        else after(clear, 300);
      });
    },
    [after, clear, play, show],
  );

  /** Most of the time, something. Sometimes, pointedly, nothing. */
  const maybe = useCallback(
    (pool: readonly Line[], chance: number, delay = 0) => {
      if (Math.random() < chance) after(() => speak(voice.say(pool)), delay);
    },
    [after, speak, voice],
  );

  const act = useCallback(
    (what: ChefAct, ms: number) => {
      const until = Date.now() + ms;
      acting.current = until;
      setChef(what);
      after(() => {
        if (acting.current === until) setChef("rest");
      }, ms);
    },
    [after],
  );

  const put = useCallback(
    (thing: string, ms?: number) => {
      setThings((now) => new Set(now).add(thing));
      if (ms) {
        after(
          () =>
            setThings((now) => {
              const next = new Set(now);
              next.delete(thing);
              return next;
            }),
          ms,
        );
      }
    },
    [after],
  );

  /** True when the same thing has been prodded six times in twenty seconds. */
  const poke = (what: string) => {
    const now = Date.now();
    touched.current = now;
    setIntro(false);
    const recent = (pokes.current[what] ?? []).filter((t) => now - t < 20000);
    recent.push(now);
    pokes.current[what] = recent.length >= 6 ? [] : recent;
    return recent.length >= 6;
  };

  // ——— the order ———

  const serve = useCallback(
    (id: DishId, again = false) => {
      act("serve", 2300);
      after(() => live.current.radio?.pour(), 400);
      after(() => {
        const big = again && Math.random() < 0.08;
        setOrder((now) => ({ dish: id, left: BITES, bite: 0, served: (now?.served ?? 0) + 1, big }));
        live.current.radio?.clink();
        if (big) speak(voice.say(LINES.events.giant));
        else if (again) maybe(LINES.refill, 0.85, 500);
        else maybe(LINES.serve[id], 0.92, dishOf(id).late ? 2400 : 500);
        if (id === "forbidden") maybe(LINES.forbidden, 1, 11000);
      }, 900);
    },
    [act, after, maybe, speak, voice],
  );

  const eat = () => {
    const now = live.current.order;
    if (!now) return setMenu(true);
    if (busy.current) return;
    if (poke("bowl") && now.left > 0) speak(voice.say(LINES.fidget));
    if (now.left === 0) {
      busy.current = true;
      after(() => (busy.current = false), 1400);
      return serve(now.dish, true);
    }
    busy.current = true;
    after(() => (busy.current = false), still ? 250 : 1950);
    setOrder({ ...now, left: now.left - 1, bite: now.bite + 1 });
    after(() => live.current.radio?.chopsticks(), 200);
    after(() => live.current.radio?.clink(), 520);
    after(() => live.current.radio?.slurp(), 1240);
    counts.current.eats += 1;
    // now and then, at the bottom of the bowl, something
    if (now.left === 1) maybe(Math.random() < 0.3 ? POOLS.soup : LINES.emptied, 0.85, 2100);
    else maybe(LINES.eat, counts.current.eats === 1 ? 1 : 0.36, 2000);
  };

  const choose = (id: DishId) => {
    setMenu(false);
    touched.current = Date.now();
    root.current?.focus();
    serve(id);
  };

  // ——— the cat ———

  const moveCat = useCallback(
    (to?: "counter" | "stool" | "street") => {
      setCat((now) => ({ ...now, mood: "gone" }));
      after(() => {
        setCat((now) => {
          const spots = (["counter", "stool", "street"] as const).filter((spot) => spot !== now.spot);
          return { spot: to ?? spots[Math.floor(Math.random() * spots.length)], mood: "awake" };
        });
      }, 1100);
      after(() => setCat((now) => (now.mood === "awake" ? { ...now, mood: "sleep" } : now)), 5200);
    },
    [after],
  );

  const pet = () => {
    if (live.current.cat.mood === "gone") return;
    const pestered = poke("cat");
    const turn = ++counts.current.petting;
    const mine = () => counts.current.petting === turn;
    if (pestered) {
      // he has had enough, and is somewhere else now
      speak(voice.say(LINES.fidget));
      moveCat();
      return;
    }
    // sometimes he is simply not available
    if (Math.random() < 0.18) {
      setCat((now) => ({ ...now, mood: "awake" }));
      after(() => mine() && setCat((now) => (now.mood === "awake" ? { ...now, mood: "sleep" } : now)), 1400);
      return;
    }
    setCat((now) => ({ ...now, mood: "awake" }));
    after(() => {
      if (!mine()) return;
      setCat((now) => (now.mood === "gone" ? now : { ...now, mood: "purr" }));
      live.current.radio?.purr();
    }, 600);
    after(() => mine() && setCat((now) => (now.mood === "purr" ? { ...now, mood: Math.random() < 0.3 ? "stretch" : "sleep" } : now)), 4200);
    after(() => mine() && setCat((now) => (now.mood === "stretch" ? { ...now, mood: "sleep" } : now)), 6400);
    counts.current.pets += 1;
    maybe(CAT_LINES, counts.current.pets === 1 ? 1 : 0.5, 900);
  };

  const treat = () => {
    poke("treat");
    if (live.current.cat.mood === "gone") return;
    const turn = ++counts.current.petting;
    setCat((now) => ({ ...now, mood: "awake" }));
    after(() => counts.current.petting === turn && setCat((now) => (now.mood === "awake" ? { ...now, mood: "sleep" } : now)), 3400);
    maybe(POOLS.treat, 0.8, 700);
  };

  // ——— small things ———

  const ring = () => {
    const fussing = poke("bell");
    setRung((count) => count + 1);
    live.current.radio?.bell();
    counts.current.bells += 1;
    if (live.current.chef === "doze") {
      act("rest", 0);
      speak(voice.say(LINES.events.doze));
    } else if (fussing) speak(voice.say(LINES.fidget));
    else maybe(LINES.bell, counts.current.bells === 1 ? 1 : 0.6, 500);
  };

  const dimmer = () => {
    poke("lantern");
    live.current.radio?.rustle();
    setLamp((now) => (now + 1) % 3);
    maybe(LINES.lantern, 0.5, 600);
  };

  const weather = () => {
    poke("sky");
    const next = SKIES[(SKIES.indexOf(live.current.sky) + 1) % SKIES.length];
    setSky(next);
    maybe(LINES.sky[next], 0.65, 1800);
  };

  const readNote = () => {
    poke("note");
    speak(voice.say(LINES.notes), { note: true, asked: true });
    after(
      () =>
        setThings((now) => {
          const next = new Set(now);
          next.delete("note");
          return next;
        }),
      16000,
    );
  };

  const toggleRadio = useCallback(() => {
    touched.current = Date.now();
    setRadio((now) => {
      if (now) {
        now.stop();
        return null;
      }
      const started = startRadio(station, volume, WET[live.current.sky], live.current.sky === "dawn", mix, awake);
      started?.inside(live.current.view === "counter");
      return started;
    });
  }, [station, volume, mix, awake]);

  const retune = (step: number) => {
    const at = STATIONS.findIndex((st) => st.id === station);
    const next = STATIONS[(at + step + STATIONS.length) % STATIONS.length].id;
    setStation(next);
    radio?.tune(next);
  };

  // ——— sitting at the counter ———

  const sitDown = () => {
    poke("stool");
    setInside(true);
    setView("counter");
    live.current.radio?.inside(true);
    live.current.radio?.steps();
    // the first time, the chef sets down a cup of tea without a word
    if (live.current.tea.level < 0.05) after(() => pourTea(true), still ? 600 : 3200);
  };

  const standUp = () => {
    touched.current = Date.now();
    setView("street");
    live.current.radio?.inside(false);
    after(() => live.current.view === "street" && setInside(false), still ? 0 : 1300);
  };

  /** Tea, poured: the cup fills, and is warm again. */
  const pourTea = (chefDoes = false) => {
    if (pouringNow.current) return;
    pouringNow.current = true;
    if (chefDoes) act("serve", 2200);
    setPouring(true);
    live.current.radio?.tea();
    after(() => {
      setTea({ level: 1, at: Date.now() });
      setWarm(1);
    }, 1300);
    after(() => {
      pouringNow.current = false;
      setPouring(false);
    }, 1800);
  };

  const pour = () => {
    poke("teapot");
    pourTea();
  };

  const sip = () => {
    const pestered = poke("cup");
    if (live.current.tea.level < 0.05) return pourTea();
    setTea((now) => ({ ...now, level: Math.max(0, now.level - 0.22) }));
    if (pestered) speak(voice.say(LINES.fidget));
  };

  const stir = () => {
    poke("broth");
    live.current.radio?.stir();
  };

  const readBoat = () => {
    poke("boat");
    speak(voice.say(LINES.notes), { note: true, asked: true });
  };

  // ——— the street ———

  /** Where the street leaves the screen on either side, in drawing units. */
  const edges = useCallback(() => {
    const frame = live.current.tall ? FRAME.tall : FRAME.wide;
    const el = root.current;
    const scale = el ? Math.min(el.clientWidth / frame[2], el.clientHeight / frame[3]) : 1;
    const half = (el ? el.clientWidth / scale : frame[2]) / 2;
    const middle = frame[0] + frame[2] / 2;
    const bottom = frame[1] + frame[3] / 2 + (el ? el.clientHeight / scale : frame[3]) / 2;
    return { left: middle - half - 130, right: middle + half + 130, bottom };
  }, []);

  const walk = useCallback(
    (kind: WalkerKind, stops = false): Walker => {
      const { left, right, bottom } = edges();
      const dir = Math.random() < 0.5 ? 1 : -1;
      const speed = kind === "bike" ? 175 : kind === "cart" ? 36 : kind === "stray" ? 84 : between(38, 54);
      const walker: Walker = {
        id: ++ids.current,
        kind,
        dir,
        from: dir === 1 ? left : right,
        to: dir === 1 ? right : left,
        seconds: ((right - left) / speed) * (stops ? 1.6 : 1),
        lane: Math.min(bottom - 12, between(770, 806)),
        stops,
        dry: WET[live.current.sky] === 0,
        tone: Math.floor(Math.random() * 12),
      };
      setWalkers((now) => [...now, walker]);
      after(() => setWalkers((now) => now.filter((w) => w.id !== walker.id)), walker.seconds * 1000 + 400);
      return walker;
    },
    [after, edges],
  );

  /** A regular walking to the stool on the left, or away from it. Returns how long it takes. */
  const stroll = useCallback(
    (regular: RegularId, coming: boolean) => {
      const { left } = edges();
      const seat = 270;
      const seconds = (seat - left) / 46;
      const walker: Walker = { id: ++ids.current, kind: "guest", regular, dir: coming ? 1 : -1, from: coming ? left : seat, to: coming ? seat : left, seconds, lane: 702, tone: 0 };
      setWalkers((now) => [...now, walker]);
      after(() => setWalkers((now) => now.filter((w) => w.id !== walker.id)), seconds * 1000 + (coming ? 0 : 400));
      return seconds * 1000;
    },
    [after, edges],
  );

  /** Someone stops at the shop, says their piece, and goes. */
  const visit = useCallback(
    (event: EventId) => {
      const walker = walk(Math.random() < 0.5 ? "umbrella" : "clear", true);
      after(() => live.current.radio?.steps(), Math.max(0, walker.seconds * 360 - 2200));
      after(() => {
        setPaused(walker.id);
        if (event === "directions") act("point", 9000);
        speak(voice.say(LINES.events[event]));
      }, walker.seconds * 360);
      after(() => setPaused((now) => (now === walker.id ? null : now)), walker.seconds * 640);
    },
    [act, after, speak, voice, walk],
  );

  // ——— conversations ———

  /** Something a story makes happen in the drawing. */
  const effect = (what: Effect) => {
    if (what === "duck") return put("duck");
    if (what === "refill") return after(() => serve(live.current.order?.dish ?? "classic", Boolean(live.current.order)), 1200);
    if (what === "catLeaves") {
      if (live.current.cat.mood === "gone") return;
      setCat((now) => ({ ...now, mood: "gone" }));
      after(() => moveCat("counter"), 45000);
      return;
    }
    put(what, PROP_MS[what]);
    if (what === "cloud") act("rest", 9000);
  };

  /** A story reaches a node: something happens, words are said, then a question, more words, or the end. */
  const enter = (story: Scenario, id: string, invited: boolean, before: Shown[] = []) => {
    const node = story.nodes[id];
    if (!node) return finish(story);
    if (node.do) effect(node.do);
    if (node.sound) live.current.radio?.[node.sound]();
    const list = [...before, ...lines(node, flags.current).map((beat): Shown => ({ who: beat[0], words: wording(beat), face: beat[2] }))];
    const question = [...list].reverse().find((beat) => beat.who !== "stage") ?? list[list.length - 1];
    setChat({ story, node: id, phase: "speaking", faded: false, invited, question });
    play(list, () => arrived(story, id, invited));
  };

  const arrived = (story: Scenario, id: string, invited: boolean) => {
    const node = story.nodes[id];
    if (node.next) return enter(story, node.next, invited);
    if (!node.ask?.length) return finish(story);
    setChat((now) => (now ? { ...now, phase: "asking" } : now));
    after(() => setFace(null), 1800);
    const mark = ++asking.current;
    const still = () => asking.current === mark && live.current.chat?.phase === "asking";
    if (story.kind === "scene") {
      // the regulars don't wait: if the visitor stays out of it, they carry on
      after(() => still() && enter(story, node.idle ?? "", invited), 16000);
      return;
    }
    // unanswered, the question steps back, then rests on the counter
    after(() => still() && setChat((now) => (now ? { ...now, faded: true } : now)), 26000);
    after(() => still() && rest(), 52000);
  };

  /** The end of a story: the chef goes back to the broth, and the regular, eventually, home. */
  const finish = (story: Scenario) => {
    setChat(null);
    after(clear, 400);
    lastTalk.current = Date.now();
    acting.current = 0;
    after(() => !live.current.chat && setChef("stir"), 1400);
    if (story.kind === "scene") after(() => !live.current.chat && goHome(), between(5000, 9000));
  };

  /** Nobody answered. That's fine. He says something, or nothing, and goes back to work. */
  const rest = () => {
    const now = live.current.chat;
    if (!now) return;
    asking.current += 1;
    setChat(null);
    setParked(now);
    lastTalk.current = Date.now();
    acting.current = 0;
    if (Math.random() < 0.55) {
      play(asShown(voice.say(POOLS.silence)), () => after(clear, 300));
      after(() => setChef("stir"), 4000);
    } else {
      clear();
      setChef("stir");
    }
  };

  const answer = (choice: Choice) => {
    const now = live.current.chat;
    if (!now || now.phase !== "asking") return;
    asking.current += 1;
    touched.current = Date.now();
    if (choice.sets) flags.current.add(choice.sets);
    if (choice.tone === "decline" && now.invited) declines.current += 1;
    const target = now.story.nodes[choice.to];
    if (choice.tone === "more" && target && !target.do) effect("refill");
    setChat({ ...now, phase: "speaking" });
    play([{ who: "you", words: choice.say }], () => enter(now.story, choice.to, now.invited));
  };

  /** The quiet button beside the answers: no answer, and no follow-up either. */
  const sayNothing = () => {
    const now = live.current.chat;
    if (!now) return;
    asking.current += 1;
    touched.current = Date.now();
    if (now.story.kind === "scene") return enter(now.story, now.story.nodes[now.node].idle ?? "", now.invited);
    if (now.invited) declines.current += 1;
    setChat(null);
    lastTalk.current = Date.now();
    acting.current = 0;
    if (Math.random() < 0.6) play(asShown(voice.say(POOLS.decline)), () => after(clear, 300));
    else {
      clear();
      setFace("nod");
      after(() => setFace(null), 1400);
    }
    after(() => !live.current.chat && setChef("stir"), 2600);
  };

  const begin = (story: Scenario, invited: boolean, before: Shown[] = []) => {
    acting.current = Date.now() + 600000;
    setChef("rest");
    setSaid([]);
    enter(story, story.start, invited, before);
  };

  /** Picking a resting conversation back up, where it was. */
  const resume = () => {
    const was = live.current.parked;
    if (!was) return;
    setParked(null);
    acting.current = Date.now() + 600000;
    setChef("rest");
    setSaid([]);
    setChat({ ...was, phase: "speaking", faded: false, invited: false });
    play([...asShown(voice.say(POOLS.resume)), ...(was.question ? [was.question] : [])], () => arrived(was.story, was.node, false));
  };

  /** The little × by a resting conversation. */
  const letGo = () => {
    const was = live.current.parked;
    setParked(null);
    if (was?.invited) declines.current += 1;
  };

  /** The visitor wants to talk. That always works, whatever happened before. */
  const talk = () => {
    touched.current = Date.now();
    setIntro(false);
    const now = live.current;
    if (now.quiet) setQuiet(false);
    if (now.chat?.phase === "speaking") return skip();
    if (now.chat) return;
    if (now.parked) return resume();
    const story = book?.next(Math.random() < 0.24 ? "dilemma" : "chat", now.sky) ?? book?.next("chat", now.sky);
    if (!story) return;
    const opener = Math.random() < 0.45 ? asShown(voice.say(POOLS.open)) : [];
    begin(story, false, opener);
  };

  /** The chef starts something, now and then, if nobody minds. */
  const invite = () => {
    const now = live.current;
    const story = book?.next(Math.random() < 0.34 ? "dilemma" : "chat", now.sky) ?? book?.next("chat", now.sky);
    if (story) begin(story, true);
  };

  /** A regular comes in, sits down, and is served. Their story starts once the floor is free. */
  const comeIn = () => {
    const now = live.current;
    const story = book?.next("scene", now.sky);
    if (!story?.guest) return;
    const who = story.guest;
    const travel = still || now.hold ? 0 : stroll(who, true);
    if (travel) after(() => live.current.radio?.steps(), Math.max(0, travel - 2200));
    after(() => {
      setGuest(who);
      act("serve", 2300);
      after(() => live.current.radio?.clink(), 1500);
      let tries = 0;
      const start = () => {
        const at = live.current;
        if (at.guest !== who) return;
        if (at.chat || at.menu || Date.now() < spoke.current) {
          // somebody else has the floor; the regular eats and waits, and gives up gracefully
          if (++tries > 15) return goHome();
          return after(start, 4000);
        }
        // sitting quietly: they eat, and talk too low to hear
        if (at.quiet) return after(goHome, between(30000, 60000));
        acting.current = Date.now() + 600000;
        setChef("rest");
        enter(story, story.start, false);
      };
      after(start, 3200);
    }, travel);
  };

  const goHome = () => {
    const who = live.current.guest;
    if (!who) return;
    setGuest(null);
    if (!still && !live.current.hold) stroll(who, false);
    after(() => act("wipe", 4200), 1200);
  };

  // ——— sitting quietly ———

  const toggleQuiet = () => {
    touched.current = Date.now();
    setIntro(false);
    if (live.current.quiet) {
      setQuiet(false);
      maybe(POOLS.quietOff, 0.4, 700);
      return;
    }
    // a question in the air rests on the counter, untouched
    const now = live.current.chat;
    if (now && now.story.kind !== "scene") {
      asking.current += 1;
      setChat(null);
      setParked({ ...now, phase: "asking" });
      acting.current = 0;
    }
    setQuiet(true);
    // acknowledged the first time, and then not a word
    if (!hushed.current) {
      hushed.current = true;
      play(asShown(voice.say(POOLS.quietOn)), () => after(clear, 300));
    } else clear();
    after(() => !live.current.chat && setChef("stir"), 1500);
  };

  /** Something small and unimportant happens. */
  const happen = useCallback(() => {
    const now = live.current;
    const wet = WET[now.sky] > 0;
    const options: [string, number, () => void][] = [
      ["doze", now.chat ? 0 : 2, () => { act("doze", 15000); after(() => speak(voice.say(LINES.events.doze)), 15200); }],
      ["review", 2, () => { put("review", 48000); maybe(LINES.events.review, 1, 1300); }],
      ["catStool", now.cat.spot === "counter" && now.cat.mood === "sleep" ? 1.6 : 0, () => { moveCat("stool"); maybe(LINES.events.catStool, 1, 2600); }],
      ["hat", now.cat.mood !== "gone" ? 1 : 0, () => { put("catHat", 70000); maybe(LINES.events.hat, 0.8, 2400); }],
      ["lunch", now.chat ? 0 : 1, () => { put("chefBowl", 40000); act("rest", 40000); maybe(LINES.events.lunch, 0.9, 1800); }],
      ["noMeetings", now.things.has("sign") ? 0 : 0.8, () => { act("point", 2200); after(() => put("sign", 240000), 900); maybe(LINES.events.noMeetings, 1, 2600); }],
    ];
    if (!now.things.has("note")) options.push(["note", 3, () => put("note")]);
    if (now.order && now.tea.level < 0.05 && !now.chat) options.push(["tea", 1.4, () => hands.current.pourTea(true)]);
    if (!now.things.has("duck")) options.push(["duck", 2, () => { put("duck"); maybe(LINES.events.duck, 0.7, 1800); }]);
    if (now.order && now.order.left >= 2 && now.cat.spot === "counter" && now.cat.mood === "sleep") {
      options.push(["thief", 2.4, () => {
        setCat((c) => ({ ...c, mood: "awake" }));
        put("thief", 1700);
        setOrder((o) => (o ? { ...o, left: Math.max(1, o.left - 1) } : o));
        after(() => setCat((c) => (c.mood === "awake" ? { ...c, mood: "sleep" } : c)), 3200);
        maybe(LINES.events.thief, 1, 1500);
      }]);
    }
    if (!now.order) options.push(["forbiddenBowl", 0.5, () => serve("forbidden")]);
    if (!wet) options.push(["egg", 1, () => { put("eggMoon", 60000); maybe(LINES.events.egg, 0.8, 3000); }]);
    if (!still && !now.hold) {
      options.push(
        ["oneNoodle", 2, () => visit("oneNoodle")],
        ["directions", 2, () => visit("directions")],
        ["distributed", 2, () => visit("distributed")],
        ["peek", 2.4, () => visit("peek")],
        ["cart", 1.6, () => { walk("cart"); maybe(LINES.events.cart, 0.7, 6000); }],
        ["stray", 1.6, () => void walk("stray")],
        ["lantern", 1, () => { setOdd(true); after(() => setOdd(false), 5400); }],
      );
      if (!wet) options.push(["star", 3, () => { put("star", 1500); maybe(LINES.events.star, 0.6, 1300); }]);
      if (wet) options.push(["boat", 2, () => { put("boat", 44500); maybe(LINES.events.boat, 0.6, 7000); }]);
    }
    if (now.power) {
      options.push(["outage", 0.9, () => {
        setPower(false);
        maybe(LINES.outage, 1, 1400);
        after(() => put("candle", 26000), 2600);
        after(() => setPower(true), 28600);
      }]);
    }
    let open = options.filter(([name, weight]) => weight > 0 && !done.current.has(name));
    if (!open.length) {
      done.current.clear();
      open = options.filter(([, weight]) => weight > 0);
    }
    let roll = Math.random() * open.reduce((sum, [, weight]) => sum + weight, 0);
    const [name, , run] = open.find(([, weight]) => (roll -= weight) <= 0) ?? open[0];
    done.current.add(name);
    run();
  }, [act, after, maybe, moveCat, put, serve, speak, still, visit, voice, walk]);

  // the clockwork reaches for these through a ref, so it always gets the current ones
  /** The night changes its mind, without asking anyone and mostly without remark. */
  const drift = () => {
    const now = live.current;
    const stayed = Date.now() - arrived_at.current;
    // late in a long visit: one lantern goes out, quietly
    if (!now.late && stayed > 30 * 60000) {
      setLate(true);
      return;
    }
    let next: Sky = now.sky;
    const roll = Math.random();
    if (stayed > 50 * 60000 && now.sky !== "dawn" && roll < 0.5) next = "dawn";
    else if (now.sky === "rain") next = roll < 0.45 ? "clear" : now.sky;
    else if (now.sky === "storm") next = roll < 0.7 ? "rain" : now.sky;
    else if (now.sky === "clear") next = roll < 0.35 ? "rain" : now.sky;
    if (next === now.sky) return;
    setSky(next);
    maybe(LINES.sky[next], 0.25, 9000);
  };

  const hands = useRef({ invite, comeIn, drift, pourTea });
  hands.current = { invite, comeIn, drift, pourTea };
  // ——— the clockwork: one tick a second, and long stretches where nothing is due ———

  useEffect(() => {
    const due = {
      passer: between(5, 12),
      muse: between(20, 30),
      chef: between(7, 10),
      rare: between(45, 85),
      cat: between(210, 420),
      invite: between(100, 150),
      guest: between(140, 230),
      drift: between(540, 900),
      tea: 10,
    };
    let mused = 0;
    const tick = window.setInterval(() => {
      const now = live.current;
      if (document.hidden || now.menu) return;
      const floor = !now.chat && Date.now() > spoke.current;

      if (!still && !now.hold && (due.passer -= 1) <= 0) {
        const storm = now.sky === "storm";
        const roll = Math.random();
        walk(roll < 0.12 ? "bike" : roll < 0.3 ? "couple" : roll < 0.38 ? "child" : roll < 0.62 ? "clear" : "umbrella");
        due.passer = storm ? between(22, 60) : now.sky === "dawn" ? between(16, 44) : between(11, 36);
      }

      if ((due.muse -= 1) <= 0) {
        const idle = Date.now() - touched.current > 150000;
        // long silences; longer still for someone who has settled in and isn't touching anything
        due.muse = idle ? between(110, 260) : between(48, 115);
        if (floor && Date.now() - spoke.current > 10000 && Date.now() - lastTalk.current > 20000) {
          const roll = Math.random();
          // about one time in three he looks up, and decides against it
          if (roll > 0.34 || mused++ === 0) {
            if (now.order?.dish === "forbidden" && roll < 0.56) speak(voice.say(LINES.forbidden));
            else if (idle && roll < 0.58) speak(voice.say(LINES.still));
            else speak(voice.muse());
          }
        }
      }

      // a question, now and then, with lots of room around it; never twice turned down, never over a resting one
      if ((due.invite -= 1) <= 0) {
        due.invite = between(260, 460);
        if (floor && !now.quiet && !now.parked && !now.guest && declines.current < 2 && Date.now() - lastTalk.current > 120000) hands.current.invite();
      }

      if ((due.guest -= 1) <= 0) {
        due.guest = between(240, 480);
        if (!now.guest && !now.chat) hands.current.comeIn();
      }

      if (!now.chat && (due.chef -= 1) <= 0) {
        if (Date.now() > acting.current) {
          const roll = Math.random();
          if (now.chef === "stir" || roll < 0.24) {
            setChef("rest");
            due.chef = between(4, 12);
          } else if (roll < 0.4) {
            act("wipe", between(3500, 5500));
            due.chef = between(8, 14);
          } else {
            setChef("stir");
            due.chef = between(9, 22);
          }
        } else due.chef = 3;
      }

      if ((due.rare -= 1) <= 0) {
        due.rare = between(75, 170);
        happen();
      }

      if ((due.cat -= 1) <= 0) {
        due.cat = between(240, 520);
        if (now.cat.mood === "sleep") moveCat();
      }

      // the night moves on by itself, slowly: rain eases or returns, and, after a long while, dawn
      if ((due.drift -= 1) <= 0) {
        due.drift = between(540, 1080);
        hands.current.drift();
      }

      // tea cools, a little at a time
      if ((due.tea -= 1) <= 0) {
        due.tea = 10;
        if (now.tea.level > 0) setWarm(Math.max(0, 1 - (Date.now() - now.tea.at) / 420000));
      }
    }, 1000);
    return () => window.clearInterval(tick);
  }, [act, happen, moveCat, speak, still, voice, walk]);

  // ——— coming and going ———

  useEffect(() => {
    root.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const pending = timers.current;
    const hour = new Date().getHours();
    const greeting = kept.visits === 0 ? LINES.arrive : hour < 5 && Math.random() < 0.55 ? LINES.late : LINES.returning;
    after(() => speak(voice.say(greeting)), still ? 700 : 5200);
    after(() => setIntro(false), 6600);
    if (kept.visits === 0) {
      after(() => setHint(true), still ? 1500 : 11000);
      after(() => setHint(false), still ? 12000 : 22000);
    }
    return () => {
      document.body.style.overflow = previous;
      pending.forEach((id) => window.clearTimeout(id));
      pending.clear();
      if (seq.current) window.clearTimeout(seq.current.timer);
    };
  }, [after, kept, speak, still, voice]);

  // remember only the visit count, the dial, and which lines and stories have had their turn
  useEffect(() => {
    const save = () => write(KEY, { visits: kept.visits + 1, heard: voice.heard(), volume, station, stories: book?.seen() ?? kept.stories, met: book?.met() ?? kept.met, mix, awake } satisfies Kept);
    save();
    return save;
  }, [book, kept, voice, volume, station, chat, mix, awake]);

  // the sound never outlives the shop
  useEffect(() => () => radio?.stop(), [radio]);
  useEffect(() => radio?.weather(WET[sky], sky === "dawn"), [radio, sky]);
  useEffect(() => radio?.volume(volume), [radio, volume]);
  useEffect(() => radio?.blend(mix), [radio, mix]);
  useEffect(() => radio?.background(awake), [radio, awake]);

  // full screen, for anyone who wants nothing else on the screen; the browser's own Esc leaves it
  useEffect(() => {
    const shop = root.current;
    const onChange = () => setFull(Boolean(shop) && document.fullscreenElement === shop);
    document.addEventListener("fullscreenchange", onChange);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      if (shop && document.fullscreenElement === shop) void document.exitFullscreen();
    };
  }, []);
  const fullscreen = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void root.current?.requestFullscreen?.();
  };

  const leave = useCallback(() => {
    setLeaving(true);
    const parting = voice.say(LINES.leave) as string;
    window.setTimeout(() => onLeave(parting), still ? 0 : 450);
  }, [onLeave, still, voice]);

  const keys = useRef({ answer, toggleQuiet });
  keys.current = { answer, toggleQuiet };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (live.current.menu) {
          setMenu(false);
          root.current?.focus();
        } else if (live.current.quiet) keys.current.toggleQuiet();
        else leave();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || live.current.menu || (event.target as HTMLElement).tagName === "INPUT") return;
      // number keys answer; Q sits quietly (or stops)
      const now = live.current.chat;
      const pick = Number(event.key);
      if (now?.phase === "asking" && pick >= 1) {
        const choice = now.story.nodes[now.node].ask?.[pick - 1];
        if (choice) keys.current.answer(choice);
      } else if (event.key === "q" || event.key === "Q") keys.current.toggleQuiet();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leave]);

  useEffect(() => {
    if (menu) card.current?.querySelector("button")?.focus();
  }, [menu]);

  const keepInMenu = (event: ReactKeyboardEvent) => {
    if (event.key !== "Tab") return;
    const buttons = [...(card.current?.querySelectorAll("button") ?? [])];
    const at = buttons.indexOf(document.activeElement as HTMLButtonElement);
    event.preventDefault();
    buttons[(at + (event.shiftKey ? -1 : 1) + buttons.length) % buttons.length]?.focus();
  };

  const plate = order ? dishOf(order.dish) : null;
  const forbidden = order?.dish === "forbidden";
  const playing = STATIONS.find((st) => st.id === station) ?? STATIONS[0];
  const next = !order ? "Order noodles" : order.left > 0 ? "Have a bite" : "More noodles";
  const choices = chat?.phase === "asking" ? (chat.story.nodes[chat.node].ask ?? []) : [];
  const scene = chat?.story.kind === "scene";
  const last = said[said.length - 1];

  return (
    <div
      ref={root}
      className={n.shop}
      data-sky={sky}
      data-lamp={lamp}
      data-power={power ? undefined : "off"}
      data-forbidden={forbidden || undefined}
      data-odd={odd || undefined}
      data-fm={radio ? "" : undefined}
      data-glow={things.has("glow") || undefined}
      data-quiet={quiet || undefined}
      data-hold={hold || undefined}
      data-view={view}
      data-late={late || undefined}
      data-leaving={leaving || undefined}
      role="dialog"
      aria-modal="true"
      aria-label="The Midnight Noodle Shop. Nothing to do here. Press Escape to go back to the terminal."
      tabIndex={-1}
      onPointerDown={() => setIntro(false)}
    >
      {/* the way out and the one plain action come first for a keyboard; the drawing's own buttons follow */}
      <div className={n.bar}>
        <button type="button" className={n.plain} onClick={leave}>
          ← back to civilization
        </button>
        <span className={n.where} aria-hidden="true">
          act. / somewhere outside production
        </span>
        <div className={n.fm}>
          <button type="button" className={n.plain} aria-pressed={Boolean(radio)} onClick={toggleRadio}>
            {radio ? "♪ Noodle FM · on air" : "♪ Noodle FM"}
          </button>
          {radio && (
            <div className={n.dial}>
              <span className={n.station}>
                <button type="button" className={n.plain} aria-label="Previous soundscape" onClick={() => retune(-1)}>
                  ‹
                </button>
                {playing.name}
                <button type="button" className={n.plain} aria-label="Next soundscape" onClick={() => retune(1)}>
                  ›
                </button>
              </span>
              <label>
                volume
                <input type="range" min="0" max="1" step="0.05" value={volume} onChange={(event) => setVolume(Number(event.target.value))} />
              </label>
              <button type="button" className={n.plain} aria-expanded={mixing} onClick={() => setMixing((now) => !now)}>
                {mixing ? "fewer knobs" : "mix it yourself"}
              </button>
              {mixing && (
                <div className={n.mixer}>
                  {LAYERS.map(([layer, name]) => (
                    <label key={layer}>
                      {name}
                      <input
                        type="range"
                        min="0"
                        max="1.6"
                        step="0.05"
                        value={mix[layer] ?? 1}
                        onChange={(event) => {
                          const level = Number(event.target.value);
                          setMix((now) => ({ ...now, [layer as Layer]: level }));
                        }}
                      />
                    </label>
                  ))}
                  <button type="button" className={n.plain} onClick={() => setMix({})}>
                    as the station plays it
                  </button>
                </div>
              )}
              <label className={n.check}>
                <input type="checkbox" checked={awake} onChange={(event) => setAwake(event.target.checked)} />
                keep playing in a background tab
              </label>
            </div>
          )}
          <button type="button" className={n.plain} aria-pressed={hold} onClick={() => setHold((now) => !now)}>
            {hold ? "▸ let it move" : "❚❚ hold the picture"}
          </button>
          {typeof document !== "undefined" && document.fullscreenEnabled && (
            <button type="button" className={n.plain} aria-pressed={full} onClick={fullscreen}>
              {full ? "⤡ smaller" : "⤢ full screen"}
            </button>
          )}
        </div>
      </div>

      <div className={n.below}>
        <div className={n.caption} role="status" aria-live="polite" onClick={skip}>
          {said.map((line) => (
            <p key={line.id} className={n.line} data-old={line !== last || undefined} data-who={line.who === "you" || line.who === "stage" || line.who === "note" ? line.who : undefined}>
              {speaker(line.who) && <span className={n.who}>{speaker(line.who)}</span>}
              <span className={n.words} data-kind={line.who === "note" ? "note" : undefined}>
                {line.words}
              </span>
            </p>
          ))}
        </div>
        {choices.length > 0 && (
          <div className={n.choices} data-faded={chat?.faded || undefined} role="group" aria-label={scene ? "Chime in, if you like" : "Your answer, if you like"}>
            {choices.map((choice, i) => (
              <button key={choice.to + choice.say} type="button" onClick={() => answer(choice)}>
                <span className={n.num} aria-hidden="true">
                  {i + 1}
                </span>
                {choice.say}
              </button>
            ))}
            <button type="button" className={n.hush} onClick={sayNothing}>
              {scene ? "stay out of it" : "say nothing"}
            </button>
          </div>
        )}
        <div className={n.actions}>
          <button type="button" className={n.action} onClick={eat}>
            {next}
          </button>
          {!chat && (
            <span className={n.talk}>
              <button type="button" className={n.action} onClick={talk}>
                {parked ? "pick the conversation back up" : "talk to the chef"}
              </button>
              {parked && (
                <button type="button" className={n.plain} aria-label="Let the conversation go" onClick={letGo}>
                  ×
                </button>
              )}
            </span>
          )}
          {view === "street" ? (
            <button type="button" className={n.action} data-soft onClick={sitDown}>
              take a seat inside
            </button>
          ) : (
            <button type="button" className={n.action} data-soft onClick={standUp}>
              step back outside
            </button>
          )}
          <button type="button" className={n.action} data-soft onClick={toggleQuiet}>
            do nothing
          </button>
        </div>
        <p className={n.objective}>{hint ? "Everything here can be touched. Nothing needs to be." : "Current objective: absolutely nothing."}</p>
      </div>

      {/* Nothing Mode: the whole interface steps away; this is the way back, and Esc or Q */}
      {quiet && (
        <div className={n.nothing}>
          <button type="button" className={n.plain} onClick={toggleQuiet}>
            back to the shop
          </button>
          {typeof document !== "undefined" && document.fullscreenEnabled && (
            <button type="button" className={n.plain} aria-pressed={full} onClick={fullscreen}>
              {full ? "smaller" : "full screen"}
            </button>
          )}
        </div>
      )}

      <Scene
        tall={tall}
        dish={plate}
        left={order?.left ?? 0}
        bite={order?.bite ?? 0}
        served={order?.served ?? 0}
        big={order?.big ?? false}
        chef={chef}
        talking={last?.who === "chef"}
        face={face}
        look={chat ? (scene ? "guest" : "you") : null}
        guest={guest}
        waiting={Boolean(parked) && !chat}
        tea={tea.level > 0.05}
        cat={cat}
        things={things}
        walkers={walkers}
        paused={paused}
        rung={rung}
        on={{
          chef: talk,
          stool: sitDown,
          boat: readBoat,
          notice: () => {
            poke("notice");
            speak(voice.say(POOLS.notices), { note: true, asked: true });
          },
          treat,
          bowl: eat,
          cat: pet,
          bell: ring,
          lantern: dimmer,
          menu: () => {
            poke("menu");
            setMenu(true);
          },
          sky: weather,
          note: readNote,
          duck: () => {
            const fussing = poke("duck");
            radio?.squeak();
            if (fussing) speak(voice.say(LINES.fidget));
            else maybe(DUCK_LINES, 0.5, 300);
          },
          sign: () => {
            poke("sign");
            speak("Bawal ang meeting dito. (No meetings past this point.)", { note: true, asked: true });
          },
          radio: toggleRadio,
        }}
      />
      <Rain amount={WET[sky]} frame={tall ? FRAME.tall : FRAME.wide} still={still || hold || view === "counter"} />
      {inside && (
        <Counter
          tall={tall}
          dish={plate}
          left={order?.left ?? 0}
          bite={order?.bite ?? 0}
          served={order?.served ?? 0}
          chef={chef}
          talking={last?.who === "chef"}
          face={face}
          look={chat ? "you" : null}
          cat={cat}
          hat={things.has("catHat")}
          guest={guest}
          waiting={Boolean(parked) && !chat}
          tea={{ level: tea.level, warm }}
          pouring={pouring}
          on={{ chef: talk, bowl: eat, menu: () => setMenu(true), stir, pour, sip, cat: pet, lamp: dimmer }}
        />
      )}

      <div className={n.intro} data-done={!intro || undefined} aria-hidden="true">
        <h2>THE MIDNIGHT NOODLE SHOP</h2>
        <p>
          No deadlines.
          <br />
          No meetings.
          <br />
          No architecture reviews.
        </p>
        <p>
          <em>Take a seat. You're not in a hurry.</em>
        </p>
      </div>

      {menu && (
        <div className={n.veil} onClick={() => setMenu(false)}>
          <div ref={card} className={n.menu} role="dialog" aria-modal="true" aria-label="The menu" onClick={(event) => event.stopPropagation()} onKeyDown={keepInMenu}>
            <h3>MENU</h3>
            <p className={n.sub}>Everything is free. It is a fictional noodle shop.</p>
            <ul>
              {MENU.map((item) => (
                <li key={item.id} data-secret={(item.secret && !secret) || undefined}>
                  <button type="button" onClick={() => choose(item.id)}>
                    <span className={n.name}>{item.name}</span>
                    <span className={n.price}>{item.price}</span>
                    <span className={n.about}>{item.note}</span>
                  </button>
                </li>
              ))}
            </ul>
            <p className={n.foot}>No substitutions. No stakeholders.</p>
          </div>
        </div>
      )}
    </div>
  );
}

const REMNANT = ["   ~    ~   ", " .________. ", "  \\ ≋≋≋≋ /  ", "   `----'   "].join("\n");

/** What /noodles leaves in the transcript: the shop while you're in it, a note after. */
export default function NoodleShop() {
  const { prefs } = useTerminal();
  const [open, setOpen] = useState(true);
  const [visit, setVisit] = useState<{ minutes: number; parting: string } | null>(null);
  const [since, setSince] = useState(() => Date.now());
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  const leave = useCallback(
    (parting: string) => {
      setOpen(false);
      setVisit({ minutes: Math.max(1, Math.round((Date.now() - since) / 60000)), parting });
      document.getElementById("prompt")?.focus({ preventScroll: true });
    },
    [since],
  );

  return (
    <>
      <div className={n.remnant}>
        <pre className={n.remnantArt} aria-hidden="true">
          {REMNANT}
        </pre>
        <div className={n.remnantText}>
          {visit ? (
            <>
              <P>
                You sat in the noodle shop for {visit.minutes === 1 ? "a minute" : `${visit.minutes} minutes`}. Nothing was accomplished. Good.
              </P>
              <P dim>The chef, as you left: “{visit.parting}”</P>
            </>
          ) : (
            <P dim>The Midnight Noodle Shop is open, full screen. Esc brings you back.</P>
          )}
          {!open && (
            <button
              type="button"
              className={s.cmd}
              onClick={() => {
                setSince(Date.now());
                setOpen(true);
              }}
            >
              sit down again
            </button>
          )}
        </div>
      </div>
      {open && mounted && createPortal(<Shop secret={prefs.effort === "forbidden" || prefs.unlocked.includes("forbidden")} onLeave={leave} />, document.body)}
    </>
  );
}

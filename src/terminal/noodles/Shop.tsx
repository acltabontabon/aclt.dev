import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { createPortal } from "react-dom";
import { isRecord, read, write } from "../../skills/lib/storage";
import { prefersReducedMotion } from "../art/motion";
import { useTerminal } from "../context";
import { P } from "../present";
import type { CatMood, ChefAct, Walker, WalkerKind } from "./Cast";
import { startRadio, STATIONS, type Radio } from "./fm";
import { LINES } from "./lines";
import { BITES, dish as dishOf, MENU } from "./menu";
import Rain from "./Rain";
import Scene, { FRAME } from "./Scene";
import type { DishId, EventId, Line, Sky, Speaker } from "./types";
import { beats, createVoice } from "./voice";
import n from "./noodles.module.css";
import s from "../terminal.module.css";

/**
 * /noodles: the Midnight Noodle Shop. A small place that goes on living
 * whether or not anyone does anything: the chef works, people walk past,
 * the weather changes its mind. Nothing here is a task.
 *
 * This file is the shop's clockwork (who does what, when, and what gets
 * said about it). The drawing is Scene.tsx, the words are lines.ts, the
 * sound is fm.ts.
 */

const KEY = "act.noodles";

interface Kept {
  visits: number;
  heard: string[];
  volume: number;
  station: string;
}

const FRESH: Kept = { visits: 0, heard: [], volume: 0.7, station: STATIONS[0].id };

function clean(raw: unknown): Kept | undefined {
  if (!isRecord(raw)) return undefined;
  return {
    visits: typeof raw.visits === "number" && raw.visits >= 0 ? Math.floor(raw.visits) : 0,
    heard: Array.isArray(raw.heard) ? raw.heard.filter((x): x is string => typeof x === "string").slice(-300) : [],
    volume: typeof raw.volume === "number" && raw.volume >= 0 && raw.volume <= 1 ? raw.volume : FRESH.volume,
    station: STATIONS.some((st) => st.id === raw.station) ? (raw.station as string) : FRESH.station,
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

interface Caption {
  id: number;
  who: Speaker | "note";
  words: string;
}

const WHO: Record<Caption["who"], string> = { chef: "chef", cat: "the cat", passer: "someone passing", you: "you", note: "" };

const between = (low: number, high: number) => low + Math.random() * (high - low);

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
  const tall = useTall();

  const [sky, setSky] = useState<Sky>(firstSky);
  const [lamp, setLamp] = useState(1);
  const [power, setPower] = useState(true);
  const [odd, setOdd] = useState(false);
  const [order, setOrder] = useState<Order | null>(null);
  const [chef, setChef] = useState<ChefAct>("rest");
  const [cat, setCat] = useState<{ spot: "counter" | "stool" | "street"; mood: CatMood }>({ spot: "counter", mood: "sleep" });
  const [things, setThings] = useState<ReadonlySet<string>>(() => new Set());
  const [walkers, setWalkers] = useState<Walker[]>([]);
  const [paused, setPaused] = useState<number | null>(null);
  const [rung, setRung] = useState(0);
  const [caption, setCaption] = useState<Caption | null>(null);
  const [menu, setMenu] = useState(false);
  const [intro, setIntro] = useState(true);
  // said once, to a first-time visitor, then never again
  const [hint, setHint] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [radio, setRadio] = useState<Radio | null>(null);
  const [station, setStation] = useState(kept.station);
  const [volume, setVolume] = useState(kept.volume);

  const root = useRef<HTMLDivElement>(null);
  const card = useRef<HTMLDivElement>(null);
  // what the clockwork needs to know right now, without being rebuilt every render
  const live = useRef({ sky, order, cat, chef, power, things, caption, menu, radio, tall });
  live.current = { sky, order, cat, chef, power, things, caption, menu, radio, tall };
  const timers = useRef(new Set<number>());
  const talk = useRef(0);
  const spoke = useRef(Date.now());
  const touched = useRef(Date.now());
  const acting = useRef(0);
  const busy = useRef(false);
  const ids = useRef(0);
  const pokes = useRef<Record<string, number[]>>({});
  const counts = useRef({ eats: 0, pets: 0, bells: 0, petting: 0 });
  const done = useRef(new Set<string>());

  const after = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  }, []);

  /** Put words on the screen: one remark, or an exchange a beat at a time. */
  const speak = useCallback(
    (line: Line, who?: "note") => {
      const token = ++talk.current;
      let at = 0;
      beats(line).forEach(([speaker, words], i) => {
        after(() => {
          if (talk.current === token) setCaption({ id: token * 10 + i, who: who ?? speaker, words });
        }, at);
        at += 1900 + words.length * 64;
      });
      after(() => {
        if (talk.current === token) setCaption(null);
      }, at + 300);
      spoke.current = Date.now() + at;
    },
    [after],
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
    after(() => live.current.radio?.clink(), 520);
    after(() => live.current.radio?.slurp(), 1240);
    counts.current.eats += 1;
    if (now.left === 1) maybe(LINES.emptied, 0.85, 2100);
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
    setCat((now) => ({ ...now, mood: "awake" }));
    after(() => {
      if (!mine()) return;
      setCat((now) => (now.mood === "gone" ? now : { ...now, mood: "purr" }));
      live.current.radio?.purr();
    }, 600);
    after(() => mine() && setCat((now) => (now.mood === "purr" ? { ...now, mood: Math.random() < 0.3 ? "stretch" : "sleep" } : now)), 4200);
    after(() => mine() && setCat((now) => (now.mood === "stretch" ? { ...now, mood: "sleep" } : now)), 6400);
    counts.current.pets += 1;
    maybe(LINES.cat, counts.current.pets === 1 ? 1 : 0.5, 900);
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
    speak(voice.say(LINES.notes), "note");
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
      return startRadio(station, volume, WET[live.current.sky], live.current.sky === "dawn");
    });
  }, [station, volume]);

  const retune = (step: number) => {
    const at = STATIONS.findIndex((st) => st.id === station);
    const next = STATIONS[(at + step + STATIONS.length) % STATIONS.length].id;
    setStation(next);
    radio?.tune(next);
  };

  // ——— the street ———

  const walk = useCallback(
    (kind: WalkerKind, stops = false): Walker => {
      const frame = live.current.tall ? FRAME.tall : FRAME.wide;
      const el = root.current;
      const scale = el ? Math.min(el.clientWidth / frame[2], el.clientHeight / frame[3]) : 1;
      const half = (el ? el.clientWidth / scale : frame[2]) / 2;
      const middle = frame[0] + frame[2] / 2;
      const bottom = frame[1] + frame[3] / 2 + (el ? el.clientHeight / scale : frame[3]) / 2;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const [left, right] = [middle - half - 130, middle + half + 130];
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
    [after],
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

  /** Something small and unimportant happens. */
  const happen = useCallback(() => {
    const now = live.current;
    const wet = WET[now.sky] > 0;
    const options: [string, number, () => void][] = [
      ["doze", 2, () => { act("doze", 15000); after(() => speak(voice.say(LINES.events.doze)), 15200); }],
      ["review", 2, () => { put("review", 48000); maybe(LINES.events.review, 1, 1300); }],
      ["catStool", now.cat.spot === "counter" && now.cat.mood === "sleep" ? 1.6 : 0, () => { moveCat("stool"); maybe(LINES.events.catStool, 1, 2600); }],
    ];
    if (!now.things.has("note")) options.push(["note", 3, () => put("note")]);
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
    if (!still) {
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

  // ——— the clockwork: one tick a second, and long stretches where nothing is due ———

  useEffect(() => {
    const due = { passer: between(5, 12), muse: between(20, 30), chef: between(7, 10), rare: between(45, 85), cat: between(210, 420) };
    let mused = 0;
    const tick = window.setInterval(() => {
      const now = live.current;
      if (document.hidden || now.menu) return;

      if (!still && (due.passer -= 1) <= 0) {
        const storm = now.sky === "storm";
        const roll = Math.random();
        walk(roll < 0.12 ? "bike" : roll < 0.3 ? "couple" : roll < 0.38 ? "child" : roll < 0.62 ? "clear" : "umbrella");
        due.passer = storm ? between(22, 60) : now.sky === "dawn" ? between(16, 44) : between(11, 36);
      }

      if ((due.muse -= 1) <= 0) {
        due.muse = between(26, 62);
        if (!now.caption && Date.now() - spoke.current > 10000) {
          const idle = Date.now() - touched.current > 150000;
          const roll = Math.random();
          // about one time in four he looks up, and decides against it
          if (roll > 0.26 || mused++ === 0) {
            if (now.order?.dish === "forbidden" && roll < 0.56) speak(voice.say(LINES.forbidden));
            else if (idle && roll < 0.58) speak(voice.say(LINES.still));
            else speak(voice.muse());
          }
        }
      }

      if ((due.chef -= 1) <= 0) {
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
    };
  }, [after, kept, speak, still, voice]);

  // remember only the visit count, the dial, and which lines have had their turn
  useEffect(() => {
    const save = () => write(KEY, { visits: kept.visits + 1, heard: voice.heard(), volume, station } satisfies Kept);
    save();
    return save;
  }, [kept, voice, volume, station]);

  // the sound never outlives the shop
  useEffect(() => () => radio?.stop(), [radio]);
  useEffect(() => radio?.weather(WET[sky], sky === "dawn"), [radio, sky]);
  useEffect(() => radio?.volume(volume), [radio, volume]);

  const leave = useCallback(() => {
    setLeaving(true);
    const parting = voice.say(LINES.leave) as string;
    window.setTimeout(() => onLeave(parting), still ? 0 : 450);
  }, [onLeave, still, voice]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      if (live.current.menu) {
        setMenu(false);
        root.current?.focus();
      } else leave();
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
            </div>
          )}
        </div>
      </div>

      <div className={n.below}>
        <div className={n.caption} role="status" aria-live="polite" onClick={() => { talk.current += 1; setCaption(null); }}>
          {caption && (
            <>
              {WHO[caption.who] && <span className={n.who}>{WHO[caption.who]}</span>}
              <span key={caption.id} className={n.words} data-kind={caption.who === "note" ? "note" : undefined}>
                {caption.words}
              </span>
            </>
          )}
        </div>
        <button type="button" className={n.action} onClick={eat}>
          {next}
        </button>
        <p className={n.objective}>{hint ? "Everything here can be touched. Nothing needs to be." : "Current objective: absolutely nothing."}</p>
      </div>

      <Scene
        tall={tall}
        dish={plate}
        left={order?.left ?? 0}
        bite={order?.bite ?? 0}
        served={order?.served ?? 0}
        big={order?.big ?? false}
        chef={chef}
        talking={caption?.who === "chef"}
        cat={cat}
        things={things}
        walkers={walkers}
        paused={paused}
        rung={rung}
        on={{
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
            else maybe(LINES.events.duck, 0.4, 300);
          },
          sign: () => {
            poke("sign");
            speak("Bawal ang meeting dito. (No meetings past this point.)", "note");
          },
          radio: toggleRadio,
        }}
      />
      <Rain amount={WET[sky]} frame={tall ? FRAME.tall : FRAME.wide} still={still} />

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

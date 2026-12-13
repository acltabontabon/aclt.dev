import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { isRecord, read, write } from "../../skills/lib/storage";
import { prefersReducedMotion } from "../art/motion";
import { P } from "../present";
import { EXPRESSION, PAINTINGS, type Expression, type ShotId, type Who } from "./art";
import { createPlaylist, type Playlist, type Script, type Speaker, type Step } from "./director";
import { LAYERS, startRadio, STATIONS, type Layer, type Mix, type Radio } from "./fm";
import { LINES } from "./lines";
import { SEATS, type Seat } from "./places";
import { REGULARS, speaker } from "./regulars";
import Stage, { type OnStage } from "./Stage";
import type { EventId, Face, Line, RegularId, Sky } from "./types";
import { beats, createVoice } from "./voice";
import n from "./noodles.module.css";
import s from "../terminal.module.css";

/**
 * /noodles: the Midnight Noodle Shop. A small place in a large, sleeping
 * city, where the visitor is not the protagonist. People come in out of
 * the rain, the chef cooks, they talk about their lives (or don't), they
 * eat, they leave. The rain goes on. Nobody asks the visitor anything.
 *
 * This file keeps time. It runs the director's scenes (director.ts,
 * stories/), chooses which painting to show (art.ts, drawn by Stage.tsx),
 * brings people's portraits on when they talk, and keeps the weather and
 * the radio going. Time only passes while the tab is visible and not
 * paused.
 */

const KEY = "act.noodles";

type Dialogue = "box" | "subtitles" | "off";

interface Kept {
  visits: number;
  heard: string[];
  volume: number;
  station: string;
  /** Ids of scenes already watched, so new ones come first. */
  stories: string[];
  /** How far along each regular's small story is. */
  met: Partial<Record<RegularId, number>>;
  mix: Mix;
  awake: boolean;
  dialogue: Dialogue;
  big: boolean;
  fixed: boolean;
}

const FRESH: Kept = { visits: 0, heard: [], volume: 0.7, station: STATIONS[0].id, stories: [], met: {}, mix: {}, awake: false, dialogue: "box", big: false, fixed: false };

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
    dialogue: raw.dialogue === "subtitles" || raw.dialogue === "off" ? raw.dialogue : "box",
    big: raw.big === true,
    fixed: raw.fixed === true,
  };
}

/** How much rain each sky drops on the paintings, and into the radio. */
const WET: Record<Sky, number> = { rain: 0.85, clear: 0, storm: 2, dawn: 0 };

function firstSky(): Sky {
  const hour = new Date().getHours();
  const roll = Math.random();
  if (hour >= 5 && hour < 8 && roll < 0.6) return "dawn";
  if (roll < 0.74) return "rain";
  if (roll < 0.88) return "clear";
  return "storm";
}

/** A line on screen. */
interface Said {
  id: number;
  who: Speaker | "passer";
  words: string;
}

const between = (low: number, high: number) => low + Math.random() * (high - low);
const chance = (p: number) => Math.random() < p;
const pickOf = <T,>(items: readonly T[]) => items[Math.floor(Math.random() * items.length)];

/** Long enough to read without hurrying. */
const readTime = (words: string) => Math.max(2.6, 1.8 + words.length * 0.064);

/** The words: a quiet box with the speaker's name, plain subtitles, or nothing at all. */
function Words({ said, narration, mode, big, side }: { said: Said | null; narration: { id: number; words: string } | null; mode: Dialogue; big: boolean; side: "left" | "right" | "middle" }) {
  if (mode === "off") return null;
  const label = said ? speaker(said.who) : "";
  return (
    <div className={n.words} data-big={big || undefined} data-mode={mode} aria-live="polite">
      {said && (
        <p key={said.id} className={n.line} data-side={side}>
          {label && <span className={n.who}>{label}</span>}
          <span className={n.spoken}>{said.words}</span>
        </p>
      )}
      {narration && (
        <p key={`n${narration.id}`} className={n.narration}>
          {narration.words}
        </p>
      )}
    </div>
  );
}

function Shop({ onLeave }: { onLeave: (parting: string) => void }) {
  const still = useMemo(prefersReducedMotion, []);
  const kept = useMemo(() => read(KEY, FRESH, clean), []);
  const voice = useMemo(() => createVoice(kept.heard), [kept]);

  const [sky, setSky] = useState<Sky>(firstSky);
  const [shot, setShot] = useState<ShotId>("street");
  const [cast, setCast] = useState<OnStage[]>([]);
  const [said, setSaid] = useState<Said | null>(null);
  const [narration, setNarration] = useState<{ id: number; words: string } | null>(null);
  const [intro, setIntro] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [dim, setDim] = useState(false);
  const [paused, setPaused] = useState(false);
  const [calm, setCalm] = useState(false);
  const [full, setFull] = useState(false);
  const [panel, setPanel] = useState<"sound" | "words" | null>(null);
  const [dialogue, setDialogue] = useState<Dialogue>(kept.dialogue);
  const [big, setBig] = useState(kept.big);
  const [fixed, setFixed] = useState(kept.fixed);
  const [radio, setRadio] = useState<Radio | null>(null);
  const [station, setStation] = useState(kept.station);
  const [volume, setVolume] = useState(kept.volume);
  const [mix, setMix] = useState<Mix>(kept.mix);
  const [awake, setAwake] = useState(kept.awake);
  const [playlist, setPlaylist] = useState<Playlist | null>(null);

  const root = useRef<HTMLDivElement>(null);
  const live = useRef({ sky, radio, paused, fixed, shot, dialogue });
  live.current = { sky, radio, paused, fixed, shot, dialogue };
  const timers = useRef(new Set<number>());
  const ids = useRef(0);
  const lastCut = useRef(0);
  const floor = useRef(false);
  /** A scene is playing: the wandering camera keeps still until it's over. */
  const scene = useRef(false);
  const alive = useRef(true);
  const arrived = useRef(Date.now());
  const done = useRef(new Set<string>());
  // who is at the counter: the paintings show the room; the director still needs to know
  const seats = useRef<Partial<Record<Seat, RegularId>>>({});

  const after = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(() => {
      timers.current.delete(id);
      fn();
    }, ms);
    timers.current.add(id);
  }, []);

  // the scenes are a chunk of their own, fetched once the shop is on screen
  useEffect(() => {
    let open = true;
    void import("./stories/scripts").then(({ SCRIPTS }) => open && setPlaylist(createPlaylist(SCRIPTS, kept.stories, kept.met)));
    return () => {
      open = false;
    };
  }, [kept]);

  // ——— time that only passes while someone could be watching ———

  const sleep = useCallback(
    (seconds: number) =>
      new Promise<void>((resolve) => {
        let left = seconds * 1000;
        const tick = window.setInterval(() => {
          if (!alive.current) {
            window.clearInterval(tick);
            resolve();
            return;
          }
          if (live.current.paused || document.hidden) return;
          left -= 200;
          if (left <= 0) {
            window.clearInterval(tick);
            resolve();
          }
        }, 200);
      }),
    [],
  );

  // ——— the camera ———

  /** Ask for a shot. The fixed camera stays in the room; otherwise each shot is held a good while. */
  const frame = useCallback((next: ShotId, soon = false) => {
    const now = live.current;
    if (now.fixed && PAINTINGS[next].place !== "in") return;
    if (now.shot === next) return;
    if (Date.now() - lastCut.current < (soon ? 9000 : 22000)) return;
    lastCut.current = Date.now();
    setShot(next);
  }, []);

  useEffect(() => {
    if (fixed) setShot("room");
  }, [fixed]);

  // ——— people ———

  const present = () => new Set(Object.values(seats.current).filter((who): who is RegularId => Boolean(who)));
  const freeSeats = () => SEATS.filter((seat) => !seats.current[seat]);
  const seatOf = (who: RegularId) => SEATS.find((seat) => seats.current[seat] === who);

  /** Bring someone's portrait on (or change their face). */
  const onStage = (who: Who, expression: Expression = "neutral", speaking = false) =>
    setCast((now) => {
      const others = now.filter((person) => person.who !== who).map((person) => ({ ...person, speaking: false }));
      return [...others, { who, expression, speaking }];
    });
  const offStage = (who?: Who) => setCast((now) => (who ? now.filter((person) => person.who !== who) : []));

  const arrive = async (who: RegularId, halfway = false) => {
    const free = freeSeats();
    if (!free.length) return false;
    seats.current = { ...seats.current, [pickOf(free)]: who };
    if (halfway) return true;
    // the door: someone comes in out of the rain
    frame(chance(0.5) ? "front" : "street", true);
    live.current.radio?.steps();
    await sleep(still ? 1 : 7);
    frame("room", true);
    return true;
  };

  const leave = async (who: RegularId) => {
    live.current.radio?.clink();
    offStage(who);
    await sleep(2);
    const seat = seatOf(who);
    if (seat) {
      const next = { ...seats.current };
      delete next[seat];
      seats.current = next;
    }
    live.current.radio?.steps();
    // and out into the rain, if the camera is free to follow
    if (chance(0.4)) frame("street");
  };

  /** One line at a time: nobody talks over anybody. */
  const speak = async (who: Speaker | "passer", words: string, face?: Face) => {
    while (floor.current && alive.current) await sleep(0.4);
    floor.current = true;
    const id = ++ids.current;
    if (who !== "cat" && who !== "passer") onStage(who, face ? EXPRESSION[face] : "neutral", true);
    setSaid({ id, who, words });
    await sleep(live.current.dialogue === "off" ? Math.min(2.6, readTime(words)) : readTime(words));
    setSaid((now) => (now?.id === id ? null : now));
    setCast((now) => now.map((person) => ({ ...person, speaking: false, expression: person.who === "chef" ? "neutral" : person.expression })));
    floor.current = false;
    await sleep(0.8);
  };

  const narrate = async (words: string) => {
    const id = ++ids.current;
    setNarration({ id, words });
    await sleep(readTime(words) * 1.35 + 1);
    setNarration((now) => (now?.id === id ? null : now));
    await sleep(1.2);
  };

  /** Run one scene to its end; whoever is in it stays a while, eats, and goes. */
  const perform = async (script: Script) => {
    const cast = new Set<RegularId>();
    let talking = false;
    scene.current = true;
    for (const step of script.steps as Step[]) {
      if (!alive.current) return;
      switch (step.do) {
        case "enter":
        case "seated":
          if (!(await arrive(step.who, step.do === "seated"))) {
            scene.current = false;
            return;
          }
          cast.add(step.who);
          break;
        case "order":
          // the chef cooks; the kitchen, then the bowl
          if (chance(0.5)) frame("kitchen", true);
          live.current.radio?.pour();
          await sleep(between(6, 10));
          live.current.radio?.clink();
          if (chance(0.35)) frame("bowl", true);
          await sleep(2);
          break;
        case "say":
          if (!talking) {
            talking = true;
            frame("room", true);
          }
          await speak(step.who, step.words, step.face);
          break;
        case "narrate":
          await narrate(step.words);
          break;
        case "pose":
          await sleep(step.seconds);
          break;
        case "chef":
          if (step.face) onStage("chef", EXPRESSION[step.face]);
          await sleep(step.seconds);
          break;
        case "extra":
          // another egg, or tea, set down without a word
          frame("bowl", true);
          live.current.radio?.[step.what === "tea" ? "tea" : "clink"]();
          await sleep(3);
          break;
        case "wait":
          await sleep(step.seconds);
          break;
        case "effect":
          await sleep(1);
          break;
        case "shot": {
          const target: Record<typeof step.on, ShotId> = { speaker: "room", room: "room", window: "window", cat: "window", street: "street", bowl: "bowl" };
          frame(target[step.on], true);
          break;
        }
      }
    }
    // the talking is done: the portraits go, the room is just a room with people eating in it
    await sleep(2.5);
    offStage();
    scene.current = false;
    if (talking) after(() => frame(chance(0.5) ? "busy" : "bowl"), 3000);
    const [low, high] = script.linger ?? [40, 90];
    for (const who of cast) {
      void (async () => {
        await sleep(between(low, high));
        await leave(who);
      })();
    }
  };

  /** Someone who comes in alone, eats, and goes, without a word. The shop's background. */
  const passThrough = async (halfway = false) => {
    const regulars: RegularId[] = ["solo", "quiet", "office", "nurse", "elder", "student", "rider"];
    const here = present();
    const who = pickOf(regulars.filter((r) => !here.has(r)));
    if (!who || !(await arrive(who, halfway))) return;
    await sleep(between(90, 220));
    await leave(who);
  };

  /** A line from the older pools, minus anything addressed to a visitor who isn't being addressed. */
  const remark = async (pool: readonly Line[], who: "chef" | "passer" = "chef") => {
    for (let tries = 0; tries < 4; tries++) {
      const line = voice.say(pool);
      const parts = beats(line);
      if (parts.some(([speakerOf]) => speakerOf === "you")) continue;
      for (const [speakerOf, words] of parts) await speak(speakerOf === "chef" ? who : speakerOf === "cat" ? "cat" : "passer", words);
      offStage("chef");
      return;
    }
  };

  /** Something small happens, usually without comment. */
  const happen = async () => {
    const now = live.current;
    const options: [string, number, () => Promise<void> | void][] = [
      ["note", 1.5, async () => {
        frame("bowl", true);
        await sleep(3);
        await narrate(`Someone left a note on the counter. It says: “${voice.say(LINES.notes) as string}”`);
      }],
      ["outage", 0.6, async () => {
        setDim(true);
        await sleep(between(20, 30));
        setDim(false);
      }],
      ["passer", 1.4, async () => {
        frame("street", true);
        await sleep(6);
        const event = pickOf<EventId>(["directions", "oneNoodle", "peek", "distributed"]);
        await remark(LINES.events[event]);
      }],
      ["window", 1.6, () => frame("window")],
      ["kitchen", 1.2, () => frame("kitchen")],
    ];
    if (now.sky === "clear") options.push(["moon", 0.8, () => frame("street")]);
    let open = options.filter(([name]) => !done.current.has(name));
    if (!open.length) {
      done.current.clear();
      open = options;
    }
    let roll = Math.random() * open.reduce((sum, [, weight]) => sum + weight, 0);
    const [name, , run] = open.find(([, weight]) => (roll -= weight) <= 0) ?? open[0];
    done.current.add(name);
    await run();
  };

  /** The night moves on: rain eases or returns, and after a long while, dawn. */
  const drift = () => {
    const now = live.current;
    const stayed = Date.now() - arrived.current;
    let next: Sky = now.sky;
    const roll = Math.random();
    if (stayed > 50 * 60000 && now.sky !== "dawn" && roll < 0.5) next = "dawn";
    else if (now.sky === "rain") next = roll < 0.4 ? "clear" : now.sky;
    else if (now.sky === "storm") next = roll < 0.7 ? "rain" : now.sky;
    else if (now.sky === "clear") next = roll < 0.35 ? "rain" : now.sky;
    setSky(next);
  };

  const hands = useRef({ perform, passThrough, happen, remark, drift, frame });
  hands.current = { perform, passThrough, happen, remark, drift, frame };

  // ——— the director: a scene, then a good while of nothing in particular ———

  useEffect(() => {
    if (!playlist) return;
    const run = async () => {
      // someone is already at the counter when we arrive
      void hands.current.passThrough(true);
      await sleep(still ? 2 : 12);
      setIntro(false);
      hands.current.frame("busy", true);
      await sleep(between(25, 45));
      while (alive.current) {
        const script = playlist.next(live.current.sky, freeSeats().length, present());
        if (script) await hands.current.perform(script);
        await sleep(between(50, 130));
        if (chance(0.3) && freeSeats().length > 1) void hands.current.passThrough();
      }
    };
    void run();
    // eslint-disable-next-line react-hooks/exhaustive-deps -- the director starts once, when the scenes have arrived
  }, [playlist]);

  // the background: small events, the chef talking to nobody, the camera wandering when nothing is said
  useEffect(() => {
    let stop = false;
    const loop = async () => {
      await sleep(40);
      while (!stop && alive.current) {
        await sleep(between(30, 60));
        if (stop) return;
        const quiet = !floor.current && !scene.current;
        const roll = Math.random();
        if (roll < 0.25 && quiet) await hands.current.happen();
        else if (roll < 0.33 && quiet && !present().size) await hands.current.remark(LINES.musings[pickOf(["quiet", "engineer", "corporate", "unhinged", "everyday"] as const)]);
        if (quiet && chance(0.5)) {
          const someone = present().size > 0;
          hands.current.frame(pickOf<ShotId>(someone ? ["busy", "busy", "bowl", "window", "kitchen", "front", "street"] : ["room", "window", "street", "front", "kitchen"]));
        }
      }
    };
    void loop();
    const weather = window.setInterval(() => !document.hidden && !live.current.paused && chance(0.5) && hands.current.drift(), 9 * 60000);
    return () => {
      stop = true;
      window.clearInterval(weather);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- one loop for the life of the shop
  }, []);

  // ——— coming and going ———

  useEffect(() => {
    alive.current = true;
    root.current?.focus();
    const previous = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const pending = timers.current;
    after(() => setIntro(false), still ? 3000 : 9000);
    return () => {
      alive.current = false;
      document.body.style.overflow = previous;
      pending.forEach((id) => window.clearTimeout(id));
      pending.clear();
    };
  }, [after, still]);

  // remember only the visit count, the settings, and which lines and scenes have had their turn
  useEffect(() => {
    const save = () =>
      write(KEY, {
        visits: kept.visits + 1,
        heard: voice.heard(),
        volume,
        station,
        stories: playlist?.seen() ?? kept.stories,
        met: playlist?.met() ?? kept.met,
        mix,
        awake,
        dialogue,
        big,
        fixed,
      } satisfies Kept);
    save();
    return save;
  }, [kept, voice, volume, station, playlist, mix, awake, dialogue, big, fixed, said]);

  // ——— sound ———

  const toggleRadio = useCallback(() => {
    setRadio((now) => {
      if (now) {
        now.stop();
        setPanel(null);
        return null;
      }
      const started = startRadio(station, volume, WET[live.current.sky], live.current.sky === "dawn", mix, awake);
      started?.inside(PAINTINGS[live.current.shot].place !== "out");
      setPanel("sound");
      return started;
    });
  }, [station, volume, mix, awake]);

  const retune = (step: number) => {
    const at = STATIONS.findIndex((st) => st.id === station);
    const next = STATIONS[(at + step + STATIONS.length) % STATIONS.length].id;
    setStation(next);
    radio?.tune(next);
  };

  useEffect(() => () => radio?.stop(), [radio]);
  useEffect(() => radio?.weather(WET[sky], sky === "dawn"), [radio, sky]);
  useEffect(() => radio?.volume(volume), [radio, volume]);
  useEffect(() => radio?.blend(mix), [radio, mix]);
  useEffect(() => radio?.background(awake), [radio, awake]);
  // inside, the rain is on the glass and the street further off
  useEffect(() => radio?.inside(PAINTINGS[shot].place !== "out"), [radio, shot]);

  // ——— the controls step back while you watch ———

  useEffect(() => {
    let timer = 0;
    const wake = () => {
      setCalm(false);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => setCalm(true), 4200);
    };
    wake();
    window.addEventListener("pointermove", wake);
    window.addEventListener("keydown", wake);
    window.addEventListener("pointerdown", wake);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("pointermove", wake);
      window.removeEventListener("keydown", wake);
      window.removeEventListener("pointerdown", wake);
    };
  }, []);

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

  const leaveShop = useCallback(() => {
    setLeaving(true);
    const parting = voice.say(LINES.leave) as string;
    window.setTimeout(() => onLeave(parting), still ? 0 : 450);
  }, [onLeave, still, voice]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        if (panel) setPanel(null);
        else leaveShop();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || (event.target as HTMLElement).tagName === "INPUT") return;
      if (event.key === " " && (event.target as HTMLElement).tagName !== "BUTTON") {
        event.preventDefault();
        setPaused((now) => !now);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [leaveShop, panel]);

  const playing = STATIONS.find((st) => st.id === station) ?? STATIONS[0];
  const side = !said || said.who === "passer" || said.who === "cat" ? "middle" : said.who === "chef" ? "right" : "left";

  return (
    <div
      ref={root}
      className={n.shop}
      data-sky={sky}
      data-dim={dim || undefined}
      data-hold={paused || undefined}
      data-calm={calm || undefined}
      data-leaving={leaving || undefined}
      role="dialog"
      aria-modal="true"
      aria-label="The Midnight Noodle Shop. Life happens here; you can just watch. Press Escape to go back to the terminal."
      tabIndex={-1}
      onPointerDown={() => setIntro(false)}
    >
      <Stage shot={shot} sky={sky} wet={WET[sky]} still={still || paused} cast={dialogue === "box" ? cast : []} />

      <div className={n.bar}>
        <button type="button" className={n.plain} onClick={leaveShop}>
          ← back to civilization
        </button>
        <span className={n.where} aria-hidden="true">
          act. / somewhere outside production
        </span>
        <div className={n.tools}>
          <button type="button" className={n.plain} aria-pressed={Boolean(radio)} onClick={toggleRadio}>
            {radio ? "♪ on" : "♪ sound"}
          </button>
          {radio && (
            <button type="button" className={n.plain} aria-expanded={panel === "sound"} aria-label="Sound settings" onClick={() => setPanel((now) => (now === "sound" ? null : "sound"))}>
              ···
            </button>
          )}
          <button type="button" className={n.plain} aria-expanded={panel === "words"} onClick={() => setPanel((now) => (now === "words" ? null : "words"))}>
            Aa
          </button>
          <button type="button" className={n.plain} aria-pressed={fixed} onClick={() => setFixed((now) => !now)}>
            {fixed ? "◻ stay inside" : "◈ cinematic"}
          </button>
          <button type="button" className={n.plain} aria-pressed={paused} onClick={() => setPaused((now) => !now)}>
            {paused ? "▸ resume" : "❚❚ pause"}
          </button>
          {typeof document !== "undefined" && document.fullscreenEnabled && (
            <button type="button" className={n.plain} aria-pressed={full} aria-label="Full screen" onClick={fullscreen}>
              ⤢
            </button>
          )}
        </div>
      </div>

      {panel === "sound" && radio && (
        <div className={n.panel} role="group" aria-label="Noodle FM">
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
          <div className={n.mixer}>
            {LAYERS.map(([layer, name]) => (
              <label key={layer}>
                {name}
                <input type="range" min="0" max="1.6" step="0.05" value={mix[layer] ?? 1} onChange={(event) => setMix((now) => ({ ...now, [layer as Layer]: Number(event.target.value) }))} />
              </label>
            ))}
            <button type="button" className={n.plain} onClick={() => setMix({})}>
              as the station plays it
            </button>
          </div>
          <label className={n.check}>
            <input type="checkbox" checked={awake} onChange={(event) => setAwake(event.target.checked)} />
            keep playing in a background tab
          </label>
        </div>
      )}
      {panel === "words" && (
        <div className={n.panel} role="group" aria-label="What people say">
          {(
            [
              ["box", "with the people saying it"],
              ["subtitles", "just the words"],
              ["off", "no words, just the shop"],
            ] as const
          ).map(([mode, label]) => (
            <label key={mode} className={n.check}>
              <input type="radio" name="dialogue" checked={dialogue === mode} onChange={() => setDialogue(mode)} />
              {label}
            </label>
          ))}
          <label className={n.check}>
            <input type="checkbox" checked={big} onChange={(event) => setBig(event.target.checked)} />
            larger text
          </label>
        </div>
      )}

      <Words said={said} narration={narration} mode={dialogue} big={big} side={side} />

      <p className={n.motto} aria-hidden="true">
        Life happens here. You can just watch.
      </p>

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
      {paused && <p className={n.held}>paused. Space or ▸ to carry on.</p>}
    </div>
  );
}

const REMNANT = ["   ~    ~   ", " .________. ", "  \\ ≋≋≋≋ /  ", "   `----'   "].join("\n");

/** What /noodles leaves in the transcript: the shop while you're in it, a note after. */
export default function NoodleShop() {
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
      {open && mounted && createPortal(<Shop onLeave={leave} />, document.body)}
    </>
  );
}

import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { copyText, reducedMotion, useMounted, useNow } from "../hooks";
import { MONTH_NAMES } from "../lib/days";
import { isoWithOffset, UNIT_NAME, wallUtc } from "../lib/epoch";
import { useStored } from "../lib/storage";
import { findPlace, type Place } from "../timezone/cities";
import { DAY, formatOffset, hhmm, HOUR, localZone, MINUTE, offsetMinutes, transitionWalls, wallDay, wallTime, type Resolution } from "../timezone/zones";
import { Top } from "../ui";
import { Atlas } from "./Atlas";
import {
  arrange,
  cleanSettings,
  Clockwork,
  DEFAULTS,
  DURATIONS,
  leastBad,
  nextWindow,
  nudge,
  readOpening,
  readTyped,
  resolveIn,
  shortLabel,
  stampInstant,
  STEP,
  verdict,
  type Settings,
  type Spot,
} from "./moment";
import { Rows, type RowView } from "./Rows";
import { sunNear } from "./sun";
import { caption, fromNow, offsetFrom, sayNever, sayNudge, sayVerdict, sunLine } from "./words";
import { Dials } from "./Dials";
import c from "./meanwhile.module.css";

const hourOf = (w: { hour: number; minute: number }) => w.hour + w.minute / 60;

/**
 * Meanwhile, Elsewhere. One moment, seen from the places the visitor cares
 * about: the Earth as the sun lights it right now, each place's day hanging
 * under it as a thread, and the moment as the spine they all cross. Time is
 * moved by hand, by dragging the daylight or the threads; meeting hours are
 * simply the columns where everyone's thread is full.
 *
 * The arithmetic is the zones' (timezone/zones.ts) and the sun's (sun.ts);
 * what is said about people is only ever about the hours set below.
 */

const DAY_NAMES = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const SHORT = ["SUN", "MON", "TUE", "WED", "THU", "FRI", "SAT"];
const SNAP = 5 * MINUTE;

const hourText = (h: number) => `${String(Math.floor(h)).padStart(2, "0")}:${h % 1 ? "30" : "00"}`;
const durationText = (m: number) => (m < 60 ? `${m}-minute` : m === 60 ? "1-hour" : m % 60 === 0 ? `${m / 60}-hour` : `${Math.floor(m / 60)}½-hour`);

function moveFirst(spots: Spot[], key: string | null): Spot[] {
  if (!key) return spots;
  const i = spots.findIndex((s) => s.place.key === key);
  if (i <= 0) return spots;
  return [spots[i], ...spots.slice(0, i), ...spots.slice(i + 1)];
}

function gapNote(r: Resolution, place: string, zone: string): ReactNode {
  if (r.kind === "gap") {
    const w = transitionWalls(r.transition);
    return `That time doesn't happen in ${place}: the clocks jump from ${w.from} to ${w.to}. Showing ${hhmm(wallTime(zone, r.ms))} instead.`;
  }
  if (r.kind === "overlap") {
    const w = transitionWalls(r.transition);
    return `That time happens twice in ${place}, as the clocks go back from ${w.from} to ${w.to}. Showing the first.`;
  }
  return null;
}

export default function MeanwhileView({ args }: SkillViewProps) {
  const { depth } = useBlock();
  const mounted = useMounted();
  const opening = useMemo(() => readOpening(args), [args]);
  const [settings, setSettings] = useStored<Settings>("act.tz", DEFAULTS, cleanSettings);
  // places named in the command are this block's own until the list is edited
  const [session, setSession] = useState<string[] | null>(opening.places.length ? opening.places.map((p) => p.key) : null);
  const [lead, setLead] = useState<string | null>(null);
  const hereZone = mounted ? localZone() : null;

  const keys = session ?? settings.places;
  const spots = useMemo(() => {
    const places = keys.map((k) => findPlace(k)).filter((p): p is Place => p !== undefined);
    return moveFirst(arrange(places, hereZone, opening.time !== undefined && session !== null), lead);
  }, [keys, hereZone, opening.time, session, lead]);
  const zones = useMemo(() => spots.map((s) => s.place.zone), [spots]);
  const clock = useMemo(() => new Clockwork(settings), [settings]);

  const now = useNow(15_000, mounted);
  const [moment, setMoment] = useState<number | null>(null);
  const [note, setNote] = useState<ReactNode>(null);
  const [touched, setTouched] = useState(false);
  const [pointed, setPointed] = useState<number | null>(null);
  const instant = now === null ? null : (moment ?? now);
  const live = moment === null;

  // ───────── moving through time ─────────

  const glideFrame = useRef(0);
  const stopGlide = () => {
    cancelAnimationFrame(glideFrame.current);
    glideFrame.current = 0;
  };
  useEffect(() => stopGlide, []);
  const glide = useCallback(
    (target: number | "now") => {
      stopGlide();
      const from = moment ?? Date.now();
      const to = target === "now" ? Date.now() : target;
      const done = () => setMoment(target === "now" ? null : target);
      if (reducedMotion() || Math.abs(to - from) < MINUTE) return done();
      const t0 = performance.now();
      const ms = Math.min(1100, 450 + Math.sqrt(Math.abs(to - from) / HOUR) * 160);
      const step = () => {
        const p = Math.min(1, (performance.now() - t0) / ms);
        const e = p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
        if (p >= 1) {
          glideFrame.current = 0;
          return done();
        }
        setMoment(from + (to - from) * e);
        glideFrame.current = requestAnimationFrame(step);
      };
      glideFrame.current = requestAnimationFrame(step);
    },
    [moment],
  );

  const raw = useRef(0);
  const onScrub = useCallback(
    (delta: number, phase: "start" | "move" | "end") => {
      if (phase === "start") {
        stopGlide();
        raw.current = moment ?? Date.now();
        setTouched(true);
        setNote(null);
        return;
      }
      if (phase === "move") {
        raw.current += delta;
        setMoment(Math.round(raw.current / SNAP) * SNAP);
        return;
      }
      // let go close enough to now, and it's now again
      if (Math.abs(raw.current - Date.now()) < 3 * MINUTE) setMoment(null);
    },
    [moment],
  );

  const shift = (ms: number) => {
    stopGlide();
    setTouched(true);
    setNote(null);
    setMoment((m) => Math.round(((m ?? Date.now()) + ms) / STEP) * STEP);
  };
  const onKey = (event: KeyboardEvent<HTMLElement>) => {
    // Alt+Arrow and Cmd+Arrow are the browser's own (back, forward)
    if (event.altKey || event.metaKey || event.ctrlKey) return;
    const big = event.shiftKey;
    const actions: Record<string, () => void> = {
      ArrowRight: () => shift(big ? HOUR : STEP),
      ArrowUp: () => shift(big ? HOUR : STEP),
      ArrowLeft: () => shift(-(big ? HOUR : STEP)),
      ArrowDown: () => shift(-(big ? HOUR : STEP)),
      PageUp: () => shift(DAY),
      PageDown: () => shift(-DAY),
      Home: () => glide("now"),
      End: () => glide("now"),
    };
    const action = actions[event.key];
    if (!action) return;
    event.preventDefault();
    action();
  };

  // ───────── where the block starts ─────────

  const started = useRef(false);
  useEffect(() => {
    if (!mounted || started.current || spots.length === 0) return;
    started.current = true;
    const t = Date.now();
    if (opening.stamp) setMoment(stampInstant(opening.stamp));
    else if (opening.time || opening.date) {
      const r = resolveIn(spots[0].place.zone, t, opening.time, opening.date);
      setMoment(r.ms);
      setNote(gapNote(r, spots[0].place.label, spots[0].place.zone));
    } else if (opening.mode === "meeting" && spots.length > 1) {
      const next = nextWindow(clock, zones, t);
      if (next !== undefined && next - t > STEP) setMoment(next);
    }
  }, [mounted, spots, opening, clock, zones]);

  // ───────── the places ─────────

  const keep = (next: string[]) => {
    setSession(next);
    setSettings((s) => ({ ...s, places: next }));
  };
  const listed = () => spots.filter((s) => !s.here || keys.includes(s.place.key)).map((s) => s.place.key);
  const onAdd = (text: string): string | null => {
    const place = findPlace(text);
    if (!place) return `"${text.trim()}" isn't a place this knows. Try a city, Europe/Paris or UTC+8.`;
    if (spots.some((s) => s.place.key === place.key)) return `${place.label} is already here.`;
    if (spots.length >= 12) return "Twelve places is plenty. Remove one first.";
    keep([...listed(), place.key]);
    return null;
  };
  const onRemove = (key: string) => {
    if (lead === key) setLead(null);
    const spot = spots.find((s) => s.place.key === key);
    // the visitor's own zone isn't in the list; it simply stops being shown
    if (spot?.here && !keys.includes(key)) {
      keep(listed());
      return;
    }
    keep(keys.filter((k) => k !== key));
  };
  const onTime = (index: number, text: string): string | null => {
    const spot = spots[index];
    if (!spot || instant === null) return null;
    const read = readTyped(text, spot.place.zone, instant);
    if ("error" in read) return read.error;
    stopGlide();
    setTouched(true);
    setMoment(read.resolution.ms);
    setNote(gapNote(read.resolution, spot.place.label, spot.place.zone));
    return null;
  };

  // ───────── what each place is having ─────────

  const lon0 = useMemo(() => {
    const first = spots[0];
    if (!first) return 0;
    if (first.at) return first.at[1];
    // no city: centre on the meridian its clock keeps
    return now === null ? 0 : (offsetMinutes(first.place.zone, now) / 60) * 15;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [spots, now === null]);

  const rows: RowView[] = useMemo(() => {
    if (instant === null) {
      return spots.map((s) => ({ key: s.place.key, name: shortLabel(s.place), date: "", offset: "", time: "··:··", caption: "", facts: "", here: Boolean(s.here) }));
    }
    const homeZone = spots[0]?.place.zone ?? "UTC";
    const home = wallTime(homeZone, instant);
    const homeOffset = offsetMinutes(homeZone, instant);
    const said = new Set<string>();
    return spots.map((s, i) => {
      const zone = s.place.zone;
      const w = wallTime(zone, instant);
      const sun = s.at ? sunNear(instant, s.at[0], s.at[1]) : undefined;
      const offset = offsetMinutes(zone, instant);
      const say = (line: string) => (said.add(line), line);
      const facts = [sunLine(sun, (ms) => wallTime(zone, ms)), depth >= 2 ? formatOffset(offset) : ""].filter(Boolean).join(" · ");
      return {
        key: s.place.key,
        name: shortLabel(s.place),
        date: `${SHORT[w.weekday]} ${w.day}`,
        offset: offsetFrom(offset - homeOffset),
        time: hhmm(w),
        caption: say(caption({ key: s.place.key, wall: w, delta: wallDay(w) - wallDay(home), first: i === 0, sun, ms: instant, taken: said })),
        facts,
        sky: sun
          ? {
              rise: sun.today.rise === undefined ? undefined : hourOf(wallTime(zone, sun.today.rise)),
              set: sun.today.set === undefined ? undefined : hourOf(wallTime(zone, sun.today.set)),
              now: hourOf(w),
              polar: sun.polar,
            }
          : undefined,
        here: Boolean(s.here),
      };
    });
  }, [spots, instant, depth]);

  // ───────── the meeting, if there are people to meet ─────────

  const minute = instant === null ? null : Math.floor(instant / MINUTE);
  const meeting = useMemo(() => {
    if (minute === null || zones.length < 2) return null;
    const start = minute * MINUTE;
    const names = spots.map((s) => shortLabel(s.place));
    const walls = zones.map((z) => wallTime(z, start));
    const v = verdict(clock, zones, start);
    const said = sayVerdict(v, names, walls, durationText(settings.duration));
    const better = nudge(clock, zones, start);
    const next = v.outside.length === 0 ? undefined : nextWindow(clock, zones, start + STEP);
    const least = v.outside.length > 0 && next === undefined ? leastBad(clock, zones, start) : undefined;
    return { v, said, better: better && { to: better.start, text: sayNudge(v, better, names), everyone: better.outside.length === 0 }, next, least, names, walls };
  }, [minute, zones, spots, clock, settings.duration]);

  const firstName = spots[0] ? shortLabel(spots[0].place) : "";
  const firstZone = spots[0]?.place.zone ?? "UTC";
  const inFirst = (ms: number) => {
    const w = wallTime(firstZone, ms);
    const today = now === null ? null : wallTime(firstZone, now);
    const ahead = today ? wallDay(w) - wallDay(today) : NaN;
    const day =
      ahead === 0 ? "today" : ahead === 1 ? "tomorrow" : `${DAY_NAMES[w.weekday]} ${w.day} ${MONTH_NAMES[w.month - 1]}${today && w.year !== today.year ? ` ${w.year}` : ""}`;
    return `${day} at ${hhmm(w)} in ${firstName}`;
  };

  const together = meeting && (
    <>
      <div className={c.left}>
        <span className={c.name} data-everyone>
          everyone
        </span>
      </div>
      <div className={c.right}>
        <p className={c.aside}>{meeting.next === undefined && meeting.v.outside.length > 0 ? sayNever() : meeting.said.aside}</p>
        <Dials
          names={meeting.names}
          walls={meeting.walls}
          states={meeting.walls.map((_, i) => meeting.v.outside.find((o) => o.index === i)?.state ?? "work")}
          settings={settings}
        />
        <p className={c.verdict}>{meeting.said.line}</p>
        <p className={c.moves}>
          {meeting.better && (
            <button type="button" className={c.link} onClick={() => glide(meeting.better!.to)}>
              {meeting.better.text}
            </button>
          )}
          {meeting.next !== undefined && !(meeting.better && meeting.better.everyone) && (
            <button type="button" className={c.link} onClick={() => glide(meeting.next!)}>
              The next window: {inFirst(meeting.next)}
            </button>
          )}
          {meeting.least && meeting.least.start !== meeting.better?.to && (
            <button type="button" className={c.link} onClick={() => glide(meeting.least!.start)}>
              The least bad: {inFirst(meeting.least.start)}
            </button>
          )}
        </p>
      </div>
    </>
  );

  // ───────── words around the map ─────────

  const head = instant === null ? null : wallTime(firstZone, instant);
  // Said aloud once the moment stays put: a drag or a glide moves it every frame, and a reader
  // reading every one of those would never finish. The line on screen keeps up as it always did.
  const spoken = head ? `${DAY_NAMES[head.weekday]} ${head.day} ${MONTH_NAMES[head.month - 1]}, ${live ? "now" : fromNow(instant!, now!)}` : "";
  const latest = useRef(spoken);
  latest.current = spoken;
  const [announced, setAnnounced] = useState("");
  useEffect(() => {
    if (moment === null && !announced) return; // nothing to say on arrival: the page itself says it
    const timer = window.setTimeout(() => setAnnounced(latest.current), 700);
    return () => window.clearTimeout(timer);
    // only a moved moment is news; the clock ticking on doesn't need saying
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [moment]);
  const valueText = head ? `${DAY_NAMES[head.weekday]} ${head.day} ${MONTH_NAMES[head.month - 1]}, ${hhmm(head)} in ${firstName}${live ? ", now" : ""}` : "Loading the moment";
  const problems = [...opening.problems, ...opening.unknown.map((u) => `"${u}" isn't a place this knows. Try a city, Europe/Paris or UTC+8.`)];
  const showStamp = depth >= 2 || opening.mode === "unix";

  return (
    <div className={c.meanwhile} data-live={live || undefined}>
      <Top name="Meanwhile, Elsewhere" />
      <Atlas
        instant={instant}
        lon0={lon0}
        spots={spots}
        pointed={pointed}
        onPoint={setPointed}
        onScrub={onScrub}
        onKey={onKey}
        onAdd={(name) => onAdd(name)}
        valueText={valueText}
      >
        {!touched && mounted && <span className={c.hint}>drag the daylight</span>}
      </Atlas>

      <span className="visually-hidden" aria-live="polite" aria-atomic="true">
        {announced}
      </span>
      <div className={c.moment}>
        {head ? (
          <>
            <span className={c.when}>
              <span className={c.long}>
                {DAY_NAMES[head.weekday]} {head.day} {MONTH_NAMES[head.month - 1]}
              </span>
              <span className={c.short}>
                {DAY_NAMES[head.weekday].slice(0, 3)} {head.day} {MONTH_NAMES[head.month - 1].slice(0, 3)}
              </span>
              {head.year !== (now !== null ? wallTime(firstZone, now).year : head.year) ? ` ${head.year}` : ""}
            </span>
            <span className={c.status}>
              {live ? (
                <>
                  <span className={c.pulse} aria-hidden="true" /> now
                </>
              ) : (
                <>
                  {fromNow(instant!, now!)}
                  <button type="button" className={c.link} onClick={() => glide("now")}>
                    back to now
                  </button>
                </>
              )}
            </span>
          </>
        ) : (
          <span className={c.when}>&nbsp;</span>
        )}
      </div>
      {note && <p className={c.note}>{note}</p>}
      {problems.length > 0 && <p className={c.note}>{problems[0]}</p>}

      <Rows
        spots={spots}
        rows={rows}
        instant={instant}
        clock={clock}
        depth={depth}
        pointed={pointed}
        onPoint={setPointed}
        onScrub={onScrub}
        onRemove={onRemove}
        onLead={(key) => setLead(spots[0]?.here && spots[0].place.key === key ? null : key)}
        onAdd={onAdd}
        onTime={onTime}
        together={together}
      />

      <Hours settings={settings} onChange={(next) => setSettings(cleanSettings(next) ?? settings)} />
      {showStamp && instant !== null && <Stamp instant={instant} opening={opening} onPick={(ms) => setMoment(ms)} />}

      <Next>
        <Cmd chip to="/escape">
          time off, instead
        </Cmd>
      </Next>
    </div>
  );
}

/** The hours everything above is judged by, as one sentence with its words to change. */
function Hours({ settings, onChange }: { settings: Settings; onChange: (s: Settings) => void }) {
  const halves = Array.from({ length: 49 }, (_, i) => i / 2);
  const pick = (value: number, set: (v: number) => void, label: string, from = 0, to = 24) => (
    <select className={c.word} value={value} aria-label={label} onChange={(e) => set(Number(e.target.value))}>
      {halves
        .filter((h) => h >= from && h <= to)
        .map((h) => (
          <option key={h} value={h}>
            {hourText(h)}
          </option>
        ))}
    </select>
  );
  return (
    <p className={c.sentence}>
      Judged by working hours of {pick(settings.start, (start) => onChange({ ...settings, start }), "Working hours start", 0, 23.5)}–
      {pick(settings.end, (end) => onChange({ ...settings, end }), "Working hours end", 0.5, 24)}, waking hours of{" "}
      {/* waking hours always contain working hours (cleanSettings): only offer the ones that do */}
      {pick(settings.wake, (wake) => onChange({ ...settings, wake }), "Waking hours start", 0, settings.start)}–
      {pick(settings.sleep, (sleep) => onChange({ ...settings, sleep }), "Waking hours end", settings.end, 24)},{" "}
      <select className={c.word} value={settings.weekends ? "off" : "on"} aria-label="Weekends" onChange={(e) => onChange({ ...settings, weekends: e.target.value === "off" })}>
        <option value="off">weekends off</option>
        <option value="on">weekends on</option>
      </select>{" "}
      and{" "}
      <select className={c.word} value={settings.duration} aria-label="Meeting length" onChange={(e) => onChange({ ...settings, duration: Number(e.target.value) })}>
        {DURATIONS.map((d) => (
          <option key={d} value={d}>
            {durationText(d)}
          </option>
        ))}
      </select>{" "}
      meetings, for everyone.
    </p>
  );
}

/** The moment as a machine writes it: Unix seconds and ISO 8601, each copied with a click. */
function Stamp({ instant, opening, onPick }: { instant: number; opening: ReturnType<typeof readOpening>; onPick: (ms: number) => void }) {
  const [copied, setCopied] = useState<string | null>(null);
  useEffect(() => {
    if (!copied) return;
    const t = window.setTimeout(() => setCopied(null), 1400);
    return () => window.clearTimeout(t);
  }, [copied]);
  const seconds = Math.floor(instant / 1000);
  const iso = isoWithOffset(wallUtc(instant)).replace("+00:00", "Z");
  const copy = async (text: string) => setCopied((await copyText(text)) ? text : null);
  const stamp = opening.stamp && !("iso" in opening.stamp) ? opening.stamp : null;
  return (
    <div className={c.stamp}>
      <p>
        <span className={c.dim}>unix</span>{" "}
        <button type="button" className={c.code} onClick={() => copy(String(seconds))}>
          {copied === String(seconds) ? <span className={c.done}>copied</span> : seconds}
        </button>{" "}
        <span className={c.dim}>·</span>{" "}
        <button type="button" className={c.code} onClick={() => copy(iso)}>
          {copied === iso ? <span className={c.done}>copied</span> : iso}
        </button>
      </p>
      {stamp && (
        <p className={c.dim}>
          {stamp.raw} read as {UNIT_NAME[stamp.readings[0].unit]}
          {stamp.certain ? "" : ` (${stamp.why})`}
          {stamp.readings.slice(1).map((r) => (
            <span key={r.unit}>
              {" · "}
              <button type="button" className={c.link} onClick={() => onPick(r.ms)}>
                as {UNIT_NAME[r.unit]}: {isoWithOffset(wallUtc(r.ms)).replace("+00:00", "Z")}
              </button>
            </span>
          ))}
        </p>
      )}
    </div>
  );
}

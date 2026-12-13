import { useId, useMemo, useState, type KeyboardEvent } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, P, Section } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { download, useMounted, useNow } from "../hooks";
import { fromDay, isISODate, MONTHS, shortDate, toDay, weekday, WEEKDAYS } from "../lib/days";
import { calendar } from "../lib/ics";
import { isRecord, useStored } from "../lib/storage";
import { Button, Choice, CopyButton, Flavor, Note, Stepper, Toggle, Toolbar } from "../ui";
import { findPlace, PLACE_NAMES, placeForZone, type Place } from "./cities";
import { convertAt, dayDeltaLabel, hourCells, parseQuery, parseTime, rowsAt, startOfDay, type ClockTime, type Hours, type Row } from "./convert";
import { bestWindows, type MeetingWindow } from "./meeting";
import { formatOffset, hhmm, HOUR, localZone, offsetMinutes, transitionWalls, wallDay, wallTime, type Wall } from "./zones";
import k from "../skills.module.css";
import c from "./tz.module.css";

const FLAVOR = [
  "Finding a meeting time that ruins the fewest lives...",
  "Negotiating with the rotation of the Earth...",
  "Computing globally distributed suffering...",
  "Investigating why this could not have been an email...",
  "Minimizing international sleep deprivation...",
];

interface Settings {
  places: string[];
  /** Working hours, whole hours of the local day. */
  start: number;
  end: number;
}

const DEFAULTS: Settings = { places: ["Manila", "London", "New York"], start: 9, end: 18 };

function clean(raw: unknown): Settings | undefined {
  if (!isRecord(raw)) return undefined;
  const places = Array.isArray(raw.places)
    ? raw.places.filter((p): p is string => typeof p === "string" && p.length <= 64 && findPlace(p) !== undefined).slice(0, 12)
    : DEFAULTS.places;
  const hour = (v: unknown, min: number, max: number, fallback: number) => (typeof v === "number" && Number.isInteger(v) && v >= min && v <= max ? v : fallback);
  const start = hour(raw.start, 0, 23, DEFAULTS.start);
  const end = hour(raw.end, 1, 24, DEFAULTS.end);
  return { places: places.length > 0 ? places : DEFAULTS.places, start, end: end > start ? end : Math.min(24, start + 1) };
}

const pad = (n: number) => String(n).padStart(2, "0");
const dateText = (w: Wall) => `${WEEKDAYS[w.weekday]} ${w.day} ${MONTHS[w.month - 1]}`;
const GLYPH = { work: "█", awake: "░", weekend: "▒", night: "." } as const;

/** A 24-hour strip in one place's clock, aligned to the source place's day. */
function Strip({ zone, start, hours, selected, weekends }: { zone: string; start: number; hours: Hours; selected?: [number, number]; weekends: boolean }) {
  const cells = useMemo(() => hourCells(zone, start, hours, 24, weekends), [zone, start, hours, weekends]);
  return (
    <span className={c.strip} aria-hidden="true">
      {cells.map((cell) => {
        const sel = selected && cell.ms + HOUR > selected[0] && cell.ms < selected[1];
        return (
          <span key={cell.ms} className={c.cell} data-kind={cell.kind} data-sel={sel || undefined} title={`${pad(cell.hour)}:${pad(cell.minute)}`}>
            {GLYPH[cell.kind]}
          </span>
        );
      })}
    </span>
  );
}

/** Hour labels for the source place's day, every six hours. */
function Axis({ zone, start }: { zone: string; start: number }) {
  const labels = Array.from({ length: 24 }, (_, i) => wallTime(zone, start + i * HOUR).hour);
  return (
    <span className={`${c.strip} ${c.axis}`} aria-hidden="true">
      {labels.map((h, i) => (
        <span key={i} className={c.cell} style={{ color: "inherit" }}>
          {i % 6 === 0 ? String(h).padStart(2, "0")[0] : i % 6 === 1 ? String(labels[i - 1]).padStart(2, "0")[1] : " "}
        </span>
      ))}
    </span>
  );
}

/** Where on Earth it is day: a band across 24 hours of longitude, with the places marked. */
function DayBand({ instant, places }: { instant: number; places: Place[] }) {
  const cols = 32;
  const utcHours = (instant / HOUR) % 24;
  const band: string[] = [];
  for (let x = 0; x < cols; x++) {
    const lon = -12 + (x + 0.5) * (24 / cols);
    const solar = (((utcHours + lon) % 24) + 24) % 24;
    band.push(solar >= 6 && solar < 18 ? (Math.abs(solar - 12) < 0.75 ? "o" : "=") : " ");
  }
  const marks = Array(cols).fill(" ");
  for (const p of places) {
    const offsetH = offsetMinutes(p.zone, instant) / 60;
    const x = Math.max(0, Math.min(cols - 1, Math.floor(((offsetH + 12) / 24) * cols)));
    marks[x] = p.label[0].toUpperCase();
  }
  return (
    <pre className={`${k.pre} ${c.band}`} role="img" aria-label="Where it is daytime now, by longitude, with each place marked by its initial">
      {` .${"-".repeat(cols)}.\n(`}
      <span className={c.sun}>{band.join("")}</span>
      {`)\n '${"-".repeat(cols)}'\n  ${marks.join("")}`}
    </pre>
  );
}

function PlaceInput({ onAdd }: { onAdd: (text: string) => boolean }) {
  const id = useId();
  const [text, setText] = useState("");
  const [failed, setFailed] = useState<string | null>(null);
  const submit = () => {
    const t = text.trim();
    if (!t) return;
    if (onAdd(t)) {
      setText("");
      setFailed(null);
    } else setFailed(t);
  };
  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Enter") {
      event.preventDefault();
      submit();
    }
  };
  return (
    <div className={k.field}>
      <label className={k.label} htmlFor={id}>
        Add a place
      </label>
      <div className={k.toolbar}>
        <input
          id={id}
          className={c.input}
          style={{ flex: "1 1 12rem", width: "auto" }}
          list={`${id}-list`}
          value={text}
          maxLength={64}
          placeholder="Tokyo, Kuala Lumpur, Europe/Paris, UTC+3"
          autoComplete="off"
          spellCheck={false}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={onKeyDown}
        />
        <Button onClick={submit} disabled={!text.trim()}>
          add
        </Button>
      </div>
      <datalist id={`${id}-list`}>
        {PLACE_NAMES.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      {failed && <span className={k.hint}>I don't know "{failed}". Try a bigger city nearby, or an IANA name like Europe/Paris.</span>}
    </div>
  );
}

function rangeIn(zone: string, start: number, end: number): string {
  const a = wallTime(zone, start);
  const b = wallTime(zone, end);
  return `${hhmm(a)}–${hhmm(b)} ${WEEKDAYS[a.weekday]}${wallDay(b) !== wallDay(a) ? `→${WEEKDAYS[b.weekday]}` : ""}`;
}

function whyOutside(zone: string, at: number, hours: Hours, weekends: boolean): string {
  const w = wallTime(zone, at);
  if (weekends && (w.weekday === 0 || w.weekday === 6)) return "weekend";
  const min = w.hour * 60 + w.minute;
  if (min >= 22 * 60 || min < 7 * 60) return "asleep, probably";
  return min < hours.start ? "before work" : "after work";
}

export default function TimezoneView({ command, args }: SkillViewProps) {
  const { depth } = useBlock();
  const mounted = useMounted();
  const meeting = command === "meeting";
  const query = useMemo(() => parseQuery(args), [args]);
  const [settings, setSettings] = useStored<Settings>("act.tz", DEFAULTS, clean);

  // places from the arguments win for this block until the list is edited
  const argPlaces = query.places.length > 0 ? query.places : null;
  const [edited, setEdited] = useState<Place[] | null>(null);
  const stored = useMemo(() => settings.places.map((p) => findPlace(p)).filter((p): p is Place => !!p), [settings.places]);
  const places = edited ?? argPlaces ?? stored;

  const setPlaces = (next: Place[]) => {
    setEdited(next);
    setSettings((s) => ({ ...s, places: next.map((p) => p.key) }));
  };
  const addPlace = (text: string) => {
    const p = findPlace(text);
    if (!p) return false;
    if (!places.some((x) => x.zone === p.zone && x.label === p.label)) setPlaces([...places, p].slice(0, 12));
    return true;
  };

  const [sourceIndex, setSourceIndex] = useState(0);
  const source = places[Math.min(sourceIndex, places.length - 1)];
  const [timeText, setTimeText] = useState(query.time ? `${pad(query.time.hour)}:${pad(query.time.minute)}` : "");
  const [dateInput, setDateInput] = useState(query.date && "day" in query.date ? fromDay(query.date.day) : "");
  const [duration, setDuration] = useState<"30" | "60" | "90" | "120">("60");
  const [weekends, setWeekends] = useState(true);
  const [chosen, setChosen] = useState<number | null>(null);
  const [exported, setExported] = useState(false);

  const hours: Hours = useMemo(() => ({ start: settings.start * 60, end: settings.end * 60 }), [settings.start, settings.end]);
  const now = useNow(30_000);
  const visitorZone = mounted ? localZone() : null;

  const parsedTime = timeText.trim() ? parseTime(timeText) : undefined;
  const timeError = parsedTime && "error" in parsedTime ? parsedTime.error : timeText.trim() && !parsedTime ? `"${timeText.trim()}" isn't a time I can read. Try 9am, 14:30 or noon.` : null;
  const time: ClockTime | undefined = parsedTime && !("error" in parsedTime) ? parsedTime : undefined;

  const relative = query.date && "relative" in query.date ? query.date.relative : 0;
  const asked = source && now !== null ? (isISODate(dateInput) ? toDay(dateInput) : wallDay(wallTime(source.zone, now)) + relative) : null;
  // a meeting on a weekend nobody works: look at the next Monday instead, and say so
  const skipWeekend = meeting && weekends && asked !== null && !isISODate(dateInput) && !query.date && (weekday(asked) === 0 || weekday(asked) === 6);
  const day = asked !== null && skipWeekend ? asked + (weekday(asked) === 6 ? 2 : 1) : asked;

  const conversion = useMemo(() => {
    if (!source || day === null || now === null) return null;
    if (time) return convertAt(source, day, time, places);
    // no time given: now, or now's clock time on the chosen date
    const sourceToday = wallDay(wallTime(source.zone, now));
    if (day === sourceToday) return { instant: now, resolution: { kind: "exact" as const, ms: now }, rows: rowsAt(now, places, day) };
    const w = wallTime(source.zone, now);
    return convertAt(source, day, { hour: w.hour, minute: w.minute }, places);
  }, [source, day, now, time, places]);

  const dayStart = source && day !== null ? startOfDay(source.zone, day) : null;
  const windows = useMemo(
    () =>
      meeting && dayStart !== null && places.length > 0
        ? bestWindows({ zones: places.map((p) => p.zone), from: dayStart, span: 24 * 60, duration: Number(duration), step: 30, hours, weekends }, depth === 0 ? 3 : 5).filter(
            (w) => w.outside.length < places.length,
          )
        : [],
    [meeting, dayStart, places, duration, hours, weekends, depth],
  );
  const selectedWindow = meeting ? windows[chosen ?? 0] : undefined;
  const highlight: [number, number] | undefined = selectedWindow
    ? [selectedWindow.start, selectedWindow.end]
    : conversion
      ? [conversion.instant, conversion.instant + 1]
      : undefined;

  const summaryText = (rows: Row[]) => rows.map((r) => `${r.place.label.padEnd(16)} ${hhmm(r.wall)}  ${dateText(r.wall)} ${r.wall.year}  ${formatOffset(r.offset)}`).join("\n");
  const windowText = (w: MeetingWindow) =>
    [
      `Meeting, ${duration} minutes. Any start from ${hhmm(wallTime(places[0].zone, w.start))} to ${hhmm(wallTime(places[0].zone, w.lastStart))} ${places[0].label} time works equally well.`,
      ...places.map((p) => `${p.label.padEnd(16)} ${rangeIn(p.zone, w.start, w.end)}${w.outside.includes(places.indexOf(p)) ? "  (outside working hours)" : ""}`),
    ].join("\n");

  const exportICS = (w: MeetingWindow) => {
    const text = calendar(
      "Meeting Without Borders",
      [{ startMs: w.start, endMs: w.start + Number(duration) * 60_000, summary: "Meeting", description: windowText(w) }],
      Date.now(),
    );
    download("meeting.ics", text, "text/calendar;charset=utf-8");
    setExported(true);
  };

  const res = conversion?.resolution;
  const notes = [...query.problems, ...(query.unknown.length ? [`I don't know ${query.unknown.map((u) => `"${u}"`).join(", ")}. Try a bigger city nearby, or an IANA name like Europe/Paris.`] : [])];

  return (
    <>
      <div>
        <p className={k.banner}>MEETING WITHOUT BORDERS</p>
        <p className={k.muted}>
          {meeting ? "Finds the hours when everyone is inside their working day." : "Converts a time between places, on a real date, daylight saving included."}
        </p>
      </div>

      {notes.map((n) => (
        <Note key={n} tone="warn">
          {n}
        </Note>
      ))}

      <div className={c.controls}>
        <div className={k.field}>
          <span className={k.label}>Places</span>
          <div className={c.places}>
            {places.map((p, i) => (
              <span key={`${p.key}-${i}`} className={c.place}>
                <span>{p.label}</span>
                <button type="button" aria-label={`Remove ${p.label}`} onClick={() => setPlaces(places.filter((_, j) => j !== i))} disabled={places.length <= 1}>
                  ×
                </button>
              </span>
            ))}
            {visitorZone && !places.some((p) => p.zone === visitorZone) && (
              <Button onClick={() => setPlaces([placeForZone(visitorZone), ...places])}>+ yours ({visitorZone})</Button>
            )}
          </div>
        </div>
        <PlaceInput onAdd={addPlace} />
        <div className={c.row}>
          {!meeting && (
            <div className={c.grow}>
              <label className={k.field}>
                <span className={k.label}>Time</span>
                <input
                  className={c.input}
                  value={timeText}
                  placeholder="now, or 9am, 14:30"
                  maxLength={12}
                  autoComplete="off"
                  spellCheck={false}
                  onChange={(e) => setTimeText(e.target.value)}
                />
              </label>
            </div>
          )}
          <div className={c.grow}>
            <label className={k.field}>
              <span className={k.label}>Date{source ? ` in ${source.label}` : ""}</span>
              <input className={c.input} type="date" value={dateInput} onChange={(e) => setDateInput(e.target.value)} />
            </label>
          </div>
        </div>
        {places.length > 1 && (
          <Choice
            label={meeting ? "Day of" : "Time is in"}
            compact
            value={String(Math.min(sourceIndex, places.length - 1))}
            onChange={(v) => setSourceIndex(Number(v))}
            options={places.map((p, i) => ({ value: String(i), label: p.label }))}
          />
        )}
        {timeError && <Note tone="error">{timeError}</Note>}
        {(meeting || depth >= 1) && (
          <div className={c.row}>
            <Stepper label="Work starts" value={settings.start} min={0} max={settings.end - 1} unit=":00" onChange={(v) => setSettings((s) => ({ ...s, start: v }))} />
            <Stepper label="Work ends" value={settings.end} min={settings.start + 1} max={24} unit=":00" onChange={(v) => setSettings((s) => ({ ...s, end: v }))} />
            {meeting && (
              <Choice
                label="Length"
                compact
                value={duration}
                onChange={(v) => (setDuration(v), setChosen(null))}
                options={[
                  { value: "30", label: "30m" },
                  { value: "60", label: "1h" },
                  { value: "90", label: "1h30" },
                  { value: "120", label: "2h" },
                ]}
              />
            )}
          </div>
        )}
        {meeting && (
          <Toggle checked={weekends} onChange={setWeekends}>
            Saturdays and Sundays are outside working hours
          </Toggle>
        )}
      </div>

      {!conversion || dayStart === null || !source ? (
        <P dim>Reading the clocks…</P>
      ) : (
        <>
          {res?.kind === "gap" && (
            <Note tone="warn">
              {pad(time!.hour)}:{pad(time!.minute)} doesn't exist in {source.label} that day: clocks jump from {transitionWalls(res.transition).from} to{" "}
              {transitionWalls(res.transition).to}. I moved it forward by the gap, to {hhmm(wallTime(source.zone, res.ms))}, as calendars and java.time do.
            </Note>
          )}
          {res?.kind === "overlap" && (
            <Note tone="warn">
              {pad(time!.hour)}:{pad(time!.minute)} happens twice in {source.label} that day: clocks go back from {transitionWalls(res.transition).from} to{" "}
              {transitionWalls(res.transition).to}. I used the first one ({formatOffset(offsetMinutes(source.zone, res.ms))}); the second is an hour later.
            </Note>
          )}

          {meeting && (
            <Section label="best windows" meta={`${places.length} places · ${duration} min · ${pad(settings.start)}:00–${pad(settings.end)}:00 local`}>
              {places.length < 2 && <P dim>Add another place to find a time that works for both.</P>}
              {skipWeekend && asked !== null && (
                <Note tone="info">
                  {shortDate(asked)} is a weekend in {source.label}, so I looked at {shortDate(day!)} instead. Pick a date to override.
                </Note>
              )}
              {places.length > 1 && windows.length === 0 && <Note tone="warn">Nobody is inside working hours at any point that day. Try another date, or turn off the weekend rule.</Note>}
              {windows.length > 0 && windows[0].outside.length > 0 && (
                <Note tone="warn">No {duration}-minute slot fits everyone's working hours that day. These hurt the fewest people, for the shortest time.</Note>
              )}
              <ol className={c.windows}>
                {windows.map((w, i) => (
                  <li key={w.start} className={c.window} data-best={i === 0 || undefined} data-selected={(chosen ?? 0) === i || undefined}>
                    <div className={c.windowHead}>
                      <span className={c.windowRank}>{i + 1}.</span>
                      <span className={c.windowTitle}>
                        {w.outside.length === 0 ? "everyone inside working hours" : `${w.outside.length} of ${places.length} outside working hours`}
                      </span>
                      {w.slots > 1 && <span className={k.muted}>start any time in a {(w.slots - 1) * 30 + Number(duration)}-minute window</span>}
                    </div>
                    <dl className={c.windowTimes}>
                      {places.map((p, j) => (
                        <div key={`${p.key}-${j}`} style={{ display: "contents" }}>
                          <dt>{p.label}</dt>
                          <dd className={w.outside.includes(j) ? c.outside : undefined}>
                            {rangeIn(p.zone, w.start, w.end)}
                            {w.outside.includes(j) && ` · ${whyOutside(p.zone, w.start, hours, weekends)}`}
                          </dd>
                        </div>
                      ))}
                    </dl>
                    <Toolbar label="This window">
                      <Button onClick={() => setChosen(i)} pressed={(chosen ?? 0) === i}>
                        show on the strips
                      </Button>
                      <CopyButton text={windowText(w)} label="copy summary" />
                      <Button onClick={() => exportICS(w)}>.ics at {hhmm(wallTime(places[0].zone, w.start))}</Button>
                    </Toolbar>
                  </li>
                ))}
              </ol>
              {exported && <P dim>Calendar file saved, in UTC. Your calendar app will show it in your own zone.</P>}
            </Section>
          )}

          <Section label={meeting ? "the day, everywhere" : "clocks"} meta={`${source.label} · ${dateText(wallTime(source.zone, dayStart))}`}>
            <div className={c.clocks}>
              <div className={c.clock}>
                <span className={c.clockMeta}>hours of {source.label}'s day</span>
                <Axis zone={source.zone} start={dayStart} />
              </div>
              {conversion.rows.map((r, i) => (
                <div key={`${r.place.key}-${i}`} className={c.clock}>
                  <div className={c.clockHead}>
                    <span className={c.clockName}>{r.place.label}</span>
                    {!meeting && <span className={c.clockTime}>{hhmm(r.wall)}</span>}
                    {!meeting && <span className={c.clockDate}>{dateText(r.wall)}</span>}
                    {!meeting && r.dayDelta !== 0 && <span className={c.delta}>{dayDeltaLabel(r.dayDelta)}</span>}
                    <span className={c.clockMeta}>
                      {formatOffset(r.offset)}
                      {depth >= 1 && r.abbrev && !r.abbrev.startsWith("GMT") && ` · ${r.abbrev}`}
                      {depth >= 1 && r.place.zone !== r.place.label && ` · ${r.place.zone}`}
                    </span>
                  </div>
                  <Strip zone={r.place.zone} start={dayStart} hours={hours} selected={highlight} weekends />
                </div>
              ))}
            </div>
            <p className={c.legend}>
              █ working hours ({pad(settings.start)}:00–{pad(settings.end)}:00) · ░ awake · ▒ weekend · . night (22:00–07:00) · highlighted:{" "}
              {meeting ? "the chosen window" : time ? "your time" : "now"}
            </p>
            {!meeting && (
              <Toolbar label="Copy">
                <CopyButton text={summaryText(conversion.rows)} label="copy as text" />
              </Toolbar>
            )}
            {depth >= 2 && <DayBand instant={conversion.instant} places={places} />}
          </Section>
        </>
      )}

      {depth >= 2 && (
        <P dim>
          Offsets come from your browser's own time zone data, for the date shown, so daylight saving is applied where and when it actually happens. A time that
          doesn't exist moves forward by the gap; a time that happens twice uses the first occurrence. Nothing is looked up online.
        </P>
      )}
      {depth >= 1 && <Flavor lines={FLAVOR.slice(0, 3)} />}
      {depth >= 3 && <Flavor lines={FLAVOR.slice(3)} salt={2} />}

      <Next>
        {meeting ? (
          <Cmd chip to={`/timezone ${places.map((p) => p.key).join(" ")}`}>
            just the clocks
          </Cmd>
        ) : (
          <Cmd chip to={`/meeting ${places.map((p) => p.key).join(" ")}`}>
            find a meeting time
          </Cmd>
        )}
        <Cmd chip to="/timezone 9am Manila New York">
          9am Manila in New York
        </Cmd>
        <Cmd chip to="/cron">
          schedule it with cron
        </Cmd>
      </Next>
    </>
  );
}

import { memo, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { CITIES } from "../timezone/cities";
import { DAY, hhmm, wallTime } from "../timezone/zones";
import { COORDS, nearestCity } from "./coords";
import { Earth, project, unproject } from "./earth";
import type { Spot } from "./moment";
import { elevation, solarMinutes, subsolar } from "./sun";
import c from "./meanwhile.module.css";

/** Measured before paint in the browser; nothing to measure while prerendering. */
const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/**
 * The map, and everything that sits on it: a pin for each place with its
 * time, the sun's landmarks along the edges (where it is noon, midnight,
 * sunrise and sunset right now), and a readout of whatever the pointer is
 * over. Dragging across it moves the sun, and with it the moment: 360° of
 * map is a whole day, so dragging the daylight onto a place is asking "when
 * is it morning there?".
 */

interface Props {
  instant: number | null;
  lon0: number;
  spots: Spot[];
  /** Which place is pointed at, here or in the rows. */
  pointed: number | null;
  onPoint: (index: number | null) => void;
  /** The moment moves by this much (ms); `end` when a drag lets go. */
  onScrub: (delta: number, phase: "start" | "move" | "end") => void;
  onKey: (event: KeyboardEvent<HTMLElement>) => void;
  onAdd: (city: string) => void;
  valueText: string;
  children?: ReactNode;
}

const CHAR = 0.6; // Geist Mono's advance, in ems
const LABEL_PX = 11.5;
const EDGE_PX = 10 * (CHAR + 0.14); // a letter of the words along the edges: 10px, spaced

interface Pin {
  index: number;
  x: number;
  y: number;
  name: string;
  time: string;
  /** The label sits left of the pin, and how many lines it moved down to stay clear. */
  left: boolean;
  shift: number;
}

/** Labels that don't sit on each other: right of the pin, else left, else a line lower. */
function placePins(spots: Spot[], instant: number | null, lon0: number, width: number, height: number): Pin[] {
  const pins: Pin[] = [];
  const order = spots.map((s, i) => ({ s, i })).filter(({ s }) => s.at);
  // the markers themselves are never written over
  const boxes = order.map(({ s }) => {
    const p = project(s.at![0], s.at![1], lon0);
    return { x0: p.x * width - 5, x1: p.x * width + 5, y0: p.y * height - 5, y1: p.y * height + 5 };
  });
  const px10 = width < 560 ? 10 : LABEL_PX;
  order.sort((a, b) => (a.i === 0 ? -1 : b.i === 0 ? 1 : a.s.at![0] > b.s.at![0] ? -1 : 1));
  for (const { s, i } of order) {
    const p = project(s.at![0], s.at![1], lon0);
    const name = s.place.label;
    const time = instant === null ? "··:··" : hhmm(wallTime(s.place.zone, instant));
    const w = (name.length + 6) * px10 * CHAR + 8;
    const px = p.x * width;
    const py = p.y * height;
    let placed: Pin | null = null;
    for (let shift = 0; shift < 4 && !placed; shift++) {
      for (const left of px > width - w - 12 ? [true, false] : [false, true]) {
        const x0 = left ? px - w - 6 : px + 6;
        const box = { x0, x1: x0 + w, y0: py - 7 + shift * 15, y1: py + 7 + shift * 15 };
        if (box.x0 < 0 || box.x1 > width || box.y1 > height) continue;
        const mine = (b: (typeof boxes)[number]) => Math.abs((b.x0 + b.x1) / 2 - px) < 0.5 && Math.abs((b.y0 + b.y1) / 2 - py) < 0.5;
        if (boxes.some((b) => !mine(b) && b.x0 < box.x1 && box.x0 < b.x1 && b.y0 < box.y1 && box.y0 < b.y1)) continue;
        boxes.push(box);
        placed = { index: i, x: p.x, y: p.y, name, time, left, shift };
        break;
      }
    }
    // nowhere clear to write it: the pin stays, unlabelled, and its row says the rest
    pins.push(placed ?? { index: i, x: p.x, y: p.y, name: "", time: "", left: false, shift: 0 });
  }
  return pins;
}

/** The sun's landmarks along the edges of the map, as fractions of its width. */
function landmarks(instant: number, lon0: number) {
  const sun = subsolar(instant);
  const at = (lon: number) => project(0, lon, lon0).x;
  return [
    { key: "noon", x: at(sun.lon), edge: "top" as const, text: "noon" },
    { key: "midnight", x: at(sun.lon + 180), edge: "top" as const, text: "midnight" },
    { key: "sunrise", x: at(sun.lon - 90), edge: "bottom" as const, text: "sunrise" },
    { key: "sunset", x: at(sun.lon + 90), edge: "bottom" as const, text: "sunset" },
  ];
}

/** How far a word centred at `x` has to move for all of it to stay on a map this wide. */
function inside(x: number, text: string, width: number): number {
  const half = (text.length * EDGE_PX) / 2;
  if (width < half * 2) return 0;
  return Math.round(Math.max(0, half - x) + Math.min(0, width - half - x));
}

export const Atlas = memo(function Atlas({ instant, lon0, spots, pointed, onPoint, onScrub, onKey, onAdd, valueText, children }: Props) {
  const root = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const earth = useRef<Earth | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [hover, setHover] = useState<{ x: number; y: number } | null>(null);
  const drag = useRef<{ id: number; x: number; moved: boolean } | null>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    if (!root.current || !canvas.current || typeof ResizeObserver === "undefined") return;
    const ctx = canvas.current.getContext("2d");
    if (!ctx) return;
    const e = new Earth(root.current, canvas.current, ctx);
    earth.current = e;
    return () => {
      e.destroy();
      earth.current = null;
    };
  }, []);

  useClientLayoutEffect(() => {
    const el = canvas.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  useEffect(() => {
    if (instant !== null) earth.current?.set({ instant, lon0 });
  }, [instant, lon0]);

  const pins = useMemo(() => (size.width ? placePins(spots, instant, lon0, size.width, size.height) : []), [spots, instant, lon0, size]);
  const marks = useMemo(() => (instant === null ? [] : landmarks(instant, lon0)), [instant, lon0]);

  const readout = useMemo(() => {
    if (!hover || instant === null || dragging) return null;
    const { lat, lon } = unproject(hover.x, hover.y, lon0);
    const sunUp = Math.round(elevation(instant, lat, lon));
    const near = nearestCity(lat, lon);
    const sun = sunUp >= 0 ? `sun ${sunUp}° up` : `sun ${-sunUp}° down`;
    if (near && near.distance < 6) {
      const city = CITIES.find((x) => x.name === near.name)!;
      const added = spots.some((s) => s.place.key === city.name);
      return { lines: [`${city.name} ${hhmm(wallTime(city.zone, instant))}`, sun], add: added ? null : city.name, at: COORDS[city.name] };
    }
    const m = Math.floor(solarMinutes(instant, lon));
    return { lines: [`by the sun ${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`, sun], add: null, at: null };
  }, [hover, instant, lon0, spots, dragging]);

  const local = (event: ReactPointerEvent) => {
    const r = canvas.current!.getBoundingClientRect();
    return { x: (event.clientX - r.left) / r.width, y: (event.clientY - r.top) / r.height, px: event.clientX, width: r.width };
  };

  const onPointerDown = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 || instant === null) return;
    drag.current = { id: event.pointerId, x: event.clientX, moved: false };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const onPointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const p = local(event);
    const d = drag.current;
    if (d && d.id === event.pointerId) {
      const dx = event.clientX - d.x;
      if (!d.moved && Math.abs(dx) < 4) return;
      if (!d.moved) {
        d.moved = true;
        setDragging(true);
        onScrub(0, "start");
      }
      d.x = event.clientX;
      // the light follows the hand: dragging it east goes back in time
      onScrub((-dx / p.width) * DAY, "move");
      return;
    }
    if (event.pointerType === "mouse") setHover({ x: p.x, y: p.y });
  };
  const onPointerUp = (event: ReactPointerEvent<HTMLDivElement>, cancelled = false) => {
    const d = drag.current;
    drag.current = null;
    if (!d) return;
    // a cancelled touch (the page took it to scroll) is not a click
    if (d.moved) {
      setDragging(false);
      onScrub(0, "end");
      return;
    }
    if (cancelled) return;
    // a click: add the city under the pointer, if there is one close by
    const p = local(event);
    const { lat, lon } = unproject(p.x, p.y, lon0);
    const near = nearestCity(lat, lon);
    if (near && near.distance < 6 && !spots.some((s) => s.place.key === near.name)) onAdd(near.name);
  };

  return (
    <div className={c.atlasWrap}>
      <div
        ref={root}
        className={c.atlas}
        data-dragging={dragging || undefined}
        role="slider"
        tabIndex={0}
        aria-label="The moment, on the map. Drag the daylight across it, or use the arrow keys."
        aria-valuemin={-14 * 24 * 60}
        aria-valuemax={14 * 24 * 60}
        aria-valuenow={0}
        aria-valuetext={valueText}
        onKeyDown={onKey}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={(event) => onPointerUp(event)}
        onPointerCancel={(event) => onPointerUp(event, true)}
        onPointerLeave={() => setHover(null)}
      >
        <canvas ref={canvas} className={c.earth} aria-hidden="true" />
        <div className={c.pins} aria-hidden="true" style={size.width ? { width: size.width, height: size.height } : undefined}>
          {pins.map((p) => (
            <span
              key={p.index}
              className={c.pin}
              data-first={p.index === 0 || undefined}
              data-pointed={pointed === p.index || undefined}
              data-left={p.left || undefined}
              style={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, ["--shift" as string]: p.shift }}
              onPointerEnter={() => onPoint(p.index)}
              onPointerLeave={() => onPoint(null)}
            >
              {p.name && (
                <span className={c.pinLabel}>
                  <span className={c.pinName}>{p.name}</span> <span className={c.pinTime}>{p.time}</span>
                </span>
              )}
            </span>
          ))}
          {readout?.at && (
            <span className={c.ghost} style={{ left: `${project(readout.at[0], readout.at[1], lon0).x * 100}%`, top: `${project(readout.at[0], readout.at[1], lon0).y * 100}%` }} />
          )}
          {readout && hover && (
            <span className={c.readout} data-left={hover.x > 0.7 || undefined} style={{ left: `${hover.x * 100}%`, top: `${hover.y * 100}%` }}>
              {readout.lines.map((line) => (
                <span key={line}>{line}</span>
              ))}
              {readout.add && <span className={c.readoutAdd}>click to add</span>}
            </span>
          )}
        </div>
      </div>
      <div className={c.edges} aria-hidden="true">
        {marks.map((m) => (
          <span key={m.key} className={c.edgeMark} data-edge={m.edge} data-mark={m.key} style={{ left: `${m.x * 100}%` }}>
            {/* near an edge the word slides back over the map; its tick stays where it is noon, or midnight */}
            <span style={{ translate: `${inside(m.x * size.width, m.text, size.width)}px 0` }}>{m.text}</span>
          </span>
        ))}
      </div>
      {children}
    </div>
  );
});

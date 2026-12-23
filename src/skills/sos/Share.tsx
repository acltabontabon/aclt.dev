import { useEffect, useMemo, useState } from "react";
import { useCopy } from "./copy";
import { Icon } from "./icons";
import { accuracyWords, ageWords, coords, locationText, mapLink, messageLines, rebase, STALE_FIX_MS, written, type ShareDraft } from "./message";
import { minimap } from "./places/minimap";
import { describe, placeOf } from "./places/places";
import type { Shape } from "./places/shapes";
import type { Asking, PlaceState, TimedFix } from "./usePlace";
import x from "./sos.module.css";

/*
 * Share where you are, in place: the position (with a small map drawn here,
 * from the bundled outlines), two optional details, and the message they
 * make. A message is prepared here and only goes where the visitor sends it.
 *
 *   ◎ 14.55720, 121.02330   ±25 m · 1:15 pm · update · map      ┌ map ┐
 *   + landmark   + what happened                                 └─────┘
 *   ┌ I need help. …                                  ┐
 *   copy message · share · text                       prepared, not sent
 */

const clock = (ms: number) => new Date(ms).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" }).toLowerCase();

function Extra({ label, value, placeholder, onChange }: { label: string; value: string; placeholder: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(value.length > 0);
  if (!open) {
    return (
      <button type="button" className={x.add} onClick={() => setOpen(true)}>
        + {label}
      </button>
    );
  }
  return (
    <label className={x.extra}>
      <span className={x.extraLabel}>{label}</span>
      <input className={x.input} value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} autoComplete="off" spellCheck={false} autoFocus={value.length === 0} />
    </label>
  );
}

export default function Share({
  place,
  fix,
  asking,
  onLocate,
  draft,
  onDraft,
  onClose,
  now,
}: {
  place: PlaceState;
  fix: TimedFix | null;
  asking: Asking;
  onLocate: () => void;
  draft: ShareDraft;
  onDraft: (d: ShareDraft) => void;
  onClose: () => void;
  now: number | null;
}) {
  const [shapes, setShapes] = useState<Shape[] | null>(null);
  const [state, copy, which] = useCopy();
  const [canShare, setCanShare] = useState(false);
  // while it is being edited, the time at its end holds still: a line changing under someone's hands moves their cursor
  const [editing, setEditing] = useState<{ since: number | null } | null>(null);

  useEffect(() => setCanShare(typeof navigator.share === "function"), []);
  // asking for the position is what the visitor opened this for
  useEffect(() => {
    if (!fix && asking.kind === "idle") onLocate();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    if (!fix || shapes) return;
    import("./places/shapes")
      .then((m) => setShapes(m.CITY_SHAPES))
      .catch(() => undefined);
  }, [fix, shapes]);

  const located = place.source === "detected" || place.source === "approximate" || place.source === "confirmed";
  const home = located && place.code && placeOf(place.code)?.level !== "region" ? place.code : undefined;
  const map = useMemo(() => (fix && shapes && home ? minimap(fix, shapes, home, 160, 112) : null), [fix, shapes, home]);
  const lines = messageLines({
    fix,
    // a city chosen by hand says nothing about where these coordinates are
    area: place.code && (located || !fix) ? describe(place.code) : undefined,
    areaFrom: place.source === "detected" ? "detected" : place.source === "approximate" ? "approximate" : place.code ? "chosen" : undefined,
    landmark: draft.landmark,
    happened: draft.happened,
    clock: now === null ? undefined : clock,
    now: (editing ? editing.since : now) ?? undefined,
  });
  // what they wrote stays theirs; what they add afterwards still gets in
  const message = draft.edited === null ? written(lines) : rebase(draft.edited, draft.from, lines);
  const stale = fix && now !== null && now - fix.at > STALE_FIX_MS;
  const done = (key: string) => state !== "idle" && which === key;

  const status =
    asking.kind === "asking"
      ? asking.slow
        ? "still finding you; near a window is faster"
        : "finding you…"
      : asking.kind === "denied"
        ? "location is off for this page; add a landmark instead"
        : asking.kind === "timeout" || asking.kind === "unavailable"
          ? "location isn't available right now; add a landmark, or try again"
          : asking.kind === "unsupported"
            ? "this browser can't share a location; add a landmark instead"
            : null;

  return (
    <section className={x.share} aria-label="Share your location">
      <div className={x.shareTop}>
        {fix ? (
          <>
            <p className={x.coords}>
              <Icon name="pin" className={x.inline} />
              {coords(fix)}
            </p>
            <div className={x.fixRow}>
              {map && map.outlines.length > 0 && (
                <svg className={x.map} viewBox={`0 0 ${map.width} ${map.height}`} role="img" aria-label={`Your position in ${placeOf(home)?.short}, with the accuracy circle`}>
                  {map.outlines.map((o) => (
                    <path key={o.code} d={o.d} className={o.home ? x.mapHome : x.mapOther} />
                  ))}
                  <circle cx={map.x} cy={map.y} r={Math.max(map.r, 2)} className={x.mapCircle} />
                  <circle cx={map.x} cy={map.y} r={3.5} className={x.mapDot} />
                </svg>
              )}
              <div className={x.fixFacts}>
                <p className={x.fixMeta}>
                  {accuracyWords(fix.accuracy)}
                  {now !== null && <span className={stale ? x.stale : undefined}> · {clock(fix.at)} ({ageWords(fix.at, now)})</span>}
                </p>
                {place.code && located && (
                  <p className={x.fixMeta}>
                    {place.source === "approximate" ? "probably " : ""}
                    {describe(place.code)}
                  </p>
                )}
                <p className={x.fixActions}>
                  <button type="button" className={x.link} onClick={onLocate} disabled={asking.kind === "asking"}>
                    {asking.kind === "asking" ? "updating…" : stale ? "update (old)" : "update"}
                  </button>
                  <button type="button" className={x.link} onClick={() => copy(locationText(fix), "loc")}>
                    {done("loc") ? (state === "copied" ? "copied" : "couldn't copy") : "copy"}
                  </button>
                  <a className={x.link} href={mapLink(fix)} target="_blank" rel="noopener noreferrer" title="Opens Google Maps, which receives these coordinates">
                    maps ↗
                  </a>
                </p>
              </div>
            </div>
          </>
        ) : (
          <p className={x.fixMeta}>
            <button type="button" className={x.link} onClick={onLocate} disabled={asking.kind === "asking"}>
              <Icon name="pin" className={x.inline} />
              {asking.kind === "asking" ? "locating…" : "add my location"}
            </button>
          </p>
        )}
        {status && (
          <p className={x.quiet} role="status">
            {status}
          </p>
        )}
        <button type="button" className={x.close} onClick={onClose} aria-label="Close location sharing">
          <Icon name="close" />
        </button>
      </div>

      <div className={x.extras}>
        <Extra label="landmark" value={draft.landmark} placeholder="Blue gate by the chapel, 3rd floor" onChange={(v) => onDraft({ ...draft, landmark: v })} />
        <Extra label="what happened" value={draft.happened} placeholder="Two people hurt, car accident" onChange={(v) => onDraft({ ...draft, happened: v })} />
      </div>

      {editing ? (
        <textarea className={x.message} value={message} onChange={(e) => onDraft({ ...draft, edited: e.target.value, from: lines })} rows={Math.min(9, message.split("\n").length + 1)} aria-label="Your message" autoComplete="off" spellCheck={false} />
      ) : (
        <pre className={x.preview} tabIndex={0} aria-label="Your message">
          {message}
        </pre>
      )}

      <div className={x.shareActions}>
        <button type="button" className={x.primary} onClick={() => copy(message, "msg")}>
          <Icon name={done("msg") && state === "copied" ? "check" : "copy"} className={x.inline} />
          {done("msg") ? (state === "copied" ? "copied" : "couldn't copy: select it above") : "copy message"}
        </button>
        {canShare && (
          <button type="button" className={x.link} onClick={() => navigator.share({ text: message }).catch(() => undefined)}>
            share…
          </button>
        )}
        <a className={x.link} href={`sms:?&body=${encodeURIComponent(message)}`}>
          text
        </a>
        <button type="button" className={x.link} onClick={() => setEditing((e) => (e ? null : { since: now }))}>
          {editing ? "done" : "edit"}
        </button>
        {draft.edited !== null && (
          <button type="button" className={x.link} onClick={() => onDraft({ ...draft, edited: null, from: [] })}>
            undo edits
          </button>
        )}
        <span className={x.prepared}>prepared here, not sent</span>
      </div>
    </section>
  );
}

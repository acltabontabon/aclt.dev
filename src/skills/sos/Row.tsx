import { useId, useState } from "react";
import { useCopy } from "./copy";
import { telHref } from "./dial";
import { Icon } from "./icons";
import { label } from "./places/places";
import { day, isStale, LINE_LABEL } from "./registry/registry";
import type { Channel, Contact } from "./registry/types";
import x from "./sos.module.css";

/*
 * One line of the directory, the same shape for every entry:
 *
 *   ▪ Philippine Red Cross                   143               ☎  ⧉
 *     ambulance, rescue · nationwide         +1 number
 *
 * Beside where it applies, what answers: "dispatch" (it sends help),
 * "office line" (an office's number, which may keep office hours); a
 * purpose-made help line says nothing extra.
 *
 * The number is the thing to read; call (or text) and copy sit in the same
 * place on every row. Limits that change how you dial (a local number, a
 * network, "text only") stay beside the number; the rest (other numbers,
 * notes, the source and when it was read) opens under the row.
 */

function host(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}


/** A number in groups that never break inside: "(02) 8790-2300" wraps only at its spaces. */
function Digits({ value }: { value: string }) {
  return (
    <>
      {value.split(" ").map((part, i) => (
        <span key={i} className={x.nowrap}>
          {i > 0 ? " " : ""}
          {part}
        </span>
      ))}
    </>
  );
}

function Actions({ channel, org, urgent }: { channel: Channel; org: string; urgent: boolean }) {
  const [state, copy] = useCopy();
  if (channel.type === "web") {
    return (
      <span className={x.actions}>
        <a className={x.act} href={channel.value} target="_blank" rel="noopener noreferrer" aria-label={`Open ${org}'s official site`}>
          <Icon name="next" />
        </a>
      </span>
    );
  }
  const sms = channel.type === "sms";
  const tel = telHref(channel.value);
  return (
    <span className={x.actions}>
      <a className={x.act} data-urgent={urgent || undefined} href={tel ? (sms ? tel.replace(/^tel:/, "sms:") : tel) : undefined} aria-label={`${sms ? "Text" : "Call"} ${org}, ${channel.value}`}>
        <Icon name={sms ? "text" : "phone"} />
      </a>
      <button type="button" className={x.act} onClick={() => copy(channel.value)} aria-label={`Copy ${channel.value}`}>
        <Icon name={state === "copied" ? "check" : "copy"} />
        {state !== "idle" && (
          <span className={x.toast} role="status">
            {state === "copied" ? "copied" : "couldn't copy"}
          </span>
        )}
      </button>
    </span>
  );
}

function Line({ channel, org, urgent, extra }: { channel: Channel; org: string; urgent: boolean; extra?: React.ReactNode }) {
  return (
    <div className={x.line}>
      <span className={x.value}>
        {channel.type === "web" ? (
          <span className={x.web}>{host(channel.value)}</span>
        ) : (
          <span>
            <Digits value={channel.value} />
          </span>
        )}
        {(channel.note || channel.type === "sms" || extra) && (
          <span className={x.dial}>
            {channel.note ?? (channel.type === "sms" ? "text" : "")}
            {extra}
          </span>
        )}
      </span>
      <Actions channel={channel} org={org} urgent={urgent} />
    </div>
  );
}

export function Row({ contact, now }: { contact: Contact; now: number | null }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const [first, ...more] = contact.channels;
  const urgent = contact.kind === "emergency";
  const limits = [contact.hours, contact.restrictions].filter(Boolean).join(" · ");
  const stale = isStale(contact.checked, now);
  const answers = LINE_LABEL[contact.line];
  return (
    <li className={x.row} data-kind={contact.kind} data-open={open || undefined}>
      <button type="button" className={x.who} aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        <span className={x.mark} aria-hidden="true" />
        <span className={x.org}>{contact.org}</span>
        <span className={x.what}>
          {contact.service}
          {limits && <span className={x.limits}> · {limits}</span>}
          {contact.status === "conflict" && <span className={x.differ}> · sources differ</span>}
        </span>
        <span className={x.meta}>
          {answers && <span className={x.answers} data-line={contact.line}>{answers}</span>}
          {contact.coverage !== "PH" && <span className={x.local}>{label(contact.coverage)}</span>}
          <Icon name="next" className={x.caret} />
        </span>
      </button>
      <div className={x.reach}>
        <Line
          channel={first}
          org={contact.org}
          urgent={urgent}
          extra={
            more.length > 0 && (
              <>
                {first.note || first.type === "sms" ? " · " : ""}
                <button type="button" className={x.moreToggle} aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
                  +{more.length} more
                </button>
              </>
            )
          }
        />
      </div>
      <div id={id} className={x.more} hidden={!open}>
        {more.length > 0 && (
          <div className={x.moreLines}>
            {more.map((ch) => (
              <Line key={`${ch.type}-${ch.value}`} channel={ch} org={contact.org} urgent={urgent} />
            ))}
          </div>
        )}
        <div className={x.moreText}>
          {contact.note && <p className={contact.status === "conflict" ? x.differ : undefined}>{contact.note}</p>}
          <p className={x.source}>
            source{" "}
            <a href={contact.source} target="_blank" rel="noopener noreferrer">
              {host(contact.source)}
            </a>
            {more.filter((ch) => ch.source).map((ch) => (
              <span key={ch.value}>
                {" · "}
                {ch.value}:{" "}
                <a href={ch.source} target="_blank" rel="noopener noreferrer">
                  {host(ch.source!)}
                </a>
              </span>
            ))}
            <span className={stale ? x.stale : undefined}>
              {" · "}
              {contact.checkedBy === "person" ? "confirmed" : "read"} {day(contact.checked)}
            </span>
          </p>
        </div>
      </div>
    </li>
  );
}

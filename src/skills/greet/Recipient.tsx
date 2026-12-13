import { useEffect, useState } from "react";
import { useTerminal } from "@/terminal/context";
import { download } from "../hooks";
import { Button, Toolbar } from "../ui";
import { greetingImage } from "./image";
import type { Greeting } from "./payload";
import Scene from "./Scene";
import { ART_LABEL, transmissionLabel } from "./templates";
import k from "../skills.module.css";
import g from "./greet.module.css";

/**
 * What someone sees when they open a greeting link: a transmission, then
 * the message. Every word is in the page from the start; the arrival is CSS
 * on top, and any tap ends it.
 */
export default function Recipient({ greeting, preview = false }: { greeting: Greeting; preview?: boolean }) {
  const { run } = useTerminal();
  const [round, setRound] = useState(0);
  const [skipped, setSkipped] = useState(false);
  const [saving, setSaving] = useState(false);
  const sender = greeting.from || "someone who didn't sign";

  useEffect(() => {
    setSkipped(false);
  }, [round]);

  const save = async () => {
    setSaving(true);
    try {
      download(`greeting-for-${greeting.to.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30) || "you"}.png`, await greetingImage(greeting));
    } finally {
      setSaving(false);
    }
  };

  return (
    <article key={round} className={g.transmission} data-skipped={skipped || undefined} onPointerDown={() => setSkipped(true)} aria-label={`A greeting for ${greeting.to}`}>
      <header className={g.header}>
        <p className={k.banner}>INCOMING HUMAN TRANSMISSION</p>
        <dl className={g.meta}>
          <div>
            <dt>Recipient</dt>
            <dd>{greeting.to}</dd>
          </div>
          <div>
            <dt>Sender</dt>
            <dd>{sender}</dd>
          </div>
          <div>
            <dt>Occasion</dt>
            <dd>{transmissionLabel(greeting.o, greeting.c, greeting.p)}</dd>
          </div>
          {greeting.d && (
            <div>
              <dt>Date</dt>
              <dd>{greeting.d}</dd>
            </div>
          )}
        </dl>
        <p className={g.decoding}>{greeting.p === "sincere" ? "Decoding something unusually sincere…" : "Decoding unsolicited human affection…"}</p>
        <p className={g.received}>
          Status: <span className={k.okText}>Transmission received.</span>
        </p>
      </header>

      <div className={g.art}>
        <Scene art={greeting.a} seed={greeting.s} label={`${ART_LABEL[greeting.a]}, drawn in characters`} />
      </div>

      <div className={g.letter}>
        <h2 className={g.headline}>{greeting.h}</h2>
        <p className={g.body}>{greeting.b}</p>
        {greeting.m && <p className={g.message}>{greeting.m}</p>}
        <p className={g.signature}>— {sender}</p>
      </div>

      <p className={g.established}>Human connection established.</p>

      <Toolbar>
        <Button onClick={() => setRound((r) => r + 1)}>replay</Button>
        <Button onClick={save} disabled={saving}>
          {saving ? "drawing…" : "save as image"}
        </Button>
        {!preview && (
          <Button primary onClick={() => run("/greet")}>
            make one for someone
          </Button>
        )}
        {!preview && greeting.o === "birthday" && (
          <Button onClick={() => run("/wish")}>make a wish</Button>
        )}
      </Toolbar>
      <p className={g.fine}>
        Created with Human Connection Protocol on acltabontabon.com. The sender's name is whatever the person who made this link typed; this site
        doesn't check it, store it, or know who sent it.
      </p>
    </article>
  );
}

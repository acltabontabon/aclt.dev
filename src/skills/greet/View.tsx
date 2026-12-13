import { useEffect, useMemo, useState } from "react";
import { useBlock, useTerminal } from "@/terminal/context";
import { Cmd, Next, P } from "@/terminal/present";
import { pick } from "@/terminal/lib/seed";
import type { SkillViewProps } from "../catalog";
import { copyText, download, useMounted } from "../hooks";
import { isRecord, useStored } from "../lib/storage";
import { Button, Choice, CopyButton, Note, TextField, Toolbar } from "../ui";
import { greetingImage } from "./image";
import { ARTS, decode, encode, LANGS, LIMITS, looksLikeGreeting, MAX_FRAGMENT, OCCASIONS, RELATIONS, TONES, validate, type ArtId, type DecodeError, type Greeting, type Lang, type Occasion, type Relation, type Tone } from "./payload";
import Recipient from "./Recipient";
import { ART_LABEL, compose, LANG_LABEL, OCCASION_INFO, occasionInfo, TONE_INFO } from "./templates";
import k from "../skills.module.css";
import g from "./greet.module.css";

const WORKING = [
  "Attempting to express human emotions…",
  "Emotional intelligence module loaded. Unexpectedly.",
  "Translating feelings into machine-readable format…",
  "Compiling unsolicited affection…",
  "Searching for appropriate human words…",
  "Deploying positive sentiment to production…",
  "Discovering that not everything requires a technical specification…",
  "Performing sentiment deployment without a rollback strategy…",
  "Feelings have passed integration testing. Somehow.",
];

const BROKEN: Record<DecodeError, string> = {
  empty: "This link has no greeting in it.",
  version: "This greeting was made by a newer version of this page. Try reloading.",
  malformed: "This greeting link is damaged. Some apps cut long links short; ask the sender to send it again, or as an image.",
  "too-large": "This link is larger than any greeting this page makes, so it wasn't opened.",
  invalid: "This link isn't a greeting this page made, so it wasn't opened.",
};

const PREFS = { lang: "en" as Lang, tone: "witty" as Tone };
function cleanPrefs(raw: unknown) {
  if (!isRecord(raw)) return undefined;
  return {
    lang: LANGS.includes(raw.lang as Lang) ? (raw.lang as Lang) : PREFS.lang,
    tone: TONES.includes(raw.tone as Tone) && raw.tone !== "sincere" ? (raw.tone as Tone) : PREFS.tone,
  };
}

/** /wish: a symbolic wish. Nothing is kept. */
function Wish() {
  const [wish, setWish] = useState("");
  const [made, setMade] = useState(false);
  return (
    <>
      <p className={k.banner}>WISH PROTOCOL</p>
      {!made ? (
        <>
          <p className={k.muted}>Close your eyes. Type it, or don't. Either way it stays between you and the candles.</p>
          <TextField label="your wish" value={wish} onChange={setWish} placeholder="(optional)" maxLength={200} mono={false} />
          <Toolbar>
            <Button primary onClick={() => (setMade(true), setWish(""))}>
              blow out the candles
            </Button>
          </Toolbar>
        </>
      ) : (
        <>
          <pre className={g.smoke} aria-hidden="true">{"   ~   ~   ~\n   '   '   '\n   |   |   |\n.~~~~~~~~~~~~~."}</pre>
          <p className={k.big}>Wish received.</p>
          <p className={k.muted}>It was not stored, sent or read. I checked. Delivery timeline: unknown, but people say these work.</p>
        </>
      )}
    </>
  );
}

export default function GreetView({ command, args }: SkillViewProps) {
  const { block } = useBlock();
  const { prefs: runtime, setPrefs: setRuntime } = useTerminal();
  const mounted = useMounted();
  const [received, setReceived] = useState<{ greeting: Greeting } | { error: DecodeError } | null>(null);

  // A link with a greeting in its fragment opens straight into the greeting.
  useEffect(() => {
    if (command !== "greet" || !block.id.startsWith("initial")) return;
    const fragment = window.location.hash;
    const root = document.documentElement;
    if (!looksLikeGreeting(fragment)) {
      if (fragment.length > 1 && /^#\d/.test(fragment)) setReceived({ error: "malformed" });
      delete root.dataset.transmission;
      return;
    }
    let cancelled = false;
    void decode(fragment).then((result) => {
      if (cancelled) return;
      setReceived(result.ok ? { greeting: result.greeting } : { error: result.error });
      delete root.dataset.transmission;
    });
    return () => {
      cancelled = true;
    };
  }, [command, block.id]);

  const word = (args[0] ?? "").toLowerCase();
  const toFlag = /--to\s+(\S+)/.exec(args.join(" "))?.[1];
  const sincereAsked = /^(sincere|emotionally-available|vulnerable)$/.test(word);
  const [stored, setStored] = useStored("act.greet", PREFS, cleanPrefs);

  const [occasion, setOccasion] = useState<Occasion>(OCCASIONS.includes(word as Occasion) ? (word as Occasion) : "birthday");
  const [custom, setCustom] = useState("");
  const [to, setTo] = useState(toFlag ? toFlag.charAt(0).toUpperCase() + toFlag.slice(1) : "");
  const [from, setFrom] = useState("");
  const [relation, setRelation] = useState<Relation>("friend");
  const [langChoice, setLang] = useState<Lang | null>(null);
  const [toneChoice, setTone] = useState<Tone | null>(sincereAsked ? "sincere" : null);
  const [artChoice, setArt] = useState<ArtId | null>(null);
  const [date, setDate] = useState("");
  const [message, setMessage] = useState("");
  const [seed, setSeed] = useState(() => (block.seed >>> 0) || 1);
  const [edited, setEdited] = useState<{ headline: string; body: string } | null>(null);
  const [regens, setRegens] = useState(0);
  const [link, setLink] = useState<{ url: string; key: string } | null>(null);
  const [preview, setPreview] = useState(false);
  const [problem, setProblem] = useState("");

  const lang = langChoice ?? stored.lang;
  const tone = toneChoice ?? stored.tone;
  const art = artChoice ?? occasionInfo(occasion).art;
  const sincereUnlocked = runtime.unlocked.includes("sincere") || sincereAsked;

  useEffect(() => {
    if (sincereAsked && !runtime.unlocked.includes("sincere")) setRuntime({ unlocked: [...runtime.unlocked, "sincere"] });
  }, [sincereAsked, runtime.unlocked, setRuntime]);

  const generated = useMemo(() => compose({ occasion, custom, to, lang, tone, relation, seed }), [occasion, custom, to, lang, tone, relation, seed]);
  const headline = edited?.headline ?? generated.headline;
  const body = edited?.body ?? generated.body;

  const draft: Greeting | null = useMemo(
    () => validate({ v: 1, o: occasion, c: custom, to: to.trim(), from: from.trim(), h: headline, b: body, m: message, l: lang, p: tone, a: art, d: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "", s: seed }),
    [occasion, custom, to, from, headline, body, message, lang, tone, art, date, seed],
  );
  const draftKey = JSON.stringify(draft);
  const stale = link !== null && link.key !== draftKey;

  if (command === "wish") return <Wish />;

  if (received && "greeting" in received) return <Recipient greeting={received.greeting} />;

  const regenerate = () => {
    setEdited(null);
    setSeed((Math.random() * 0xffffffff) >>> 0 || 1);
    setRegens((n) => n + 1);
  };

  const approve = async () => {
    setProblem("");
    if (!draft) {
      setProblem("A greeting needs at least a name for the person it's for.");
      return;
    }
    const fragment = await encode(draft);
    if (fragment.length > MAX_FRAGMENT) {
      setProblem("That's too long to fit in a link. Shorten the message, or save it as an image and send that.");
      return;
    }
    setLink({ url: `${window.location.origin}/greet/#${fragment}`, key: draftKey });
  };

  const plain = draft ? `${draft.h}\n\n${draft.b}${draft.m ? `\n\n${draft.m}` : ""}\n\n— ${draft.from || "someone who thought of you"}` : "";
  const share = async () => {
    if (!link) return;
    try {
      await navigator.share({ title: "A greeting for you", text: `A small something for ${draft?.to ?? "you"}:`, url: link.url });
    } catch {
      await copyText(link.url);
    }
  };

  return (
    <>
      <div>
        <p className={k.banner}>HUMAN CONNECTION PROTOCOL</p>
        <p className={k.muted}>Make a small greeting and send it as a link. It's made here, in your browser, and lives entirely inside the link: nothing is stored on any server.</p>
      </div>

      {received && "error" in received && <Note tone="error">{BROKEN[received.error]}</Note>}

      <div className={g.composer}>
        <Choice
          label="occasion"
          value={occasion}
          compact
          onChange={(v) => (setOccasion(v), setArt(null))}
          options={OCCASION_INFO.map((o) => ({ value: o.id, label: o.label }))}
        />
        {occasion === "custom" && <TextField label="What's the occasion?" value={custom} onChange={setCustom} placeholder="passing the bar" maxLength={LIMITS.c} mono={false} />}

        <div className={k.grid}>
          <TextField label="For" value={to} onChange={setTo} placeholder="Juan" maxLength={LIMITS.to} mono={false} name="greet-to" />
          <TextField label="From" value={from} onChange={setFrom} placeholder="your name" maxLength={LIMITS.from} mono={false} name="greet-from" hint="Shown as written. Nobody checks it." />
          <TextField label="Date (optional)" value={date} onChange={setDate} placeholder="2027-03-14" maxLength={10} />
        </div>

        <div className={g.options}>
          <Choice label="they are your" value={relation} compact onChange={setRelation} options={RELATIONS.map((r) => ({ value: r, label: r }))} />
          <Choice label="language" value={lang} compact onChange={(v) => (setLang(v), setStored((s) => ({ ...s, lang: v })), setEdited(null))} options={LANGS.map((l) => ({ value: l, label: LANG_LABEL[l] }))} />
          <Choice
            label="personality"
            value={tone}
            onChange={(v) => {
              setTone(v);
              if (v !== "sincere") setStored((s) => ({ ...s, tone: v }));
              setEdited(null);
            }}
            options={TONE_INFO.filter((t) => !t.hidden || sincereUnlocked).map((t) => ({ value: t.id, label: t.label, hint: t.note }))}
          />
          <Choice label="artwork" value={art} compact onChange={setArt} options={ARTS.map((a) => ({ value: a, label: ART_LABEL[a] }))} />
        </div>
        {!sincereUnlocked && regens >= 3 && tone === "wholesome" && (
          <Note>
            Vulnerability detected. A rarer setting is available.{" "}
            <button type="button" className={k.accent} onClick={() => (setRuntime({ unlocked: [...runtime.unlocked, "sincere"] }), setTone("sincere"))}>
              Become emotionally available
            </button>
          </Note>
        )}
        {generated.softened && <Note>Kept gentle: some occasions deserve sincerity more than jokes.</Note>}

        <TextField
          label="Your message: the part that matters"
          value={message}
          onChange={setMessage}
          multiline
          rows={4}
          maxLength={LIMITS.m}
          mono={false}
          placeholder="Say the thing only you would say."
          hint="It goes in the link as written. Links aren't encrypted: anyone who has it can read it."
        />

        <section className={g.draft} aria-label="The generated greeting">
          <p className={k.label}>
            the greeting <span className={g.status}>{pick(WORKING, seed)}</span>
          </p>
          <TextField label="Headline" value={headline} onChange={(v) => setEdited({ headline: v, body })} maxLength={LIMITS.h} mono={false} />
          <TextField label="Wording" value={body} onChange={(v) => setEdited({ headline, body: v })} multiline rows={8} maxLength={LIMITS.b} mono={false} />
          <Toolbar>
            <Button onClick={regenerate}>another version</Button>
            {edited && <Button onClick={() => setEdited(null)}>undo my edits</Button>}
            <Button onClick={() => setPreview((p) => !p)} pressed={preview} disabled={!draft}>
              {preview ? "hide preview" : "preview what they'll see"}
            </Button>
          </Toolbar>
        </section>

        {preview && draft && mounted && (
          <div className={g.previewFrame}>
            <Recipient greeting={draft} preview />
          </div>
        )}

        <Toolbar>
          <Button primary onClick={() => void approve()} disabled={!draft}>
            {link && !stale ? "link ready" : "approve and make the link"}
          </Button>
        </Toolbar>
        {problem && <Note tone="error">{problem}</Note>}

        {link && (
          <section className={g.share} aria-label="Share">
            {stale && <Note tone="warn">You've changed it since. Make the link again to include the changes.</Note>}
            <label className={k.label} htmlFor="greet-link">
              the link
            </label>
            <input id="greet-link" className={g.link} readOnly value={link.url} onFocus={(e) => e.currentTarget.select()} />
            <Toolbar>
              <CopyButton text={link.url} label="copy link" />
              {typeof navigator !== "undefined" && "share" in navigator && <Button onClick={() => void share()}>share…</Button>}
              <CopyButton text={plain} label="copy as text" />
              <Button onClick={async () => draft && download(`greeting-for-${draft.to.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30)}.png`, await greetingImage(draft))}>save as image</Button>
            </Toolbar>
            <p className={k.muted}>
              {link.url.length.toLocaleString("en")} characters.{" "}
              {link.url.length > 2000 ? "A long link: most apps handle it, a few may cut it short. The image is the safe fallback." : "Short enough for any messaging app."}
            </p>
            <Note>
              How this works: the greeting is written into the link itself, after the #, which browsers never send to a server. So nothing is stored
              anywhere, and nothing can be taken back. Anyone with the link can read it, forward it, or change it. It isn't encrypted.
            </Note>
          </section>
        )}
      </div>

      <Next>
        <Cmd chip to="/greet thank-you">
          a thank-you instead
        </Cmd>
        <Cmd chip to="/skills">
          other skills
        </Cmd>
      </Next>
      <P dim>Previews show a generic picture in chat apps. The personal part only appears when the link is opened.</P>
    </>
  );
}

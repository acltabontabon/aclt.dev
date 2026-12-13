import { useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useBlock, useTerminal } from "@/terminal/context";
import type { SkillViewProps } from "../catalog";
import { copyText, download, useMounted } from "../hooks";
import { isRecord, useStored } from "../lib/storage";
import { Note } from "../ui";
import { EN } from "./corpus/en";
import type { LanguageCorpus } from "./corpus/types";
import { generate } from "./generate";
import { greetingImage } from "./image";
import { artsFor } from "./look";
import { encode, LANGS, LIMITS, looksLikeGreeting, MAX_FRAGMENT, RELATIONS, TONES, validate, type ArtId, type DecodeError, type Greeting, type Lang, type Occasion, type Relation, type Tone } from "./payload";
import { GreetingStage } from "./Stage";
import { ART_LABEL, LANG_LABEL, OCCASION_INFO, TONE_INFO } from "./templates";
import k from "../skills.module.css";
import g from "./greet.module.css";

/**
 * Human Connection Protocol: a small greeting workshop. Three questions (who,
 * what for, what kind of personality), and the greeting is already there,
 * drawn exactly as the recipient will see it. Everything else is optional,
 * behind "make it personal". Sharing is one button: the link is made and
 * copied in the same click.
 *
 * The wording is generated from the corpus (generate.ts) and travels in the
 * link as approved text, so nothing about a sent greeting depends on this
 * page staying the same.
 */

const BROKEN: Record<DecodeError, string> = {
  empty: "That link has no greeting in it.",
  version: "That greeting was made by a newer version of this page. Try reloading.",
  malformed: "That greeting link is damaged. Some apps cut long links short; ask the sender to send it again.",
  "too-large": "That link is larger than any greeting this page makes, so it wasn't opened.",
  invalid: "That link isn't a greeting this page made, so it wasn't opened.",
};

/** The other languages load when chosen; English is always here. */
const CORPORA: Record<Lang, () => Promise<LanguageCorpus>> = {
  en: async () => EN,
  fil: () => import("./corpus/fil").then((m) => m.FIL),
  taglish: () => import("./corpus/taglish").then((m) => m.TAGLISH),
};

/** The occasions on show; the rest are one tap away. */
const FIRST: Occasion[] = ["birthday", "thank-you", "congratulations", "christmas", "new-year", "just-because"];

const PREFS = { lang: "en" as Lang, tone: "witty" as Tone };
function cleanPrefs(raw: unknown) {
  if (!isRecord(raw)) return undefined;
  return {
    lang: LANGS.includes(raw.lang as Lang) ? (raw.lang as Lang) : PREFS.lang,
    tone: TONES.includes(raw.tone as Tone) && raw.tone !== "sincere" ? (raw.tone as Tone) : PREFS.tone,
  };
}

const newSeed = () => 1 + Math.floor(Math.random() * 99999);

/** /wish: a symbolic wish. Nothing is kept. */
function Wish() {
  const [made, setMade] = useState(false);
  return (
    <div className={g.wish}>
      <p className={k.banner}>WISH PROTOCOL</p>
      {!made ? (
        <>
          <p className={k.muted}>Close your eyes. Think of it. It stays between you and the candles.</p>
          <button type="button" className={g.primary} onClick={() => setMade(true)}>
            blow out the candles
          </button>
        </>
      ) : (
        <>
          <pre className={g.smoke} aria-hidden="true">{"   ~   ~   ~\n   '   '   '\n   |   |   |\n.~~~~~~~~~~~~~."}</pre>
          <p className={k.big}>Wish submitted. Fulfillment remains eventually consistent.</p>
        </>
      )}
    </div>
  );
}

function Chips<T extends string>({ value, options, onChange, label }: { value: T; options: readonly { id: T; label: string; note?: string }[]; onChange: (id: T) => void; label: string }) {
  return (
    <div className={g.chips} role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button key={option.id} type="button" role="radio" aria-checked={option.id === value} className={g.chip} onClick={() => onChange(option.id)} title={option.note}>
          {option.label}
        </button>
      ))}
    </div>
  );
}

export default function GreetView({ args }: SkillViewProps) {
  const { block } = useBlock();
  // `/wish`, a secret, arrives as the mode "wish"
  const wish = (args[0] ?? "").toLowerCase() === "wish";
  const { prefs: runtime, setPrefs: setRuntime } = useTerminal();
  const mounted = useMounted();
  const [broken, setBroken] = useState<DecodeError | null>(null);

  // A greeting link opens on its own page (Terminal hands it to Stage.tsx); one only shaped like one gets a note here.
  useEffect(() => {
    if (wish || !block.id.startsWith("initial")) return;
    const fragment = window.location.hash;
    if (!looksLikeGreeting(fragment) && fragment.length > 1 && /^#\d/.test(fragment)) setBroken("malformed");
  }, [wish, block.id]);

  const word = (args[0] ?? "").toLowerCase();
  const sincereAsked = /^(sincere|emotionally-available|vulnerable)$/.test(word);
  const [stored, setStored] = useStored("act.greet", PREFS, cleanPrefs);

  // the three questions
  const [to, setTo] = useState("");
  const [occasion, setOccasion] = useState<Occasion>(OCCASION_INFO.some((o) => o.id === word) ? (word as Occasion) : "birthday");
  const [toneChoice, setTone] = useState<Tone | null>(sincereAsked ? "sincere" : null);
  // everything else, optional
  const [custom, setCustom] = useState("");
  const [from, setFrom] = useState("");
  const [message, setMessage] = useState("");
  const [langChoice, setLang] = useState<Lang | null>(null);
  const [relation, setRelation] = useState<Relation>("friend");
  const [artChoice, setArt] = useState<ArtId | null>(null);
  const [date, setDate] = useState("");
  // the variation: wording and look move separately
  const [wordSeed, setWordSeed] = useState(() => ((block.seed >>> 0) % 99999) + 1);
  const [lookSeed, setLookSeed] = useState(() => ((block.seed >>> 7) % 99999) + 1);
  const [edited, setEdited] = useState<{ headline: string; body: string } | null>(null);
  const [personal, setPersonal] = useState(false);
  const [moreOccasions, setMoreOccasions] = useState(!FIRST.includes(occasion));
  const [corpus, setCorpus] = useState<LanguageCorpus>(EN);
  const [shared, setShared] = useState<{ url: string; key: string; copied: boolean } | null>(null);
  const [problem, setProblem] = useState("");
  const [full, setFull] = useState(false);
  const recent = useRef(new Set<string>());
  // what to steer away from, fixed when a new version is asked for, so typing a name never reshuffles the words
  const [avoid, setAvoid] = useState<ReadonlySet<string>>(() => new Set());

  const lang = langChoice ?? stored.lang;
  const tone = toneChoice ?? stored.tone;
  const sincereUnlocked = runtime.unlocked.includes("sincere") || sincereAsked;
  const arts = artsFor(occasion);
  const art = artChoice ?? arts[lookSeed % arts.length];

  useEffect(() => {
    if (sincereAsked && !runtime.unlocked.includes("sincere")) setRuntime({ unlocked: [...runtime.unlocked, "sincere"] });
  }, [sincereAsked, runtime.unlocked, setRuntime]);

  useEffect(() => {
    let live = true;
    void CORPORA[lang]().then((loaded) => live && setCorpus(loaded));
    return () => {
      live = false;
    };
  }, [lang]);

  // Esc leaves the full-screen preview
  useEffect(() => {
    if (!full) return;
    const onKey = (event: KeyboardEvent) => event.key === "Escape" && setFull(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [full]);

  const generated = useMemo(
    () => generate(corpus, { occasion, custom, to, tone, relation, seed: wordSeed, avoid }),
    [corpus, occasion, custom, to, tone, relation, wordSeed, avoid],
  );
  useEffect(() => {
    generated.used.forEach((text) => recent.current.add(text));
    // remember a few dozen, so the oldest come back eventually
    if (recent.current.size > 60) recent.current = new Set([...recent.current].slice(-40));
  }, [generated]);

  const headline = edited?.headline ?? generated.headline;
  const body = edited?.body ?? generated.body;
  const name = to.trim();

  const draft: Greeting | null = useMemo(
    () =>
      validate({ v: 1, o: occasion, c: custom, to: name || "you", from: from.trim(), h: headline, b: body, m: message, l: lang, p: tone, a: art, d: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "", s: lookSeed }),
    [occasion, custom, name, from, headline, body, message, lang, tone, art, date, lookSeed],
  );
  const draftKey = JSON.stringify(draft);
  const current = shared && shared.key === draftKey ? shared : null;

  if (wish) return <Wish />;

  /** Another version: new words and a new look, unless the words were edited by hand (those stay). */
  const freshWords = () => {
    setAvoid(new Set(recent.current));
    setWordSeed(newSeed());
  };
  const another = () => {
    if (!edited) freshWords();
    setLookSeed(newSeed());
    setArt(null);
  };
  const surprise = () => {
    const playful = TONE_INFO.filter((t) => !t.hidden || sincereUnlocked).map((t) => t.id);
    setTone(playful[Math.floor(Math.random() * playful.length)]);
    setEdited(null);
    freshWords();
    setLookSeed(newSeed());
    setArt(null);
  };

  const share = async () => {
    setProblem("");
    if (!draft) return;
    const fragment = await encode(draft);
    if (fragment.length > MAX_FRAGMENT) {
      setProblem("That's too long for a link. Shorten your message a little, or keep it as an image.");
      return;
    }
    const url = `${window.location.origin}/greet/#${fragment}`;
    const copied = await copyText(url);
    setShared({ url, key: draftKey, copied });
  };

  const plain = draft ? `${draft.h}\n\n${draft.b}${draft.m ? `\n\n${draft.m}` : ""}${draft.from ? `\n\n— ${draft.from}` : ""}` : "";
  const nativeShare = async () => {
    if (!current) return;
    try {
      await navigator.share({ title: "A greeting for you", text: `A small something for ${draft?.to ?? "you"}`, url: current.url });
    } catch {
      /* closed, or not supported: the link is already copied */
    }
  };
  const saveImage = async () => draft && download(`greeting-for-${draft.to.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30) || "you"}.png`, await greetingImage(draft));

  const occasions = OCCASION_INFO.filter((o) => moreOccasions || FIRST.includes(o.id) || o.id === occasion);
  const tones = TONE_INFO.filter((t) => !t.hidden || sincereUnlocked);

  return (
    <div className={g.workshop}>
      {broken && <Note tone="error">{BROKEN[broken]}</Note>}

      <section className={g.controls} aria-label="Make a greeting">
        <p className={k.banner}>HUMAN CONNECTION PROTOCOL</p>

        <label className={g.forLine}>
          <span>A small something for</span>
          <input
            className={g.name}
            value={to}
            onChange={(event) => setTo(event.target.value)}
            placeholder="their name"
            maxLength={LIMITS.to}
            name="greet-to"
            autoComplete="off"
            spellCheck={false}
          />
        </label>

        <div className={g.question}>
          <span className={g.ask}>for</span>
          <Chips
            label="Occasion"
            value={occasion}
            onChange={(id) => (setOccasion(id), setArt(null), setEdited(null))}
            options={occasions.map((o) => ({ id: o.id, label: o.label }))}
          />
          {!moreOccasions && (
            <button type="button" className={g.more} onClick={() => setMoreOccasions(true)}>
              more…
            </button>
          )}
        </div>
        {occasion === "custom" && (
          <input className={g.field} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="what's the occasion? (passing the bar)" maxLength={LIMITS.c} aria-label="Custom occasion" />
        )}

        <div className={g.question}>
          <span className={g.ask}>personality</span>
          <Chips
            label="Personality"
            value={tone}
            onChange={(id) => {
              setTone(id);
              if (id !== "sincere") setStored((s) => ({ ...s, tone: id }));
              setEdited(null);
            }}
            options={tones.map((t) => ({ id: t.id, label: t.label, note: t.note }))}
          />
        </div>
        {generated.softened && <p className={g.aside}>Kept gentle: this occasion deserves it.</p>}

        <div className={g.actions}>
          <button type="button" className={g.primary} onClick={() => void share()} disabled={!draft}>
            {current ? (current.copied ? "link copied ✓" : "link ready") : "share greeting"}
          </button>
          <button type="button" className={g.secondary} onClick={another}>
            another version
          </button>
          <button type="button" className={g.secondary} aria-expanded={personal} onClick={() => setPersonal((p) => !p)}>
            make it personal
          </button>
        </div>

        {current && (
          <div className={g.shared} role="status">
            <p>{current.copied ? "Copied. " : ""}Anyone with the link can read this greeting.</p>
            {!current.copied && <input className={g.field} readOnly value={current.url} onFocus={(e) => e.currentTarget.select()} aria-label="The link" />}
            <div className={g.quiet}>
              {typeof navigator !== "undefined" && "share" in navigator && (
                <button type="button" onClick={() => void nativeShare()}>
                  share to…
                </button>
              )}
              <button type="button" onClick={() => void copyText(plain)}>
                copy as text
              </button>
              <button type="button" onClick={() => void saveImage()}>
                save as image
              </button>
            </div>
            <details className={g.details}>
              <summary>how links work</summary>
              The whole greeting is written into the link, after the #, which browsers don't send to any server. Nothing is stored anywhere, so it
              can't be taken back, and it isn't encrypted: whoever has the link can read it, forward it, or change it. The sender's name is
              whatever was typed; nobody checks it.
            </details>
          </div>
        )}
        {problem && <Note tone="error">{problem}</Note>}

        {personal && (
          <div className={g.personal}>
            <textarea
              className={g.message}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Say the thing only you would say. (optional)"
              rows={3}
              maxLength={LIMITS.m}
              aria-label="Your own message"
            />
            <input className={g.field} value={from} onChange={(e) => setFrom(e.target.value)} placeholder="from (your name, as you'd sign it)" maxLength={LIMITS.from} aria-label="From" />
            <div className={g.question}>
              <span className={g.ask}>language</span>
              <Chips
                label="Language"
                value={lang}
                onChange={(id) => (setLang(id), setStored((s) => ({ ...s, lang: id })), setEdited(null))}
                options={LANGS.map((l) => ({ id: l, label: LANG_LABEL[l] }))}
              />
            </div>
            <div className={g.question}>
              <span className={g.ask}>they're your</span>
              <Chips label="Relationship" value={relation} onChange={(id) => (setRelation(id), setEdited(null))} options={RELATIONS.map((r) => ({ id: r, label: r }))} />
            </div>
            <div className={g.question}>
              <span className={g.ask}>artwork</span>
              <Chips label="Artwork" value={art} onChange={setArt} options={arts.map((a) => ({ id: a, label: ART_LABEL[a] }))} />
            </div>
            <div className={g.question}>
              <span className={g.ask}>date</span>
              <input className={g.date} type="date" value={date} onChange={(e) => setDate(e.target.value)} aria-label="Date (optional)" />
            </div>
            <details className={g.details} open={Boolean(edited)}>
              <summary>edit the wording</summary>
              <input className={g.field} value={headline} onChange={(e) => setEdited({ headline: e.target.value, body })} maxLength={LIMITS.h} aria-label="Headline" />
              <textarea className={g.message} value={body} onChange={(e) => setEdited({ headline, body: e.target.value })} rows={8} maxLength={LIMITS.b} aria-label="Wording" />
              {edited && (
                <button type="button" className={g.more} onClick={() => setEdited(null)}>
                  back to generated wording
                </button>
              )}
            </details>
            <div className={g.quiet}>
              <button type="button" onClick={freshWords} disabled={Boolean(edited)}>
                new words, same look
              </button>
              <button type="button" onClick={() => (setLookSeed(newSeed()), setArt(null))}>
                new look, same words
              </button>
              <button type="button" onClick={surprise}>
                surprise me
              </button>
            </div>
          </div>
        )}
      </section>

      <section className={g.preview} aria-label="What they'll see">
        {draft && mounted ? (
          <>
            <GreetingStage key={`${lookSeed}-${art}`} greeting={draft} embedded />
            <button type="button" className={g.fullscreen} onClick={() => setFull(true)}>
              see it full screen
            </button>
          </>
        ) : (
          <div className={g.waiting}>
            <p>Their greeting will appear here.</p>
          </div>
        )}
      </section>

      {full &&
        draft &&
        createPortal(
          <div className={g.overlay} role="dialog" aria-modal="true" aria-label="Full-screen preview">
            <GreetingStage greeting={draft} />
            <button type="button" className={g.close} onClick={() => setFull(false)} autoFocus>
              close preview
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}

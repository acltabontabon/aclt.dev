import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useBlock } from "@/terminal/context";
import type { SkillViewProps } from "../catalog";
import { copyText, download, useMounted } from "../hooks";
import { isRecord, useStored } from "../lib/storage";
import { Note } from "../ui";
import { Composition, type EditApi } from "./Composition";
import { EN } from "./corpus/en";
import type { LanguageCorpus } from "./corpus/types";
import { generate, type Length } from "./generate";
import { greetingImage } from "./image";
import { arrivingYear, artsFor, MOTIF, paletteOf, SCENE_NAME, sceneOf } from "./look";
import { encode, LANGS, loadPhrases, LIMITS, looksLikeGreeting, MAX_FRAGMENT, RELATIONS, TONES, validate, type ArtId, type DecodeError, type Greeting, type Lang, type Occasion, type Relation, type Tone } from "./payload";
import { fillName, markName } from "./rename";
import { effectiveTone, LANG_LABEL, OCCASION_INFO, TONE_INFO } from "./templates";
import { Word, type WordOption } from "./Word";
import w from "./workshop.module.css";

/**
 * Human Connection Protocol: the greeting workshop. There is no form: the
 * greeting is the workspace. The name is typed straight into the artwork; a
 * sentence at the top says what kind of greeting it is, and each of its
 * underlined words is the control that changes it, previewing every option
 * on the greeting itself. The words are edited where they stand. Sealing it
 * plays the opening the recipient will see and copies the link.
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
  unavailable: "That greeting couldn't finish loading. Check the connection and reload: the link itself is fine.",
  invalid: "That link isn't a greeting this page made, so it wasn't opened.",
};

/** The other languages load when chosen; English is always here. */
const CORPORA: Record<Lang, () => Promise<LanguageCorpus>> = {
  en: async () => EN,
  fil: () => import("./corpus/fil").then((m) => m.FIL),
  taglish: () => import("./corpus/taglish").then((m) => m.TAGLISH),
};

const PREFS = { lang: "en" as Lang, tone: "witty" as Tone };
function cleanPrefs(raw: unknown) {
  if (!isRecord(raw)) return undefined;
  return {
    lang: LANGS.includes(raw.lang as Lang) ? (raw.lang as Lang) : PREFS.lang,
    tone: TONES.includes(raw.tone as Tone) ? (raw.tone as Tone) : PREFS.tone,
  };
}

const RELATION_PHRASE: Record<Relation, string> = { friend: "a friend", colleague: "a colleague", family: "family", partner: "my partner", someone: "someone" };
const OCCASION_WORD: Record<Occasion, string> = {
  birthday: "Birthday",
  christmas: "Christmas",
  "new-year": "New Year",
  congratulations: "Congratulations",
  "thank-you": "Thank-you",
  anniversary: "Anniversary",
  farewell: "Farewell",
  "get-well": "Get-well",
  "good-luck": "Good-luck",
  encouragement: "Encouragement",
  friendship: "Friendship",
  "just-because": "Just-because",
  custom: "Something else",
};
const TONE_WORD: Record<Tone, string> = { wholesome: "wholesome", witty: "witty", unhinged: "unhinged", spicy: "extra spicy", sincere: "heartfelt" };

const LENGTHS: WordOption<Length>[] = [
  { id: "note", label: "short note", motif: "╴" },
  { id: "card", label: "card", motif: "╶─" },
  { id: "letter", label: "full letter", motif: "╶──" },
];

const newSeed = () => 1 + Math.floor(Math.random() * 99999);

/** /wish: a symbolic wish. Nothing is kept. */
function Wish() {
  const [made, setMade] = useState(false);
  return (
    <div className={w.wish}>
      {!made ? (
        <>
          <p>Close your eyes. Think of it. It stays between you and the candles.</p>
          <button type="button" className={w.seal} onClick={() => setMade(true)}>
            blow out the candles <span aria-hidden="true">→</span>
          </button>
        </>
      ) : (
        <>
          <pre className={w.smoke} aria-hidden="true">{"   ~   ~   ~\n   '   '   '\n   |   |   |\n.~~~~~~~~~~~~~."}</pre>
          <p>Wish received. No updates will be provided. That's how you know it's working.</p>
        </>
      )}
    </div>
  );
}

export default function GreetView({ args }: SkillViewProps) {
  const { block } = useBlock();
  const word = (args[0] ?? "").toLowerCase();
  const wish = word === "wish";
  const mounted = useMounted();
  const [broken, setBroken] = useState<DecodeError | null>(null);

  // A greeting link opens on its own page (Terminal hands it to Stage.tsx); one only shaped like one gets a note here.
  useEffect(() => {
    if (wish || !block.id.startsWith("initial")) return;
    const fragment = window.location.hash;
    if (!looksLikeGreeting(fragment) && fragment.length > 1 && /^#\d/.test(fragment)) setBroken("malformed");
  }, [wish, block.id]);

  const sincereAsked = /^(sincere|emotionally-available|vulnerable)$/.test(word);
  const [stored, setStored] = useStored("act.greet", PREFS, cleanPrefs);
  const named = args.indexOf("--to");

  const [to, setTo] = useState(named >= 0 ? args.slice(named + 1).join(" ").trim().slice(0, LIMITS.to).replace(/^\p{L}/u, (c) => c.toUpperCase()) : "");
  const [opened, setOpened] = useState(named >= 0);
  const [occasion, setOccasion] = useState<Occasion>(OCCASION_INFO.some((o) => o.id === word) ? (word as Occasion) : "birthday");
  const [toneChoice, setTone] = useState<Tone | null>(sincereAsked ? "sincere" : null);
  const [custom, setCustom] = useState("");
  const [from, setFrom] = useState("");
  const [message, setMessage] = useState("");
  const [failedLang, setFailedLang] = useState<Lang | null>(null);
  const [langChoice, setLang] = useState<Lang | null>(null);
  const [relation, setRelation] = useState<Relation>("friend");
  const [length, setLength] = useState<Length>("card");
  const [artChoice, setArt] = useState<ArtId | null>(null);
  const [date, setDate] = useState("");
  // wording and look move separately
  const [wordSeed, setWordSeed] = useState(() => ((block.seed >>> 0) % 99999) + 1);
  const [lookSeed, setLookSeed] = useState(() => ((block.seed >>> 7) % 99999) + 1);
  // the sender's own wording, with the name marked in it (rename.ts), and the last of it that a new choice put aside
  const [edited, setEdited] = useState<{ headline: string; body: string } | null>(null);
  const [aside, setAside] = useState<typeof edited>(null);
  const setWords = (next: { headline: string; body: string }) => {
    // put back as it was made (Escape does that): not the sender's own
    if (next.headline === generated.headline && next.body === generated.body) return setEdited(null);
    setAside(null);
    setEdited({ headline: markName(next.headline, to), body: markName(next.body, to) });
  };
  const generatedWords = () => {
    if (edited) setAside(edited);
    setEdited(null);
  };
  const [corpora, setCorpora] = useState<Partial<Record<Lang, LanguageCorpus>>>({ en: EN });
  // what an open menu is showing on the greeting, before it's chosen
  const [peek, setPeek] = useState<{ occasion?: Occasion; tone?: Tone; lang?: Lang; relation?: Relation; length?: Length; art?: ArtId }>({});
  const [sealed, setSealed] = useState<{ url: string; copied: boolean } | null>(null);
  const [play, setPlay] = useState(0);
  const [problem, setProblem] = useState("");
  const [full, setFull] = useState(false);
  // a copy says it happened on the button that did it, for a moment
  const [copied, setCopied] = useState<{ what: "link" | "text"; ok: boolean } | null>(null);
  useEffect(() => {
    if (!copied) return;
    const timer = window.setTimeout(() => setCopied(null), 1600);
    return () => window.clearTimeout(timer);
  }, [copied]);
  // the sentence table is only needed to seal: fetch it once the workshop has settled, so sealing never waits
  useEffect(() => {
    const timer = window.setTimeout(() => void loadPhrases().catch(() => undefined), 1500);
    return () => window.clearTimeout(timer);
  }, []);
  // the page behind the full-screen preview stays where it is
  useEffect(() => {
    if (!full) return;
    const was = document.documentElement.style.overflow;
    document.documentElement.style.overflow = "hidden";
    return () => {
      document.documentElement.style.overflow = was;
    };
  }, [full]);
  // the control that opened the full-screen preview, which gets focus back when it closes
  const fullFrom = useRef<HTMLElement | null>(null);
  useEffect(() => {
    if (full) return;
    fullFrom.current?.focus();
    fullFrom.current = null;
  }, [full]);
  // sealing takes its own button away, and so does going back to editing: the keyboard follows what replaced it
  const sealedLine = useRef<HTMLParagraphElement>(null);
  const sealButton = useRef<HTMLButtonElement>(null);
  const wasSealed = useRef(false);
  const isSealed = sealed !== null;
  useEffect(() => {
    if (wasSealed.current === isSealed) return;
    wasSealed.current = isSealed;
    const lost = !document.activeElement || document.activeElement === document.body;
    if (lost) (isSealed ? sealedLine : sealButton).current?.focus({ preventScroll: true });
  }, [isSealed]);
  const recent = useRef(new Set<string>());
  const workshop = useRef<HTMLDivElement>(null);
  // what to steer away from, fixed when new words are asked for, so typing a name never reshuffles them
  const [avoid, setAvoid] = useState<ReadonlySet<string>>(() => new Set());

  const chosenLang = langChoice ?? stored.lang;
  const chosenTone = toneChoice ?? stored.tone;
  const shownOccasion = peek.occasion ?? occasion;
  const tone = peek.tone ?? chosenTone;
  const lang = peek.lang ?? chosenLang;
  const shownRelation = peek.relation ?? relation;
  const shownLength = peek.length ?? length;
  const arts = artsFor(shownOccasion);
  const chosenArt = artChoice && arts.includes(artChoice) ? artChoice : arts[0];
  const art = peek.art ?? chosenArt;

  useEffect(() => {
    if (corpora[lang]) return;
    let live = true;
    setFailedLang(null);
    void CORPORA[lang]().then(
      (loaded) => { if (live) setCorpora((all) => ({ ...all, [lang]: loaded })); },
      () => { if (live) setFailedLang(lang); },
    );
    return () => {
      live = false;
    };
  }, [lang, corpora]);
  const displayLang = corpora[lang] ? lang : "en";
  const corpus = corpora[displayLang] ?? EN;

  const generated = useMemo(
    () => generate(corpus, { occasion: shownOccasion, custom, to, tone, length: shownLength, relation: shownRelation, seed: wordSeed, avoid }),
    [corpus, shownOccasion, custom, to, tone, shownLength, shownRelation, wordSeed, avoid],
  );
  const peeking = Object.values(peek).some(Boolean);
  const changingWords = peeking && !peek.art;
  useEffect(() => {
    if (peeking) return;
    generated.used.forEach((text) => {
      recent.current.delete(text);
      recent.current.add(text);
    });
    // remember a few dozen, so the oldest come back eventually
    if (recent.current.size > 60) recent.current = new Set([...recent.current].slice(-40));
  }, [generated, peeking]);
  const headline = !changingWords && edited ? fillName(edited.headline, to) : generated.headline;
  const body = !changingWords && edited ? fillName(edited.body, to) : generated.body;
  const name = to.trim();

  const shown: Greeting = {
    v: 1,
    o: shownOccasion,
    c: custom,
    to: name || "you",
    from: from.trim(),
    h: headline,
    b: body,
    m: message,
    l: displayLang,
    p: effectiveTone(shownOccasion, tone),
    a: art,
    d: /^\d{4}-\d{2}-\d{2}$/.test(date) ? date : "",
    s: lookSeed,
  };
  const draft = useMemo(() => validate(shown), [JSON.stringify(shown)]); // eslint-disable-line react-hooks/exhaustive-deps
  const year = arrivingYear(shown, mounted ? new Date() : new Date("2026-06-01T00:00:00Z"));

  // Preserve the sender’s note, signature, date and chosen artwork.
  const freshWords = () => {
    setAvoid(new Set(recent.current));
    setWordSeed(newSeed());
    generatedWords();
  };
  // Keep the wording; a different design, never the one showing, drawn afresh from a new seed.
  const freshLook = () => {
    const others = arts.filter((id) => id !== chosenArt);
    setArt(others[Math.floor(Math.random() * others.length)] ?? chosenArt);
    setLookSeed(newSeed());
  };
  const lookOptions: WordOption<ArtId>[] = arts.map((id, i) => {
    const [, a, b] = paletteOf(shownOccasion, i, shown.p).colors;
    return {
      id, label: SCENE_NAME[sceneOf(shownOccasion, i)], motif: "● ●",
      style: { "--a": a, "--b": b } as React.CSSProperties,
    };
  });

  const seal = useCallback(async () => {
    setProblem("");
    if (!draft) {
      setProblem("The headline can't be empty.");
      return;
    }
    const fragment = await encode(draft).catch(() => null);
    if (fragment === null) {
      setProblem("The link couldn't be made in this browser. Save it as an image instead.");
      return;
    }
    if (fragment.length > MAX_FRAGMENT) {
      setProblem("That's too long for a link. Shorten your own words a little, or save it as an image.");
      return;
    }
    const url = `${window.location.origin}/greet/#${fragment}`;
    const copied = await copyText(url);
    setOpened(true);
    setSealed({ url, copied });
    setPlay((n) => n + 1);
    // the opening plays from the top, so it's seen the way they'll see it
    const top = workshop.current?.getBoundingClientRect().top ?? 0;
    if (top < 0) window.scrollBy({ top: top - 60, behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
  }, [draft]);

  // ⌘/Ctrl + Enter seals it from anywhere; Escape goes back to editing
  useEffect(() => {
    if (wish) return;
    const onKey = (e: KeyboardEvent) => {
      // an earlier greeting further up the transcript keeps its hands off the keys
      const article = workshop.current?.closest("article");
      if (article?.nextElementSibling) return;
      if (e.key === "Enter" && (e.metaKey || e.ctrlKey) && !sealed && opened && !peeking && displayLang === chosenLang) {
        e.preventDefault();
        void seal();
      } else if (e.key === "Escape" && sealed && !full) setSealed(null);
      else if (e.key === "Escape" && full) setFull(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [wish, seal, sealed, full, opened, peeking, displayLang, chosenLang]);

  if (wish) return <Wish />;

  const plain = draft ? `${draft.h}\n\n${draft.b}${draft.m ? `\n\n${draft.m}` : ""}${draft.from ? `\n\n— ${draft.from}` : ""}` : "";
  const nativeShare = async () => {
    if (!sealed) return;
    try {
      await navigator.share({ title: "A greeting for you", text: `A small something for ${draft?.to ?? "you"}`, url: sealed.url });
    } catch {
      /* closed, or not supported: the link is already copied */
    }
  };
  const saveImage = async () => {
    if (!draft) return;
    try {
      download(`greeting-for-${draft.to.toLowerCase().replace(/[^a-z0-9]+/g, "-").slice(0, 30) || "you"}.png`, await greetingImage(draft, year));
    } catch {
      setProblem("The image couldn't be made in this browser. The link still works.");
    }
  };

  const occasionOptions: WordOption<Occasion>[] = OCCASION_INFO.map((o) => ({
    id: o.id,
    label: OCCASION_WORD[o.id],
    motif: MOTIF[o.id],
    style: { "--a": paletteOf(o.id, 0, "witty").colors[1] } as React.CSSProperties,
  }));
  const toneOptions: WordOption<Tone>[] = TONE_INFO.map((t) => ({ id: t.id, label: TONE_WORD[t.id], motif: t.note, data: t.id }));
  const langOptions: WordOption<Lang>[] = LANGS.map((l) => ({ id: l, label: LANG_LABEL[l] }));
  const relationOptions: WordOption<Relation>[] = RELATIONS.map((r) => ({ id: r, label: RELATION_PHRASE[r] }));
  const pending = !opened && !name;

  const sentence = (
    <>
      <div className={w.sentence}>
        <Word
          label="Occasion"
          value={occasion}
          shown={occasion === "custom" && custom.trim() ? custom.trim() : OCCASION_WORD[occasion]}
          options={occasionOptions}
          columns={2}
          onPreview={(id) => setPeek((p) => ({ ...p, occasion: id ?? undefined }))}
          onChoose={(id) => {
            if (id === occasion) return;
            setOccasion(id);
            setArt(null);
            generatedWords();
          }}
        />
        {occasion === "custom" && (
          <input className={w.inline} value={custom} onChange={(e) => setCustom(e.target.value)} placeholder="what for?" maxLength={LIMITS.c} aria-label="What's the occasion?" />
        )}{" "}
        <Word
          label="Length"
          value={length}
          shown={LENGTHS.find((o) => o.id === length)!.label}
          options={LENGTHS}
          onPreview={(id) => setPeek((p) => ({ ...p, length: id ?? undefined }))}
          onChoose={(id) => {
            if (id === length) return;
            setLength(id);
            generatedWords();
          }}
        />{" "}
        for{" "}
        <Word
          label="They're"
          value={relation}
          shown={RELATION_PHRASE[relation]}
          options={relationOptions}
          onPreview={(id) => setPeek((p) => ({ ...p, relation: id ?? undefined }))}
          onChoose={(id) => {
            if (id === relation) return;
            setRelation(id);
            generatedWords();
          }}
        />
        ,{" "}
        <Word
          label="Personality"
          value={chosenTone}
          shown={TONE_WORD[chosenTone]}
          options={toneOptions}
          onPreview={(id) => setPeek((p) => ({ ...p, tone: id ?? undefined }))}
          onChoose={(id) => {
            if (id === chosenTone) return;
            setTone(id);
            setStored((s) => ({ ...s, tone: id }));
            generatedWords();
          }}
          suffix={generated.softened ? <span className={w.aside}> (kept gentle)</span> : null}
        />
        , in{" "}
        <Word
          label="Language"
          value={chosenLang}
          shown={LANG_LABEL[chosenLang]}
          options={langOptions}
          onPreview={(id) => setPeek((p) => ({ ...p, lang: id ?? undefined }))}
          onChoose={(id) => {
            if (id === chosenLang) return;
            setLang(id);
            setStored((s) => ({ ...s, lang: id }));
            generatedWords();
          }}
        />
        .
      </div>
      <div className={w.tools}>
        <button type="button" onClick={freshWords} title="Same look, new wording">
          <span aria-hidden="true" data-turn>↻</span> new words
        </button>
        <button type="button" onClick={freshLook} title="Same words, another design">
          <span aria-hidden="true" data-turn>↻</span> new design
        </button>
        <Word
          label="Design"
          columns={2}
          value={chosenArt}
          shown={lookOptions.find((o) => o.id === chosenArt)!.label}
          options={lookOptions}
          onPreview={(id) => setPeek((p) => ({ ...p, art: id ?? undefined }))}
          onChoose={(id) => setArt(id)}
        />
      </div>
    </>
  );

  const edit: EditApi = {
    name: to,
    setName: (value) => {
      setTo(value);
      if (value.trim()) setOpened(true);
    },
    onNameEnter: () => setOpened(true),
    setHeadline: (value) => setWords({ headline: value, body }),
    setBody: (value) => setWords({ headline, body: value }),
    setMessage,
    setFrom,
    setDate,
    pending,
  };

  const sealFooter = (
    <div className={w.send}>
      <button ref={sealButton} type="button" className={w.seal} onClick={() => void seal()} disabled={pending || displayLang !== chosenLang}>
        Seal it and copy the link <span aria-hidden="true">→</span>
      </button>
      {mounted && (
        <span className={w.keys} aria-hidden="true">
          {/Mac|iPhone|iPad/.test(navigator.platform) ? "⌘ ↵" : "Ctrl ↵"}
        </span>
      )}
      {edited ? (
        <button type="button" className={w.quiet} onClick={generatedWords}>
          back to the generated words
        </button>
      ) : (
        aside && (
          <button
            type="button"
            className={w.quiet}
            onClick={() => {
              setEdited(aside);
              setAside(null);
            }}
          >
            put my own words back
          </button>
        )
      )}
      {draft && (
        <button type="button" className={w.quiet} onClick={() => void saveImage()}>save as image</button>
      )}
      {problem && (
        <p className={w.problem} role="alert">
          {problem}
        </p>
      )}
    </div>
  );

  const sealedHeader = (
    <>
      <p ref={sealedLine} className={w.sealedLine} tabIndex={-1}>
        Sealed. This is what <strong>{draft?.to ?? "they"}</strong> will see.
      </p>
      <p className={w.tools}>
        <button type="button" onClick={() => setPlay((n) => n + 1)}>
          <span aria-hidden="true" data-turn>↺</span> play it again
        </button>
        <button type="button" onClick={() => setSealed(null)}>
          <span aria-hidden="true">←</span> keep editing
        </button>
      </p>
    </>
  );

  const sealedFooter = sealed && (
    <div className={w.shared} role="status">
      <p>
        {sealed.copied ? "Link copied. " : "Here's the link. "}
        Anyone with it can read this greeting.
      </p>
      {!sealed.copied && <input className={w.url} readOnly value={sealed.url} onFocus={(e) => e.currentTarget.select()} aria-label="The link" />}
      <p className={w.actions}>
        <button
          type="button"
          onClick={() =>
            void copyText(sealed.url).then((ok) => {
              setSealed({ ...sealed, copied: ok });
              setCopied({ what: "link", ok });
            })
          }
        >
          {copied?.what === "link" ? (copied.ok ? "copied" : "the clipboard said no") : "copy it again"}
        </button>
        {typeof navigator !== "undefined" && "share" in navigator && (
          <button type="button" onClick={() => void nativeShare()}>
            share to…
          </button>
        )}
        <button type="button" onClick={() => void saveImage()}>
          save as image
        </button>
        <button type="button" onClick={() => void copyText(plain).then((ok) => setCopied({ what: "text", ok }))}>
          {copied?.what === "text" ? (copied.ok ? "copied" : "the clipboard said no") : "copy as text"}
        </button>
        <button
          type="button"
          onClick={(e) => {
            fullFrom.current = e.currentTarget;
            setFull(true);
          }}
        >
          see it full screen
        </button>
      </p>
      {problem && (
        <p className={w.problem} role="alert">
          {problem}
        </p>
      )}
      <details className={w.details}>
        <summary>how this link works</summary>
        The greeting lives after the # in the link. Browsers leave that part out of requests to this site, but the link can stay in browser history.
        Anyone with the link can read, forward or change it. There’s no way to revoke it or verify the sender.
      </details>
    </div>
  );

  return (
    <div ref={workshop} className={w.workshop}>
      {failedLang === lang && <Note tone="error">Couldn’t load {LANG_LABEL[lang]}. Showing English. Switch languages and back to retry.</Note>}
      {broken && <Note tone="error">{BROKEN[broken]}</Note>}
      <Composition
        greeting={sealed && draft ? draft : shown}
        year={year}
        edit={sealed ? undefined : edit}
        header={sealed ? sealedHeader : sentence}
        footer={sealed ? sealedFooter : sealFooter}
        play={play}
        opening={false}
        resting={full}
        wordsKey={sealed || edited ? "kept" : `${generated.headline}\n${generated.body}`}
      />
      {full &&
        draft &&
        createPortal(
          <div
            className={w.overlay}
            role="dialog"
            aria-modal="true"
            aria-label="Full-screen preview"
            onKeyDown={(e) => {
              // the close button is the only way out, so Tab stays on it
              if (e.key === "Tab") {
                e.preventDefault();
                e.currentTarget.querySelector<HTMLButtonElement>("button")?.focus();
              }
            }}
          >
            <Composition greeting={draft} year={year} opening full />
            <button type="button" className={w.close} onClick={() => setFull(false)} autoFocus>
              close preview
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}


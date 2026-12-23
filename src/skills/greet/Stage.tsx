import { useEffect, useState, type MouseEvent } from "react";
import { copyText } from "../hooks";
import { Composition } from "./Composition";
import { arrivingYear } from "./look";
import { decode, giftFragment, looksLikeGreeting, type DecodeError, type Greeting } from "./payload";
import st from "./stage.module.css";

/**
 * A received greeting, on its own page: no terminal, no prompt, no menus. The
 * words are in the page from the first frame; the opening (the name gathering
 * out of the occasion's own material, the letter arriving line by line) is
 * decoration on top, and any key or tap finishes it. Touching the artwork is
 * a bonus, never a gate.
 */

const BROKEN: Record<DecodeError, string> = {
  empty: "This link has no greeting in it.",
  version: "This greeting was made by a newer version of this page. Try reloading.",
  malformed: "This greeting link is damaged. Some apps cut long links short: ask the sender to send it again, or as an image.",
  "too-large": "This link is larger than any greeting this page makes, so it wasn't opened.",
  unavailable: "This greeting couldn't finish loading. Check the connection and reload: the link itself is fine.",
  invalid: "This link isn't a greeting this page made, so it wasn't opened.",
};

/**
 * "Make one back" opens the greeting maker. A plain link can't: it points at
 * this same address, browsers turn a link to the same address into a reload
 * of this history entry, and this entry is the one holding the greeting, so
 * the greeting would open again. A new entry without it is added first, so
 * Back still returns to the greeting. A new tab or window (a modified click)
 * starts clean anyway.
 */
function makeOneBack(event: MouseEvent<HTMLAnchorElement>) {
  if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  window.history.pushState(null, "", event.currentTarget.pathname);
  window.location.reload();
}

function Gift({ greeting, fragment }: { greeting: Greeting; fragment: string }) {
  const [noodles, setNoodles] = useState(false);
  // the address was tidied once this opened, so it no longer says which greeting this is: to keep or pass on, ask here
  const [copied, setCopied] = useState<boolean | null>(null);
  const keep = async () => {
    setCopied(await copyText(`${window.location.origin}/greet/${fragment}`));
    window.setTimeout(() => setCopied(null), 1800);
  };
  const [year] = useState(() => arrivingYear(greeting, new Date()));
  return (
    <Composition
      greeting={greeting}
      year={year}
      opening
      full
      footer={
        <div className={st.reply}>
          <a href="/greet/" onClick={makeOneBack}>
            make one back <span aria-hidden="true">→</span>
          </a>
          <button type="button" className={st.keep} onClick={() => void keep()}>
            {copied === null ? "copy this card’s link" : copied ? "copied" : "the clipboard said no"}
          </button>
          <span className="visually-hidden" role="status">
            {copied === null ? "" : copied ? "Link copied" : "The clipboard said no"}
          </span>
          {/* nothing else down here, just a bowl, for whoever notices */}
          <span className={st.corner}>
            {noodles && <span className={st.noodleNote}>You found the noodles. There are always noodles.</span>}
            <button type="button" className={st.noodles} onClick={() => setNoodles((n) => !n)} aria-expanded={noodles} aria-label="A small bowl of noodles">
              <span aria-hidden="true">\≋/</span>
            </button>
          </span>
        </div>
      }
    />
  );
}

/** The whole page, for a greeting link: decode the fragment, then present it. */
export default function GiftPage() {
  const [state, setState] = useState<{ greeting: Greeting; fragment: string } | { error: DecodeError } | null>(null);
  const [fragment, setFragment] = useState<string | null>(null);

  // another greeting opened in the same tab, and Back to the first, change nothing but what comes after the #
  useEffect(() => {
    const read = () => setFragment((was) => (was === null || looksLikeGreeting(giftFragment()) ? giftFragment() : was));
    read();
    window.addEventListener("popstate", read);
    return () => window.removeEventListener("popstate", read);
  }, []);

  useEffect(() => {
    if (fragment === null) return;
    let cancelled = false;
    void decode(fragment).then((result) => {
      if (cancelled) return;
      setState(result.ok ? { greeting: result.greeting, fragment } : { error: result.error });
      delete document.documentElement.dataset.transmission;
      // Opened: tidy the address bar. The greeting moves into this tab's own
      // history entry (not storage), so a reload or Back still shows it.
      if (result.ok && window.location.hash) {
        window.history.replaceState({ ...(window.history.state ?? {}), gift: fragment.replace(/^#/, "") }, "", window.location.pathname);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [fragment]);

  if (!state) return null;
  if ("greeting" in state) return <Gift key={state.fragment} greeting={state.greeting} fragment={state.fragment} />;
  return (
    <main className={st.broken}>
      <p className={st.occasion}>a greeting, almost</p>
      <p>{BROKEN[state.error]}</p>
      <p>
        <a href="/greet/">make a new one</a> · <a href="/">aclt.dev</a>
      </p>
    </main>
  );
}

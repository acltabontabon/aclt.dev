import { startTransition, Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import geistMono from "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url";
import Seo from "./Seo";
import { usePageHistory, type PageLocation } from "./navigation";
import Block from "./Block";
import { Art } from "./art/Art";
import Composer, { type ComposerHandle } from "./Composer";
import { DEFAULT_PREFS, usePrefs } from "./prefs";
import { hash } from "./lib/seed";
import { useFocusClock } from "@/skills/focus/clock";
import { GithubProvider } from "@/github/provider";
import { giftFragment, looksLikeGreeting } from "@/skills/greet/link";
import { REPO_NAMES } from "./content";
import { clarificationOf } from "./clarify";
import type { Expression } from "./about/Portrait";
import { TerminalContext, type TerminalApi } from "./context";
import { reloadable } from "./chunks";
import { ResponseBoundary } from "./Failure";
import { Tribute } from "./views/Tribute";
import { WelcomeMenu } from "./views/Welcome";
import { COMMANDS, fromPath, SECRETS } from "./registry";
import { canonical, hrefFor, lost, resolve } from "./resolve";
import { unlockSound } from "./noodles/unlock";
import { cook, EMPTY, reducer, totalNoodles, type Session } from "./session";
import { effortOf, parseEffort } from "./flavor/efforts";
import { modelOf, parseModel } from "./flavor/models";
import { parseTheme, THEMES } from "./flavor/runtime";
import type { Block as BlockData, EffortId, ModelId, PrefKind, Prefs, ThemeId } from "./types";
import s from "./terminal.module.css";

// The block the page was rendered with. The server and the browser must give
// it the same id, and the browser's history key isn't known on the server.
const INITIAL = "initial";

function routeBlock(location: PageLocation, prefs: Prefs, session: Session, id: string, fresh: boolean): BlockData {
  const route = fromPath(location.pathname);
  // 404.html is prerendered once and served for every unknown URL, so the
  // block the page loads with can't name the path. It is filled in after
  // hydration (see the effect in Terminal).
  const generic = !fresh && route.name === "notfound";
  const { name, args } = generic ? { name: "notfound", args: ["", ""] } : route;
  const state = location.state;
  // the first block is seeded by its URL alone, so the prerendered joke and the hydrated one agree
  // (GitHub Pages serves /freeshit/ where the build rendered /freeshit, hence the trim)
  const here = generic ? "/404" : location.pathname.replace(/\/+$/, "") || "/";
  const seed = fresh ? hash(`${location.key}${here}`) : hash(here);
  const key = `${name} ${args.join(" ")}`.trim();
  return {
    id,
    // history state survives a reload, but the server never saw it: only trust it for new blocks
    input: (fresh ? state?.input : undefined) ?? (name === "notfound" ? args[0] || here : canonical(name, args)),
    name,
    args,
    model: prefs.model,
    effort: prefs.effort,
    cooking: name === "home" ? undefined : cook(prefs.effort, prefs.model, COMMANDS[name].topic, seed, session.recent, COMMANDS[name].skill),
    seed,
    fresh,
    repeat: fresh ? (session.counts[key] ?? 0) : 0,
  };
}

/** A greeting link is a gift, not a terminal session: it gets the whole page (src/skills/greet/Stage.tsx). */
const GiftPage = reloadable(() => import("@/skills/greet/Stage"), "GiftPage");
/** The greeting is in the link (or this history entry), so loading the page again loses nothing. */
const giftReload = () => ({ safe: true, lands: true });

/** Skills that are a workspace of their own: the prompt collapses while they're the latest block. */
const WORKSHOPS = new Set(["greet", "duck", "focus", "pomodoro", "break", "touch-grass", "decide", "dice", "coin", "pick", "json", "capitalism", "underpaid", "escape", "holidays", "longweekends", "leaves"]);

const MOODS: Record<string, Expression> = {
  sudo: "brow",
  microservices: "squint",
  kafka: "squint",
  forbidden: "wide",
  rm: "wide",
  hire: "brow",
  coffee: "wide",
  noodles: "brow",
  therapy: "drowsy",
  "touch-grass": "squint",
};

/** How the portrait on /about takes a new noodle effort or personality. */
const EFFORT_MOODS: Partial<Record<EffortId, Expression>> = {
  instant: "drowsy",
  slow: "brow",
};
const MODEL_MOODS: Partial<Record<ModelId, Expression>> = {
  architect: "squint",
  unhinged: "wide",
};

/** A quiet line by the prompt: a preference changed, or one couldn't be. Never a block. */
export interface Notice {
  id: number;
  kind: PrefKind;
  text: string;
}

export default function Terminal({ initialPath }: { initialPath: string }) {
  const [location, navigate] = usePageHistory(initialPath);

  const [prefs, setPrefs] = usePrefs();
  // the focus timer keeps running while other commands do
  const focus = useFocusClock();
  const initialKey = useRef(location.key);
  const blockId = (key: string) => (key === initialKey.current ? INITIAL : key);

  const [session, dispatch] = useReducer(reducer, undefined, () => ({
    ...EMPTY,
    blocks: [routeBlock(location, DEFAULT_PREFS, EMPTY, INITIAL, false)],
  }));

  const [mood, setMood] = useState<Expression>("neutral");
  // decided after mount: the server rendered the greeting composer, and the fragment never reaches it
  const [gift, setGift] = useState(false);
  useEffect(() => {
    // and again on Back and Forward: a greeting's history entry opens it, any other closes it
    const check = () => setGift(fromPath(window.location.pathname).name === "greet" && looksLikeGreeting(giftFragment()));
    check();
    window.addEventListener("popstate", check);
    return () => window.removeEventListener("popstate", check);
  }, []);
  const [announcement, setAnnouncement] = useState("");
  // the same words twice are no change, and a screen reader only reads changes: the second time gets a space nobody sees
  const announce = useCallback((text: string) => setAnnouncement((was) => (was === text ? `${text}\u00a0` : text)), []);
  const [notice, setNotice] = useState<Notice | null>(null);
  const composer = useRef<ComposerHandle>(null);
  const counter = useRef(0);

  // Latest values for callbacks that shouldn't be rebuilt on every keystroke.
  const live = useRef({ session, prefs, location });
  live.current = { session, prefs, location };

  // The welcome with nothing after it: it has the page to itself, and the prompt sits right under it. Whatever
  // came before it is put away as it was, half-typed or not, and Back brings it out again. After the next answer
  // the prompt settles at the bottom of the screen.
  const latestBlock = session.blocks.at(-1);
  const alone = latestBlock?.name === "home" && latestBlock.id === blockId(location.key);
  const aloneRef = useRef(alone);
  aloneRef.current = alone;

  // one expression at a time: a new one gets its own 2.6s, not what was left of the last one's
  const moodTimer = useRef(0);
  const react = useCallback((expression: Expression | undefined) => {
    if (!expression) return;
    setMood(expression);
    window.clearTimeout(moodTimer.current);
    moodTimer.current = window.setTimeout(() => setMood("neutral"), 2600);
  }, []);
  useEffect(() => () => window.clearTimeout(moodTimer.current), []);

  /** Adds a response for a command that has no page of its own. */
  const addLocal = useCallback(
    (input: string, name: string, args: string[]) => {
      const { session: current, prefs: now } = live.current;
      const def = COMMANDS[name] ?? COMMANDS.fallback;
      const finalName = def.name;
      const seed = hash(`${input}${Date.now()}${counter.current}`);
      const key = `${finalName} ${args.join(" ")}`.trim();
      dispatch({
        type: "add",
        entity: def.entity?.(args),
        block: {
          id: `local-${++counter.current}`,
          input,
          name: finalName,
          args,
          model: now.model,
          effort: now.effort,
          // a sincere answer doesn't open with a joke
          cooking: clarificationOf(args[0] ?? "")?.sincere && finalName === "clarify" ? undefined : cook(now.effort, now.model, COMMANDS[finalName].topic, seed, current.recent, COMMANDS[finalName].skill),
          seed,
          fresh: true,
          repeat: current.counts[key] ?? 0,
        },
      });
      announce(`Response ready: ${input}`);
      react(MOODS[finalName]);
    },
    [announce, react],
  );

  const unlock = useCallback(
    (secret: string) => {
      const { prefs: now } = live.current;
      if (now.unlocked.includes(secret)) return;
      setPrefs({ unlocked: [...now.unlocked, secret] });
      live.current = { ...live.current, prefs: { ...now, unlocked: [...now.unlocked, secret] } };
    },
    [setPrefs],
  );

  /**
   * A preference: personality, effort or theme. This is configuration, not
   * conversation, so it never reaches the transcript, the history of pages,
   * the scroll position, the draft or the noodle count. The prompt says so
   * quietly, the bowl reacts, and the next answer is cooked the new way.
   * An unknown value opens the picker instead of guessing.
   */
  const configure = useCallback(
    (kind: PrefKind, value: string) => {
      const { prefs: now } = live.current;
      // preferences have no controls on the page, so the line under the prompt says the name too
      const say = (text: string, name = "") => {
        const line = name ? `${name}. ${text}` : text;
        setNotice({ id: Date.now(), kind, text: line });
        announce(line);
      };
      if (kind === "model") {
        const id = parseModel(value);
        if (!id) {
          composer.current?.open("model");
          return say(`No personality called “${value}”. Pick one:`);
        }
        if (id !== now.model) {
          setPrefs({ model: id });
          react(MODEL_MOODS[id]);
        }
        const model = modelOf(id);
        return say(model.chosen, model.label);
      }
      if (kind === "effort") {
        const id = parseEffort(value);
        if (!id) {
          composer.current?.open("effort");
          return say(`No noodle effort called “${value}”. Pick one:`);
        }
        if (id !== now.effort) {
          setPrefs({ effort: id });
          react(EFFORT_MOODS[id]);
        }
        const effort = effortOf(id);
        return say(effort.chosen, effort.label);
      }
      const id = parseTheme(value);
      const theme = THEMES.find((t) => t.id === id && (!t.hidden || now.unlocked.includes("forbidden")));
      if (!theme) {
        composer.current?.open("theme");
        return say(`No theme called “${value}”. Pick one:`);
      }
      if (theme.id !== now.theme) setPrefs({ theme: theme.id as ThemeId });
      say(theme.note, theme.label);
    },
    [announce, react, setPrefs],
  );

  const run = useCallback(
    (raw: string) => {
      const input = raw.trim();
      if (!input) return;
      const { session: current, location: here } = live.current;
      dispatch({ type: "settle" });
      dispatch({ type: "history", input });
      const { name, args } = resolve(input, { entity: current.entity });
      // the noodle bowl's sound may start from this very keypress or click
      if (name === "noodles") unlockSound();
      // a hidden tool, once found, gets its row in /coping
      const found = COMMANDS[name];
      if (found?.skill && found.group === "hidden") unlock(`skill:${found.skill.id}`);

      if (name === "clear") {
        dispatch({ type: "reset", blocks: [] });
        navigate("/", { state: { bare: true }, replace: here.pathname === "/" });
        announce("Session cleared");
        return;
      }
      if (name === "home" && aloneRef.current) {
        window.scrollTo({ top: 0 });
        announce("You’re at the beginning");
        return;
      }

      // a preference is configuration, not conversation: no block, no page, no noodles
      const pref = COMMANDS[name]?.pref;
      if (pref) {
        const value = args.join(" ").replace(/^\?/, "");
        if (value) configure(pref, value);
        else composer.current?.open(pref);
        return;
      }

      // the broth: a theme, and a variety in /noodles, for whoever finds it
      if (name === "forbidden") unlock("forbidden");

      const path = COMMANDS[name]?.path?.(args);
      if (path) {
        navigate(path, { state: { input } });
        return;
      }
      addLocal(input, name, args);
    },
    [addLocal, announce, configure, navigate, unlock],
  );

  // Now that the page is live, an address nobody published can be read: 404.html is one page for all of them.
  // A command without a page of its own is simply run; anything else is named, with the nearest thing to it.
  useEffect(() => {
    const { location: here, session: current } = live.current;
    const first = current.blocks[0];
    const [address] = fromPath(here.pathname).args;
    if (first?.name !== "notfound" || !address) return;
    const { name, args } = lost(address);
    const def = COMMANDS[name];
    if (name === "notfound") {
      dispatch({ type: "reset", blocks: [{ ...first, args, input: address }] });
      return;
    }
    const path = def.path?.(args);
    if (path || def.pref || name === "clear") {
      navigate(path ?? "/", { state: {}, replace: true });
      if (def.pref) composer.current?.open(def.pref);
      return;
    }
    dispatch({ type: "reset", blocks: [] });
    addLocal(canonical(name, args), name, args);
  }, [addLocal, navigate]);

  // A new history entry is a new block; an old one is a place to scroll back to.
  useEffect(() => {
    const state = location.state;
    const { session: current, prefs: now } = live.current;
    if (state?.bare) {
      if (current.blocks.length) dispatch({ type: "reset", blocks: [] });
      window.scrollTo({ top: 0 });
      return;
    }
    const id = blockId(location.key);
    if (current.blocks.some((block) => block.id === id)) {
      if (id !== INITIAL || current.blocks.length > 1) {
        document.getElementById(`b-${id}`)?.scrollIntoView({ block: "start" });
      }
      return;
    }
    const block = routeBlock(location, now, current, id, true);
    dispatch({ type: "add", block, entity: COMMANDS[block.name].entity?.(block.args) });
    announce(block.name === "home" ? "Back at the beginning" : `Response ready: ${block.input}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  // A shared link can carry a hidden command: aclt.dev/#noodles
  useEffect(() => {
    // a greeting link carries its payload in the hash: that is never a command
    if (fromPath(window.location.pathname).name === "greet") return;
    const hash = window.location.hash;
    // Even percent-encoded hidden command names are short.
    if (!hash || hash.length > 256) return;
    let word = "";
    try {
      word = decodeURIComponent(hash.slice(1));
    } catch {
      return;
    }
    const def = /^[a-z0-9-]+$/.test(word) ? COMMANDS[word] : undefined;
    if (def && !def.path && def.group === "hidden" && SECRETS.includes(def.name)) {
      const timer = window.setTimeout(() => run(`/${word}`), 600);
      return () => window.clearTimeout(timer);
    }
  }, [run]);

  // Any key or tap ends a reveal; a printable key anywhere starts a prompt.
  useEffect(() => {
    const settle = () => dispatch({ type: "settle" });
    const onKey = (event: KeyboardEvent) => {
      settle();
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) return;
      if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
      const target = event.target as HTMLElement | null;
      if (target?.closest("input, textarea, select, [contenteditable], [role=listbox], [data-keys]")) return;
      if (event.key.length !== 1 || event.key === " ") return;
      composer.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    window.addEventListener("pointerdown", settle, { passive: true });
    return () => {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", settle);
    };
  }, []);

  // Decoration rests while the tab is hidden (see :root[data-hidden] in the styles).
  useEffect(() => {
    const update = () => {
      if (document.visibilityState === "hidden") document.documentElement.dataset.hidden = "";
      else delete document.documentElement.dataset.hidden;
    };
    document.addEventListener("visibilitychange", update);
    return () => document.removeEventListener("visibilitychange", update);
  }, []);

  // Keep the composer above the on-screen keyboard.
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const update = () => {
      const covered = Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop);
      document.documentElement.style.setProperty("--keyboard", `${covered}px`);
    };
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
    };
  }, []);

  const onSettle = useCallback((id: string) => dispatch({ type: "settle", id }), []);
  const onNoodles = useCallback((id: string, count: number) => startTransition(() => dispatch({ type: "noodles", id, count })), []);
  const onRecook = useCallback((id: string) => {
    const { prefs: now, session: current } = live.current;
    const block = current.blocks.find((b) => b.id === id);
    if (!block) return;
    dispatch({
      type: "recook",
      id,
      model: now.model,
      effort: now.effort,
      cooking: cook(now.effort, now.model, COMMANDS[block.name].topic, block.seed + 1, current.recent, COMMANDS[block.name].skill),
    });
  }, []);

  const previewTheme = useCallback((theme: string | null) => {
    document.documentElement.dataset.theme = theme ?? live.current.prefs.theme;
  }, []);

  const reloadPlan = useCallback((id: string) => {
    const { session: current } = live.current;
    const index = current.blocks.findIndex((b) => b.id === id);
    const block = current.blocks[index];
    if (!block) return { safe: false, lands: false };
    // a tool's inputs live only in the page: any other tool on screen may hold something typed
    const safe = current.blocks.every((b) => b.id === id || !COMMANDS[b.name]?.skill);
    const own = COMMANDS[block.name]?.path?.(block.args);
    const here = window.location.pathname.replace(/(.)\/+$/, "$1");
    const lands = index === current.blocks.length - 1 && typeof own === "string" && own === here;
    return { safe, lands, to: typeof own === "string" ? own : undefined };
  }, []);

  const api = useMemo<TerminalApi>(
    () => ({
      run,
      hrefFor,
      prefs,
      setPrefs,
      configure,
      openPanel: (panel) => composer.current?.open(panel),
      mood,
      reloadPlan,
    }),
    [run, prefs, setPrefs, configure, mood, reloadPlan],
  );

  const route = fromPath(location.pathname);
  // an address without a page that turned out to be a command: not an error, but not a page to index either
  const seo = route.name === "notfound" && session.blocks[0]?.name !== "notfound" ? { path: location.pathname, noindex: true } : (COMMANDS[route.name].seo?.(route.args) ?? { path: location.pathname });
  const bare = session.blocks.length === 0;
  const stage = alone ? "welcome" : "session";
  // a workshop skill (the greeting maker, the duck) has its own inputs: the prompt steps aside while it's the latest thing on screen
  const currentBlock = session.blocks.at(-1);
  const latest = currentBlock?.name ?? "";
  const workshop = WORKSHOPS.has(latest) || Boolean(COMMANDS[latest]?.plain);

  if (gift) {
    return (
      <>
        <Seo {...seo} />
        <ResponseBoundary what="This greeting" reload={giftReload} page>
          <Suspense fallback={null}>
            <GiftPage />
          </Suspense>
        </ResponseBoundary>
      </>
    );
  }

  return (
    <GithubProvider repos={REPO_NAMES}>
    <TerminalContext.Provider value={api}>
      <Seo {...seo} />
      {/* The art is drawn in this font's metrics; fetch it before the first paint needs it. */}
      <link rel="preload" as="font" type="font/woff2" href={geistMono} crossOrigin="anonymous" />
      <div className={s.terminal} data-stage={stage}>
        <a className={s.skip} href="#main-content">
          Skip to content
        </a>
        <main id="main-content" className={s.main} tabIndex={-1}>
          {session.blocks.map((block, index) => (
            <Block
              key={block.id}
              block={block}
              first={alone ? index === session.blocks.length - 1 : index === 0}
              last={index === session.blocks.length - 1}
              away={alone && index < session.blocks.length - 1}
              arrive={block.id !== INITIAL}
              prefs={prefs}
              onSettle={onSettle}
              onNoodles={onNoodles}
              onRecook={onRecook}
            />
          ))}
          {bare && (
            <div className={s.ready}>
              {/* rinsed and put away */}
              <Art className={s.readyBowl} lines={["     ", "\\_/ "]} />
              <p>
                Session cleared. The free shit will still be here.
                <span className={s.caret} aria-hidden="true" />
              </p>
            </div>
          )}
        </main>

        <Composer
          ref={composer}
          prefs={prefs}
          history={session.history}
          noodles={totalNoodles(session)}
          notice={notice}
          onRun={run}
          onConfigure={configure}
          onUnlock={unlock}
          onPreviewTheme={previewTheme}
          focus={focus}
          stage={stage}
          below={stage === "welcome" ? <WelcomeMenu /> : undefined}
          workshopId={workshop ? currentBlock?.id : undefined}
        />
        {stage === "welcome" && <Tribute />}
        <div className="visually-hidden" role="status" aria-live="polite">
          {announcement}
        </div>
      </div>
    </TerminalContext.Provider>
    </GithubProvider>
  );
}

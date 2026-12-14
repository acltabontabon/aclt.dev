import { lazy, startTransition, Suspense, useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";
import { useLocation, useMatches, useNavigate, useNavigation, type Location } from "react-router-dom";
import { Head } from "vite-react-ssg";
import geistMono from "@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url";
import Seo from "@/components/Seo";
import { site } from "@/site";
import Block from "./Block";
import { Art, Bowl } from "./art/Art";
import { effortOf } from "./flavor/efforts";
import Composer, { type ComposerHandle } from "./Composer";
import { DEFAULT_PREFS, usePrefs } from "./prefs";
import { hash } from "./lib/seed";
import { useFocusClock } from "@/skills/focus/clock";
import { GithubProvider } from "@/github/provider";
import { giftFragment, looksLikeGreeting } from "@/skills/greet/link";
import { REPO_NAMES } from "./content";
import type { Expression } from "./Portrait";
import { TerminalContext, type TerminalApi } from "./context";
import { Cmd } from "./present";
import { WelcomeMenu } from "./views/Welcome";
import { COMMANDS, fromPath, SECRETS } from "./registry";
import { canonical, hrefFor, resolve } from "./resolve";
import { unlockSound } from "./noodles/unlock";
import { attention, cook, EMPTY, reducer, totalNoodles, type Session } from "./session";
import type { Block as BlockData, EffortId, ModelId, Prefs, ThemeId } from "./types";
import s from "./terminal.module.css";

interface NavState {
  /** What the visitor typed, shown as the prompt instead of the canonical command. */
  input?: string;
  /** /home: start the transcript over. */
  reset?: boolean;
  /** /clear: an empty transcript, nothing run. */
  bare?: boolean;
}

// The block the page was rendered with. The server and the browser must give
// it the same id, and the browser's history key isn't known on the server.
const INITIAL = "initial";

function routeBlock(location: Location, data: unknown, prefs: Prefs, session: Session, id: string, fresh: boolean): BlockData {
  const route = fromPath(location.pathname);
  // 404.html is prerendered once and served for every unknown URL, so the
  // block the page loads with can't name the path. It is filled in after
  // hydration (see the effect in Terminal).
  const generic = !fresh && route.name === "notfound";
  const { name, args } = generic ? { name: "notfound", args: ["", ""] } : route;
  const state = location.state as NavState | null;
  // the first block is seeded by its URL alone, so the prerendered joke and the hydrated one agree
  // (GitHub Pages serves /garage/ where the build rendered /garage, hence the trim)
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
    data,
    cooking: name === "home" ? undefined : cook(prefs.effort, COMMANDS[name].topic, seed, session.recent, COMMANDS[name].skill),
    seed,
    fresh,
    repeat: fresh ? (session.counts[key] ?? 0) : 0,
  };
}

/** Where you are, as a working directory: "/garage/habi" → "~/garage/habi". */
function crumb(pathname: string): string {
  return `~${pathname.replace(/\/+$/, "")}`;
}

/** A greeting link is a gift, not a terminal session: it gets the whole page (src/skills/greet/Stage.tsx). */
const GiftPage = lazy(() => import("@/skills/greet/Stage"));

/** Skills that are a workspace of their own: the prompt collapses while they're the latest block. */
const WORKSHOPS = new Set(["greet", "duck", "focus", "pomodoro", "break", "touch-grass", "decide", "dice", "coin", "pick", "json"]);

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

/** How the portrait takes a new noodle effort. */
const EFFORT_MOODS: Partial<Record<EffortId, Expression>> = {
  instant: "drowsy",
  slow: "brow",
  spicy: "squint",
  forbidden: "wide",
};

export default function Terminal() {
  const location = useLocation();
  const navigate = useNavigate();
  const navigation = useNavigation();
  const matches = useMatches();
  const data = matches[matches.length - 1]?.data;

  const [prefs, setPrefs] = usePrefs();
  // the focus timer keeps running while other commands do
  const focus = useFocusClock();
  const initialKey = useRef(location.key);
  const blockId = (key: string) => (key === initialKey.current ? INITIAL : key);

  const [session, dispatch] = useReducer(reducer, undefined, () => ({
    ...EMPTY,
    blocks: [routeBlock(location, data, DEFAULT_PREFS, EMPTY, INITIAL, false)],
  }));

  const [mood, setMood] = useState<Expression>("neutral");
  // decided after mount: the server rendered the greeting composer, and the fragment never reaches it
  const [gift, setGift] = useState(false);
  useEffect(() => {
    if (fromPath(window.location.pathname).name === "greet" && looksLikeGreeting(giftFragment())) setGift(true);
  }, []);
  const [announcement, setAnnouncement] = useState("");
  const composer = useRef<ComposerHandle>(null);
  const counter = useRef(0);

  // Latest values for callbacks that shouldn't be rebuilt on every keystroke.
  const live = useRef({ session, prefs, location });
  live.current = { session, prefs, location };

  useEffect(() => {
    // Now that the page is live, tell a lost visitor what they actually asked for.
    const { location: here, session: current } = live.current;
    const route = fromPath(here.pathname);
    const first = current.blocks[0];
    if (first?.name === "notfound" && route.name === "notfound" && route.args[0]) {
      dispatch({ type: "reset", blocks: [{ ...first, args: route.args, input: route.args[0] }] });
    }
  }, []);

  const react = useCallback((expression: Expression | undefined) => {
    if (!expression) return;
    setMood(expression);
    window.setTimeout(() => setMood("neutral"), 2600);
  }, []);

  /** Adds a response for a command that has no page of its own. */
  const addLocal = useCallback(
    (input: string, name: string, args: string[]) => {
      const { session: current, prefs: now } = live.current;
      const def = COMMANDS[name] ?? COMMANDS.fallback;
      const blockData: unknown = undefined;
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
          data: blockData,
          // a settings change gets one line in the new voice, not the whole routine
          cooking: { ...cook(now.effort, COMMANDS[finalName].topic, seed, current.recent, COMMANDS[finalName].skill), ...(finalName === "set" ? { tail: [] } : {}) },
          seed,
          fresh: true,
          repeat: current.counts[key] ?? 0,
        },
      });
      setAnnouncement(`Response ready: ${input}`);
      react(MOODS[finalName]);
    },
    [react],
  );

  const unlock = useCallback(
    (secret: string) => {
      const { prefs: now } = live.current;
      if (now.unlocked.includes(secret)) return;
      if (secret === "forbidden") {
        // found by pressing down past Extra spicy: switch to it and say so
        setPrefs({ unlocked: [...new Set([...now.unlocked, "forbidden", "broth"])], effort: "forbidden" });
        live.current = { ...live.current, prefs: { ...now, effort: "forbidden" } };
        addLocal("↓ ↓ ↓", "forbidden", []);
        return;
      }
      setPrefs({ unlocked: [...now.unlocked, secret] });
    },
    [addLocal, setPrefs],
  );

  const run = useCallback(
    (raw: string) => {
      const input = raw.trim();
      if (!input) return;
      const { session: current, prefs: now, location: here } = live.current;
      dispatch({ type: "settle" });
      dispatch({ type: "history", input });
      const { name, args } = resolve(input, { entity: current.entity });
      // the noodle bowl's sound may start from this very keypress or click
      if (name === "noodles") unlockSound();
      // a hidden skill, once found, gets its row in /skills
      const found = COMMANDS[name];
      if (found?.skill && found.group === "hidden") unlock(`skill:${found.skill.id}`);

      if (name === "clear") {
        dispatch({ type: "reset", blocks: [] });
        navigate("/", { state: { bare: true } satisfies NavState, replace: here.pathname === "/" });
        setAnnouncement("Session cleared");
        return;
      }
      if (name === "home") {
        navigate("/", { state: { reset: true } satisfies NavState });
        return;
      }

      if (name === "effort" || name === "model" || name === "theme") {
        const value = args[0];
        if (!value) {
          composer.current?.open(name);
          return;
        }
        if (value.startsWith("?")) {
          addLocal(input, "set", [`unknown-${name}`, value.slice(1)]);
          return;
        }
        if (name === "effort") {
          const unlocked = value === "forbidden" ? [...new Set([...now.unlocked, "forbidden", "broth"])] : now.unlocked;
          setPrefs({ effort: value as EffortId, unlocked });
          react(EFFORT_MOODS[value as EffortId]);
        } else if (name === "model") {
          setPrefs({ model: value as ModelId, unlocked: value === "2am" ? [...new Set([...now.unlocked, "2am"])] : now.unlocked });
        } else {
          setPrefs({ theme: value as ThemeId, unlocked: value === "broth" ? [...new Set([...now.unlocked, "broth"])] : now.unlocked });
        }
        // the confirmation is cooked with the new setting, which is the point
        live.current = { ...live.current, prefs: { ...now, [name]: value } };
        addLocal(input, "set", [name, value]);
        return;
      }

      if (name === "forbidden") {
        setPrefs({ unlocked: [...new Set([...now.unlocked, "forbidden", "broth"])], effort: "forbidden" });
        live.current = { ...live.current, prefs: { ...now, effort: "forbidden" } };
      }
      if (name === "2am") setPrefs({ unlocked: [...new Set([...now.unlocked, "2am"])] });

      const path = COMMANDS[name]?.path?.(args);
      if (path) {
        navigate(path, { state: { input } satisfies NavState });
        return;
      }
      addLocal(input, name, args);
    },
    [addLocal, navigate, react, setPrefs, unlock],
  );

  // A new history entry is a new block; an old one is a place to scroll back to.
  useEffect(() => {
    const state = location.state as NavState | null;
    const { session: current, prefs: now } = live.current;
    if (state?.bare) {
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
    const block = routeBlock(location, data, now, current, id, true);
    const def = COMMANDS[block.name];
    if (state?.reset) {
      dispatch({ type: "reset", blocks: [{ ...block, fresh: false }] });
      window.scrollTo({ top: 0 });
    } else {
      dispatch({ type: "add", block, entity: def.entity?.(block.args) });
    }
    setAnnouncement(`Response ready: ${block.input}`);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key]);

  // A shared link can carry a hidden command: aclt.dev/#noodles
  useEffect(() => {
    // a greeting link carries its payload in the hash: that is never a command
    if (fromPath(window.location.pathname).name === "greet") return;
    let word = "";
    try {
      word = decodeURIComponent(window.location.hash.slice(1));
    } catch {
      return;
    }
    const def = /^[a-z0-9-]+$/.test(word) ? COMMANDS[word] : undefined;
    if (def && !def.path && def.group === "hidden" && SECRETS.includes(def.name)) {
      const timer = window.setTimeout(() => run(`/${word}`), 600);
      return () => window.clearTimeout(timer);
    }
  }, [run]);

  // The undocumented model only exists in the small hours.
  useEffect(() => {
    const hour = new Date().getHours();
    if (hour >= 1 && hour < 4) unlock("2am");
  }, [unlock]);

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
      cooking: cook(now.effort, COMMANDS[block.name].topic, block.seed + 1, current.recent, COMMANDS[block.name].skill),
    });
  }, []);

  const previewTheme = useCallback((theme: string | null) => {
    document.documentElement.dataset.theme = theme ?? live.current.prefs.theme;
  }, []);

  const api = useMemo<TerminalApi>(
    () => ({
      run,
      hrefFor,
      prefs,
      setPrefs,
      openPanel: (panel) => composer.current?.open(panel),
      mood,
    }),
    [run, prefs, setPrefs, mood],
  );

  const route = fromPath(location.pathname);
  const seo = COMMANDS[route.name].seo?.(route.args, data) ?? { path: location.pathname };
  const bare = session.blocks.length === 0;
  // The welcome on its own: the prompt sits right under it. After the first
  // answer it settles at the bottom of the screen for the rest of the visit.
  const stage = session.blocks.length === 1 && session.blocks[0].name === "home" ? "welcome" : "session";
  // a workshop skill (the greeting maker, the duck) has its own inputs: the prompt steps aside while it's the latest thing on screen
  const workshop = WORKSHOPS.has(session.blocks[session.blocks.length - 1]?.name ?? "");
  const waiting = navigation.state === "loading";

  if (gift) {
    return (
      <>
        <Seo {...seo} />
        <Suspense fallback={null}>
          <GiftPage />
        </Suspense>
      </>
    );
  }

  return (
    <GithubProvider repos={REPO_NAMES}>
    <TerminalContext.Provider value={api}>
      <Seo {...seo} />
      {/* The art is drawn in this font's metrics; fetch it before the first paint needs it. */}
      <Head>
        <link rel="preload" as="font" type="font/woff2" href={geistMono} crossOrigin="anonymous" />
      </Head>
      <div className={s.terminal} data-stage={stage}>
        <a className={s.skip} href="#main-content">
          Skip to content
        </a>
        <header className={s.topbar}>
          <a
            className={s.wordmark}
            href="/"
            onClick={(event) => {
              if (event.metaKey || event.ctrlKey || event.shiftKey || event.button !== 0) return;
              event.preventDefault();
              run("/home");
            }}
            aria-label={`${site.brand} — home`}
          >
            aclt<span>.dev</span>
          </a>
          <span className={s.runtime} aria-hidden="true">
            / {site.identity}
          </span>
          {/* the three ways in that every page needs, for anyone who'd rather not type */}
          <nav className={s.topnav} aria-label="Site">
            <Cmd to="/projects" className={s.topnavLink}>
              projects
            </Cmd>
            <Cmd to="/skills" className={s.topnavLink}>
              skills
            </Cmd>
            <Cmd to="/about" className={s.topnavLink}>
              about
            </Cmd>
          </nav>
          <span className={s.crumb} aria-hidden="true">
            {crumb(location.pathname)}
          </span>
        </header>

        <main id="main-content" className={s.main} tabIndex={-1} aria-busy={waiting}>
          {session.blocks.map((block, index) => (
            <Block
              key={block.id}
              block={block}
              first={index === 0}
              last={index === session.blocks.length - 1}
              arrive={block.id !== INITIAL}
              prefs={prefs}
              noodles={session.noodles[block.id]}
              onSettle={onSettle}
              onNoodles={onNoodles}
              onRecook={onRecook}
            />
          ))}
          {bare && !waiting && (
            <div className={s.ready}>
              {/* rinsed and put away */}
              <Art className={s.readyBowl} lines={["     ", "\\_/ "]} />
              <p>
                Session cleared. The side quests will still be here.
                <span className={s.caret} aria-hidden="true" />
              </p>
            </div>
          )}
          {waiting && (
            <div className={s.ready}>
              <Bowl className={s.readyBowl} steam={effortOf(prefs.effort).steam} bowl={effortOf(prefs.effort).bowl} active />
              <p>Consulting the broth…</p>
            </div>
          )}
        </main>

        <Composer
          ref={composer}
          prefs={prefs}
          history={session.history}
          attention={attention(session)}
          noodles={totalNoodles(session)}
          onRun={run}
          onUnlock={unlock}
          onPreviewTheme={previewTheme}
          focus={focus}
          stage={stage}
          below={stage === "welcome" ? <WelcomeMenu /> : undefined}
          collapsed={workshop}
        />
        <div className="visually-hidden" role="status" aria-live="polite">
          {announcement}
        </div>
      </div>
    </TerminalContext.Provider>
    </GithubProvider>
  );
}

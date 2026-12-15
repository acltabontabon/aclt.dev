import { memo, Suspense, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Bowl } from "./art/Art";
import { prefersReducedMotion } from "./art/motion";
import { effortOf } from "./flavor/efforts";
import { modelOf } from "./flavor/models";
import { REPEATS } from "./flavor/runtime";
import { BlockContext, TerminalContext, type BlockCtx } from "./context";
import { ResponseBoundary } from "./Failure";
import { COMMANDS } from "./registry";
import type { Block as BlockData, Prefs } from "./types";
import s from "./terminal.module.css";

// layout effects only mean something in the browser
const useClientLayoutEffect = typeof window === "undefined" ? useEffect : useLayoutEffect;

/** Small talk is answered straight away: no cooking line, no status. */
const SMALL_TALK = new Set(["greeting", "thanks"]);
/** Workshops open straight away too: the cooking line would only push them down. */
const NO_COOKING = new Set([...SMALL_TALK, "privacy", "greet", "duck", "focus", "pomodoro", "break", "touch-grass", "json", "capitalism", "underpaid", "decide", "coin", "dice", "pick"]);

interface BlockProps {
  block: BlockData;
  first: boolean;
  last: boolean;
  /** Scroll to it when it appears. False for the block the page loaded with. */
  arrive: boolean;
  prefs: Prefs;
  onSettle: (id: string) => void;
  onNoodles: (id: string, count: number) => void;
  onRecook: (id: string) => void;
}

/** How long each line of a reveal takes to print. The same at every effort: more effort is never slower. */
const STEP = 26;

/** The line shown while a response cooks, and kept afterwards as its byline. */
function Cooking({ block }: { block: BlockData }) {
  const effort = effortOf(block.effort);
  if (!block.cooking) return null;
  return (
    <div className={s.cooking} data-fresh={block.fresh} aria-hidden="true">
      <Bowl className={s.cookingBowl} steam={effort.steam} bowl={effort.bowl} active={block.fresh} />
      <div className={s.cookingText}>
        <p className={s.cookingHead}>
          {block.cooking.head}
          {/* while it cooks: a strand pulled out of the bowl, then slurped back */}
          {block.fresh && <span className={s.strand}> ~~~~~~~~~~~~</span>}
        </p>
        {block.cooking.tail.map((line, i) => (
          <p key={line} className={s.cookingTail} style={{ "--i": i + 1 } as CSSProperties}>
            <span className={s.elbow}>└</span> {line}
          </p>
        ))}
      </div>
    </div>
  );
}

/** While a view downloads; on a slow connection it says so instead of sitting there. */
function Pending({ what }: { what: string }) {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 6000);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <p role="status" className={s.dim}>
      {slow ? `Still downloading ${what}. The connection is slow; it appears here as soon as it arrives.` : "Loading…"}
    </p>
  );
}

function BlockView({ block, first, last, arrive, prefs, onSettle, onNoodles, onRecook }: BlockProps) {
  const ref = useRef<HTMLElement>(null);
  const response = useRef<HTMLDivElement>(null);
  const def = COMMANDS[block.name] ?? COMMANDS.fallback;
  const effort = effortOf(block.effort);
  const model = modelOf(block.model);
  const welcome = block.name === "home";
  // /sos: the terminal's act stays out of the way
  const plain = Boolean(def.plain);

  const ctx = useMemo<BlockCtx>(
    () => ({
      block,
      depth: effort.depth,
      model,
      effort,
      first,
    }),
    [block, effort, model, first],
  );

  // A short answer sits with the prompt instead of alone at the top of an
  // empty screen; anything longer reads as a normal transcript. Measured
  // before paint, and only for answers arriving now, so nothing jumps.
  useClientLayoutEffect(() => {
    const el = ref.current;
    // skills load a moment later and size themselves: they keep the plain layout
    if (!arrive || !el || def.wide || def.skill || welcome) return;
    const content = [...el.children].reduce((sum, child) => sum + (child as HTMLElement).offsetHeight, 0);
    const bar = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 48;
    const room = window.innerHeight - bar - 120;
    el.toggleAttribute("data-compact", content < room * 0.6);
  }, [arrive, def.wide, def.skill, welcome]);

  // Bring a new response to the top of the screen, like a fresh page.
  useEffect(() => {
    const el = ref.current;
    if (!arrive || !el) return;
    const frame = requestAnimationFrame(() =>
      el.scrollIntoView({ block: "start", behavior: prefersReducedMotion() ? "auto" : "smooth" }),
    );
    // The page reflows as the previous response gives up its reserved height,
    // which can leave a smooth scroll short. Check once, unless the visitor
    // has started scrolling for themselves.
    let touched = false;
    const touch = () => (touched = true);
    window.addEventListener("wheel", touch, { passive: true, once: true });
    window.addEventListener("touchmove", touch, { passive: true, once: true });
    const timer = window.setTimeout(() => {
      const bar = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0;
      const offset = el.getBoundingClientRect().top - bar;
      if (!touched && Math.abs(offset) > 6) el.scrollIntoView({ block: "start", behavior: "auto" });
    }, 650);
    return () => {
      cancelAnimationFrame(frame);
      window.clearTimeout(timer);
      window.removeEventListener("wheel", touch);
      window.removeEventListener("touchmove", touch);
    };
  }, [arrive]);

  // The reveal is decoration: the content is already in the page. End it on a
  // timer so a response is never left half-lit. Instant has none at all.
  const reveals = effort.depth > 0;
  useEffect(() => {
    if (!block.fresh) return;
    const lines = response.current?.childElementCount ?? 0;
    const tails = block.cooking?.tail.length ?? 0;
    const ms = prefersReducedMotion() || !reveals ? 0 : Math.min(1600, 420 + lines * STEP + tails * 320);
    const timer = window.setTimeout(() => onSettle(block.id), ms);
    return () => window.clearTimeout(timer);
  }, [block.fresh, block.id, block.seed, block.cooking, reveals, onSettle]);

  // Noodles consumed: the words this response put on screen.
  useEffect(() => {
    const el = response.current;
    if (!el || block.name === "home" || plain) return;
    const words = (text: string) => text.split(/\s+/).filter(Boolean).length;
    const count = () => {
      // character art is not reading material
      let art = 0;
      el.querySelectorAll<HTMLElement>('[aria-hidden="true"]').forEach((node) => {
        if (!node.parentElement?.closest('[aria-hidden="true"]')) art += words(node.innerText ?? "");
      });
      onNoodles(block.id, Math.max(0, words(el.innerText ?? "") - art));
    };
    count();
    // a skill's interface loads a moment later; count it once it has arrived
    const timer = window.setTimeout(count, 1500);
    return () => window.clearTimeout(timer);
  }, [block.id, block.name, block.seed, block.model, block.effort, onNoodles, plain]);

  // The response, built once per block and cooking. Keeping the element the
  // same across the block's other re-renders (noodle counts, "last") means a
  // lazily loaded view that is still hydrating never receives an update.
  // a preference command never makes a block; this is only a guard
  const View = def.View ?? COMMANDS.fallback.View!;
  // whether loading a newer deployment would lose anything, asked at the moment it is needed
  // (through a ref, so the response element stays the same while preferences change)
  const api = useContext(TerminalContext);
  const terminal = useRef(api);
  terminal.current = api;
  const blockId = block.id;
  const reload = useCallback(() => terminal.current?.reloadPlan(blockId) ?? { safe: false, lands: false }, [blockId]);
  // what the visitor ran, as they know it; plain words have no command name to give
  const what = block.input.trim().startsWith("/") ? `/${def.name}` : "This answer";
  const content = useMemo(
    () => (
      <ResponseBoundary what={what} emergency={block.name === "sos"} reload={reload}>
        <Suspense fallback={<Pending what={what} />}>
          <View args={block.args} />
        </Suspense>
      </ResponseBoundary>
    ),
    [View, block.args, block.name, what, reload],
  );

  const stale = last && !welcome && !plain && (block.model !== prefs.model || block.effort !== prefs.effort);
  const repeat = REPEATS[Math.min(block.repeat, REPEATS.length - 1)];

  return (
    <BlockContext.Provider value={ctx}>
      <article
        ref={ref}
        id={`b-${block.id}`}
        className={s.block}
        data-effort={block.effort}
        data-model={block.model}
        data-last={last || undefined}
        data-welcome={welcome || undefined}
        data-wide={def.wide || undefined}
      >
        {!welcome && (
          <p className={s.prompt}>
            <span className={s.promptMark} aria-hidden="true">
              ›
            </span>
            <span className="visually-hidden">You asked: </span>
            {block.input}
          </p>
        )}
        <div className={welcome ? undefined : s.body}>
        {!welcome && !plain && !NO_COOKING.has(block.name) && <Cooking block={block} />}
        <div
          ref={response}
          className={s.response}
          // Keep tools immediately visible and interactive.
          data-fresh={!plain && !def.skill && reveals && block.fresh}
        >
          {content}
          {repeat && !welcome && !plain && <p className={s.aside}>{repeat}</p>}
        </div>
        {!welcome && !plain && (
          <footer className={s.cooked}>
            <span className={s.tint}>{effort.label.toLowerCase()}</span>
            <span> · {model.label}</span>
            {stale && (
              <>
                {" · "}
                <button type="button" className={s.cmd} onClick={() => onRecook(block.id)}>
                  re-cook with {effortOf(prefs.effort).label.toLowerCase()}
                  {block.model !== prefs.model ? `, ${modelOf(prefs.model).label}` : ""}
                </button>
              </>
            )}
          </footer>
        )}
        </div>
      </article>
    </BlockContext.Provider>
  );
}

export default memo(BlockView);

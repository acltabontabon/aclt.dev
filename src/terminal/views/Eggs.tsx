import { useEffect, useRef, useState } from "react";
import { Art } from "../art/Art";
import { prefersReducedMotion } from "../art/motion";
import { Cmd, Lead, Next, P, Title } from "../present";
import { useBlock } from "../context";
import { reloadable } from "../chunks";
import type { ViewProps } from "../types";
import s from "../terminal.module.css";

/**
 * The hidden commands. None of these are in /help; they are for people who
 * type things to see what happens. Loaded on first use.
 */


/** /noodles is a bowl of noodles to play with; it loads only when someone asks for it. */
const JustNoodles = reloadable(() => import("../noodles/JustNoodles"), "JustNoodles");

const SERVICES = ["problem", "gateway", "auth", "users", "orders", "cart", "billing", "email", "search", "notify", "audit", "config", "tracing"];
const PER_ROW = 4;

/** Draws the first `count` services as boxes, four to a row, wired together. */
function diagram(count: number): string {
  const box = (name: string) => `[${name.padStart(Math.floor((9 + name.length) / 2)).padEnd(9)}]`;
  const lines: string[] = [];
  for (let start = 0; start < count; start += PER_ROW) {
    const row = SERVICES.slice(start, Math.min(count, start + PER_ROW));
    if (start > 0) lines.push(row.map(() => "     │     ").join("  "));
    lines.push(row.map(box).join("──"));
  }
  if (count >= 9) lines.push("", `   (db-1)${count >= 11 ? "   (db-2)" : ""}${count >= 13 ? "   (db-3)" : ""}`);
  return lines.join("\n");
}

function Microservices() {
  const [count, setCount] = useState(1);
  useEffect(() => {
    if (prefersReducedMotion()) setCount(SERVICES.length);
  }, []);
  const done = count >= SERVICES.length;
  // one more box every 320ms, and no timer once the diagram is complete
  useEffect(() => {
    if (done || prefersReducedMotion()) return;
    const timer = window.setTimeout(() => setCount((n) => Math.min(SERVICES.length, n + 1)), 320);
    return () => window.clearTimeout(timer);
  }, [count, done]);
  return (
    <>
      <Lead>You had one problem.</Lead>
      <pre className={s.diagram} aria-hidden="true">
        {diagram(count)}
      </pre>
      <p className="visually-hidden">A diagram that grows from one box to thirteen connected services and three databases.</p>
      <P dim>
        services {String(count - 1).padStart(2, "0")} · databases {count >= 13 ? 3 : count >= 11 ? 2 : count >= 9 ? 1 : 0} · problems{" "}
        {String(count).padStart(2, "0")}
      </P>
      {done && (
        <P>
          You now have twelve services, three databases, and a distributed tracing problem.
          <br />
          Congratulations.
        </P>
      )}
      <Next>
        <Cmd chip to="/kafka" />
        <Cmd chip to="/rust" />
        <Cmd chip to="what do you think about software architecture?">
          a real opinion
        </Cmd>
      </Next>
    </>
  );
}

/** Three minutes of instant noodles, compressed into six seconds. */
const SPEED = 30;
const TARGET = 180;

function verdict(seconds: number): string {
  const off = seconds - TARGET;
  if (Math.abs(off) <= 2) return "Al dente. Three minutes on the dot. This is the only estimate I have ever hit.";
  if (off < -60) return "You are eating a dry brick. Technically edible.";
  if (off < 0) return `${Math.abs(Math.round(off))} seconds early. Crunchy. Ship it anyway.`;
  if (off > 45) return "This is soup now. Eventual consistency achieved.";
  return `${Math.round(off)} seconds late. Soggy. That remains an unreliable estimate.`;
}

function Game() {
  const [state, setState] = useState<"idle" | "running" | "done">("idle");
  const [seconds, setSeconds] = useState(0);
  const [best, setBest] = useState<number | null>(null);
  const started = useRef(0);

  useEffect(() => {
    if (state !== "running") return;
    let frame = 0;
    const tick = () => {
      const elapsed = ((performance.now() - started.current) / 1000) * SPEED;
      if (elapsed >= 300) {
        setSeconds(300);
        setState("done");
        return;
      }
      setSeconds(elapsed);
      frame = requestAnimationFrame(tick);
    };
    frame = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frame);
  }, [state]);

  const press = () => {
    if (state === "running") {
      setState("done");
      const off = Math.abs(seconds - TARGET);
      setBest((current) => (current === null || off < current ? off : current));
    } else {
      started.current = performance.now();
      setSeconds(0);
      setState("running");
    }
  };

  const shown = Math.floor(seconds);
  const clock = `${Math.floor(shown / 60)}:${String(shown % 60).padStart(2, "0")}`;
  // the clock goes dark in the last stretch, or it would just be a reading test
  const blind = state === "running" && seconds > 120;
  const filled = Math.min(24, Math.round((seconds / TARGET) * 24));

  return (
    <div className={s.game} data-keys>
      <Title kicker="a game about the only cooking I do">Three minutes</Title>
      <P>Instant noodles take three minutes. Pour the water, then stop the clock at exactly 3:00. It runs fast, and it stops showing you the time after two minutes.</P>
      <p className={s.gameClock} aria-live="off">
        {blind ? "-:--" : clock}
      </p>
      <p className={s.gameBar} aria-hidden="true">
        [{"≋".repeat(blind ? 16 : filled)}
        {"·".repeat(Math.max(0, 24 - (blind ? 16 : filled)))}]
      </p>
      <button type="button" className={s.gameButton} onClick={press} autoFocus>
        {state === "running" ? "eat" : state === "done" ? "pour again" : "pour hot water"}
      </button>
      {state === "done" && <Timer seconds={seconds} best={best} />}
      <p role="status" className={s.p}>
        {state === "done" && `Stopped at ${clock}. ${verdict(seconds)}`}
      </p>
      {best !== null && <P dim>Best this session: off by {best.toFixed(1)}s.</P>}
    </div>
  );
}

/**
 * The attempt on a kitchen timer's face, only once it's over (so the dark
 * stretch stays dark): five minutes round the dial, 3:00 notched, this
 * attempt's hand, and the session's best as a window either side of 3:00.
 */
function Timer({ seconds, best }: { seconds: number; best: number | null }) {
  const c = 40;
  const r = 32;
  const point = (t: number, radius: number) => {
    const a = (t / 300) * Math.PI * 2 - Math.PI / 2;
    return [c + Math.cos(a) * radius, c + Math.sin(a) * radius] as const;
  };
  const [hx, hy] = point(seconds, r - 5);
  const [tx1, ty1] = point(TARGET, r - 7);
  const [tx2, ty2] = point(TARGET, r + 3);
  const win = best !== null && best > 0.05 ? best : null;
  const [w1x, w1y] = point(TARGET - (win ?? 0), r);
  const [w2x, w2y] = point(TARGET + (win ?? 0), r);
  return (
    <svg className={s.eggTimer} viewBox="0 0 80 80" aria-hidden="true">
      <circle className={s.eggFace} cx={c} cy={c} r={r} />
      {Array.from({ length: 30 }, (_, i) => {
        const [x1, y1] = point(i * 10, r - (i % 6 === 0 ? 5 : 2.5));
        const [x2, y2] = point(i * 10, r);
        return <line key={i} className={s.eggTick} x1={x1} y1={y1} x2={x2} y2={y2} />;
      })}
      {win !== null && <path className={s.eggBest} d={`M${w1x} ${w1y}A${r} ${r} 0 0 1 ${w2x} ${w2y}`} />}
      <line className={s.eggTarget} x1={tx1} y1={ty1} x2={tx2} y2={ty2} />
      <line className={s.eggHand} x1={c} y1={c} x2={hx} y2={hy} />
      <circle className={s.eggPin} cx={c} cy={c} r="2" />
    </svg>
  );
}

function Forbidden() {
  return (
    <>
      <Art
        className={s.eggArt}
        lines={["  ~  ◉  ~  ◉  ~  ", " .______________. ", "  \\ ≋≋≋≋◉≋≋≋≋≋ /  ", "   `----------'   "]}
        label="A bowl of broth. It is looking at you."
      />
      <Title kicker="not approved for production">Forbidden Broth</Title>
      <Lead>You weren't supposed to find this.</Lead>
      <P>A theme the colour of broth left on the stove too long, and a bowl of it in /noodles. Neither is approved for production.</P>
      <P dim>The facts stay the same. Everything else is a little warmer.</P>
      <Next label="proceed">
        <Cmd chip to="/theme broth">
          wear the theme
        </Cmd>
        <Cmd chip to="/noodles">
          taste it
        </Cmd>
        <Cmd chip to="/model unhinged">
          make it worse
        </Cmd>
      </Next>
    </>
  );
}

/** Eggs that are only a few lines. `[lead, ...rest]`, with later runs getting later variants. */
const LINES: Record<string, string[][]> = {
  sudo: [
    ["Permission denied.", "Even I don't have root access to my life."],
    ["Permission denied.", "This incident will be reported. To me. I will ignore it."],
    ["Still no. Asking louder is not a privilege escalation."],
  ],
  coffee: [
    ["Dependency missing.", "Application continues in degraded mode."],
    ["Dependency still missing.", "Retrying with exponential backoff. Next attempt: morning."],
  ],
  therapy: [
    ["Have you tried creating another side project?", "Warning: this is not a sustainable solution."],
    ["Session notes: patient opened a new repository mid-sentence."],
  ],
  rust: [
    ["Rewriting the kitchen in Rust…", "The noodles are now memory-safe.", "The chef is still questionable."],
    ["The borrow checker has rejected the broth.", "It was borrowed mutably by two spoons."],
  ],
  kafka: [
    ["Producing noodle.cooked.v1", "Consumer group: hungry-developers", "Lag: concerning."],
    ["Producing noodle.cooked.v2", "Schema registry: unreachable.", "Lag: you are the lag now."],
  ],
  exit: [
    ["You're free to leave.", "The free shit will still be here."],
    ["There is no process to exit. This is a web page. The tab has an ×."],
  ],
  "2am": [
    ["It's that magical hour where you're too tired to code but too stubborn to stop.", "Nothing has been unlocked. It is 2 AM. Go to bed."],
  ],
  vim: [["You are now in vim.", "To exit, type /exit. It will not help."]],
  rm: [["Nice try.", "Everything here is static HTML. The only thing you can delete is your own cache."]],
  git: [
    ["git blame: it was me. It is always me."],
    ["git push --force: rejected. Not on a Friday."],
  ],
  ping: [["pong.", "64 bytes of noodles. time=3min"]],
  pwd: [["/home/alvin/after-hours", "You are here. So is everything else."]],
  konami: [["↑ ↑ ↓ ↓ ← → ← → B A", "Thirty extra noodles awarded. They are not redeemable."]],
};

const NEXT: Record<string, string[]> = {
  sudo: ["/whoami", "/hire"],
  coffee: ["/noodles"],
  therapy: ["/duck", "/touch-grass"],
  rust: ["/freeshit", "/microservices"],
  kafka: ["/microservices", "/about"],
  exit: ["/home", "/freeshit"],
  "2am": ["/focus", "/touch-grass"],
  vim: ["/exit"],
  rm: ["/sudo"],
  git: ["/freeshit"],
  ping: ["/about"],
  pwd: ["ls"],
  konami: ["/game", "/forbidden"],
};

function Text({ name, args }: { name: string; args: string[] }) {
  const { block } = useBlock();
  if (name === "echo") {
    return <pre className={s.output}>{args.join(" ") || "…"}</pre>;
  }
  if (name === "date") {
    return (
      <>
        <pre className={s.output}>{new Date().toString()}</pre>
        <P dim>Your clock, not mine. I have no backend to ask.</P>
      </>
    );
  }
  const variants = LINES[name] ?? [["Nothing happens.", "That is also a result."]];
  const pool = name === "git" && /push|force/.test(args.join(" ")) ? [variants[1]] : variants;
  const [lead, ...rest] = pool[Math.min(block.repeat, pool.length - 1)];
  return (
    <>
      <Lead>{lead}</Lead>
      {rest.map((line) => (
        <P key={line}>{line}</P>
      ))}
      {NEXT[name] && (
        <Next>
          {NEXT[name].map((to) => (
            <Cmd chip key={to} to={to} />
          ))}
        </Next>
      )}
    </>
  );
}

export default function Eggs({ name, args }: ViewProps & { name: string }) {
  if (name === "noodles") return <JustNoodles />;
  if (name === "microservices") return <Microservices />;
  if (name === "game") return <Game />;
  if (name === "forbidden") return <Forbidden />;
  return <Text name={name} args={args} />;
}

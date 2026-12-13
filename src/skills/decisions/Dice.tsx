import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, P, Section } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { reducedMotion } from "../hooks";
import { Button, Choice, Flavor, Note, Pre, TextField, Toolbar } from "../ui";
import { DICE_LIMITS, diceLabel, parseDice, parseList, randomInt, rollDie, shuffle, type Dice } from "./random";
import k from "../skills.module.css";
import d from "./decisions.module.css";

type Mode = "dice" | "coin" | "pick";

const FLAVOR = [
  "Delegating accountability to probability.",
  "Removing human judgment from the decision-making process.",
  "Consulting an unbiased but deeply unqualified third party.",
];

const COMMENTARY = [
  "The dice have no opinion. That is their entire appeal.",
  "If you were hoping for a different result, that is also information.",
  "Best of three is a valid governance model.",
  "Probability has been informed it is now accountable. It did not respond.",
];

const SIDES = [4, 6, 8, 10, 12, 20, 100];

const PIPS: Record<number, [number, number][]> = {
  1: [[1, 1]],
  2: [[0, 0], [2, 2]],
  3: [[0, 0], [1, 1], [2, 2]],
  4: [[0, 0], [0, 2], [2, 0], [2, 2]],
  5: [[0, 0], [0, 2], [1, 1], [2, 0], [2, 2]],
  6: [[0, 0], [0, 2], [1, 0], [1, 2], [2, 0], [2, 2]],
};

function center(text: string, width: number): string {
  const left = Math.floor((width - text.length) / 2);
  return " ".repeat(Math.max(0, left)) + text + " ".repeat(Math.max(0, width - left - text.length));
}

/** A die face, five lines. A d6 has pips; anything else shows its number. */
function face(value: number, sides: number): string[] {
  const top = "┌───────┐";
  const bottom = "└───────┘";
  if (sides === 6 && PIPS[value]) {
    const rows = [0, 1, 2].map((r) => {
      const cells = [" ", " ", " ", " ", " ", " ", " "];
      for (const [pr, pc] of PIPS[value]) if (pr === r) cells[1 + pc * 2] = "o";
      return `│${cells.join("")}│`;
    });
    return [top, ...rows, bottom];
  }
  return [top, `│${center("", 7)}│`, `│${center(String(value), 7)}│`, `│${center(`d${sides}`, 7)}│`, bottom];
}

const COIN: Record<"heads" | "tails" | "mid" | "edge", string[]> = {
  heads: ["  .-----.  ", " /       \\ ", "|  HEADS  |", " \\       / ", "  '-----'  "],
  tails: ["  .-----.  ", " /       \\ ", "|  TAILS  |", " \\       / ", "  '-----'  "],
  mid: ["   .---.   ", "  /     \\  ", "  |     |  ", "  \\     /  ", "   '---'   "],
  edge: ["    .-.    ", "    | |    ", "    | |    ", "    | |    ", "    '-'    "],
};
const COIN_SPIN: (keyof typeof COIN)[] = ["heads", "mid", "edge", "mid", "tails", "mid", "edge", "mid"];

interface Entry {
  id: number;
  mode: Mode;
  text: string;
}

interface DiceResult {
  dice: Dice;
  values: number[];
}

interface PickResult {
  items: string[];
  index: number;
  order?: string[];
}

function diceSum(r: DiceResult): number {
  return r.values.reduce((a, b) => a + b, 0) + r.dice.modifier;
}

function diceText(r: DiceResult): string {
  const parts = r.values.join(" + ");
  const mod = r.dice.modifier ? ` ${r.dice.modifier > 0 ? "+" : "−"} ${Math.abs(r.dice.modifier)}` : "";
  return r.values.length > 1 || r.dice.modifier ? `${parts}${mod} = ${diceSum(r)}` : String(diceSum(r));
}

export default function DiceView({ command, args }: SkillViewProps) {
  const { depth } = useBlock();
  const initialMode: Mode = command === "coin" || command === "pick" ? command : "dice";
  const [mode, setMode] = useState<Mode>(initialMode);
  const [notation, setNotation] = useState(() => (initialMode === "dice" && parseDice(args.join(" ")) ? args.join(" ").slice(0, 40) : "1d6"));
  const [listText, setListText] = useState(() => (initialMode === "pick" ? (args[0] ?? "").slice(0, 2000) : ""));
  const [diceResult, setDiceResult] = useState<DiceResult | null>(null);
  const [coin, setCoin] = useState<"heads" | "tails" | null>(null);
  const [picked, setPicked] = useState<PickResult | null>(null);
  const [history, setHistory] = useState<Entry[]>([]);
  // animation: which frame of what; null when still
  const [frame, setFrame] = useState<number | null>(null);
  const [wheel, setWheel] = useState<number | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const nextId = useRef(0);

  const dice = parseDice(notation);
  const list = parseList(listText);
  const badArg = initialMode === "dice" && args.length > 0 && !parseDice(args.join(" "));

  const stop = () => {
    window.clearTimeout(timer.current);
    setFrame(null);
    setWheel(null);
  };

  const record = (m: Mode, text: string) => setHistory((h) => [{ id: nextId.current++, mode: m, text }, ...h].slice(0, 12));

  /** Short tumble for dice and coins: a few frames, then the real result (already decided). */
  const tumble = (frames: number, ms: number) => {
    window.clearTimeout(timer.current);
    setWheel(null);
    if (reducedMotion()) {
      setFrame(null);
      return;
    }
    let i = 0;
    setFrame(0);
    const step = () => {
      i++;
      if (i >= frames) return setFrame(null);
      setFrame(i);
      timer.current = window.setTimeout(step, ms);
    };
    timer.current = window.setTimeout(step, ms);
  };

  const rollDice = (spec: Dice | undefined = dice) => {
    if (!spec) return;
    const result = { dice: spec, values: Array.from({ length: spec.count }, () => rollDie(spec.sides)) };
    setDiceResult(result);
    record("dice", `${diceLabel(spec)} → ${diceText(result)}`);
    tumble(8, 70);
  };

  const flip = () => {
    const side = randomInt(2) === 0 ? "heads" : "tails";
    setCoin(side);
    record("coin", side === "heads" ? "Heads" : "Tails");
    tumble(COIN_SPIN.length + (side === "tails" ? 4 : 0), 80);
  };

  const pickOne = (items: string[] = list) => {
    if (items.length < 2) return;
    const index = randomInt(items.length);
    setPicked({ items, index });
    record("pick", `${items[index]} (of ${items.length})`);
    window.clearTimeout(timer.current);
    setFrame(null);
    if (reducedMotion()) return setWheel(null);
    // the pointer goes round twice, slowing down, and stops on the result
    const total = items.length * 2 + index;
    let i = 0;
    setWheel(0);
    const step = () => {
      i++;
      if (i > total) return setWheel(null);
      setWheel(i % items.length);
      timer.current = window.setTimeout(step, 45 + Math.round(260 * (i / total) ** 2));
    };
    timer.current = window.setTimeout(step, 45);
  };

  const shuffleAll = () => {
    if (list.length < 2) return;
    stop();
    const order = shuffle(list);
    setPicked({ items: list, index: list.indexOf(order[0]), order });
    record("pick", `order: ${order.join(", ")}`);
  };

  // run once on arrival, the way the command was typed
  useEffect(() => {
    if (initialMode === "dice") rollDice(parseDice(args.join(" ")) ?? { count: 1, sides: 6, modifier: 0 });
    else if (initialMode === "coin") flip();
    else if (list.length >= 2) pickOne(list);
    return () => window.clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const animating = frame !== null || wheel !== null;
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape" && animating) {
      event.preventDefault();
      stop();
    }
  };
  const submit = (event: FormEvent, action: () => void) => {
    event.preventDefault();
    action();
  };

  const setSides = (sides: number) => {
    const current = dice ?? { count: 1, sides: 6, modifier: 0 };
    const next = { ...current, sides };
    setNotation(diceLabel(next));
    rollDice(next);
  };

  const shownDice = diceResult && frame !== null ? diceResult.values.map((v, i) => ((v + frame * (i + 3) + i) % diceResult.dice.sides) + 1) : diceResult?.values;
  const coinFace = coin && frame !== null ? COIN_SPIN[frame % COIN_SPIN.length] : coin;

  return (
    <>
      <div>
        <p className={k.banner}>DELEGATED ACCOUNTABILITY</p>
        <p className={k.muted}>Fair dice, coins and picks, for decisions that don't matter much.{depth >= 1 && " For ones that do, try /decide."}</p>
      </div>
      <Flavor lines={FLAVOR} />

      <Choice
        label="instrument"
        compact
        value={mode}
        options={[
          { value: "dice", label: "dice" },
          { value: "coin", label: "coin" },
          { value: "pick", label: "pick from a list" },
        ]}
        onChange={(m) => {
          stop();
          setMode(m);
        }}
      />

      <div className={d.stage} onKeyDown={onKeyDown}>
        {mode === "dice" && (
          <>
            <form className={d.inline} onSubmit={(e) => submit(e, () => rollDice())}>
              <TextField label="dice" value={notation} onChange={setNotation} placeholder="2d6, d20, 3d8+2" maxLength={40} />
              <Button primary onClick={() => rollDice()} disabled={!dice}>
                {diceResult ? "roll again" : "roll"}
              </Button>
            </form>
            <Toolbar label="Common dice">
              {SIDES.map((sides) => (
                <Button key={sides} onClick={() => setSides(sides)} pressed={dice?.sides === sides}>
                  d{sides}
                </Button>
              ))}
            </Toolbar>
            {badArg && <Note tone="warn">I read dice like 2d6, d20 or 3d8+2, up to {DICE_LIMITS.count} dice of up to {DICE_LIMITS.sides} sides. Rolled 1d6 instead.</Note>}
            {!dice && notation.trim() !== "" && <Note tone="warn">Dice look like 2d6, d20 or 3d8+2: up to {DICE_LIMITS.count} dice, 2 to {DICE_LIMITS.sides} sides.</Note>}
            {diceResult && shownDice && (
              <div className={d.result} onClick={animating ? stop : undefined}>
                <div className={d.dice} role="img" aria-label={`${diceLabel(diceResult.dice)}: ${diceResult.values.join(", ")}`} data-rolling={frame !== null || undefined}>
                  {shownDice.map((v, i) => (
                    <Pre key={i} lines={face(v, diceResult.dice.sides)} className={d.die} />
                  ))}
                </div>
                <p className={k.big} aria-live="polite">
                  {frame !== null ? "…" : diceText(diceResult)}
                </p>
              </div>
            )}
          </>
        )}

        {mode === "coin" && (
          <>
            <Toolbar label="Coin">
              <Button primary onClick={flip}>
                {coin ? "flip again" : "flip"}
              </Button>
            </Toolbar>
            {coinFace && (
              <div className={d.result} onClick={animating ? stop : undefined}>
                <Pre lines={COIN[coinFace]} className={d.coin} />
                <p className={k.big} aria-live="polite">
                  {frame !== null ? "…" : coin === "heads" ? "Heads." : "Tails."}
                </p>
              </div>
            )}
          </>
        )}

        {mode === "pick" && (
          <>
            <form className={d.inline} onSubmit={(e) => submit(e, () => pickOne())}>
              <TextField label="options" value={listText} onChange={setListText} placeholder="adobo, sinigang, ramen" maxLength={2000} mono={false} />
              <Button primary onClick={() => pickOne()} disabled={list.length < 2}>
                {picked ? "pick again" : "pick one"}
              </Button>
              <Button onClick={shuffleAll} disabled={list.length < 2}>
                shuffle all
              </Button>
            </form>
            {list.length < 2 && <P dim>Give me at least two options, separated by commas, new lines or "or".</P>}
            {picked && (
              <div className={d.result} onClick={animating ? stop : undefined}>
                {picked.order && wheel === null ? (
                  <ol className={d.order}>
                    {picked.order.map((item, i) => (
                      <li key={item} data-first={i === 0 || undefined}>
                        {item}
                      </li>
                    ))}
                  </ol>
                ) : (
                  <ul className={d.wheel} aria-hidden={wheel !== null || undefined}>
                    {picked.items.map((item, i) => {
                      const on = wheel === null ? i === picked.index : i === wheel;
                      return (
                        <li key={item} data-on={on || undefined} data-final={(wheel === null && on) || undefined}>
                          <span className={d.pointer} aria-hidden="true">
                            {on ? ">" : " "}
                          </span>
                          {item}
                        </li>
                      );
                    })}
                  </ul>
                )}
                <p className={k.big} aria-live="polite">
                  {wheel !== null ? "…" : picked.order ? `First: ${picked.order[0]}.` : `${picked.items[picked.index]}.`}
                </p>
              </div>
            )}
          </>
        )}

        {animating && (
          <Toolbar>
            <Button onClick={stop}>skip</Button>
          </Toolbar>
        )}
      </div>

      <Note>For low-stakes decisions only. Lunch, who goes first, which bug to look at. Not production, people or money.</Note>

      {history.length > 1 && (
        <Section label="this session" meta={`${history.length} ${history.length === 1 ? "result" : "results"}`}>
          <ol className={d.history} reversed>
            {history.map((entry) => (
              <li key={entry.id}>
                <span className={k.muted}>{entry.mode} </span>
                {entry.text}
              </li>
            ))}
          </ol>
          <Toolbar>
            <Button onClick={() => setHistory([])}>clear</Button>
          </Toolbar>
        </Section>
      )}

      {depth >= 2 && (
        <P dim>
          How it's fair: every value comes from your browser's cryptographic random generator, and values that would make some faces more likely
          than others are thrown away and drawn again. The tumble is decoration; the result is decided before it starts.
        </P>
      )}
      {depth >= 3 && <Flavor lines={COMMENTARY} salt={2} />}

      <Next>
        {mode !== "dice" && <Cmd chip to="/dice 2d6">roll 2d6</Cmd>}
        {mode !== "coin" && <Cmd chip to="/coin">flip a coin</Cmd>}
        {mode !== "pick" && <Cmd chip to="/pick adobo, sinigang, ramen">pick lunch</Cmd>}
        <Cmd chip to="/decide">a decision that matters</Cmd>
        <Cmd chip to="/skills">all skills</Cmd>
      </Next>
    </>
  );
}

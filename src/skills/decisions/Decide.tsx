import { useRef, useState } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, P, Section } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { download, useMounted } from "../hooks";
import { Bar, Button, CopyButton, Flavor, Note, TextField, Toggle, Toolbar } from "../ui";
import { adr, clamp, flips, key, LIMITS, outcome, parseOptions, SCORE, WEIGHT, working, type Criterion, type Option, type Scores } from "./matrix";
import k from "../skills.module.css";
import d from "./decisions.module.css";

const FLAVOR = [
  "Convening an architecture review nobody requested...",
  "Introducing evidence into an otherwise emotional discussion...",
  "Evaluating trade-offs instead of arguing about frameworks...",
  "Attempting to prevent another religious war about programming languages...",
  "Determining whether the complexity is actually justified...",
  "Discovering that the existing solution might already be fine...",
];

const COMMENTARY = [
  "The board has reviewed the matrix and would like another meeting about it.",
  "If the winner is the thing you wanted before you started, check the weights once more.",
  "The existing solution was not consulted. It rarely is.",
  "Minutes of this meeting have been written by nobody.",
];

const DEFAULT_CRITERIA: [string, number][] = [
  ["Solves the actual problem", 5],
  ["Cost to run and maintain", 4],
  ["Team already knows it", 3],
  ["Easy to undo later", 2],
];

function initialOptions(arg: string | undefined): string[] {
  const parsed = parseOptions(arg);
  if (parsed.length >= 2) return parsed;
  if (parsed.length === 1) return [parsed[0], "Not doing it"];
  return ["The existing solution", "The new thing"];
}

function localDate(date: Date): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function slug(text: string): string {
  return (
    text
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || "decision"
  );
}

function NumberCell({ value, min, max, label, onChange, className }: { value: number; min: number; max: number; label: string; onChange: (v: number) => void; className?: string }) {
  return (
    <input
      type="number"
      inputMode="numeric"
      className={[d.numInput, className].filter(Boolean).join(" ")}
      value={value}
      min={min}
      max={max}
      step={1}
      aria-label={label}
      onChange={(event) => onChange(clamp(Number(event.target.value), min, max))}
      onFocus={(event) => event.target.select()}
    />
  );
}

export default function DecideView({ args }: SkillViewProps) {
  const { depth } = useBlock();
  const mounted = useMounted();
  const [start] = useState(() => initialOptions(args[0]));
  const [title, setTitle] = useState(() => (parseOptions(args[0]).length >= 2 ? start.join(" vs ") : ""));
  const [options, setOptions] = useState<Option[]>(() => start.map((name, i) => ({ id: `o${i}`, name })));
  const [criteria, setCriteria] = useState<Criterion[]>(() => DEFAULT_CRITERIA.map(([name, weight], i) => ({ id: `c${i}`, name, weight })));
  const [scores, setScores] = useState<Scores>(() => {
    const s: Scores = {};
    start.forEach((_, o) => DEFAULT_CRITERIA.forEach((_, c) => (s[key(`o${o}`, `c${c}`)] = 5)));
    return s;
  });
  const [showWorking, setShowWorking] = useState(false);
  const [context, setContext] = useState("");
  const [consequences, setConsequences] = useState("");
  const [saved, setSaved] = useState(false);
  const counter = useRef({ o: start.length, c: DEFAULT_CRITERIA.length });

  const result = outcome(options, criteria, scores);
  const sensitivity = flips(options, criteria, scores);
  const name = (o: Option | null | undefined) => (o ? o.name.trim() || "the unnamed option" : "");
  const critName = (c: Criterion) => c.name.trim() || "the unnamed criterion";
  const allFive = Object.values(scores).every((v) => v === 5);

  const setScore = (o: string, c: string, v: number) => setScores((s) => ({ ...s, [key(o, c)]: v }));
  const addOption = () => {
    const id = `o${counter.current.o++}`;
    setOptions((list) => [...list, { id, name: `Option ${String.fromCharCode(65 + list.length)}` }]);
    setScores((s) => ({ ...s, ...Object.fromEntries(criteria.map((c) => [key(id, c.id), 5])) }));
  };
  const addCriterion = () => {
    const id = `c${counter.current.c++}`;
    setCriteria((list) => [...list, { id, name: "", weight: 3 }]);
    setScores((s) => ({ ...s, ...Object.fromEntries(options.map((o) => [key(o.id, id), 5])) }));
  };

  const record = mounted ? adr({ title, date: localDate(new Date()), context, consequences, options, criteria, scores }) : "";
  const save = () => {
    download(`adr-${slug(title || options.map((o) => o.name).join(" vs "))}.md`, record, "text/markdown;charset=utf-8");
    setSaved(true);
  };

  const top = sensitivity[0];
  const steps = top ? Math.abs(top.to - top.from) : 0;

  return (
    <>
      <div>
        <p className={k.banner}>ARCHITECTURE REVIEW BOARD</p>
        <p className={k.muted}>
          A weighted decision matrix that shows its working.{depth >= 1 && " Weight what matters, score each option, then see how much the answer depends on the weights."}
        </p>
      </div>
      <Flavor lines={FLAVOR} />

      <TextField label="decision" value={title} onChange={setTitle} placeholder="Which database should the new service use?" maxLength={120} mono={false} />

      <Section label="the matrix" meta="weights 1–5 · scores 0–10">
        <div className={k.scrollX}>
          <table className={d.matrix}>
            <thead>
              <tr>
                <th scope="col">criterion</th>
                <th scope="col">weight</th>
                {options.map((o, i) => (
                  <th scope="col" key={o.id}>
                    <span className={d.cellWrap}>
                      <input
                        className={`${d.nameInput} ${d.optionInput}`}
                        value={o.name}
                        maxLength={LIMITS.name}
                        aria-label={`Option ${i + 1} name`}
                        placeholder={`Option ${i + 1}`}
                        onChange={(e) => setOptions((list) => list.map((x) => (x.id === o.id ? { ...x, name: e.target.value } : x)))}
                      />
                      <button
                        type="button"
                        className={d.remove}
                        disabled={options.length <= 2}
                        aria-label={`Remove ${name(o)}`}
                        onClick={() => setOptions((list) => list.filter((x) => x.id !== o.id))}
                      >
                        ×
                      </button>
                    </span>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {criteria.map((c, i) => (
                <tr key={c.id}>
                  <th scope="row">
                    <span className={d.cellWrap}>
                      <button
                        type="button"
                        className={d.remove}
                        disabled={criteria.length <= 1}
                        aria-label={`Remove ${critName(c)}`}
                        onClick={() => setCriteria((list) => list.filter((x) => x.id !== c.id))}
                      >
                        ×
                      </button>
                      <input
                        className={d.nameInput}
                        value={c.name}
                        maxLength={LIMITS.name}
                        aria-label={`Criterion ${i + 1} name`}
                        placeholder={`Criterion ${i + 1}`}
                        onChange={(e) => setCriteria((list) => list.map((x) => (x.id === c.id ? { ...x, name: e.target.value } : x)))}
                      />
                    </span>
                  </th>
                  <td>
                    <NumberCell
                      className={d.weight}
                      value={c.weight}
                      min={WEIGHT.min}
                      max={WEIGHT.max}
                      label={`Weight of ${critName(c)}, ${WEIGHT.min} to ${WEIGHT.max}`}
                      onChange={(v) => setCriteria((list) => list.map((x) => (x.id === c.id ? { ...x, weight: v } : x)))}
                    />
                  </td>
                  {options.map((o) => (
                    <td key={o.id}>
                      <NumberCell
                        value={scores[key(o.id, c.id)] ?? 0}
                        min={SCORE.min}
                        max={SCORE.max}
                        label={`Score of ${name(o)} on ${critName(c)}, ${SCORE.min} to ${SCORE.max}`}
                        onChange={(v) => setScore(o.id, c.id, v)}
                      />
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
            <tfoot>
              <tr>
                <th scope="row">weighted total</th>
                <td />
                {result.ranking.length > 0 &&
                  options.map((o) => {
                    const t = result.ranking.find((r) => r.option.id === o.id)!;
                    return (
                      <td key={o.id} className={result.winner?.option.id === o.id ? k.tint : undefined}>
                        {t.total}
                      </td>
                    );
                  })}
              </tr>
            </tfoot>
          </table>
        </div>
        <Toolbar label="Matrix">
          <Button onClick={addOption} disabled={options.length >= LIMITS.options}>
            + option
          </Button>
          <Button onClick={addCriterion} disabled={criteria.length >= LIMITS.criteria}>
            + criterion
          </Button>
        </Toolbar>
        {depth >= 1 && <P dim>Arrow keys change a focused number. A weight of 5 counts five times as much as a weight of 1.</P>}
      </Section>

      <Section label="the result" meta={result.ranking[0] ? `out of ${result.ranking[0].max}` : undefined}>
        <ol className={d.totals}>
          {result.ranking.map((t) => (
            <li key={t.option.id} className={d.totalRow} data-winner={result.winner?.option.id === t.option.id || undefined}>
              <span title={t.option.name}>{name(t.option)}</span>
              <span className={d.totalNum}>
                {t.total} / {t.max}
              </span>
              <span className={d.barCell}>
                <Bar value={t.total} max={t.max} width={20} />
              </span>
              {showWorking && <span className={d.working}>{working(t)}</span>}
            </li>
          ))}
        </ol>
        <Toggle checked={showWorking} onChange={setShowWorking}>
          show the arithmetic
        </Toggle>

        <div aria-live="polite">
          {result.winner ? (
            <p className={k.big}>
              {name(result.winner.option)} leads by {result.margin} {result.margin === 1 ? "point" : "points"}.
            </p>
          ) : (
            <p className={k.big}>{allFive ? "Everything scores 5. Nobody has brought evidence yet." : `A tie between ${result.tied.map((t) => name(t.option)).join(" and ")}.`}</p>
          )}
          {result.winner && (
            <P dim>
              That is {Math.round(result.share * 100)}% of the maximum possible score.
              {result.share < 0.05 && " Close enough to be a tie in practice: the scores are estimates, and so is this margin."}
            </P>
          )}
          {!result.winner && !allFive && <P dim>The matrix can't separate them. Usually a criterion is missing, or either would be fine.</P>}
        </div>

        {!allFive && (
          <Note tone={top ? (steps <= 1 ? "warn" : "info") : "ok"}>
            {!top ? (
              <>Robust: no single weight change between {WEIGHT.min} and {WEIGHT.max} changes the result.</>
            ) : (
              <>
                {steps <= 1 ? "Sensitive" : steps === 2 ? "Somewhat sensitive" : "Fairly robust"}: changing the weight of “{critName(top.criterion)}” from {top.from} to{" "}
                {top.to} {top.leader ? `makes ${name(top.leader)} the leader` : "makes it a tie"}.
                {steps <= 1 && " If you're not sure about that weight, you're not sure about the answer."}
              </>
            )}
          </Note>
        )}
        {depth >= 2 && sensitivity.length > 1 && (
          <ul className={d.history}>
            {sensitivity.slice(1, 5).map((f) => (
              <li key={`${f.criterion.id}-${f.to}`}>
                {critName(f.criterion)} {f.from} → {f.to}: {f.leader ? `${name(f.leader)} leads` : "tie"}
              </li>
            ))}
          </ul>
        )}
        <P dim>A number does not replace engineering judgment. It writes the judgment down, so it can be checked and argued with later.</P>
      </Section>

      <Section label="decision record">
        <details>
          <summary className={k.muted}>Context and consequences (optional, for the record)</summary>
          <div className={k.grid}>
            <TextField label="context" value={context} onChange={setContext} multiline rows={4} mono={false} maxLength={4000} placeholder="What problem are we solving, and what constrains it?" />
            <TextField
              label="consequences"
              value={consequences}
              onChange={setConsequences}
              multiline
              rows={4}
              mono={false}
              maxLength={4000}
              placeholder="What gets easier, what gets harder, what we'll revisit."
            />
          </div>
        </details>
        <Toolbar label="Export">
          <Button primary onClick={save} disabled={!mounted}>
            download ADR (.md)
          </Button>
          <CopyButton text={record} label="copy as Markdown" />
        </Toolbar>
        {saved && <P dim>Saved. Nothing was kept here; the file is the only copy.</P>}
        {depth >= 2 && <P dim>Nothing on this page is stored. Close it and the matrix is gone, which is more than most review boards can say.</P>}
      </Section>
      {depth >= 3 && <Flavor lines={COMMENTARY} salt={4} />}

      <Next>
        <Cmd chip to="/duck">talk it through with a duck</Cmd>
        <Cmd chip to="/coin">low stakes? flip a coin</Cmd>
        <Cmd chip to="/deploy">then ship it on a Friday</Cmd>
        <Cmd chip to="/skills">all skills</Cmd>
      </Next>
    </>
  );
}

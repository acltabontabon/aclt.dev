import { useDeferredValue, useMemo, useState, type ReactNode } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, Section } from "@/terminal/present";
import { Button, Choice, CopyButton, Flavor, Note, TextField, Toggle, Toolbar } from "../ui";
import { collapse, diffText, sideBySide, type Piece, type Row, type SidePair } from "./diff-core";
import k from "../skills.module.css";
import e from "./engineering.module.css";

type Layout = "inline" | "side";

const LAYOUTS = [
  { value: "inline", label: "inline" },
  { value: "side", label: "side by side" },
] as const;

const EXAMPLE_BEFORE = `function deploy(env) {
  if (env === "production") {
    runTests();
  }
  return push(env);
}
`;

const EXAMPLE_AFTER = `function deploy(env) {
  // tests are slow
  return push(env, { force: true });
}
`;

const FLAVOR = [
  "Identifying what changed and questioning why.",
  "Locating the source of your trust issues.",
  "Investigating which line ruined everyone's afternoon.",
  "The diff is small. The consequences may not be.",
];

const SIGN = { equal: " ", insert: "+", delete: "-" } as const;

function Code({ row }: { row: Row }) {
  if (!row.segments) return <>{row.text === "" ? " " : row.text}</>;
  return (
    <>
      {row.segments.map((s, i) =>
        s.changed ? (
          <span key={i} className={e.hot}>
            {s.text}
          </span>
        ) : (
          s.text
        ),
      )}
    </>
  );
}

const rowClass = (row?: Row) => (row ? (row.type === "insert" ? e.ins : row.type === "delete" ? e.del : undefined) : e.blank);

function Gap({ count, onOpen, span }: { count: number; onOpen: () => void; span: number }) {
  return (
    <tr className={e.gap}>
      <td colSpan={span}>
        <button type="button" className={e.gapButton} onClick={onOpen}>
          ⋯ {count} unchanged line{count === 1 ? "" : "s"} · show
        </button>
      </td>
    </tr>
  );
}

function renderPieces<T>(
  items: readonly T[],
  pieces: Piece<T>[],
  open: Set<number>,
  onOpen: (from: number) => void,
  span: number,
  row: (item: T, key: number) => ReactNode,
): ReactNode[] {
  const out: ReactNode[] = [];
  for (const piece of pieces) {
    if (piece.kind === "gap" && !open.has(piece.from)) {
      out.push(<Gap key={`g${piece.from}`} count={piece.count} span={span} onOpen={() => onOpen(piece.from)} />);
    } else if (piece.kind === "gap") {
      items.slice(piece.from, piece.from + piece.count).forEach((item, i) => out.push(row(item, piece.from + i)));
    } else piece.items.forEach((item, i) => out.push(row(item, piece.from + i)));
  }
  return out;
}

export default function DiffView() {
  const { depth } = useBlock();
  const [before, setBefore] = useState("");
  const [after, setAfter] = useState("");
  const [layout, setLayout] = useState<Layout>("inline");
  const [ignoreWhitespace, setIgnoreWhitespace] = useState(false);
  const [ignoreCase, setIgnoreCase] = useState(false);
  const [all, setAll] = useState(false);
  // opened folds belong to one result; a new diff starts folded again
  const [opened, setOpened] = useState<{ result: unknown; layout: Layout; from: Set<number> }>({ result: null, layout: "inline", from: new Set() });

  // typing stays responsive while a long diff catches up
  const a = useDeferredValue(before);
  const b = useDeferredValue(after);
  const result = useMemo(() => diffText(a, b, { ignoreWhitespace, ignoreCase }), [a, b, ignoreWhitespace, ignoreCase]);
  const stale = a !== before || b !== after;

  const empty = before === "" && after === "";
  const inlineRows = result.ok ? result.rows : [];
  const pairs = useMemo(() => (result.ok ? sideBySide(result.rows) : []), [result]);
  const open = opened.result === result && opened.layout === layout ? opened.from : new Set<number>();
  const onOpen = (from: number) => setOpened({ result, layout, from: new Set(open).add(from) });

  const asPatch = result.ok ? result.rows.map((r) => `${SIGN[r.type]}${r.text}`).join("\n") : "";

  let body: ReactNode = null;
  if (result.ok && !empty) {
    if (layout === "inline") {
      const pieces: Piece<Row>[] = all ? [{ kind: "rows", items: inlineRows, from: 0 }] : collapse(inlineRows, (r) => r.type === "equal");
      body = (
        <div className={e.diff}>
          <table className={e.diffTable}>
            <tbody>
              {renderPieces(inlineRows, pieces, open, onOpen, 4, (row, key) => (
                <tr key={key} className={rowClass(row)}>
                  <td className={e.ln}>{row.aLine ?? ""}</td>
                  <td className={e.ln}>{row.bLine ?? ""}</td>
                  <td className={e.sign} aria-label={row.type === "equal" ? undefined : row.type === "insert" ? "added" : "removed"}>
                    {SIGN[row.type]}
                  </td>
                  <td className={e.code}>
                    <Code row={row} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    } else {
      const pieces: Piece<SidePair>[] = all ? [{ kind: "rows", items: pairs, from: 0 }] : collapse(pairs, (p) => p.left?.type === "equal");
      body = (
        <div className={`${e.diff} ${e.side}`}>
          <table className={e.diffTable} style={{ minWidth: "44rem" }}>
            <tbody>
              {renderPieces(pairs, pieces, open, onOpen, 4, (pair, key) => (
                <tr key={key}>
                  <td className={`${e.ln} ${rowClass(pair.left)}`}>{pair.left?.aLine ?? ""}</td>
                  <td className={`${e.code} ${rowClass(pair.left)}`} aria-label={pair.left?.type === "delete" ? "removed" : undefined}>
                    {pair.left && <Code row={pair.left} />}
                  </td>
                  <td className={`${e.ln} ${rowClass(pair.right)}`}>{pair.right?.bLine ?? ""}</td>
                  <td className={`${e.code} ${rowClass(pair.right)}`} aria-label={pair.right?.type === "insert" ? "added" : undefined}>
                    {pair.right && <Code row={pair.right} />}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }
  }

  return (
    <>
      <div>
        <p className={k.banner}>SPOT THE DAMAGE</p>
        <p className={k.muted}>Compares two texts line by line, with the changed characters marked. Runs in your browser; nothing is kept.</p>
      </div>

      <div className={k.split}>
        <TextField label="before" value={before} onChange={setBefore} multiline rows={8} wrap={false} placeholder="the version that worked" />
        <TextField label="after" value={after} onChange={setAfter} multiline rows={8} wrap={false} placeholder="the version that's in production" />
      </div>

      <Toolbar label="Inputs">
        <Button
          onClick={() => {
            setBefore(after);
            setAfter(before);
          }}
          disabled={empty}
        >
          swap
        </Button>
        <Button
          onClick={() => {
            setBefore("");
            setAfter("");
          }}
          disabled={empty}
        >
          clear
        </Button>
        {empty && (
          <Button
            onClick={() => {
              setBefore(EXAMPLE_BEFORE);
              setAfter(EXAMPLE_AFTER);
            }}
          >
            show an example
          </Button>
        )}
      </Toolbar>

      <div className={k.grid}>
        <Choice label="layout" value={layout} options={LAYOUTS} onChange={setLayout} compact />
        <div className={e.stack}>
          <span className={k.label}>ignore</span>
          <Toggle checked={ignoreWhitespace} onChange={setIgnoreWhitespace}>
            whitespace
          </Toggle>
          <Toggle checked={ignoreCase} onChange={setIgnoreCase}>
            case
          </Toggle>
        </div>
        <div className={e.stack}>
          <span className={k.label}>unchanged lines</span>
          <Toggle checked={all} onChange={setAll}>
            show all
          </Toggle>
        </div>
      </div>

      {!result.ok && <Note tone="error">{result.message}</Note>}

      {result.ok && !empty && (
        <section aria-label="Differences" className={e.stack} aria-busy={stale}>
          <div className={e.outHead}>
            <p role="status">
              {result.identical ? (
                <span className={k.okText}>Identical. Whatever broke, it wasn't this.</span>
              ) : result.added + result.removed === 0 ? (
                <span className={k.okText}>No differences{ignoreWhitespace || ignoreCase ? " once whitespace and case are ignored as asked" : " in the lines"}.</span>
              ) : (
                <>
                  <span className={e.added}>+{result.added}</span> <span className={e.removed}>−{result.removed}</span>
                  <span className={k.muted}>
                    {" "}
                    · {result.added} line{result.added === 1 ? "" : "s"} added, {result.removed} removed, {result.unchanged} unchanged
                  </span>
                </>
              )}
              {stale && <span className={k.muted}> · updating…</span>}
            </p>
            {depth >= 1 && !result.identical && <CopyButton text={asPatch} label="copy as +/- lines" />}
          </div>
          {result.eolDiffers && <Note tone="warn">One side ends with a newline and the other doesn't. Git will mention it too.</Note>}
          {!result.identical && result.added + result.removed > 0 && body}
        </section>
      )}

      {depth >= 2 && (
        <Section label="how it works">
          <ul className={k.catalog}>
            <li>Lines are compared with Myers' algorithm, the one behind git diff: the fewest lines added and removed.</li>
            <li>Within a removed line and the added line that replaced it, characters are compared the same way and the differences marked.</li>
            <li>Very large or very different inputs are refused rather than freezing the tab. Up to 20,000 lines a side.</li>
          </ul>
        </Section>
      )}

      {depth >= 2 && <Flavor lines={FLAVOR} />}

      <Next>
        <Cmd chip to="/json compare">
          compare JSON instead
        </Cmd>
        <Cmd chip to="/codec hash">
          check they're byte-identical
        </Cmd>
        <Cmd chip to="/regex">
          find a pattern
        </Cmd>
      </Next>
    </>
  );
}

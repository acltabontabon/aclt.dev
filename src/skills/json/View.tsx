import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type ReactNode } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, P } from "@/terminal/present";
import { pick } from "@/terminal/lib/seed";
import type { SkillViewProps } from "../catalog";
import { download } from "../hooks";
import { Button, Choice, CopyButton, Note, Stats, TextField, Toolbar } from "../ui";
import { bytes, compare, excerpt, format, parse, pathKey, preview, size, summarize, type Difference, type JsonError, type JsonNode, type Summary, type Warning } from "./core";
import k from "../skills.module.css";
import j from "./json.module.css";

type Mode = "format" | "minify" | "validate" | "tree" | "compare";
type Indent = "2" | "4" | "tab";

const INDENT: Record<Indent, string> = { "2": "  ", "4": "    ", tab: "\t" };
/** Above this, parsing moves to a worker and live checking stops. */
const LIVE_LIMIT = 256 * 1024;
const HIGHLIGHT_LIMIT = 400 * 1024;
const TREE_LIMIT = 2 * 1024 * 1024;

const WORKING = [
  "Fixing the mess someone called a payload…",
  "Investigating crimes against indentation…",
  "Attempting to restore structural integrity…",
  "Searching for a missing comma and the will to live…",
  "Negotiating with emotionally unavailable brackets…",
];

const SAMPLE = `{"id":12345678901234567890,"name":"Pancit Canton","status":"al dente","tags":["instant","emotional support"],"price":{"amount":25.50,"currency":"PHP"},"cooking":{"minutes":3,"water":"boiling","attentionRequired":false},"reviews":[{"by":"me","stars":5,"text":"Would cook again at 2 AM."}],"microservices":null}`;

type Outcome =
  | { state: "empty" }
  | { state: "working" }
  | { state: "invalid"; error: JsonError }
  | { state: "valid"; output: string; summary: Summary; warnings: Warning[]; root?: JsonNode; ms: number };

function run(text: string, indent: string, keepTree: boolean): Outcome {
  if (!text.trim()) return { state: "empty" };
  const started = performance.now();
  const result = parse(text);
  if (!result.ok) return { state: "invalid", error: result.error };
  return {
    state: "valid",
    output: format(result.value, indent),
    summary: summarize(result.value),
    warnings: result.warnings,
    root: keepTree ? result.value : undefined,
    ms: performance.now() - started,
  };
}

/** Parses in a worker, one request at a time; the latest request wins. */
function useWorker() {
  const worker = useRef<Worker | null>(null);
  const counter = useRef(0);
  useEffect(() => () => worker.current?.terminate(), []);
  return useCallback((text: string, indent: string) => {
    const id = ++counter.current;
    if (!worker.current) worker.current = new Worker(new URL("./json.worker.ts", import.meta.url), { type: "module" });
    const w = worker.current;
    return new Promise<Outcome | null>((resolve) => {
      const onMessage = (event: MessageEvent) => {
        if (event.data.id !== id) return;
        w.removeEventListener("message", onMessage);
        const data = event.data;
        resolve(data.ok ? { state: "valid", output: data.output, summary: data.summary, warnings: data.warnings, ms: data.ms } : { state: "invalid", error: data.error });
      };
      w.addEventListener("message", onMessage);
      w.postMessage({ id, text, indent });
    });
  }, []);
}

/** Colours a formatted document, token by token. The text itself is untouched. */
function Highlighted({ text, animate }: { text: string; animate: boolean }) {
  const lines = useMemo(() => {
    const re = /("(?:[^"\\]|\\.)*")(\s*:)?|(-?\d[\d.eE+-]*)|\b(true|false|null)\b|([{}[\],])/g;
    return text.split("\n").map((line) => {
      const parts: ReactNode[] = [];
      let last = 0;
      let m: RegExpExecArray | null;
      re.lastIndex = 0;
      while ((m = re.exec(line))) {
        if (m.index > last) parts.push(line.slice(last, m.index));
        if (m[1]) {
          parts.push(
            <span key={m.index} className={m[2] ? j.key : j.str}>
              {m[1]}
            </span>,
          );
          if (m[2]) parts.push(m[2]);
        } else if (m[3]) parts.push(<span key={m.index} className={j.num}>{m[3]}</span>);
        else if (m[4]) parts.push(<span key={m.index} className={j.lit}>{m[4]}</span>);
        else parts.push(<span key={m.index} className={j.punct}>{m[5]}</span>);
        last = m.index + m[0].length;
      }
      if (last < line.length) parts.push(line.slice(last));
      return parts;
    });
  }, [text]);
  return (
    <code className={j.code} data-settle={animate || undefined}>
      {lines.map((parts, i) => (
        <span key={i} className={j.line} style={i < 60 ? ({ "--d": `${i * 14}ms`, "--x": `${((i * 37) % 9) - 4}ch` } as CSSProperties) : undefined}>
          {parts}
          {"\n"}
        </span>
      ))}
    </code>
  );
}

function ErrorCard({ text, error, depth, seed }: { text: string; error: JsonError; depth: number; seed: number }) {
  const { lines, caret } = excerpt(text, error);
  const width = String(lines[lines.length - 1]?.number ?? 1).length;
  return (
    <section className={j.card} data-tone="error" aria-label="Validation error">
      {depth >= 1 && (
        <p className={k.muted}>
          Your JSON has unresolved issues.{" "}
          {depth >= 2 && pick(["Expected a comma. Received disappointment.", "Somewhere, a backend developer is responsible for this.", "The brackets are not speaking to each other."], seed)}
        </p>
      )}
      <p className={j.errorMessage} role="alert">
        Line {error.line}, column {error.column}: {error.message}
      </p>
      {error.hint && <p>{error.hint}</p>}
      <pre className={j.excerpt}>
        {lines.map((line) => `${String(line.number).padStart(width)} │ ${line.text}`).join("\n")}
        {"\n"}
        {" ".repeat(width)} │ {" ".repeat(Math.max(0, caret))}
        <span className={j.caret}>^</span>
      </pre>
    </section>
  );
}

function TreeView({ root }: { root: JsonNode }) {
  const [open, setOpen] = useState<Map<string, boolean>>(new Map());
  const [limits, setLimits] = useState<Map<string, number>>(new Map());
  const [selected, setSelected] = useState("$");
  const [query, setQuery] = useState("");

  const index = useMemo(() => {
    const map = new Map<string, { node: JsonNode; parents: string[] }>();
    const stack: [JsonNode, string, string[]][] = [[root, "$", []]];
    while (stack.length > 0 && map.size < 200_000) {
      const [node, path, parents] = stack.pop()!;
      map.set(path, { node, parents });
      if (node.kind === "object") for (const m of node.members) stack.push([m.value, pathKey(path, m.key), [...parents, path]]);
      else if (node.kind === "array") node.items.forEach((item, i) => stack.push([item, `${path}[${i}]`, [...parents, path]]));
    }
    return map;
  }, [root]);

  const hits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (q.length < 1) return [];
    const found: string[] = [];
    for (const [path, { node }] of index) {
      const leaf = node.kind !== "object" && node.kind !== "array" ? preview(node, 200).toLowerCase() : "";
      const key = path.slice(path.lastIndexOf(".") + 1).toLowerCase();
      if (leaf.includes(q) || key.includes(q)) found.push(path);
      if (found.length >= 200) break;
    }
    return found.sort();
  }, [index, query]);

  const isOpen = (path: string, depth: number) => open.get(path) ?? depth < 2;
  const reveal = (path: string) => {
    const entry = index.get(path);
    if (!entry) return;
    setOpen((current) => {
      const next = new Map(current);
      for (const parent of entry.parents) next.set(parent, true);
      return next;
    });
    setSelected(path);
  };

  const render = (node: JsonNode, label: ReactNode, path: string, depth: number): ReactNode => {
    const container = node.kind === "object" || node.kind === "array";
    const expanded = container && isOpen(path, depth);
    const children: [ReactNode, JsonNode, string][] =
      node.kind === "object"
        ? node.members.map((m) => [<span className={j.key}>{m.keyRaw}</span>, m.value, pathKey(path, m.key)])
        : node.kind === "array"
          ? node.items.map((item, i) => [<span className={k.muted}>{i}</span>, item, `${path}[${i}]`])
          : [];
    const limit = limits.get(path) ?? 200;
    return (
      <li key={path} role="treeitem" aria-expanded={container ? expanded : undefined} aria-selected={selected === path}>
        <div className={j.node} data-selected={selected === path || undefined}>
          {container ? (
            <button type="button" className={j.twist} onClick={() => setOpen((m) => new Map(m).set(path, !expanded))} aria-label={expanded ? "Collapse" : "Expand"}>
              {expanded ? "▾" : "▸"}
            </button>
          ) : (
            <span className={j.twist} aria-hidden="true">
              {" "}
            </span>
          )}
          <button type="button" className={j.nodeLabel} onClick={() => setSelected(path)}>
            {label}
            <span className={k.muted}>: </span>
            <span className={node.kind === "string" ? j.str : node.kind === "number" ? j.num : container ? k.muted : j.lit}>{preview(node)}</span>
          </button>
        </div>
        {expanded && children.length > 0 && (
          <ul role="group" className={j.children}>
            {children.slice(0, limit).map(([childLabel, child, childPath]) => render(child, childLabel, childPath, depth + 1))}
            {children.length > limit && (
              <li>
                <button type="button" className={j.more} onClick={() => setLimits((m) => new Map(m).set(path, limit + 500))}>
                  … {children.length - limit} more
                </button>
              </li>
            )}
          </ul>
        )}
      </li>
    );
  };

  const current = index.get(selected)?.node ?? root;
  const accessor = selected.replace(/^\$/, "data");
  return (
    <div className={j.treeWrap}>
      <TextField label="Search keys and values" value={query} onChange={setQuery} placeholder="currency" />
      {query && (
        <p className={k.muted}>
          {hits.length === 0 ? "No matches." : `${hits.length}${hits.length >= 200 ? "+" : ""} match${hits.length === 1 ? "" : "es"}:`}{" "}
          {hits.slice(0, 12).map((path) => (
            <button key={path} type="button" className={j.hit} onClick={() => reveal(path)}>
              {path}
            </button>
          ))}
        </p>
      )}
      <div className={j.split}>
        <ul role="tree" aria-label="Document tree" className={j.tree}>
          {render(root, <span className={k.muted}>$</span>, "$", 0)}
        </ul>
        <aside className={j.inspector} aria-label="Selected node">
          <p className={k.label}>path</p>
          <p className={j.path}>{selected}</p>
          <Stats rows={[["type", current.kind], ["accessor", accessor]]} />
          <pre className={j.inspect}>{format(current, "  ").slice(0, 4000)}</pre>
          <Toolbar>
            <CopyButton text={selected} label="copy path" />
            <CopyButton text={format(current, "  ")} label="copy value" />
          </Toolbar>
        </aside>
      </div>
    </div>
  );
}

function DiffList({ diff }: { diff: Difference[] }) {
  if (diff.length === 0) return <Note tone="ok">No differences. Structurally identical, if not emotionally.</Note>;
  const sign = { added: "+", removed: "−", changed: "~", retyped: "≠", rewritten: "=" } as const;
  return (
    <ul className={j.diff}>
      {diff.map((d, i) => (
        <li key={i} data-op={d.op}>
          <span className={j.sign} aria-hidden="true">
            {sign[d.op]}
          </span>
          <span className="visually-hidden">{d.op} </span>
          <span className={j.path}>{d.path}</span>{" "}
          {d.op === "added" && <span className={j.after}>{d.after}</span>}
          {d.op === "removed" && <span className={j.before}>{d.before}</span>}
          {(d.op === "changed" || d.op === "retyped" || d.op === "rewritten") && (
            <>
              <span className={j.before}>{d.before}</span> <span className={k.muted}>→</span> <span className={j.after}>{d.after}</span>
              {d.op === "rewritten" && <span className={k.muted}> (same value, written differently)</span>}
              {d.op === "retyped" && <span className={k.muted}> (type changed)</span>}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}

export default function JsonView({ args }: SkillViewProps) {
  const { block, depth } = useBlock();
  const raw = (args[0] ?? "").trim();
  const initial = useMemo(() => {
    const word = /^(format|validate|minify|compare|tree)\b/i.exec(raw)?.[1]?.toLowerCase() as Mode | undefined;
    let rest = word ? raw.slice(word.length).trim() : raw;
    const indentFlag = /--indent[= ]?(2|4|tab)\b/.exec(rest);
    if (indentFlag) rest = rest.replace(indentFlag[0], "").trim();
    return { mode: word ?? "format", text: rest, indent: (indentFlag?.[1] ?? "2") as Indent };
  }, [raw]);

  const [mode, setMode] = useState<Mode>(initial.mode);
  const [indent, setIndent] = useState<Indent>(initial.indent);
  const [text, setText] = useState(initial.text);
  const [other, setOther] = useState("");
  const [outcome, setOutcome] = useState<Outcome>({ state: "empty" });
  const [fresh, setFresh] = useState(false);
  const [diff, setDiff] = useState<{ diff: Difference[] } | { error: string } | null>(null);
  const viaWorker = useWorker();
  const big = text.length > LIVE_LIMIT;

  const process = useCallback(
    async (input: string) => {
      const ind = mode === "minify" ? "" : INDENT[indent];
      if (input.length > LIVE_LIMIT) {
        setOutcome({ state: "working" });
        const result = await viaWorker(input, ind);
        if (result) setOutcome(result);
      } else {
        setOutcome(run(input, ind, mode === "tree" && input.length <= TREE_LIMIT));
      }
      setFresh(true);
    },
    [mode, indent, viaWorker],
  );

  // check as you type, for anything small enough to do instantly
  useEffect(() => {
    if (big || mode === "compare") return;
    const timer = window.setTimeout(() => void process(text), text === initial.text ? 0 : 250);
    return () => window.clearTimeout(timer);
  }, [text, big, mode, process, initial.text]);

  // a big tree needs the document on this thread
  const treeRoot = useMemo(() => {
    if (mode !== "tree" || outcome.state !== "valid") return undefined;
    if (outcome.root) return outcome.root;
    if (text.length > TREE_LIMIT) return undefined;
    const result = parse(text);
    return result.ok ? result.value : undefined;
  }, [mode, outcome, text]);

  useEffect(() => {
    if (!fresh) return;
    const timer = window.setTimeout(() => setFresh(false), 1400);
    return () => window.clearTimeout(timer);
  }, [fresh]);

  const runCompare = () => {
    const a = parse(text);
    const b = parse(other);
    if (!a.ok) return setDiff({ error: `Left document, line ${a.error.line}, column ${a.error.column}: ${a.error.message}` });
    if (!b.ok) return setDiff({ error: `Right document, line ${b.error.line}, column ${b.error.column}: ${b.error.message}` });
    setDiff({ diff: compare(a.value, b.value) });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") {
      event.preventDefault();
      if (mode === "compare") runCompare();
      else void process(text);
    }
  };

  const output = outcome.state === "valid" ? outcome.output : "";
  const inBytes = useMemo(() => bytes(text), [text]);
  const outBytes = useMemo(() => bytes(output), [output]);

  return (
    <>
      <div>
        <p className={k.banner}>JSON REHABILITATION CENTER</p>
        <p className={k.muted}>
          Format, validate, minify, explore and compare. Numbers stay exactly as written. Nothing you paste leaves this tab or is saved.
        </p>
      </div>

      <div className={j.controls}>
        <Choice
          label="treatment"
          value={mode}
          onChange={(m) => {
            setMode(m);
            setDiff(null);
          }}
          options={[
            { value: "format", label: "format" },
            { value: "validate", label: "validate" },
            { value: "minify", label: "minify" },
            { value: "tree", label: "explore" },
            { value: "compare", label: "compare" },
          ]}
          compact
        />
        {(mode === "format" || mode === "tree") && (
          <Choice
            label="indent"
            value={indent}
            onChange={setIndent}
            compact
            options={[
              { value: "2", label: "2 spaces" },
              { value: "4", label: "4 spaces" },
              { value: "tab", label: "tabs" },
            ]}
          />
        )}
      </div>

      <div className={mode === "compare" ? k.split : undefined} onKeyDown={onKeyDown}>
        <TextField label={mode === "compare" ? "before" : "payload"} value={text} onChange={setText} multiline rows={mode === "compare" ? 10 : 8} wrap={false} placeholder='{"paste": "here"}' hint={depth >= 1 ? `${size(inBytes)}${big ? " · large: checked on request, in the background" : ""} · ⌘/Ctrl+Enter to run` : undefined} />
        {mode === "compare" && <TextField label="after" value={other} onChange={setOther} multiline rows={10} wrap={false} placeholder='{"paste": "the other one"}' />}
      </div>

      <Toolbar>
        {mode === "compare" ? (
          <Button primary onClick={runCompare} disabled={!text.trim() || !other.trim()}>
            compare
          </Button>
        ) : (
          <Button primary onClick={() => void process(text)} disabled={!text.trim()}>
            rehabilitate
          </Button>
        )}
        {!text && (
          <Button onClick={() => setText(SAMPLE)}>
            try a sample
          </Button>
        )}
        {text && <Button onClick={() => (setText(""), setOther(""), setOutcome({ state: "empty" }), setDiff(null))}>clear</Button>}
      </Toolbar>

      {mode === "compare" ? (
        diff && ("error" in diff ? <Note tone="error">{diff.error}</Note> : <DiffList diff={diff.diff} />)
      ) : outcome.state === "working" ? (
        <p className={k.flavor}>{pick(WORKING, block.seed)}</p>
      ) : outcome.state === "invalid" ? (
        <ErrorCard text={text} error={outcome.error} depth={depth} seed={block.seed} />
      ) : outcome.state === "valid" ? (
        <>
          <section className={j.card} data-tone="ok" aria-label="Result">
            {depth >= 1 ? (
              <>
                <p className={k.banner}>REHABILITATION SUCCESSFUL</p>
                <Stats
                  rows={[
                    ["Structural integrity", "Restored"],
                    ["Indentation", mode === "minify" ? "Removed, on request" : "Civilized"],
                    depth >= 3 && ["Emotional damage", "Unknown"],
                    ["Size", `${size(inBytes)} → ${size(outBytes)}`],
                    depth >= 2 && ["Nodes", outcome.summary.nodes.toLocaleString("en")],
                    depth >= 2 && ["Deepest nesting", outcome.summary.depth],
                    depth >= 2 && ["Parsed in", `${outcome.ms.toFixed(1)} ms`],
                  ]}
                />
                {depth >= 2 && <p className={k.muted}>Your payload has been reintegrated into functioning society.</p>}
              </>
            ) : (
              <p className={j.okLine}>Valid JSON. {size(inBytes)} → {size(outBytes)}.</p>
            )}
          </section>
          {outcome.warnings.length > 0 && (
            <div>
              {outcome.warnings.slice(0, depth >= 2 ? 20 : 5).map((w, i) => (
                <Note key={i} tone="warn">
                  <span className={j.path}>{w.path}</span> {w.message}
                </Note>
              ))}
            </div>
          )}
          {mode === "tree" ? (
            treeRoot ? (
              <TreeView root={treeRoot} />
            ) : (
              <Note tone="warn">This document is too large to explore as a tree here. Format it instead.</Note>
            )
          ) : mode !== "validate" ? (
            <div className={j.output}>
              <Toolbar label="Output">
                <CopyButton text={output} label="copy" />
                <Button onClick={() => download("rehabilitated.json", output, "application/json")}>download</Button>
                <span className={k.muted}>
                  {output.split("\n").length.toLocaleString("en")} lines · {size(outBytes)}
                </span>
              </Toolbar>
              <pre className={j.pre} tabIndex={0} aria-label="Formatted JSON">
                {output.length <= HIGHLIGHT_LIMIT ? <Highlighted text={output} animate={fresh && depth >= 1} /> : output}
              </pre>
            </div>
          ) : null}
        </>
      ) : (
        depth >= 1 && <P dim>Paste something. The center accepts all payloads, regardless of their past.</P>
      )}

      <Next>
        <Cmd chip to="/codec jwt">
          decode a JWT
        </Cmd>
        <Cmd chip to="/diff">
          diff plain text
        </Cmd>
        <Cmd chip to="/codec base64">
          base64
        </Cmd>
      </Next>
    </>
  );
}

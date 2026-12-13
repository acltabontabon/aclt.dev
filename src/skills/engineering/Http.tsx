import { useMemo, useState } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, Section } from "@/terminal/present";
import type { SkillViewProps } from "../catalog";
import { Choice, Note, Pre, TextField } from "../ui";
import { BY_CODE, CLASSES, parseHttpArgs, search, STATUSES, type Status } from "./http-core";
import k from "../skills.module.css";
import e from "./engineering.module.css";

type Filter = "all" | "1" | "2" | "3" | "4" | "5";

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "all" },
  { value: "1", label: "1xx" },
  { value: "2", label: "2xx" },
  { value: "3", label: "3xx" },
  { value: "4", label: "4xx" },
  { value: "5", label: "5xx" },
];

const TEAPOT = [
  "         (_)",
  "     .--'---'--.     __",
  "    /           \\   / /",
  "   |   short &   |_/ /",
  "   |    stout    |__/",
  "    \\___________/",
];

function Detail({ status, depth }: { status: Status; depth: number }) {
  const cls = CLASSES[Math.floor(status.code / 100)];
  return (
    <section aria-label={`${status.code} ${status.name}`} className={e.stack}>
      <div>
        <p className={e.statusCode}>{status.code}</p>
        <p className={k.big}>{status.name}</p>
        <p className={k.muted}>{cls.label}</p>
      </div>
      {status.code === 418 && <Pre lines={TEAPOT} className={k.tint} label="A teapot" />}
      <dl className={e.rows}>
        <div className={e.rowItem}>
          <dt>means</dt>
          <dd>{status.meaning}</dd>
        </div>
        <div className={e.rowItem}>
          <dt>use it for</dt>
          <dd>{status.use}</dd>
        </div>
        {depth >= 1 && (
          <div className={e.rowItem}>
            <dt>defined in</dt>
            <dd>{status.spec ?? "RFC 9110"}</dd>
          </div>
        )}
      </dl>
      <p className={e.feeling}>{status.feeling}</p>
    </section>
  );
}

function List({ items, depth }: { items: Status[]; depth: number }) {
  if (items.length === 0) return <p className={k.muted}>No status codes match that.</p>;
  return (
    <ul className={e.codes}>
      {items.map((s) => (
        <li key={s.code} className={e.codeRow}>
          <Cmd to={`/http ${s.code}`} className={e.codeNum} label={`${s.code} ${s.name}`}>
            {s.code}
          </Cmd>
          <div>
            <span className={e.codeName}>{s.name}</span>
            {s.rare && depth >= 1 && <span className={k.muted}> · rarely used</span>}
            <br />
            <span className={e.codeMeaning}>{s.meaning}</span>
            {depth >= 2 && (
              <>
                <br />
                <span className={k.muted}>{s.use}</span>
              </>
            )}
            {depth >= 1 && <p className={e.feeling}>{s.feeling}</p>}
          </div>
        </li>
      ))}
    </ul>
  );
}

export default function HttpView({ args }: SkillViewProps) {
  const { depth } = useBlock();
  const query = useMemo(() => parseHttpArgs(args), [args]);
  const code = query.kind === "code" ? query.code : null;
  const asked = code !== null ? BY_CODE.get(code) : undefined;
  const [filter, setFilter] = useState<Filter>(
    query.kind === "class" ? (String(query.digit) as Filter) : code !== null && code >= 100 && code < 600 ? (String(Math.floor(code / 100)) as Filter) : "all",
  );
  const [text, setText] = useState(query.kind === "search" ? query.text : "");

  const items = useMemo(() => {
    const found = search(text);
    return filter === "all" ? found : found.filter((s) => String(s.code)[0] === filter);
  }, [filter, text]);

  // on a code's page, the rest of its class is one effort level away
  const showList = code === null || depth >= 1;

  return (
    <>
      <div>
        <p className={k.banner}>EMOTIONAL STATUS CODES</p>
        <p className={k.muted}>What each HTTP status code means and when to use it. Each comes with a second opinion, labelled "feeling", which is not part of any standard.</p>
      </div>

      {asked && <Detail status={asked} depth={depth} />}

      {code !== null && !asked && (
        code >= 100 && code < 600 ? (
          <Note tone="warn">
            {code} isn't a standard status code I know. Its first digit still means something: {CLASSES[Math.floor(code / 100)].label}.{" "}
            {CLASSES[Math.floor(code / 100)].meaning} Clients that don't recognise a code treat it as {Math.floor(code / 100)}00.
          </Note>
        ) : (
          <Note tone="error">HTTP status codes are three digits from 100 to 599. {code} is not one of them.</Note>
        )
      )}

      {query.kind === "class" && <p className={k.muted}>{CLASSES[query.digit].meaning}</p>}

      {showList && (
        <Section label="reference" meta={`${items.length} of ${STATUSES.length} codes`}>
          <div className={k.grid}>
            <Choice
              label="class"
              value={filter}
              options={FILTERS}
              onChange={setFilter}
              compact
            />
            <TextField label="search" value={text} onChange={setText} placeholder="teapot, redirect, rate limit…" />
          </div>
          <List items={items} depth={depth} />
        </Section>
      )}

      {depth >= 2 && (
        <Section label="choosing one">
          <ul className={k.catalog}>
            <li>401 means "I don't know who you are"; 403 means "I know, and no".</li>
            <li>400 for a malformed request, 422 for a well-formed one with invalid content. Pick one convention and keep it.</li>
            <li>Redirects that must keep the method and body: 307 and 308, not 302 and 301.</li>
            <li>A 200 with an error inside the body hurts everyone who monitors you.</li>
          </ul>
        </Section>
      )}

      <Next>
        {code !== 418 && (
          <Cmd chip to="/http 418">
            the honest one
          </Cmd>
        )}
        {query.kind !== "class" && (
          <Cmd chip to="/http 5xx">
            whose fault: 5xx
          </Cmd>
        )}
        <Cmd chip to="/codec jwt">
          why 401: check the token
        </Cmd>
      </Next>
    </>
  );
}

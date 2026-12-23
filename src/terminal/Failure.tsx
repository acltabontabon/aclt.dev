import { Component, Fragment, useEffect, useRef, useState, type ReactNode } from "react";
import { freshAttempt, LoadError, page, reloadInto, reloadedFor, type LoadKind } from "./chunks";
import s from "./terminal.module.css";

/**
 * When part of a response fails: a download (see chunks.ts) or the view
 * itself. It says which, plainly, and offers what actually helps. Every
 * failure stays inside its own block, so the prompt and every other command
 * keep working. Functional copy: no jokes at the visitor's expense for the
 * site's own trouble.
 */

export type FailureKind = LoadKind | "runtime";

function kindOf(error: unknown): FailureKind {
  return error instanceof LoadError ? error.kind : "runtime";
}

interface Reload {
  /** Whether loading the page again would lose nothing the visitor typed. */
  safe: boolean;
  /** Whether the page loads straight back into this response (it owns the URL on screen). */
  lands: boolean;
  /** The response's own address, when it has one: where its button goes, whatever was run since. */
  to?: string;
}

interface FailureProps {
  error: unknown;
  /** What failed, as the visitor knows it: "/regex", "This greeting". */
  what: string;
  emergency?: boolean;
  onRetry: () => void;
  reload?: () => Reload;
}

function Failure({ error, what, emergency, onRetry, reload }: FailureProps) {
  const kind = kindOf(error);
  const latest = error instanceof LoadError ? error.latest : undefined;
  const [reloading, setReloading] = useState(false);
  const plan = useRef<Reload>({ safe: false, lands: false });
  plan.current = reload?.() ?? { safe: false, lands: false };

  // A newer deployment: load it, once, when nothing would be lost and the page lands back here.
  useEffect(() => {
    if (kind !== "stale" || !latest) return;
    const { safe, lands } = plan.current;
    if (safe && lands && reloadInto(latest)) setReloading(true);
  }, [kind, latest]);

  // a greeting link hides the page while it decodes (index.html): a failure must be seen
  useEffect(() => {
    delete document.documentElement.dataset.transmission;
  }, []);

  // Offline: try again by itself once the connection is back.
  useEffect(() => {
    if (kind !== "network") return;
    window.addEventListener("online", onRetry, { once: true });
    return () => window.removeEventListener("online", onRetry);
  }, [kind, onRetry]);

  const sos = emergency && (
    <p className={s.failureLine}>
      For emergencies in the Philippines, call <a href="tel:911">911</a>.
    </p>
  );

  if (kind === "stale") {
    const { safe, lands, to } = plan.current;
    const looped = latest ? reloadedFor(latest) : false;
    return (
      <div className={s.failure} role={reloading ? "status" : "alert"} data-failure={kind}>
        {sos}
        <p className={s.failureHead}>
          <span className={s.failureMark} aria-hidden="true">↻</span> aclt.dev was updated while this page was open.
        </p>
        {reloading ? (
          <p className={s.failureLine}>Loading the new version…</p>
        ) : (
          <>
            <p className={s.failureLine}>
              This page still points at the old version’s files, so {what} can’t load here.{" "}
              {looped
                ? "It was reloaded once already and still came back as the old version, probably from a cache on the way. Try again in a minute."
                : "Loading the new version fixes it."}
            </p>
            <p className={s.failureActions}>
              <button type="button" className={s.cmd} onClick={() => page.reload(to)}>
                load the new version
              </button>
              {!safe && <span className={s.dim}> Anything typed into the tools above will be cleared.</span>}
              {!lands && !to && <span className={s.dim}> Then run {what} again.</span>}
            </p>
          </>
        )}
      </div>
    );
  }

  const copy: Record<Exclude<FailureKind, "stale">, { head: string; line: string }> = {
    network: {
      head: `${what} hasn’t been downloaded yet, and the connection is down.`,
      line: "Everything already on this page keeps working offline. It will try again as soon as you’re back online.",
    },
    asset: {
      head: `${what} didn’t finish downloading.`,
      line: "The site answered, but the file broke on the way, twice. Nothing you did.",
    },
    runtime: {
      head: `${what} broke while opening.`,
      line: "That’s a bug on this side, not something you typed. Other commands still work.",
    },
  };
  const { head, line } = copy[kind];
  return (
    <div className={s.failure} role="alert" data-failure={kind}>
      {sos}
      <p className={s.failureHead}>
        <span className={s.failureMark} aria-hidden="true">✗</span> {head}
      </p>
      <p className={s.failureLine}>{line}</p>
      <p className={s.failureActions}>
        <button type="button" className={s.cmd} onClick={onRetry}>
          try again
        </button>
        {kind === "asset" && (
          <>
            {" · "}
            <button type="button" className={s.cmd} onClick={() => page.reload(plan.current.to)}>
              reload the page
            </button>
          </>
        )}
      </p>
    </div>
  );
}

interface BoundaryProps {
  children: ReactNode;
  what: string;
  emergency?: boolean;
  reload?: () => Reload;
  /** The whole page failed (a greeting link): the failure gets the page's main landmark. */
  page?: boolean;
}

/**
 * Keeps a failure inside what failed. "Try again" mounts the children afresh,
 * which, with `reloadable` views, means a fresh download too.
 */
export class ResponseBoundary extends Component<BoundaryProps, { failed: boolean; error: unknown; attempt: number }> {
  override state = { failed: false, error: null as unknown, attempt: 0 };
  constructor(props: BoundaryProps) {
    super(props);
    // a new response is a new attempt at anything that failed before
    freshAttempt();
  }
  static getDerivedStateFromError(error: unknown) {
    return { failed: true, error };
  }
  retry = () => {
    freshAttempt();
    this.setState((state) => ({ failed: false, error: null, attempt: state.attempt + 1 }));
  };
  override render() {
    if (!this.state.failed) return <Fragment key={this.state.attempt}>{this.props.children}</Fragment>;
    const failure = <Failure error={this.state.error} what={this.props.what} emergency={this.props.emergency} onRetry={this.retry} reload={this.props.reload} />;
    return this.props.page ? <main className={s.failurePage}>{failure}</main> : failure;
  }
}

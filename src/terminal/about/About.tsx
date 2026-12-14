import { useEffect, useRef } from "react";
import { site } from "@/site";
import { useBlock, useTerminal } from "../context";
import { prefersReducedMotion } from "../art/motion";
import { Cmd, Ext } from "../present";
import Portrait, { type Expression } from "./Portrait";
import s from "./about.module.css";

/**
 * /about: the person behind the place. A line, a small print of a face, and
 * then a few things said plainly, each as a sentence and what it means. Every
 * link is the sentence it sits in; nothing here is a menu. Questions go
 * through the same deterministic runtime as everything else
 * (content/profile.yml).
 */

/** Fades the story in as it is reached. Nothing is hidden before the page is alive, or under reduced motion. */
function useReveal(root: React.RefObject<HTMLElement | null>) {
  useEffect(() => {
    const el = root.current;
    if (!el || prefersReducedMotion() || typeof IntersectionObserver === "undefined") return;
    const items = [...el.querySelectorAll<HTMLElement>("[data-reveal]")];
    const seen = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          (entry.target as HTMLElement).removeAttribute("data-pending");
          seen.unobserve(entry.target);
        }
      },
      { rootMargin: "0px 0px -10% 0px" },
    );
    for (const item of items) {
      if (item.getBoundingClientRect().top < window.innerHeight * 0.9) continue;
      item.setAttribute("data-pending", "");
      seen.observe(item);
    }
    return () => seen.disconnect();
  }, [root]);
}

/**
 * A question put to CrisGPT, said in the middle of a sentence. An inline
 * element rather than a button, so a long one wraps like the words around it.
 */
function Ask({ q, children }: { q: string; children: React.ReactNode }) {
  const { run } = useTerminal();
  const go = () => run(q);
  return (
    <a
      role="button"
      tabIndex={0}
      className={s.ask}
      onClick={go}
      onKeyDown={(event) => {
        if (event.key !== "Enter" && event.key !== " ") return;
        event.preventDefault();
        go();
      }}
    >
      {children}
    </a>
  );
}

/** A, C and T: the initials are the word the page ends on. */
function Name() {
  return (
    <span className={s.name}>
      <b>A</b>lvin <b>C</b>ris <b>T</b>abontabon
    </span>
  );
}

export function AboutView() {
  const { mood, prefs } = useTerminal();
  const { first } = useBlock();
  const expression: Expression = mood !== "neutral" ? mood : prefs.effort === "forbidden" ? "wide" : "neutral";
  const page = useRef<HTMLDivElement>(null);
  useReveal(page);
  const Heading = first ? "h1" : "h2";

  return (
    <div ref={page} className={s.about} data-about>
      <header className={s.hero}>
        <div className={s.heroText}>
          <Heading className={s.display}>
            Mostly human.
            <br />
            <span>Occasionally useful.</span>
          </Heading>
          <p className={s.lede}>
            I'm <Name />, a backend engineer. An Asian man who codes to eat noodles.
          </p>
        </div>
        <figure className={s.figure}>
          <Portrait expression={expression} />
          <figcaption className={s.caption}>fig. 1 · Self-portrait, in dots.</figcaption>
        </figure>
      </header>

      <section className={s.row} data-reveal>
        <p className={s.lead}>I like to understand the problem before I pick a tool.</p>
        <div className={s.body}>
          <p>
            Then I ask <Ask q="what do you think about software architecture?">what happens when it breaks</Ask>, and whether any of it
            needs to be this complicated. I'd rather get the fundamentals right than keep up with whatever is fashionable.
          </p>
          <p>It's mostly Java and Spring Boot, with AWS and Kubernetes in the mix, but the stack matters less than the trade-offs.</p>
        </div>
      </section>

      <section className={s.row} data-reveal>
        <p className={s.lead}>Most of the things I build started as something that annoyed me.</p>
        <div className={s.body}>
          <ul className={s.index}>
            <li>
              <span>Explaining a system takes too much effort.</span>
              <Cmd to="/contraband draft-canvas">Draft Canvas</Cmd>
            </li>
            <li>
              <span>“It should handle the load” isn't a number.</span>
              <Cmd to="/contraband vortex">Vortex</Cmd>
            </li>
            <li>
              <span>Computers leave stuff everywhere.</span>
              <Cmd to="/contraband scuttle">Scuttle</Cmd>
            </li>
          </ul>
          <p>
            <Cmd to="/contraband">The rest</Cmd> started the same way, or as a rabbit hole I had no business entering. There is always one
            more <Ask q="why do you build so many things?">side project</Ask>. Famous last words.
          </p>
        </div>
      </section>

      <section className={s.row} data-reveal>
        <p className={s.lead}>Away from the keyboard.</p>
        <div className={s.body}>
          <p>
            Games, podcasts, one more Reddit thread. Sometimes Steam, “for a few minutes.” That remains an unreliable estimate. And yes,
            there are <Ask q="why noodles?">noodles</Ask>. A recurring dependency.
          </p>
        </div>
      </section>

      <section className={`${s.row} ${s.place}`} data-reveal>
        <p className={s.lead}>A small corner of the internet for the things I make after hours.</p>
        <div className={s.body}>
          <p>
            Useful things, questionable experiments, no particular business model. <Ask q="what is aclt.dev?">CrisGPT</Ask> is how you get
            around it. It isn't a language model: it looks things up in this site, and says so when they aren't here.
          </p>
          <details className={s.fine}>
            <summary>How it works</summary>
            <p>
              Nothing is generated. What you type is matched against this site's own content by hand-written rules, and if the answer isn't
              here, it says so. Release facts come from GitHub. The coping mechanisms run in your browser, and keep little more than your
              preferences. <Cmd to="/privacy">What it keeps</Cmd>.
            </p>
          </details>
        </div>
      </section>

      <footer className={s.close} data-reveal>
        <p className={s.motto}>
          Think it through. Then <em>act.</em>
        </p>
        <p className={s.hello}>
          If you want to say hello, <Cmd to="/contact">email works best</Cmd>. Or find me on <Ext href={site.social.github}>GitHub</Ext>.
        </p>
      </footer>
    </div>
  );
}

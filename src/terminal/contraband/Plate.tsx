import type { CSSProperties } from "react";
import type { Contraband, ContrabandShot } from "@/content/contraband";
import { srcsetOf } from "./shots";
import s from "./contraband.module.css";

/*
 * A piece of software, as it really looks, never cropped. Every picture sits
 * in a frame of one shape, so switching pieces never moves the page, and the
 * frame is the screenshot's own edge colour: one of about that shape fills it
 * edge to edge; one of another shape (a phone, a tall panel) sits whole in
 * the middle, so a light product stays light and a dark one dark. A library has nothing to photograph, so it is
 * shown by how it is used, quoted from its README.
 */

/** How far from the frame's shape (3:2) a screenshot may be and still fill it (whole, edge to edge on two sides). */
const FILLS = [1.38, 1.7];

export function Shot({
  shot,
  sizes,
  eager = false,
}: {
  shot: ContrabandShot;
  sizes: string;
  eager?: boolean;
}) {
  const aspect = shot.width / shot.height;
  const fills = aspect >= FILLS[0] && aspect <= FILLS[1];
  const style = { "--aspect": aspect } as CSSProperties;
  return (
    <img
      className={s.shot}
      style={style}
      data-fit={fills ? "fill" : "whole"}
      data-portrait={aspect < 1 || undefined}
      src={shot.small}
      srcSet={srcsetOf(shot)}
      sizes={sizes}
      alt={shot.alt}
      width={shot.width}
      height={shot.height}
      loading={eager ? "eager" : "lazy"}
      decoding="async"
      draggable={false}
    />
  );
}

/** A Java annotation, set apart: the one thing a reader looks for in these samples. */
function Code({ code }: { code: string }) {
  return (
    <>
      {code
        .trimEnd()
        .split(/(@[A-Za-z]+)/)
        .map((part, i) => (part.startsWith("@") ? <b key={i}>{part}</b> : part))}
    </>
  );
}

/** A library's picture: how it is used, as its README shows it, as large as its longest line allows. */
export function Sample({ entry }: { entry: Contraband }) {
  const sample = entry.meta.sample;
  if (!sample) return null;
  const longest = Math.max(
    24,
    ...sample.code
      .trimEnd()
      .split("\n")
      .map((line) => line.length),
  );
  return (
    <figure className={s.sample} style={{ "--longest": longest } as CSSProperties}>
      <pre aria-label={`How ${entry.meta.title} is used, from its README`}>
        <code>
          <Code code={sample.code} />
        </code>
      </pre>
      <figcaption>{sample.lang}, from the README</figcaption>
    </figure>
  );
}

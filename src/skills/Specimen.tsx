import type { ReactNode } from "react";

/**
 * Each coping mechanism's specimen: a small drawing of the tool's own picture,
 * in the current colour, for /coping's index and the welcome's suggestion.
 * Drawn with the same ideas as the tools themselves, never anything they
 * don't show. /sos has none on purpose: it stays plain.
 */
const SPECIMENS: Record<string, ReactNode> = {
  // a day of leave pulled into the days off it buys
  escape: (
    <>
      <rect x="1" y="5" width="5" height="5" rx="1" fill="currentColor" />
      <path d="M6 6 C8 7 9 6 11 6 V9 C9 9 8 8.5 6 9 Z" fill="currentColor" opacity="0.35" />
      <rect x="11.5" y="5" width="3.5" height="5" rx="0.8" />
      <rect x="15.8" y="5" width="3.5" height="5" rx="0.8" />
      <rect x="20.1" y="5" width="3" height="5" rx="0.8" />
    </>
  ),
  // stepping stones across a stream, the light on the one underfoot
  focus: (
    <>
      <path d="M0 10 L3 9 L6 10 L9 9 L12 10 L15 9 L18 10 L21 9 L24 10" opacity="0.5" />
      <rect x="1" y="7" width="5" height="4" rx="2" />
      <rect x="8" y="7" width="5" height="4" rx="2" />
      <rect x="15" y="7" width="5" height="4" rx="2" />
      <circle cx="10.5" cy="9" r="0.9" fill="currentColor" stroke="none" />
    </>
  ),
  // a lighthouse on the horizon, its beam out over the water
  payday: (
    <>
      <path d="M0 12.5 H24" />
      <path d="M5 12.5 L6 5 H8 L9 12.5" />
      <path d="M5.6 4 H8.4 L7 2.5 Z" fill="currentColor" />
      <path d="M8.5 4 L23 1.5 M8.5 4.5 L23 6.5" opacity="0.55" />
    </>
  ),
  // a peso with a bite taken out
  capitalism: (
    <>
      <circle cx="12" cy="8" r="6" />
      <path d="M12 8 L12 2 A6 6 0 0 1 17.2 5 Z" fill="currentColor" stroke="none" opacity="0.9" />
    </>
  ),
  // a line-up: you, and the published figure a head taller
  underpaid: (
    <>
      <path d="M0 14.5 H24" opacity="0.5" />
      <circle cx="8" cy="6.5" r="1.4" fill="currentColor" stroke="none" />
      <path d="M6.5 14.5 V9 Q8 8 9.5 9 V14.5" />
      <circle cx="16" cy="3" r="1.4" strokeDasharray="0.6 0.9" />
      <path d="M14.5 14.5 V5.5 Q16 4.5 17.5 5.5 V14.5" strokeDasharray="0.6 0.9" />
    </>
  ),
  // a 24-hour dial, the meeting a wedge in someone's evening
  meanwhile: (
    <>
      <circle cx="12" cy="8" r="6.5" />
      <path d="M12 8 L17.6 11.2 A6.5 6.5 0 0 1 15.2 13.6 Z" fill="currentColor" stroke="none" />
      <path d="M12 1.5 V3" />
    </>
  ),
  // the day signed in one pen line
  dsm: <path d="M0 11 C3 11 3 4 5 4 C7 4 6 11 8 11 C10 11 10 6 12 6 C14 6 13 11 15 11 C17 11 17 3 19 3 C21 3 20 11 24 11" />,
  // strata: a value per depth, as wide as its bytes
  json: (
    <>
      <path d="M1 3 H23" />
      <path d="M1 6.5 H9 M11 6.5 H23" />
      <path d="M2 10 H5 M6 10 H9 M12 10 H16 M17 10 H22" />
      <path d="M3 13.5 H4 M7 13.5 H8 M13 13.5 H15 M18 13.5 H19" />
    </>
  ),
  // a railroad: a box on the track, a loop under it
  regex: (
    <>
      <path d="M0 6 H7 M17 6 H24" />
      <rect x="7" y="3" width="10" height="6" rx="1.5" />
      <path d="M17 6 C19.5 6 19.5 13 17 13 H7 C4.5 13 4.5 6 7 6" strokeDasharray="0.8 1" />
    </>
  ),
  // a rubber duck on the water
  duck: (
    <>
      <path d="M0 13.5 Q3 12.5 6 13.5 T12 13.5 T18 13.5 T24 13.5" opacity="0.5" />
      <path d="M7 12 Q5 8 9 8 Q9 4 12.5 4 Q16 4 15.5 7.5 L18 8 L15.5 9 Q18 12 13 12 Z" />
      <circle cx="13.3" cy="6" r="0.7" fill="currentColor" stroke="none" />
    </>
  ),
  // a name gathered out of confetti
  greet: (
    <>
      <path d="M7 12 V4 L12 10 V4 M15 4 V12" />
      <circle cx="3" cy="3" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="20" cy="5" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="19" cy="12" r="0.8" fill="currentColor" stroke="none" />
      <circle cx="2.5" cy="12.5" r="0.8" fill="currentColor" stroke="none" />
      <path d="M21.5 9 L22.5 10 M4 7 L4.8 8" />
    </>
  ),
  // candidates round an orbit, one chosen
  decide: (
    <>
      <ellipse cx="12" cy="8" rx="10" ry="5.5" strokeDasharray="0.8 1.2" />
      <circle cx="2" cy="8" r="1.3" />
      <circle cx="12" cy="2.5" r="1.3" />
      <circle cx="22" cy="8" r="1.3" />
      <circle cx="12" cy="13.5" r="1.6" fill="currentColor" stroke="none" />
      <path d="M12 8 L12 12" />
    </>
  ),
};

/** The specimen for a command, or nothing when it has none. */
export function Specimen({ command, className }: { command: string; className?: string }) {
  const drawing = SPECIMENS[command];
  if (!drawing) return null;
  return (
    <svg className={className} viewBox="0 0 24 16" fill="none" stroke="currentColor" strokeWidth="1.1" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {drawing}
    </svg>
  );
}

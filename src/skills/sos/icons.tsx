import type { ReactNode } from "react";
import type { SituationId } from "./situations";

/*
 * Public-safety symbols, drawn here as plain strokes so they inherit the text
 * colour, print in black, and need no download. Always beside words: a symbol
 * is a way to find something faster, never the only way to know what it is.
 * (No red cross: that emblem is protected. Medical is a heart and a pulse.)
 */

function Svg({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg className={className} viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {children}
    </svg>
  );
}

const PATHS: Record<string, ReactNode> = {
  medical: (
    <>
      <path d="M12 20.5s-8-4.6-8-10.4A4.3 4.3 0 0 1 12 7.6a4.3 4.3 0 0 1 8 2.5c0 5.8-8 10.4-8 10.4z" />
      <path d="M7 12.5h2.6l1.4-2.4 2 4.4 1.4-2h2.6" />
    </>
  ),
  fire: (
    <path d="M12 21.5a6.5 6.5 0 0 0 6.5-6.5c0-3.6-2.6-5.7-3.6-8.8-.6 1.9-1.6 3-2.8 3.6C12.4 6.8 11 4.6 9.3 2.5c.2 3.8-3.8 6.4-3.8 12.5a6.5 6.5 0 0 0 6.5 6.5zm0 0c-1.8 0-3-1.3-3-3 0-1.9 1.6-2.9 2.2-4.7 1.4 1.1 3.8 2.6 3.8 4.7 0 1.7-1.2 3-3 3z" />
  ),
  danger: (
    <>
      <path d="M12 2.8l7.5 3v5.6c0 4.8-3.2 8.6-7.5 10.3-4.3-1.7-7.5-5.5-7.5-10.3V5.8z" />
      <path d="M12 8v5" />
      <path d="M12 16.2v.1" />
    </>
  ),
  disaster: (
    <>
      <path d="M4.5 11.5L12 5.5l7.5 6" />
      <path d="M7 10v3M17 10v3" />
      <path d="M2.5 16.5c1.6 0 1.6-1.3 3.2-1.3s1.6 1.3 3.2 1.3 1.6-1.3 3.1-1.3 1.6 1.3 3.2 1.3 1.6-1.3 3.2-1.3 1.6 1.3 3.1 1.3" />
      <path d="M2.5 20.5c1.6 0 1.6-1.3 3.2-1.3s1.6 1.3 3.2 1.3 1.6-1.3 3.1-1.3 1.6 1.3 3.2 1.3 1.6-1.3 3.2-1.3 1.6 1.3 3.1 1.3" />
    </>
  ),
  crisis: (
    <>
      <path d="M4 4.5h16v11.5H10l-6 4.5z" />
      <path d="M12 13.2s-3-1.8-3-3.8a1.6 1.6 0 0 1 3-.8 1.6 1.6 0 0 1 3 .8c0 2-3 3.8-3 3.8z" />
    </>
  ),
  violence: (
    <path d="M8 13.5V6.8a1.5 1.5 0 0 1 3 0v4.2m0-.5V5.3a1.5 1.5 0 0 1 3 0v5.2m0-.5V6.8a1.5 1.5 0 0 1 3 0v7.4a7 7 0 0 1-7 7c-2 0-3.6-.9-4.7-2.6l-2.5-4a1.6 1.6 0 0 1 2.6-1.8L8 15" />
  ),
  child: (
    <>
      <circle cx="12" cy="5.5" r="2.6" />
      <path d="M12 9.5v5.5M7.5 11.5l4.5-1 4.5 1M12 15l-3 5.5M12 15l3 5.5" />
    </>
  ),
  local: (
    <>
      <path d="M3 20.5h18M4.5 9.5h15M12 3.5l8 4.5H4z" />
      <path d="M6.5 9.5v8M10 9.5v8M14 9.5v8M17.5 9.5v8M4.5 17.5h15" />
    </>
  ),
  transport: (
    <>
      <path d="M4.5 16.5v-4.2L6.8 7h10.4l2.3 5.3v4.2z" />
      <path d="M4.5 12.3h15" />
      <circle cx="8" cy="16.8" r="1.7" />
      <circle cx="16" cy="16.8" r="1.7" />
    </>
  ),
  utility: <path d="M13.5 2.5L5 13.5h6.2L10 21.5l8.5-11h-6.2z" />,
  overseas: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M3 12h18M12 3c2.4 2.5 3.6 5.5 3.6 9s-1.2 6.5-3.6 9c-2.4-2.5-3.6-5.5-3.6-9S9.6 5.5 12 3z" />
    </>
  ),
  unsure: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.6 9.4a2.5 2.5 0 1 1 3.4 2.4c-.7.3-1 .8-1 1.5v.6" />
      <path d="M12 17v.1" />
    </>
  ),
  phone: <path d="M6.7 3.5h2.9l1.5 4-2 1.3a11 11 0 0 0 6.1 6.1l1.3-2 4 1.5v2.9a2 2 0 0 1-2.2 2A16.8 16.8 0 0 1 4.7 5.7a2 2 0 0 1 2-2.2z" />,
  text: (
    <>
      <path d="M4 5h16v11H9.5L5 20v-4H4z" />
      <path d="M8 9.5h8M8 12.5h5" />
    </>
  ),
  copy: (
    <>
      <rect x="8.5" y="8.5" width="11" height="11" rx="1.5" />
      <path d="M15.5 8.5V6a1.5 1.5 0 0 0-1.5-1.5H6A1.5 1.5 0 0 0 4.5 6v8A1.5 1.5 0 0 0 6 15.5h2.5" />
    </>
  ),
  check: <path d="M5 12.5l4.5 4.5L19 7.5" />,
  pin: (
    <>
      <path d="M12 21s7-6.1 7-11.8a7 7 0 0 0-14 0C5 14.9 12 21 12 21z" />
      <circle cx="12" cy="9.2" r="2.5" />
    </>
  ),
  share: (
    <>
      <path d="M12 3.5v11M8 7.5l4-4 4 4" />
      <path d="M5.5 11.5v8h13v-8" />
    </>
  ),
  map: (
    <>
      <path d="M3.5 6l5.5-2 6 2 5.5-2v14l-5.5 2-6-2-5.5 2z" />
      <path d="M9 4v14M15 6v14" />
    </>
  ),
  search: (
    <>
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M15.5 15.5l5 5" />
    </>
  ),
  back: <path d="M14.5 5.5L8 12l6.5 6.5" />,
  next: <path d="M9.5 5.5L16 12l-6.5 6.5" />,
  refresh: (
    <>
      <path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" />
      <path d="M19.5 4.5v4h-4" />
    </>
  ),
  print: (
    <>
      <path d="M7 8.5V3.5h10v5" />
      <rect x="3.5" y="8.5" width="17" height="8" rx="1.5" />
      <path d="M7 14h10v6.5H7z" />
    </>
  ),
  download: (
    <>
      <path d="M12 3.5v12M7.5 11l4.5 4.5 4.5-4.5" />
      <path d="M4.5 20.5h15" />
    </>
  ),
  contrast: (
    <>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" stroke="none" />
    </>
  ),
  close: <path d="M6 6l12 12M18 6L6 18" />,
};

export type IconName = SituationId | "unsure" | "phone" | "text" | "copy" | "check" | "pin" | "share" | "map" | "search" | "back" | "next" | "refresh" | "print" | "download" | "contrast" | "close";

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return <Svg className={className}>{PATHS[name]}</Svg>;
}

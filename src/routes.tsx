import type { RouteRecord } from "vite-react-ssg";
import Terminal from "./terminal/Terminal";
import { contraband } from "./content/contraband";
import { SKILL_PAGES } from "./skills/catalog";

/**
 * Every page is the terminal with one command already run; which command is
 * worked out from the URL (fromPath in src/terminal/registry.ts). These
 * routes exist so each URL is prerendered to real HTML, not to choose a
 * component.
 */
export const routes: RouteRecord[] = [
  {
    path: "/",
    element: <Terminal />,
    children: [
      { index: true, element: null },
      { path: "contraband", element: null },
      {
        // every free thing has a page of its own
        path: "contraband/:slug",
        element: null,
        getStaticPaths: () => contraband.map((e) => `contraband/${e.slug}`),
      },
      { path: "about", element: null },
      { path: "stack", element: null },
      { path: "now", element: null },
      { path: "contact", element: null },
      // read from GitHub at build time, refreshed by the browser after that
      { path: "releases", element: null },
      // the tools with a page of their own: /coping, /escape, /focus, /json, /greet, …
      ...SKILL_PAGES.map((page) => ({ path: page, element: null })),
      { path: "404", element: null },
      { path: "*", element: null },
    ],
  },
];

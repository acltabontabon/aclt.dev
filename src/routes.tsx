import type { RouteRecord } from "vite-react-ssg";
import Terminal from "./terminal/Terminal";
import { blogEntries, garageEntries, allTags } from "./content/loader";
import { SKILL_PAGES } from "./skills/catalog";

/**
 * Every page is the terminal with one command already run; which command is
 * worked out from the URL (see fromPath in src/terminal/registry.tsx). The
 * routes below exist so each URL is prerendered to real HTML and so articles
 * can load their body, not to choose a component.
 */
export const routes: RouteRecord[] = [
  {
    path: "/",
    element: <Terminal />,
    children: [
      { index: true, element: null },
      { path: "blog", element: null },
      {
        path: "blog/:slug",
        element: null,
        loader: async ({ params }) => {
          // Production navigation reads SSG's per-route data files. Excluding
          // this branch from client builds also prevents article preloads.
          if (import.meta.env.SSR || import.meta.env.DEV) {
            return (await import("./content/detail")).loadBlogEntry(params.slug);
          }
          return null;
        },
        getStaticPaths: () => blogEntries.map((e) => `blog/${e.slug}`),
      },
      { path: "contraband", element: null },
      {
        // every free thing has a page of its own
        path: "contraband/:slug",
        element: null,
        getStaticPaths: () => garageEntries.map((e) => `contraband/${e.slug}`),
      },
      { path: "about", element: null },
      { path: "experience", element: null },
      { path: "stack", element: null },
      { path: "now", element: null },
      { path: "contact", element: null },
      // read from GitHub at build time, refreshed by the browser after that
      { path: "releases", element: null },
      // the unlisted archive of old posts keeps its tag pages too
      { path: "tags", element: null },
      // the tools with a landing page: /coping, /escape, /focus, /json, /greet, …
      ...SKILL_PAGES.map((page) => ({ path: page, element: null })),
      {
        path: "tags/:tag",
        element: null,
        getStaticPaths: () => allTags().map((t) => `tags/${encodeURIComponent(t)}`),
      },
      { path: "404", element: null },
      { path: "*", element: null },
    ],
  },
];

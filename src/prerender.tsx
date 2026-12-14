import { prerender } from "react-dom/static";
import Terminal from "./terminal/Terminal";
import { contraband } from "./content/contraband";
import { SKILLS, SKILL_PAGES } from "./skills/catalog";

// The URL selects the terminal's first command, both here and in the browser.
export const paths = [
  "/", "/about", "/stack", "/contact", "/contraband",
  ...contraband.map(({ slug }) => "/contraband/" + slug),
  ...SKILL_PAGES.map((page) => "/" + page),
  "/404",
];

export async function render(pathname: string) {
  const command = pathname.slice(1);
  const skill = SKILLS.find((s) => s.command === command || s.shortcuts?.some((a) => a.name === command));
  const { prelude } = await prerender(
    <html lang="en">
      <head />
      <body>
        <div id="root"><Terminal initialPath={pathname} /></div>
      </body>
    </html>,
    {
      // Keep lazy views inline even on large pages. Offline /sos must be
      // readable without JavaScript. postbuild rejects any deferred sections.
      progressiveChunkSize: 4 * 1024 * 1024,
      onError(error) { throw error; },
    },
  );
  return { html: await new Response(prelude).text(), entry: skill?.entry };
}

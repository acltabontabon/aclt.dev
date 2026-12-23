import { prerender } from "react-dom/static";
import Terminal from "./terminal/Terminal";
import { freeshit } from "./content/freeshit";
import { SKILLS, SKILL_PAGES } from "./skills/catalog";

// The URL selects the terminal's first command, both here and in the browser.
export const paths = [
  "/", "/about", "/contact", "/help", "/freeshit",
  ...freeshit.map(({ slug }) => "/freeshit/" + slug),
  ...SKILL_PAGES.map((page) => "/" + page),
  "/404",
];

export async function render(pathname: string) {
  const command = pathname.slice(1);
  const skill = SKILLS.find((s) => s.command === command || s.shortcuts?.some((a) => a.name === command));
  const { prelude } = await prerender(
    // Only children all the way down, and no <head /> beside <body>: a sibling
    // shifts every useId() below it away from the id the browser works out when
    // it hydrates #root alone, and whatever it adds later would point at
    // nothing. React writes the <head> for the metadata by itself.
    <html lang="en">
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

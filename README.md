# aclt.dev

**after hours**: a terminal-inspired corner of the internet. Useful things, questionable experiments, contraband and entirely unnecessary distractions.

The whole site is a terminal. A fictional agent, CrisGPT, answers commands and plain-language questions from the site's own content. There is no model and no backend: answers are looked up by hand-written rules, every page is prerendered to HTML at build time, and everything that runs, runs in your browser.

- [`/contraband`](https://aclt.dev/contraband/): free, open-source software, with its releases and changelogs read from GitHub.
- [`/coping`](https://aclt.dev/coping/): coping mechanisms. Utilities that run in the browser: leave planning, a focus timer, a [daily work journal](https://aclt.dev/dsm/), a JSON workbench, a regex tester, time zones, a payday countdown, a Philippine salary check, a rubber duck, greetings, a decision machine, and emergency numbers for the Philippines.
- [`/about`](https://aclt.dev/about/): the human responsible.

Type `/help` once you're there. Some things are only found by typing.

React 19 renders each public URL to static HTML. Vite bundles each tool separately, and the browser History API lets Back and Forward revisit the transcript without storing prompts in the URL or browser history.

## Development

Node 26 or later.

```bash
npm install
npm run dev        # http://localhost:5173
npm run check      # content, typecheck, lint, tests
npm run build      # prerendered site in dist/
npm run preview    # serve dist/
npm run e2e        # visitor journeys against dist/ (Playwright; E2E_ALL=1 adds Firefox, iPhone, Android)
```

`npm run content` turns `content/` into the JSON the app imports (`dev` and `build` run it for you; the dev server doesn't watch `content/`). Set `GITHUB_SNAPSHOT=off` to build without asking GitHub for releases.

## Layout

```
content/          what /contraband offers (one Markdown file of frontmatter each) and profile.yml
scripts/          build-time Node: content, GitHub snapshot, sitemap, art and data generators
src/terminal/     the shell: command registry, resolver, views, flavour text, the bowl
src/skills/       the coping mechanisms, one folder each, logic tested apart from views
src/github/       release facts: validation, snapshot, browser refresh
src/content/      the generated contraband list, typed
public/           static files, served as is
```

A command is an entry in `src/terminal/registry.ts`; a coping mechanism is an entry in `src/skills/catalog.ts` plus its folder. `CLAUDE.md` has the details and the rules each part keeps.

## Privacy

The tools process inputs in the browser. [`/privacy`](https://aclt.dev/privacy/) lists and clears this site's `act.*` entries without displaying their values. It has a separate control for the offline emergency directory. The `/dsm` journal uses IndexedDB separately. Export, restore and delete it from Journal data in `/dsm`. The `/clear` command resets the in-memory transcript. Greeting links carry their message in the fragment and can persist in browser history.

GitHub Pages serves the site. Project views may refresh public release data from the GitHub API without credentials or a referrer. The emergency directory loads a shared map bundle so the requested filename doesn't identify the visitor's area.

The production build adds a Content Security Policy before the first resource and hashes the inline startup script. The policy allows local scripts, styles, fonts and workers, inline style attributes for layout, and connections to this site, the GitHub API, and the specific Open-Meteo forecast and LRT-1 and LRT-2 notice endpoints used by `/escape`. To block other sites from framing these pages, set `Content-Security-Policy: frame-ancestors 'none'` as an HTTP response header at the serving edge. HTML meta policies cannot enforce that directive.

Run `npm audit` with registry access to check the locked dependency tree. The separate dependency audit workflow checks weekly and on dependency changes.

## Deployment

Pushes to `master` run the checks, build, run the end-to-end journeys against the build, keep the previous builds' files for 72 hours (so pages opened before a deploy can still open every tool), and deploy to GitHub Pages (`.github/workflows/deploy.yml`), and a daily run keeps the release snapshot fresh. DNS for aclt.dev is on Cloudflare, pointing at GitHub Pages; the old domain redirects there.

Two weekly jobs open an issue when the holiday proclamations or the sources behind `/sos` may have changed. They never change the data themselves.

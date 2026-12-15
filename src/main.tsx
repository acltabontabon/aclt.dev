import { createRoot, hydrateRoot } from "react-dom/client";
import "@fontsource-variable/geist-mono/wght.css";
import "@fontsource-variable/geist-mono/wght-italic.css";
import Terminal from "./terminal/Terminal";
import { isFetchFailure } from "./terminal/chunks";
import "./styles/global.css";

const root = document.getElementById("root")!;
const app = <Terminal initialPath={window.location.pathname} />;

// A part of the page that couldn't be downloaded is already explained on the
// page, with what to do (src/terminal/Failure.tsx). When React recovers from
// it, note it in the console rather than reporting it as an uncaught error.
const options = {
  onRecoverableError(error: unknown) {
    const cause = error instanceof Error && error.cause !== undefined ? error.cause : error;
    if (isFetchFailure(cause)) console.warn("Recovered from a download that failed:", cause);
    else if (typeof reportError === "function") reportError(error);
    else console.error(error);
  },
};
if (root.hasChildNodes()) hydrateRoot(root, app, options);
else createRoot(root, options).render(app);

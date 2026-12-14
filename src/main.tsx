import { createRoot, hydrateRoot } from "react-dom/client";
import "@fontsource-variable/geist-mono/wght.css";
import "@fontsource-variable/geist-mono/wght-italic.css";
import Terminal from "./terminal/Terminal";
import "./styles/global.css";

const root = document.getElementById("root")!;
const app = <Terminal initialPath={window.location.pathname} />;
if (root.hasChildNodes()) hydrateRoot(root, app);
else createRoot(root).render(app);

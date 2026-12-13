import { ViteReactSSG } from "vite-react-ssg";
import "@fontsource-variable/geist-mono/wght.css";
import "@fontsource-variable/geist-mono/wght-italic.css";
import { routes } from "./routes";
import "./styles/global.css";

export const createRoot = ViteReactSSG({ routes });

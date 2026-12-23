import type { ReactNode } from "react";
import { Cmd } from "@/terminal/present";
import k from "./skills.module.css";

/**
 * What a tool says instead of its act when what someone wrote in it is about
 * hurting themselves (`heavy` in urgent.ts): plainly, with the way to a person.
 */
export function Serious({ children }: { children: ReactNode }) {
  return (
    <p role="status" className={k.serious}>
      {children} If you might hurt yourself, or you’re worried about someone who might, you can talk to a person now:{" "}
      <Cmd to="/sos crisis">crisis lines in the Philippines</Cmd>.
    </p>
  );
}

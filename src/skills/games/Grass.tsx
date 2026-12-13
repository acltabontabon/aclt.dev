import { useState } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, P } from "@/terminal/present";
import { useTicker } from "../hooks";
import { Toggle } from "../ui";
import { frame } from "./outdoors";
import k from "../skills.module.css";
import g from "./games.module.css";

const TEXT = `No backlog.
No architecture review.
No immediate action required.

You are allowed to exist
without being productive.`;

export default function GrassView() {
  const { depth } = useBlock();
  const [rain, setRain] = useState(false);
  // a calm rate; paused while the tab is hidden, a still frame under reduced motion
  const tick = useTicker(520);
  const rows = frame(tick, rain);

  return (
    <>
      <div>
        <p className={k.banner}>OUTDOOR ENVIRONMENT DETECTED</p>
        <pre className={g.quiet}>{TEXT}</pre>
      </div>

      <pre className={g.outdoors} role="img" aria-label={`A field of grass, a tree and a drifting cloud${rain ? ", in gentle rain" : ""}.`}>
        {rows.map((runs, y) => (
          <span key={y} className={g.line}>
            {runs.map((run, i) => (
              <span key={i} data-tone={run.tone}>
                {run.text}
              </span>
            ))}
            {"\n"}
          </span>
        ))}
      </pre>

      <Toggle checked={rain} onChange={setRain}>
        gentle rain
      </Toggle>

      {depth >= 2 && <P dim>There is nothing to do here. That is the feature.</P>}

      <Next label="later">
        <Cmd chip to="/escape">plan a real one</Cmd>
        <Cmd chip to="/skills">go back inside</Cmd>
      </Next>
    </>
  );
}

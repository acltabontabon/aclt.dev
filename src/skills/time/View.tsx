import { useMemo, useState } from "react";
import { Cmd, Next } from "@/terminal/present";
import { modeOf, type SkillViewProps } from "../catalog";
import Clocks from "../timezone/Clocks";
import { Modes, Top } from "../ui";
import Timestamp from "./Timestamp";
import k from "../skills.module.css";

type Mode = "convert" | "meeting" | "timestamp";

const MODES: { value: Mode; label: string }[] = [
  { value: "convert", label: "convert" },
  { value: "meeting", label: "meeting planner" },
  { value: "timestamp", label: "timestamps" },
];

const WORDS: Record<string, Mode> = { convert: "convert", meeting: "meeting", timestamp: "timestamp", epoch: "timestamp", unix: "timestamp" };

const LINE: Record<Mode, string> = {
  convert: "One moment, in every place you care about. Daylight saving included.",
  meeting: "Meeting Without Borders: the hours when everyone is at work, or the fewest people aren't.",
  timestamp: "Unix time to dates and back. Seconds and milliseconds are never guessed silently.",
};

/** A bare timestamp or an ISO date-time is asking for the timestamp view. */
const LOOKS_LIKE_TIMESTAMP = /^(-?\d{9,19}(\.\d+)?\s*(s|ms|us|µs|ns)?|\d{4}-\d{2}-\d{2}T\S+)$/i;

/** Time Is a Construct: /time, and the familiar /timezone, /meeting and /epoch. */
export default function TimeView({ args }: SkillViewProps) {
  const start = useMemo(() => {
    const { mode, rest } = modeOf(args, Object.keys(WORDS));
    const chosen: Mode = mode ? WORDS[mode] : LOOKS_LIKE_TIMESTAMP.test(rest.trim()) ? "timestamp" : "convert";
    return { mode: chosen, rest: rest.trim() };
  }, [args]);
  const [mode, setMode] = useState<Mode>(start.mode);
  const clockArgs = start.mode === "timestamp" || !start.rest ? [] : [start.rest];

  return (
    <>
      <Top name="Time Is a Construct" />
      <Modes label="Views" value={mode} options={MODES} onChange={setMode}>
        <p className={k.muted}>{LINE[mode]}</p>
        {mode === "timestamp" ? <Timestamp input={start.mode === "timestamp" ? start.rest : ""} /> : <Clocks meeting={mode === "meeting"} args={clockArgs} />}
      </Modes>
      <Next>
        <Cmd chip to="/cron">
          schedule it with cron
        </Cmd>
        <Cmd chip to="/escape">
          time off, instead
        </Cmd>
      </Next>
    </>
  );
}

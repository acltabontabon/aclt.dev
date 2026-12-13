import { useMemo, useState } from "react";
import { Cmd, Next } from "@/terminal/present";
import { modeOf, type SkillViewProps } from "../catalog";
import { Modes, Top } from "../ui";
import Chance, { type Instrument } from "./Chance";
import Matrix from "./Weigh";

type Mode = "think" | "chance";

const MODES: { value: Mode; label: string }[] = [
  { value: "think", label: "think it through" },
  { value: "chance", label: "leave it to chance" },
];

const INSTRUMENTS: Record<string, Instrument> = { dice: "dice", roll: "dice", coin: "coin", flip: "coin", pick: "pick", choose: "pick", chance: "dice" };

/**
 * Delegated Accountability: a decision worth weighing gets the matrix; one
 * that isn't gets dice. The two are kept apart on purpose.
 */
export default function DecideView({ args }: SkillViewProps) {
  const start = useMemo(() => {
    const { mode, rest } = modeOf(args, [...Object.keys(INSTRUMENTS), "matrix", "think"]);
    const instrument = mode ? INSTRUMENTS[mode] : undefined;
    return { mode: (instrument ? "chance" : "think") as Mode, instrument: instrument ?? "dice", rest: rest.trim() };
  }, [args]);
  const [mode, setMode] = useState<Mode>(start.mode);

  return (
    <>
      <Top name="Delegated Accountability" />
      <Modes label="Ways to decide" value={mode} options={MODES} onChange={setMode}>
        {mode === "think" ? (
          <Matrix input={start.mode === "think" ? start.rest : ""} />
        ) : (
          <Chance instrument={start.instrument} input={start.mode === "chance" ? start.rest : ""} autoplay={start.mode === "chance"} />
        )}
      </Modes>
      <Next>
        <Cmd chip to="/duck">
          talk it through with a duck
        </Cmd>
        <Cmd chip to="/greet">
          then tell someone
        </Cmd>
      </Next>
    </>
  );
}

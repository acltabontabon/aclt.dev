import { useRef, useState, type KeyboardEvent } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, P } from "@/terminal/present";
import { Bar, Button, Flavor, Stats, Toolbar } from "../ui";
import { apply, clock, destination, FIRST, METER_LABEL, METER_MAX, SCENES, START, type Meter, type Meters } from "./friday";
import k from "../skills.module.css";
import { Postmortem } from "./Postmortem";
import g from "./games.module.css";

const FLAVOR = [
  "Monitoring is technically present.",
  "Rereading the release notes. They are optimistic.",
  "Locating the rollback plan.",
  "Checking whether anyone else is still online. They are not.",
];

const COMMENTARY = [
  "Every choice here is one somebody has made for real. Several of them were me.",
  "The game is short. Real Fridays are not.",
  "No production systems were harmed in the making of this game. Some were harmed in the research.",
];

interface Step {
  scene: string;
  label: string;
  result: string;
  at: string;
  /** The meters once this choice landed. */
  after: Meters;
}

function untilWeekend(time: number): string {
  if (time <= 0) return "it is the weekend";
  const h = Math.floor(time / 60);
  const m = time % 60;
  return h > 0 ? `${h}h ${String(m).padStart(2, "0")}m` : `${m}m`;
}

function MeterRows({ meters }: { meters: Meters }) {
  const rows: [Meter, string][] = [
    ["stability", "stability"],
    ["morale", "morale"],
    ["confidence", "stakeholders"],
    ["time", "weekend in"],
  ];
  return (
    <dl className={g.meters} aria-label="Meters">
      {rows.map(([meter, short]) => {
        const value = meters[meter];
        const shown = meter === "time" ? untilWeekend(value) : `${value}/${METER_MAX[meter]}`;
        return (
          <div key={meter} className={g.meter} data-low={(meter === "time" ? value < 30 : value <= 3) || undefined}>
            <dt title={METER_LABEL[meter]}>{short}</dt>
            <dd>
              <Bar value={Math.max(0, value)} max={METER_MAX[meter]} width={10} />
              <span className={g.meterValue}>
                <span className="visually-hidden">{METER_LABEL[meter]}: </span>
                {shown}
              </span>
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

export default function DeployView() {
  const { depth, model } = useBlock();
  const [sceneId, setSceneId] = useState(FIRST);
  const [meters, setMeters] = useState<Meters>(START);
  const [log, setLog] = useState<Step[]>([]);
  const [runs, setRuns] = useState(0);
  const area = useRef<HTMLDivElement>(null);
  const scene = SCENES[sceneId];
  const ending = scene.ending;

  const choose = (index: number) => {
    const choice = scene.choices[index];
    if (!choice) return;
    const next = apply(meters, choice.effects);
    setLog((l) => [...l, { scene: sceneId, label: choice.label, result: choice.result, at: clock(meters.time), after: next }]);
    setMeters(next);
    setSceneId(destination(choice, next));
    area.current?.focus({ preventScroll: true });
  };

  const restart = () => {
    setSceneId(FIRST);
    setMeters(START);
    setLog([]);
    setRuns((r) => r + 1);
    area.current?.focus({ preventScroll: true });
  };

  const onKeyDown = (event: KeyboardEvent) => {
    // a held key would play the whole game
    if (event.metaKey || event.ctrlKey || event.altKey || event.repeat) return;
    const n = Number(event.key);
    if (Number.isInteger(n) && n >= 1 && n <= scene.choices.length) {
      event.preventDefault();
      choose(n - 1);
    } else if (ending && (event.key === "r" || event.key === "R")) {
      event.preventDefault();
      restart();
    }
  };

  const last = log[log.length - 1];
  const earlier = depth >= 1 ? log.slice(0, -1) : [];

  return (
    <>
      <div>
        <p className={k.banner}>FRIDAY DEPLOYMENT SIMULATOR</p>
        <p className={k.muted}>
          A release, a Friday afternoon, and the calls that decide the weekend.{depth >= 1 && " Five to eight decisions. Several endings. Replayable, unlike Fridays."}
        </p>
      </div>
      <Flavor lines={FLAVOR} />

      <div ref={area} className={g.game} data-keys tabIndex={-1} onKeyDown={onKeyDown} aria-label="Friday Deployment Simulator">
        <MeterRows meters={meters} />

        {earlier.length > 0 && (
          <ol className={g.log} aria-label="What happened so far">
            {earlier.map((s, i) => (
              <li key={i}>
                <span className={g.at}>{s.at}</span> {s.result}
              </li>
            ))}
          </ol>
        )}
        {last && (
          <p className={g.result} aria-live="polite">
            <span className={g.at}>{last.at}</span> {last.result}
          </p>
        )}

        {ending ? (
          <section className={g.ending} data-tone={ending.tone} aria-label="Ending">
            <p className={k.banner}>{ending.banner}</p>
            <Postmortem history={[START, ...log.map((s) => s.after)]} at={log.map((s) => s.at)} />
            {depth >= 1 && <Stats rows={ending.rows.map(([a, b]) => [a, b] as const)} />}
            {ending.lines.map((line) => (
              <p key={line}>{line}</p>
            ))}
            {depth >= 1 && (
              <P dim>
                {log.length} decisions · finished at {meters.time < -300 ? "an hour best not recorded" : clock(meters.time)}
                {runs > 0 && ` · attempt ${runs + 1}`}
              </P>
            )}
            <Toolbar label="Game">
              <Button primary onClick={restart}>
                play again
              </Button>
            </Toolbar>
            {depth >= 1 && <P dim>Press R to play again.</P>}
          </section>
        ) : (
          <section className={g.scene} aria-label={`${clock(meters.time)}, decision ${log.length + 1}`}>
            <p className={g.clock}>{clock(meters.time)}</p>
            {scene.text.map((line) => (
              <p key={line}>{line}</p>
            ))}
            <ol className={g.choices}>
              {scene.choices.map((choice, i) => (
                <li key={choice.label}>
                  <button type="button" className={g.choice} onClick={() => choose(i)}>
                    <span className={g.key} aria-hidden="true">
                      {i + 1}
                    </span>
                    <span>{choice.label}</span>
                  </button>
                </li>
              ))}
            </ol>
            {depth >= 1 && log.length === 0 && <P dim>Choose with a click, or with keys 1–{scene.choices.length} once the game has focus.</P>}
          </section>
        )}
      </div>

      {depth >= 2 && (
        <P dim>
          What the game rewards: reading the diff, expand-and-contract migrations, configs that match, pinned dependencies, alerts someone hears, a rollback you have
          actually tried, flags that separate deploying from releasing, and the word no.
        </P>
      )}
      {model.commentary && depth >= 1 && <Flavor lines={COMMENTARY} salt={5} />}

      <Next>
        <Cmd chip to="/duck">debug it with a duck</Cmd>
        <Cmd chip to="/decide">decide before deploying</Cmd>
        <Cmd chip to="/escape">plan an actual weekend</Cmd>
        <Cmd chip to="/coping">other coping mechanisms</Cmd>
      </Next>
    </>
  );
}

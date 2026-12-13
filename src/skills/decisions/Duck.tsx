import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useBlock } from "@/terminal/context";
import { Cmd, Next, P, Section } from "@/terminal/present";
import { download, reducedMotion, useTicker } from "../hooks";
import { Button, Choice, CopyButton, Note, Pre, TextField, Toolbar } from "../ui";
import { duckFrame, FOUND_LABEL, LONG_ANSWER, notesMarkdown, QUESTIONS, saysNo, type Found, type Mood } from "./rubberduck";
import k from "../skills.module.css";
import d from "./decisions.module.css";

const INTRO = `The duck has no certifications.
The duck has no opinions about your architecture.
The duck is already more affordable than a consultant.

Please explain your problem.

The duck is listening.`;

const FINAL = QUESTIONS.length;

export default function DuckView() {
  const { block, depth } = useBlock();
  const [step, setStep] = useState(0);
  const [answers, setAnswers] = useState<string[]>(() => QUESTIONS.map(() => ""));
  const [found, setFound] = useState<Found>("not-yet");
  const [cause, setCause] = useState("");
  const [saved, setSaved] = useState(false);
  const [still, setStill] = useState(false);
  const area = useRef<HTMLTextAreaElement>(null);
  const moved = useRef(false);
  const fieldId = useId();
  const hintId = useId();

  useEffect(() => setStill(reducedMotion()), []);
  // after back/next, put the cursor in the new answer (never on arrival: the prompt keeps focus)
  useEffect(() => {
    if (moved.current) area.current?.focus({ preventScroll: true });
  }, [step]);

  const question = QUESTIONS[step];
  const answer = answers[step] ?? "";
  const final = step === FINAL;

  let mood: Mood = "idle";
  if (final && found === "yes") mood = "celebrate";
  else if (question?.id === "logs" && saysNo(answer)) mood = "tilt";
  else if (!final && answer.length >= LONG_ANSWER) mood = "blink";

  const tick = useTicker(mood === "celebrate" ? 400 : 900);
  // the blink is a blink when animated, and simply closed eyes when still
  const shownMood: Mood = mood === "blink" && !still && tick % 4 !== 3 ? "idle" : mood;

  const quack = (block.seed + step * 7) % 5 === 0;
  const says =
    mood === "celebrate"
      ? "Quack. The duck is pleased for you. The duck did nothing."
      : mood === "tilt"
        ? "The duck tilts its head."
        : mood === "blink"
          ? "The duck blinks."
          : final && found === "not-yet"
            ? "The duck will wait. It has nowhere to be."
            : final && found === "vanished"
              ? "The duck has seen bugs leave before. They come back on Fridays."
              : quack
                ? "Quack."
                : "The duck is listening.";

  const go = (to: number) => {
    moved.current = true;
    setStep(Math.max(0, Math.min(FINAL, to)));
  };
  const setAnswer = (text: string) => setAnswers((list) => list.map((a, i) => (i === step ? text : a)));
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Enter" && (event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      go(step + 1);
    }
  };

  const answered = answers.filter((a) => a.trim()).length;
  const markdown = notesMarkdown({ answers, found, cause });
  const reset = () => {
    setAnswers(QUESTIONS.map(() => ""));
    setFound("not-yet");
    setCause("");
    setSaved(false);
    go(0);
  };

  return (
    <>
      <div>
        <p className={k.banner}>RUBBER DUCK THERAPY</p>
        <pre className={d.intro}>{INTRO}</pre>
      </div>

      <div className={d.duckRow}>
        <Pre lines={duckFrame(shownMood, tick)} className={d.duck} label="A rubber duck, floating, listening." />
      </div>
      <p className={d.says} aria-live="polite">
        {says}
      </p>

      <nav className={d.steps} aria-label="Questions">
        {QUESTIONS.map((q, i) => (
          <button
            key={q.id}
            type="button"
            className={d.stepButton}
            aria-current={i === step ? "step" : undefined}
            data-answered={answers[i].trim() ? true : undefined}
            aria-label={`Question ${i + 1}: ${q.text}${answers[i].trim() ? " (answered)" : ""}`}
            onClick={() => go(i)}
          >
            {i + 1}
          </button>
        ))}
        <button type="button" className={d.stepButton} aria-current={final ? "step" : undefined} aria-label="Root cause found?" onClick={() => go(FINAL)}>
          ?
        </button>
      </nav>

      {!final ? (
        <section className={d.stage} onKeyDown={onKeyDown} aria-label={`Question ${step + 1} of ${FINAL}`}>
          <p className={d.progress}>
            {step + 1} / {FINAL}
          </p>
          <div className={k.field}>
            <label className={d.question} htmlFor={fieldId}>
              {question.text}
            </label>
            {depth >= 1 && (
              <span className={k.hint} id={hintId}>
                {question.hint}
              </span>
            )}
            <textarea
              ref={area}
              id={fieldId}
              className={`${k.input} ${k.prose}`}
              rows={5}
              value={answer}
              maxLength={8000}
              placeholder="Type it out. Out loud, ideally."
              aria-describedby={depth >= 1 ? hintId : undefined}
              spellCheck
              onChange={(event) => setAnswer(event.target.value)}
            />
          </div>
          {question.yesNo && answer.trim() === "" && (
            <Toolbar label="Quick answer">
              <Button onClick={() => setAnswer("Yes. ")}>yes</Button>
              <Button onClick={() => setAnswer("No. ")}>no</Button>
              <Button onClick={() => setAnswer("Sometimes. ")}>sometimes</Button>
            </Toolbar>
          )}
          {question.id === "logs" && saysNo(answer) && <Note tone="warn">The duck suggests checking the logs before the next question. The duck suggests nothing else.</Note>}
          <Toolbar label="Navigate">
            <Button onClick={() => go(step - 1)} disabled={step === 0}>
              back
            </Button>
            <Button primary onClick={() => go(step + 1)}>
              {answer.trim() ? "next" : "skip"}
            </Button>
          </Toolbar>
          {depth >= 1 && <P dim>Ctrl+Enter (⌘+Enter on a Mac) goes to the next question.</P>}
        </section>
      ) : (
        <section className={d.stage} aria-label="Root cause">
          <Choice
            label="root cause found?"
            value={found}
            options={(Object.keys(FOUND_LABEL) as Found[]).map((value) => ({ value, label: FOUND_LABEL[value] }))}
            onChange={setFound}
          />
          {found === "yes" && <TextField label="what was it?" value={cause} onChange={setCause} multiline rows={3} mono={false} maxLength={4000} placeholder="One honest sentence." />}
          {found === "vanished" && <Note tone="warn">A bug that disappears without a change usually reappears without one. Your notes are below, for when it does.</Note>}
          <Toolbar label="Navigate">
            <Button onClick={() => go(FINAL - 1)}>back</Button>
          </Toolbar>

          <Section label="your notes" meta={`${answered} of ${FINAL} answered`}>
            {answered === 0 ? (
              <P dim>No answers yet. The duck is patient, but it can't export silence.</P>
            ) : (
              <ol className={d.notes}>
                {QUESTIONS.map((q, i) =>
                  answers[i].trim() ? (
                    <li key={q.id}>
                      <span className={k.muted}>{q.text}</span>
                      <p>{answers[i].trim()}</p>
                    </li>
                  ) : null,
                )}
              </ol>
            )}
            <Toolbar label="Export">
              <Button
                primary
                onClick={() => {
                  download("rubber-duck-notes.md", markdown, "text/markdown;charset=utf-8");
                  setSaved(true);
                }}
                disabled={answered === 0}
              >
                download notes (.md)
              </Button>
              <CopyButton text={answered ? markdown : ""} label="copy as Markdown" />
              <Button onClick={reset}>start over</Button>
            </Toolbar>
            {saved && <P dim>Saved. That file is the only copy.</P>}
          </Section>
        </section>
      )}

      <Note>Your answers stay in this page and are never stored. Close it, and the duck forgets everything. It was going to anyway.</Note>
      {depth >= 2 && (
        <P dim>
          Why this works: explaining a problem step by step forces you to state the assumptions you skipped. The questions are the usual places bugs hide. The
          duck contributes nothing, which is the point.
        </P>
      )}

      <Next>
        <Cmd chip to="/decide">weigh the fixes</Cmd>
        <Cmd chip to="/deploy">then deploy it on a Friday</Cmd>
        <Cmd chip to="/focus">focus for a bit</Cmd>
        <Cmd chip to="/touch-grass">step away</Cmd>
      </Next>
    </>
  );
}

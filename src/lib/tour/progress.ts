import { FIRST_STEP, STEPS, stepById, waitsFor, type Step, type StepId, type TourEvent, type View } from "./steps";

/** Where the tour is: a step, or over (done or skipped, either way for good until "Visa guiden"). */
export type Main = StepId | "done" | "skipped";

export interface Progress {
  main: Main;
}

/** The tour a visitor who has never seen it starts with. */
export const START: Progress = { main: FIRST_STEP };

export interface Active {
  step: Step;
  /** The tour's last step: its button says "Klar". */
  last: boolean;
}

function isOver(main: Main): main is "done" | "skipped" {
  return main === "done" || main === "skipped";
}

/** The step after `id`, or "done" after the last. */
function after(id: StepId): Main {
  const at = STEPS.findIndex((step) => step.id === id);
  return STEPS[at + 1]?.id ?? "done";
}

/** The step to show on a view: the tour's when it is on this view; nothing otherwise. */
export function activeStep(progress: Progress, view: View): Active | null {
  if (isOver(progress.main)) return null;
  const step = stepById(progress.main);
  if (step?.view !== view) return null;
  return { step, last: after(step.id) === "done" };
}

/** The tour a step on: by "Klar", by its time, or past a step the view has no place for. */
export function advance(progress: Progress): Progress {
  if (isOver(progress.main)) return progress;
  const step = stepById(progress.main);
  return step ? { main: after(step.id) } : START;
}

/** "Hoppa över guiden" or Escape: the tour ends for good. */
export function skip(progress: Progress): Progress {
  return isOver(progress.main) ? progress : { main: "skipped" };
}

/**
 * The tour after opening a view: a step that waits for this view ("Tryck Handla") is done. Steps move on one at
 * a time, so a visitor who opens a view out of order only completes the step that asked for it.
 */
export function arrive(progress: Progress, view: View): Progress {
  if (isOver(progress.main)) return progress;
  return stepById(progress.main)?.until === view ? advance(progress) : progress;
}

/** The tour after the visitor did something: its step when it waits for it, or an earlier one it goes back to. */
export function receive(progress: Progress, event: TourEvent): Progress {
  if (isOver(progress.main)) return progress;
  const step = stepById(progress.main);
  if (!step) return progress;
  if (waitsFor(step, event)) return advance(progress);
  if (step.back?.on === event) return { main: step.back.to };
  return progress;
}

/** "Visa guiden": the whole tour from its first step. */
export function restart(): Progress {
  return START;
}

/** The tour as stored: a step id, "done" or "skipped"; anything else, or nothing, is a fresh start. */
export function parseMain(raw: string | null): Main {
  if (raw === "done" || raw === "skipped") return raw;
  return (raw && stepById(raw)?.id) || FIRST_STEP;
}

import {
  FIRST_STEP,
  introOf,
  introSteps,
  STEPS,
  stepById,
  waitsFor,
  type Intro,
  type Step,
  type StepId,
  type TourEvent,
  type View,
} from "./steps";

/** Where the main tour is: a step, or over (done or skipped, either way for good until "Visa guiden"). */
export type Main = StepId | "done" | "skipped";

/** Where a view's first-visit intro is: a step, or done. Not started is no entry. */
export type Intros = Partial<Record<Intro, StepId | "done">>;

export interface Progress {
  main: Main;
  intros: Intros;
}

/** The tour a visitor who has never seen it starts with. */
export const START: Progress = { main: FIRST_STEP, intros: {} };

const INTROS: readonly Intro[] = ["handla", "laga"];

/** The main tour, or a view's intro. */
export type Track = "main" | Intro;

export interface Active {
  step: Step;
  track: Track;
  /** The track's last step: its button says "Klar". */
  last: boolean;
}

function isOver(main: Main): main is "done" | "skipped" {
  return main === "done" || main === "skipped";
}

/** The main tour's step after `id`, past the steps of intros the visitor has done already. */
function mainAfter(id: StepId, intros: Intros): Main {
  const at = STEPS.findIndex((step) => step.id === id);
  const next = STEPS.slice(at + 1).find((step) => !step.intro || intros[step.intro] !== "done");
  return next?.id ?? "done";
}

/** The step an intro is at: where it stopped, or its first. */
function introStep(intro: Intro, intros: Intros): Step | null {
  const at = intros[intro];
  if (at === "done") return null;
  return (at && stepById(at)) || introSteps(intro)[0];
}

/**
 * The step to show on a view: the main tour's when it is on this view, otherwise the view's first-visit intro
 * when it has one the visitor hasn't done. Nothing when neither.
 */
export function activeStep(progress: Progress, view: View): Active | null {
  const { main, intros } = progress;
  if (!isOver(main)) {
    const step = stepById(main);
    if (step?.view === view) return { step, track: "main", last: mainAfter(step.id, intros) === "done" };
  }
  const intro = introOf(view);
  const step = intro && introStep(intro, intros);
  if (!intro || !step) return null;
  const steps = introSteps(intro);
  return { step, track: intro, last: steps[steps.length - 1].id === step.id };
}

/** Moves the main tour on from its step, closing an intro whose steps it has now gone through. */
function advanceMain(progress: Progress): Progress {
  const { main, intros } = progress;
  if (isOver(main)) return progress;
  const step = stepById(main);
  if (!step) return START;
  const next = mainAfter(main, intros);
  const passed = step.intro && (next === "done" || stepById(next)?.intro !== step.intro);
  return { main: next, intros: passed ? { ...intros, [step.intro!]: "done" } : intros };
}

function advanceIntro(progress: Progress, intro: Intro): Progress {
  const step = introStep(intro, progress.intros);
  if (!step) return progress;
  const steps = introSteps(intro);
  const next = steps[steps.findIndex((candidate) => candidate.id === step.id) + 1];
  return { ...progress, intros: { ...progress.intros, [intro]: next?.id ?? "done" } };
}

/** "Nästa": the track moves on a step, or ends after its last. */
export function advance(progress: Progress, track: Track): Progress {
  return track === "main" ? advanceMain(progress) : advanceIntro(progress, track);
}

/**
 * "Hoppa över guiden" or Escape: the track ends for good. Skipping the main tour on an intro's step closes
 * that intro too, so it doesn't start over at once.
 */
export function skip(progress: Progress, track: Track): Progress {
  const { main, intros } = progress;
  if (track !== "main") return { ...progress, intros: { ...intros, [track]: "done" } };
  if (isOver(main)) return progress;
  const intro = stepById(main)?.intro;
  return { main: "skipped", intros: intro ? { ...intros, [intro]: "done" } : intros };
}

/**
 * The tour after opening a view: a main step that waits for this view ("Tryck Handla") is done. Steps move
 * on one at a time, so a visitor who opens a view out of order only completes the step that asked for it.
 */
export function arrive(progress: Progress, view: View): Progress {
  const { main } = progress;
  if (isOver(main)) return progress;
  return stepById(main)?.until === view ? advanceMain(progress) : progress;
}

/**
 * The tour after the visitor did something: the main tour's step when it waits for it (or goes back on it),
 * otherwise an intro's step that waits for it. A later step of the same view that catches up is done by it too,
 * with the steps before it.
 */
export function receive(progress: Progress, event: TourEvent): Progress {
  const { main, intros } = progress;
  if (!isOver(main)) {
    const step = stepById(main);
    const done = step && completedBy(step, event, STEPS);
    if (done) return advanceMain({ ...progress, main: done.id });
    if (step?.back?.on === event) return { ...progress, main: step.back.to };
  }
  for (const intro of INTROS) {
    const step = introStep(intro, intros);
    const done = step && completedBy(step, event, introSteps(intro));
    if (done) return advanceIntro({ ...progress, intros: { ...intros, [intro]: done.id } }, intro);
  }
  return progress;
}

/**
 * The step the event completes while a track is at `step`: the step itself when it waits for it, or a later
 * step of the same view that catches up ("Markera alla varor" done while the tour still shows "Hemma").
 */
function completedBy(step: Step, event: TourEvent, track: readonly Step[]): Step | null {
  if (waitsFor(step, event)) return step;
  const later = track.slice(track.findIndex((candidate) => candidate.id === step.id) + 1);
  for (const candidate of later) {
    if (candidate.view !== step.view) return null;
    if (candidate.catchUp && waitsFor(candidate, event)) return candidate;
  }
  return null;
}

/** "Visa guiden": the whole tour from its first step, the intros with it. */
export function restart(): Progress {
  return START;
}

/** The main tour as stored: a step id, "done" or "skipped"; anything else, or nothing, is a fresh start. */
export function parseMain(raw: string | null): Main {
  if (raw === "done" || raw === "skipped") return raw;
  return (raw && stepById(raw)?.id) || FIRST_STEP;
}

/** The intros as stored (JSON); entries that aren't an intro and a step id or "done" are dropped. */
export function parseIntros(raw: string | null): Intros {
  let value: unknown;
  try {
    value = raw ? JSON.parse(raw) : {};
  } catch {
    return {};
  }
  if (!value || typeof value !== "object") return {};
  const intros: Intros = {};
  for (const [intro, at] of Object.entries(value)) {
    if (!INTROS.includes(intro as Intro) || typeof at !== "string") continue;
    if (at === "done") intros[intro as Intro] = "done";
    const step = stepById(at);
    if (step?.intro === intro) intros[intro as Intro] = step.id;
  }
  return intros;
}

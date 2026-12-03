/**
 * The physics of a row's swipe action, as in iOS's Mail and Reminders (Apple's "Designing Fluid Interfaces"):
 * the row waits for a clear horizontal move before it follows the finger, and at release it commits when the
 * point the gesture is heading to lies past the threshold, so a short fast flick commits too. Pure functions,
 * driven by the pointer handlers in `useSwipeRow`.
 */

/** How far the pointer moves before the row decides between a swipe and a scroll. */
export const LOCK_DISTANCE = 10;

/** How much the horizontal move must outweigh the vertical one to count as a swipe. */
export const LOCK_RATIO = 1.5;

/** The share of the row's width past which the swipe commits. */
export const COMMIT_SHARE = 0.4;

/** Only the last moments of a drag tell its velocity at release. */
const VELOCITY_WINDOW_MS = 100;

/** Snappier than a scroll's 0.998: a row is thrown a short way. */
const DECELERATION = 0.99;

export type Axis = "x" | "y";

export interface Sample {
  /** The time, in ms. */
  t: number;
  x: number;
}

/**
 * Which way the gesture goes, once it has moved far enough to tell: "x" only when the horizontal move clearly
 * dominates, "y" (a scroll) otherwise, and null while it is still too short.
 */
export function lockAxis(dx: number, dy: number): Axis | null {
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  if (Math.max(ax, ay) < LOCK_DISTANCE) return null;
  return ax > ay * LOCK_RATIO ? "x" : "y";
}

/** The velocity at release, in px/s, from the samples of the last 100 ms. */
export function releaseVelocity(samples: readonly Sample[]): number {
  const last = samples.at(-1);
  if (!last) return 0;
  const first = samples.find((sample) => last.t - sample.t <= VELOCITY_WINDOW_MS) ?? last;
  const elapsed = last.t - first.t;
  return elapsed > 0 ? ((last.x - first.x) / elapsed) * 1000 : 0;
}

/** How far a release at this velocity carries on, with Apple's exponential deceleration. */
export function project(velocity: number, deceleration = DECELERATION): number {
  return ((velocity / 1000) * deceleration) / (1 - deceleration);
}

/**
 * Whether the swipe commits at release: the offset and velocity are measured in the action's direction, so
 * both are positive toward it. A flick commits from a short offset; a drag past the threshold that is thrown
 * back springs back.
 */
export function shouldCommit(offset: number, velocity: number, width: number): boolean {
  if (width <= 0 || offset <= 0) return false;
  return offset + project(velocity) >= width * COMMIT_SHARE;
}

/** Whether the row has been pulled far enough to commit if let go still. */
export function isArmed(offset: number, width: number): boolean {
  return width > 0 && offset >= width * COMMIT_SHARE;
}

/** The way a row is swiped: "right" moves it to the right, showing the action at its left edge. */
export type Side = "right" | "left";

/** Which ways a row can be swiped. */
export type Sides = Partial<Record<Side, unknown>>;

/** +1 to the right, -1 to the left. */
export function signOf(side: Side): 1 | -1 {
  return side === "right" ? 1 : -1;
}

/** The way an offset points, or null at rest. */
export function sideOf(offset: number): Side | null {
  return offset > 0 ? "right" : offset < 0 ? "left" : null;
}

/** The way the swipe commits at release, if any: the way it was pulled, when the row has an action there. */
export function commitSide(offset: number, velocity: number, width: number, sides: Sides): Side | null {
  const side = sideOf(offset);
  if (!side || !sides[side]) return null;
  const sign = signOf(side);
  return shouldCommit(offset * sign, velocity * sign, width) ? side : null;
}

/** Whether the row is pulled past the threshold toward an action it has. */
export function armedSide(offset: number, width: number, sides: Sides): Side | null {
  const side = sideOf(offset);
  return side && sides[side] && isArmed(Math.abs(offset), width) ? side : null;
}

/**
 * Where the row sits for a finger `offset` from where it was grabbed: 1:1 toward an action, resisting a way
 * it has none, and past its own edge.
 */
export function follow(offset: number, width: number, sides: Sides): number {
  const side = sideOf(offset);
  if (!side) return 0;
  if (!sides[side]) return rubberband(offset, width);
  const sign = signOf(side);
  const toward = offset * sign;
  return toward > width ? sign * (width + rubberband(toward - width, width)) : offset;
}

/** Past a boundary the row follows less and less: it resists instead of stopping hard. */
export function rubberband(overshoot: number, dimension: number, constant = 0.55): number {
  if (dimension <= 0) return 0;
  return (overshoot * dimension * constant) / (dimension + constant * Math.abs(overshoot));
}

export interface Spring {
  /** Seconds to reach the target, roughly (Apple's "response"). */
  response: number;
  /** 1 settles without overshoot. */
  damping: number;
}

/** Critically damped, as Apple's default for UI that the gesture hands its velocity to. */
export const ROW_SPRING: Spring = { response: 0.32, damping: 1 };

export interface Motion {
  x: number;
  /** px/s */
  v: number;
}

/** One frame of a spring toward the target, `dt` in seconds, in small steps so a long frame stays stable. */
export function springStep(motion: Motion, target: number, dt: number, spring: Spring = ROW_SPRING): Motion {
  const stiffness = ((2 * Math.PI) / spring.response) ** 2;
  const friction = (4 * Math.PI * spring.damping) / spring.response;
  const steps = Math.max(1, Math.ceil(dt / (1 / 240)));
  const h = dt / steps;
  let { x, v } = motion;
  for (let i = 0; i < steps; i++) {
    v += (-stiffness * (x - target) - friction * v) * h;
    x += v * h;
  }
  return { x, v };
}

/** Close enough to the target, and slow enough, to stop the spring there. */
export function isSettled(motion: Motion, target: number): boolean {
  return Math.abs(motion.x - target) < 0.5 && Math.abs(motion.v) < 20;
}

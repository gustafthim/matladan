/**
 * Placing the basket's lunchboxes on the week (WeekPlanner): each recipe lies in a stack, one card edge per
 * lunchbox still to place, and a lunchbox goes on a slot by a tap on its stack and then on the slot, or by a drag.
 */
import { assignSlot, placed, remaining, type Plan, type SlotId } from "./plan";

/** The most edges a stack shows under its top card: a big count would only make it taller, not clearer. */
export const MAX_EDGES = 2;

/** The edges under a stack's top card: one per lunchbox after the top one, up to MAX_EDGES. */
export function stackEdges(left: number): number {
  return Math.max(0, Math.min(left - 1, MAX_EDGES));
}

/** How many of the basket's lunchboxes are on a day. */
export function placedTotal(plan: Plan): number {
  return plan.items.reduce((sum, item) => sum + placed(plan, item.recipeId), 0);
}

/**
 * The stack still chosen after a lunchbox of it went on a slot: the same one while it has lunchboxes left, so a
 * recipe goes on several days with a tap each; none once its stack is empty.
 */
export function stillChosen(plan: Plan, recipeId: string | null): string | null {
  if (recipeId === null) return null;
  return remaining(plan, recipeId) > 0 ? recipeId : null;
}

/** Where a dragged lunchbox lands: on a slot, back on the stacks, or nowhere (it goes back where it came from). */
export type DropTarget = { slot: SlotId } | "stacks" | null;

/** What a drag carries: a lunchbox from its stack, or one already on a slot. */
export interface DragSource {
  recipeId: string;
  from: SlotId | null;
}

/**
 * The plan after a drop. A lunchbox from its stack takes the slot it is dropped on, one already there going back
 * to its stack. A lunchbox on a slot is taken off its day when it is dropped back on the stacks.
 */
export function dropped(plan: Plan, source: DragSource, target: DropTarget): Plan {
  if (target === null) return plan;
  if (source.from) return target === "stacks" ? assignSlot(plan, source.from, null) : plan;
  return target === "stacks" ? plan : assignSlot(plan, target.slot, source.recipeId);
}

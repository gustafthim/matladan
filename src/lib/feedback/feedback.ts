import { API_URL } from "@/lib/api";

/**
 * Feedback on the shopping, from the klart view: a rating from 1 to 5 and an optional short comment, sent to
 * the Worker's `POST /feedback` (which checks the same limits and stores it in KV). Asked once a week.
 */

/** The Worker refuses a longer comment rather than cutting it; the textarea's `maxLength` keeps under it. */
export const MAX_COMMENT = 500;
/** The counter shows from here: a quiet "480/500" near the cap, nothing before. */
export const COUNTER_FROM = 450;
export const RATINGS = [1, 2, 3, 4, 5] as const;
/** The ISO week the visitor last sent feedback in, such as "2026-W49". */
export const FEEDBACK_STORAGE_KEY = "matladan:feedback:v1";

/** The ISO 8601 week `day` is in: the plan is a week's, and the offers it comes from end with the week. */
export function feedbackWeek(day: Date): string {
  // The week belongs to the year of its Thursday.
  const thursday = new Date(Date.UTC(day.getFullYear(), day.getMonth(), day.getDate()));
  thursday.setUTCDate(thursday.getUTCDate() + 4 - (thursday.getUTCDay() || 7));
  const year = thursday.getUTCFullYear();
  const week = Math.ceil(((thursday.getTime() - Date.UTC(year, 0, 1)) / 86_400_000 + 1) / 7);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** Whether the visitor already gave feedback this week, by what `FEEDBACK_STORAGE_KEY` holds. */
export function alreadySent(stored: string | null, today: Date): boolean {
  return stored === feedbackWeek(today);
}

/** "480/500" once the comment is near the cap, otherwise nothing. */
export function counterText(length: number): string {
  return length >= COUNTER_FROM ? `${length}/${MAX_COMMENT}` : "";
}

export interface FeedbackInput {
  rating: number;
  comment: string;
  /** The store's chain, such as "willys": names no one, and tells which chain's offers made the week. */
  chain: string;
  demo: boolean;
}

/** The JSON the Worker takes: the comment trimmed and left out when empty, the chain only in its own shape. */
export function feedbackBody({ rating, comment, chain, demo }: FeedbackInput) {
  const trimmed = comment.trim();
  return {
    rating,
    ...(trimmed && { comment: trimmed }),
    ...(/^[a-z]{1,20}$/.test(chain) && { chain }),
    demo,
  };
}

export class FeedbackError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    /** The API's error code (`feedback_too_soon`, …), when it sent one. */
    readonly code?: string,
  ) {
    super(message);
    this.name = "FeedbackError";
  }
}

export async function sendFeedback(
  input: FeedbackInput,
  { baseUrl = API_URL, fetchFn = fetch }: { baseUrl?: string; fetchFn?: typeof fetch } = {},
): Promise<void> {
  const response = await fetchFn(`${baseUrl.replace(/\/$/, "")}/feedback`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(feedbackBody(input)),
  });
  if (response.ok) return;
  const body: unknown = await response.json().catch(() => null);
  const error = (body as { error?: { code?: string; message?: string } } | null)?.error;
  throw new FeedbackError(error?.message ?? "", response.status, error?.code);
}

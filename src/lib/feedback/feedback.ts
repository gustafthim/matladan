import { API_URL } from "@/lib/api";

/**
 * Feedback on the shopping, from the klart view: Dåligt, Okej or Bra and, after the first two, an optional
 * short comment, sent to the Worker's `POST /feedback` (which checks the same limits and stores it in KV).
 * Asked once a shopping trip (`Plan.rated`).
 */

/** The Worker refuses a longer comment rather than cutting it; the textarea's `maxLength` keeps under it. */
export const MAX_COMMENT = 500;
/** The counter shows from here: a quiet "480/500" near the cap, nothing before. */
export const COUNTER_FROM = 450;

/** The three answers, on the Worker's scale of 1 to 5: its bottom, middle and top, so earlier ratings compare. */
export const CHOICES = [
  { label: "Dåligt", rating: 1 },
  { label: "Okej", rating: 3 },
  { label: "Bra", rating: 5 },
] as const;

/** After Dåligt or Okej a comment field asks what could be better; Bra needs no reason. */
export function asksWhy(rating: number): boolean {
  return rating < 5;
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

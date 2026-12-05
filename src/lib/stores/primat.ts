import { checkBuild } from "@/lib/api";
import type { Store } from "./types";

export class PrimatError extends Error {
  constructor(
    message: string,
    readonly status?: number,
    /** The API's error code (`price_source_failed`, `price_quota_reached`, …), when it sent one. */
    readonly code?: string,
  ) {
    super(message);
    this.name = "PrimatError";
  }
}

/**
 * Every store Primat has price data for, through Matlådan's API (`GET /stores`, Primat's body as is).
 * Store lookups are free on every Primat plan (they don't count toward rows/day).
 */
export async function fetchPrimatStores(apiUrl: string, fetchFn: typeof fetch = fetch): Promise<Store[]> {
  const response = await fetchFn(`${apiUrl}/stores`);
  checkBuild(response);
  if (!response.ok) {
    throw await primatFailure(response);
  }

  const body: unknown = await response.json();
  if (!hasStoreArray(body)) {
    throw new PrimatError("Oväntat svar från Primat: fältet data[] saknas.");
  }
  return body.data;
}

function hasStoreArray(body: unknown): body is { data: Store[] } {
  return typeof body === "object" && body !== null && Array.isArray((body as { data?: unknown }).data);
}

/** A failed response as an error: the status, then the API's own message and code (`{"error":{…}}`) if it sent them. */
export async function primatFailure(response: Response): Promise<PrimatError> {
  const fallback = `Priskällan svarade med HTTP ${response.status}.`;
  const body = (await response.json().catch(() => null)) as { error?: { code?: string; message?: string } } | null;
  const message = body?.error?.message ? `${fallback} ${body.error.message}` : fallback;
  return new PrimatError(message, response.status, body?.error?.code);
}

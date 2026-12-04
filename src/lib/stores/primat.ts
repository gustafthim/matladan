import { checkBuild } from "@/lib/api";
import type { Store } from "./types";

export class PrimatError extends Error {
  constructor(
    message: string,
    readonly status?: number,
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
    throw new PrimatError(await describeFailure(response), response.status);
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

/** The API's own message (`{"error":{"message":…}}`) after the status, when it sent one. */
export async function describeFailure(response: Response): Promise<string> {
  const fallback = `Priskällan svarade med HTTP ${response.status}.`;
  try {
    const body = (await response.json()) as { error?: { message?: string } };
    return body.error?.message ? `${fallback} ${body.error.message}` : fallback;
  } catch {
    return fallback;
  }
}

import type { Store } from "./types";

export const PRIMAT_BASE_URL = "https://primat.nu/api/v3";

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
 * Fetches every store Primat has price data for.
 * Store lookups are free on every Primat plan (they don't count toward rows/day).
 */
export async function fetchPrimatStores(
  apiKey: string,
  fetchFn: typeof fetch = fetch,
): Promise<Store[]> {
  const response = await fetchFn(`${PRIMAT_BASE_URL}/stores`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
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

async function describeFailure(response: Response): Promise<string> {
  const fallback = `Primat svarade med HTTP ${response.status}.`;
  try {
    const body = (await response.json()) as { error?: { message?: string } };
    return body.error?.message ? `${fallback} ${body.error.message}` : fallback;
  } catch {
    return fallback;
  }
}

/**
 * Matlådan's API (`api/`, a Cloudflare Worker): recipes from Tiny Plates, and Primat's stores and offers,
 * since Primat's key is a secret that stays in the Worker. The deploy workflow sets both values at build
 * time, and Next inlines NEXT_PUBLIC_ variables into the bundle.
 */
export const API_URL = (process.env.NEXT_PUBLIC_API_URL ?? "").replace(/\/$/, "");

/** True when the deploy gave the Worker a Primat key; otherwise the app serves its mock stores and offers. */
export const PRIMAT_ENABLED = process.env.NEXT_PUBLIC_PRIMAT_ENABLED === "true";

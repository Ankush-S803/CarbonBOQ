import "server-only";

import { apiBaseUrl } from "@/lib/apiUrl";

/**
 * Server-side fetch to the API, for server components (the browser goes through /api).
 * Gives up quickly so the page still renders while a sleeping backend wakes; the page
 * then shows <WakeRetry>, which reloads it once the backend answers.
 */
export async function serverFetch<T>(path: string): Promise<T | null> {
  try {
    const base = apiBaseUrl(process.env.CARBONBOQ_API_URL);
    const res = await fetch(`${base}${path}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

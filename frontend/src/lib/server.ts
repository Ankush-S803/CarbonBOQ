import "server-only";

import { apiBaseUrl } from "@/lib/apiUrl";

/** Server-side fetch to the API (used by server components; the browser uses /api rewrites). */
const API_URL = apiBaseUrl(process.env.CARBONBOQ_API_URL);

export async function serverFetch<T>(path: string): Promise<T | null> {
  try {
    const res = await fetch(`${API_URL}${path}`, { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

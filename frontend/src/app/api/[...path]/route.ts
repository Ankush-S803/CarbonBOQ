/**
 * Forwards /api/* to the FastAPI backend.
 *
 * The backend URL is read from CARBONBOQ_API_URL on every request (not baked in at build
 * time), so fixing it on a host such as Render only needs a restart. Connection failures
 * are retried for a while because free-plan backends sleep when idle and take up to a
 * minute to wake.
 */
import { apiBaseUrl } from "@/lib/apiUrl";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const WAKE_DEADLINE_MS = 90_000;
// Gemini can be slow under load; the backend stops its AI work at 140 s.
const AI_DEADLINE_MS = 150_000;
const RETRY_EVERY_MS = 2_500;
// Hop-by-hop or recomputed headers that must not be copied across the proxy.
const DROP_REQUEST = new Set([
  "host",
  "connection",
  "content-length",
  "transfer-encoding",
  "accept-encoding",
]);
const DROP_RESPONSE = new Set([
  "content-encoding",
  "content-length",
  "transfer-encoding",
  "connection",
]);

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function forward(
  req: Request,
  ctx: { params: Promise<{ path: string[] }> },
): Promise<Response> {
  const { path } = await ctx.params;
  const base = apiBaseUrl(process.env.CARBONBOQ_API_URL);
  const target = `${base}/api/${path.map(encodeURIComponent).join("/")}${new URL(req.url).search}`;

  const headers = new Headers();
  req.headers.forEach((value, key) => {
    if (!DROP_REQUEST.has(key.toLowerCase())) headers.set(key, value);
  });
  // Buffer the body (uploads are capped at a few MB) so a retry can resend it.
  const body =
    req.method === "GET" || req.method === "HEAD"
      ? undefined
      : await req.arrayBuffer();

  const deadline = path.includes("ai") ? AI_DEADLINE_MS : WAKE_DEADLINE_MS;
  const started = Date.now();
  let lastError = "";
  while (Date.now() - started < WAKE_DEADLINE_MS) {
    try {
      const res = await fetch(target, {
        method: req.method,
        headers,
        body,
        redirect: "manual",
        cache: "no-store",
        signal: AbortSignal.timeout(deadline),
      });
      // Render answers 502/503 while a sleeping service starts: wait and try again.
      // The app's own 502/503 (always JSON, such as "Gemini is busy") are answers, not
      // a host waking up, and go straight back: retrying would only repeat the work.
      const fromApp = (res.headers.get("content-type") ?? "").includes(
        "application/json",
      );
      if (
        (res.status === 502 || res.status === 503) &&
        !fromApp &&
        Date.now() - started < WAKE_DEADLINE_MS - RETRY_EVERY_MS
      ) {
        lastError = `backend answered ${res.status}`;
        await sleep(RETRY_EVERY_MS);
        continue;
      }
      const out = new Headers();
      res.headers.forEach((value, key) => {
        if (!DROP_RESPONSE.has(key.toLowerCase())) out.set(key, value);
      });
      return new Response(res.body, { status: res.status, headers: out });
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
      await sleep(RETRY_EVERY_MS);
    }
  }
  console.error(`[api proxy] ${req.method} ${target} failed: ${lastError}`);
  return Response.json(
    {
      detail:
        "The calculation server is not responding. If it was idle it may still be starting up; " +
        "please try again in a minute.",
    },
    { status: 503 },
  );
}

export {
  forward as DELETE,
  forward as GET,
  forward as HEAD,
  forward as PATCH,
  forward as POST,
  forward as PUT,
};

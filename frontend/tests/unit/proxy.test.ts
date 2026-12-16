import { afterEach, describe, expect, it, vi } from "vitest";

import { POST } from "@/app/api/[...path]/route";

const ctx = {
  params: Promise.resolve({ path: ["projects", "p1", "ai", "summary"] }),
};
const req = () =>
  new Request("http://web/api/projects/p1/ai/summary", { method: "POST" });

afterEach(() => vi.unstubAllGlobals());

describe("api proxy", () => {
  it("passes the app's own 502 straight through, without calling again", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(
        Response.json(
          { detail: "Gemini is busy right now. Try again in a minute." },
          { status: 502 },
        ),
      );
    vi.stubGlobal("fetch", fetch);
    const res = await POST(req(), ctx);
    expect(res.status).toBe(502);
    expect((await res.json()).detail).toMatch(/Gemini is busy/);
    expect(fetch).toHaveBeenCalledTimes(1);
  });

  it("waits through the host's wake-up page and then forwards", async () => {
    vi.useFakeTimers();
    const fetch = vi
      .fn()
      .mockResolvedValueOnce(
        new Response("<html>waking</html>", {
          status: 503,
          headers: { "content-type": "text/html" },
        }),
      )
      .mockResolvedValueOnce(Response.json({ ok: true }));
    vi.stubGlobal("fetch", fetch);
    const pending = POST(req(), ctx);
    await vi.advanceTimersByTimeAsync(3000);
    const res = await pending;
    vi.useRealTimers();
    expect(res.status).toBe(200);
    expect(fetch).toHaveBeenCalledTimes(2);
  });
});

describe("api proxy deadlines", () => {
  it("gives AI routes 150 s and everything else 90 s", async () => {
    const seen: number[] = [];
    const timeout = vi
      .spyOn(AbortSignal, "timeout")
      .mockImplementation((ms: number) => {
        seen.push(ms);
        return new AbortController().signal;
      });
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation(async () => Response.json({})),
    );
    await POST(req(), ctx);
    await POST(new Request("http://web/api/projects", { method: "POST" }), {
      params: Promise.resolve({ path: ["projects"] }),
    });
    timeout.mockRestore();
    expect(seen).toEqual([150_000, 90_000]);
  });
});

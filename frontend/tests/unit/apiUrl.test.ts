import { describe, expect, it } from "vitest";

import { apiBaseUrl } from "@/lib/apiUrl";

describe("apiBaseUrl", () => {
  it("defaults to the local backend", () => {
    expect(apiBaseUrl(undefined)).toBe("http://127.0.0.1:8000");
    expect(apiBaseUrl("  ")).toBe("http://127.0.0.1:8000");
  });
  it("keeps a full URL and drops trailing slashes", () => {
    expect(apiBaseUrl("http://backend:8000/")).toBe("http://backend:8000");
    expect(apiBaseUrl("https://carbonboq-api.onrender.com//")).toBe(
      "https://carbonboq-api.onrender.com",
    );
  });
  it("adds https to a bare host", () => {
    expect(apiBaseUrl("carbonboq-api.onrender.com")).toBe(
      "https://carbonboq-api.onrender.com",
    );
  });
});

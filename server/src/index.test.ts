import { describe, expect, it } from "vitest";
import { createHandler, type Deps } from "./index.ts";

const ORIGIN = "https://unsaid.example";

function setup(deps: Partial<Deps> = {}) {
  const handle = createHandler({ allowedOrigin: ORIGIN, modelConfigured: false, ...deps });
  return (path: string, init?: RequestInit) => handle(new Request(`http://localhost${path}`, init));
}

describe("router", () => {
  it("GET /api/health says whether the model key is set, and never the key", async () => {
    for (const modelConfigured of [false, true]) {
      const response = await setup({ modelConfigured })("/api/health");
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ ok: true, model: modelConfigured });
    }
  });

  it("POST from another origin, or with no Origin, is refused on every path", async () => {
    const call = setup();
    const others: Record<string, string>[] = [{ origin: "https://evil.example" }, { origin: `${ORIGIN}.evil.example` }, {}];
    for (const headers of others) {
      for (const path of ["/api/health", "/api/analysis/plan", "/"]) {
        const response = await call(path, { method: "POST", headers, body: "{}" });
        expect(response.status).toBe(403);
        expect(await response.json()).toMatchObject({ error: { code: "forbidden-origin" } });
      }
    }
  });

  it("POST from the allowed origin passes the origin check", async () => {
    const response = await setup()("/api/health", { method: "POST", headers: { origin: ORIGIN } });
    expect(response.status).toBe(405);
    expect(await response.json()).toMatchObject({ error: { code: "method-not-allowed" } });
  });

  it("answers 404 with the error envelope for unknown paths", async () => {
    const call = setup();
    for (const path of ["/api", "/api/health/", "/api/nope", "/health"]) {
      const response = await call(path);
      expect(response.status).toBe(404);
      expect(await response.json()).toEqual({ error: { code: "not-found", message: `No route for ${path}` } });
    }
  });
});

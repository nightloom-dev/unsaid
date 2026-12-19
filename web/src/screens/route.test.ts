import { expect, test } from "vitest";
import { readRoute } from "./link.ts";

test("the route of an address", () => {
  expect(readRoute("?pr=acme/web.app/12&fn=parseDay")).toEqual({ pr: { owner: "acme", repo: "web.app", number: 12 }, fn: "parseDay" });
  expect(readRoute("?pr=acme/web.app/12/extra")).toEqual({ pr: null, fn: null });
  expect(readRoute("")).toEqual({ pr: null, fn: null });
});

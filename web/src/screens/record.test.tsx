// The recording a gallery recorder downloads, and scripts/record-gallery's transform of it.
import { galleryFileSchema, galleryFromRecording } from "@unsaid/api";
import { describe, expect, it } from "vitest";
import { examples } from "../../fixtures/examples.ts";
import type { AnalysisState } from "../pipeline/index.ts";
import { recordingName, recordingOf, withoutModelScreen } from "./record.tsx";

const example = (key: string): AnalysisState => {
  const found = examples.find((e) => e.key === key);
  if (!found) throw new Error(`no example ${key}`);
  return found.state;
};
const STEPS = { ["a".repeat(64)]: { text: 'root = FunctionScreen("x", [])' } };

describe("recordingOf", () => {
  it("leads with the first function with an unsaid change, and the file comes through record-gallery", () => {
    const currency = example("ledgerline/billing/1290");
    const [formatCurrency, planSummary] = currency.functions;
    if (!formatCurrency || !planSummary) throw new Error("the currency example has two functions");
    // planSummary first: it has no unsaid change, so the tile still leads with formatCurrency.
    const state = { ...currency, functions: [planSummary, formatCurrency] };
    const recording = recordingOf(state, STEPS);
    expect(recording.fn).toBe("formatCurrency");
    expect(recording.steps).toEqual(STEPS);
    expect(recording.snapshot).toEqual(currency.snapshot);

    const { file, tile } = galleryFromRecording("ledgerline-billing-1290", JSON.parse(JSON.stringify(recording)), {
      model: "stub",
      recordedAt: "2026-12-19T12:00:00.000Z",
    });
    expect(galleryFileSchema.parse(file).steps).toEqual(STEPS);
    expect(tile).toMatchObject({ slug: "ledgerline-billing-1290", fn: "formatCurrency", verdict: { changes: 2, unsaid: 1 } });
  });

  it("falls back to the first function, and records the verdict with nothing marked intended", () => {
    const brightness = example("pixelkit/imagery/88");
    const [only] = brightness.functions;
    const groupId = only?.report?.groups[0]?.id;
    if (!only || !groupId) throw new Error("the brightness example has a group");
    const marked = { ...brightness, functions: [{ ...only, intended: [groupId] }] };
    const recording = recordingOf(marked, {});
    expect(recording.fn).toBe("adjustBrightness");
    expect(recording.verdict).toMatchObject({ changes: 1, described: 1, intended: 0 });
  });

  it("refuses a state without a snapshot or a function", () => {
    expect(() => recordingOf({ stage: "done", functions: [], flagged: null }, {})).toThrow();
  });
});

describe("withoutModelScreen", () => {
  it("names the functions that ran with groups but show the default screen", () => {
    const currency = example("ledgerline/billing/1290");
    const model = { text: "root = x", streaming: false, source: "model" as const };
    expect(withoutModelScreen(currency)).toEqual(["formatCurrency", "planSummary"]);
    const [first, second] = currency.functions;
    if (!first || !second) throw new Error("two functions");
    expect(withoutModelScreen({ ...currency, functions: [{ ...first, screen: model }, second] })).toEqual(["planSummary"]);
  });
});

it("names the download in slug characters", () => {
  expect(recordingName({ owner: "Acme.io", repo: "web_app", number: 12 })).toBe("acme-io-web-app-12.json");
});

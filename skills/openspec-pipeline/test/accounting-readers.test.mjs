import test, { after } from "node:test";
import assert from "node:assert/strict";
import { cleanupAll, entry, readReportFile } from "../../../shared/test/helpers.mjs";
import { fixture, status, native } from "../../../shared/test/accounting-readers-cases.mjs";

after(cleanupAll);

test("OpenSpec report requires the saved Codex host, Claude dispatch, and duration for headless attribution", () => {
  const chain = "openspec";
  const project = fixture([
    entry(1, "os-propose", { usageEvidence: native("incomplete-capture"), usage: { durationMs: 0 } }),
    entry(2, "os-verify", { usageEvidence: native("incomplete-capture") }),
    entry(3, "os-verify", { provider: "openai", usageEvidence: native("incomplete-capture"), usage: { durationMs: 6 } }),
    entry(4, "os-verify", { usageEvidence: native("capture-disabled") }),
    entry(5, "os-verify", { result: undefined, usageEvidence: native("incomplete-capture"), usage: { durationMs: 2 } }),
  ], { chain, host: "codex" });
  status(project, chain);
  const report = readReportFile(project);
  assert.match(report, /^Token capture limitations: Headless Claude on Codex recorded duration only \(1 step\)$/m);
  assert.match(report, /^- Step 2 os-verify: incomplete-capture — The captured records do not prove complete invocation coverage\.$/m);
});

import { PRESET } from "../../../shared/test/codex-helpers.mjs";
import test, { after } from "node:test";
import assert from "node:assert/strict";
import { cleanupAll, init } from "../../../shared/test/helpers.mjs";
import { makeOpenspecProject } from "./openspec-helpers.mjs";

after(cleanupAll);

test("a short provider ladder validates only its assigned steps, including the OpenSpec repair role", () => {
  const ladder = PRESET.ladder.slice(0, 4);
  const steps = { "os-propose": { baseTier: 3, maxTier: 3 }, "os-apply": { maxTier: 3 } };
  const start = (host, settings) => {
    const p = makeOpenspecProject({ policy: { ladder, steps: settings } });
    return init(p, "fix typo", ["--chain=openspec", `--host=${host}`, "--provider-mode=split"]).json;
  };
  assert.equal(start("claude", steps).action, "run");
  const denied = start("claude", { "os-propose": steps["os-propose"] });
  assert.match(denied.reason, /Step os-apply uses openai/);
  const repair = start("codex", { "os-verify": { maxTier: 3 } });
  assert.match(repair.reason, /Step os-apply-fix uses openai/);
});

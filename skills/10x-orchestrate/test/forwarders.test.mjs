import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import path from "node:path";
import test from "node:test";

const root = path.resolve(import.meta.dirname, "../../..");
for (const [file, args, status, output] of [
  ["route.mjs", ["status", "demo", "--chain", "missing"], 1, /Invalid --chain missing/],
  ["claude-capture.mjs", ["--versions"], 0, /\d+\.\d+\.\d+ or later/],
  ["pr-comment.mjs", ["demo", "--unknown"], 2, /unknown flag --unknown/],
]) {
  test(`the documented ${file} forwards arguments, output and exit status`, () => {
    const invoke = dir => {
      const result = spawnSync(process.execPath, [path.join(root, dir, file), ...args], {
        cwd: root, encoding: "utf8", timeout: 5000,
      });
      assert.ifError(result.error);
      assert.equal(result.signal, null);
      return { status: result.status, stdout: result.stdout, stderr: result.stderr };
    };
    const shared = invoke("shared/scripts");
    assert.equal(shared.status, status);
    assert.match(shared.stdout + shared.stderr, output);
    assert.deepEqual(invoke("skills/10x-orchestrate/scripts"), shared);
  });
}

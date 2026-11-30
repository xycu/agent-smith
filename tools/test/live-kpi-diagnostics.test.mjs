import { test } from "node:test";
import assert from "node:assert/strict";
import { generateKeyPairSync } from "node:crypto";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { collectFiles, decryptBundle, encryptBundle, publicKeyProblem, redact, writeFiles } from "../live-kpi-diagnostics.mjs";
import { removeTree } from "../../skills/10x-pipeline/scripts/remove-tree.mjs";

const pair = bits => generateKeyPairSync("rsa", { modulusLength: bits,
  publicKeyEncoding: { type: "spki", format: "pem" }, privateKeyEncoding: { type: "pkcs8", format: "pem" } });
const { publicKey, privateKey } = pair(3072);

function scratch(t) {
  const base = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), "kpi-diag-test-")));
  t.after(() => removeTree(base));
  return base;
}

test("only an RSA public key of 3072 bits or more is accepted", () => {
  assert.equal(publicKeyProblem(publicKey), null);
  assert.match(publicKeyProblem(pair(2048).publicKey), /3072 bits/);
  assert.match(publicKeyProblem("not a key"), /not a PEM public key/);
  assert.match(publicKeyProblem(generateKeyPairSync("ed25519", { publicKeyEncoding: { type: "spki", format: "pem" },
    privateKeyEncoding: { type: "pkcs8", format: "pem" } }).publicKey), /RSA/);
});

test("a bundle collects regular files, redacts secrets and round-trips only with the private key and identity", t => {
  const base = scratch(t);
  const tree = path.join(base, "tree");
  fs.mkdirSync(path.join(tree, "a"), { recursive: true });
  fs.writeFileSync(path.join(tree, "a/log.txt"), "token sk-live-secret-1234 end");
  fs.symlinkSync("/etc/hosts", path.join(tree, "link"));
  fs.writeFileSync(path.join(tree, "bad name"), "x");
  const files = redact(collectFiles([{ name: "tree", dir: tree }, { name: "gone", dir: path.join(base, "missing") },
    { name: "note.txt", data: "sk-live-secret-1234" }, { name: "short", data: "abc" }]), ["sk-live-secret-1234", "abc", undefined]);
  assert.equal(files.get("tree/a/log.txt").toString(), "token [redacted] end");
  assert.equal(files.get("note.txt").toString(), "[redacted]");
  // Values shorter than 8 characters are not secrets worth a false positive.
  assert.equal(files.get("short").toString(), "abc");
  assert.equal(files.has("tree/link"), false);
  const manifest = JSON.parse(files.get("manifest.json"));
  assert.ok(manifest.some(m => m.name === "tree/link" && m.skipped === "not a regular file"));
  assert.ok(manifest.some(m => m.name === "tree/?" && m.skipped === "unsafe name"));
  assert.ok(manifest.some(m => m.name === "gone" && m.skipped === "missing"));

  const identity = { chain: "10x", providerMode: "claude", runId: "1" };
  const text = encryptBundle(files, publicKey, identity);
  assert.doesNotMatch(text, /token|redacted|log\.txt/);
  const opened = decryptBundle(text, privateKey);
  assert.deepEqual(opened.identity, identity);
  assert.deepEqual([...opened.files.keys()].sort(), [...files.keys()].sort());

  const envelope = JSON.parse(text);
  assert.throws(() => decryptBundle(JSON.stringify({ ...envelope, identity: { ...identity, runId: "2" } }), privateKey));
  assert.throws(() => decryptBundle(text, pair(3072).privateKey));

  const out = path.join(base, "out");
  writeFiles(opened.files, out);
  assert.equal(fs.readFileSync(path.join(out, "tree/a/log.txt"), "utf8"), "token [redacted] end");
  assert.throws(() => writeFiles(opened.files, out), /EEXIST/);
});

test("decrypted names cannot leave the output directory", t => {
  const base = scratch(t);
  for (const [i, name] of ["../escape", "a/../../escape", "/abs", "a//b", "a/./b"].entries()) {
    assert.throws(() => writeFiles(new Map([[name, Buffer.from("x")]]), path.join(base, "out" + i)), /unsafe bundle path/);
  }
  assert.equal(fs.existsSync(path.join(base, "escape")), false);
});

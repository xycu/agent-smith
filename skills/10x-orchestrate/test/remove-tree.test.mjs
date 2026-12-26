// removeTree (ADR-016) and cleanupAll. The guard over the repository is tools/test/no-recursive-delete.test.mjs.
import { test, after } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { removeTree } from "../../../shared/scripts/remove-tree.mjs";
import { cleanupAll } from "../../../shared/test/helpers.mjs";
import { makeProject } from "./fixture.mjs";

const scratches = [];
function scratch() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "as-nrd-"));
  scratches.push(dir);
  return dir;
}
after(() => {
  for (const dir of scratches.splice(0)) {
    assert.ok(dir.startsWith(os.tmpdir()), `scratch ${dir} lies under the temp directory`);
    removeTree(dir);
  }
});

test("removeTree deletes a nested tree and reports the counts", () => {
  const base = scratch();
  const target = path.join(base, "tree");
  fs.mkdirSync(path.join(target, "a", "b", "c"), { recursive: true });
  fs.writeFileSync(path.join(target, "top.txt"), "1");
  fs.writeFileSync(path.join(target, "a", "one.txt"), "1");
  fs.writeFileSync(path.join(target, "a", "b", "two.txt"), "2");
  fs.writeFileSync(path.join(target, "a", "b", "c", "three.txt"), "3");
  const out = removeTree(target);
  assert.deepEqual(out, { files: 4, dirs: 4 });
  assert.equal(fs.existsSync(target), false);
  assert.equal(fs.existsSync(base), true);
});

test("removeTree unlinks a symlink to an outside directory and leaves the target", () => {
  const base = scratch();
  const outside = path.join(base, "outside");
  fs.mkdirSync(outside);
  fs.writeFileSync(path.join(outside, "keep.txt"), "keep");
  const target = path.join(base, "tree");
  fs.mkdirSync(target);
  fs.symlinkSync(outside, path.join(target, "link"));
  const out = removeTree(target);
  assert.deepEqual(out, { files: 1, dirs: 1 });
  assert.equal(fs.existsSync(target), false);
  assert.equal(fs.readFileSync(path.join(outside, "keep.txt"), "utf8"), "keep");
});

test("removeTree on a missing path does nothing", () => {
  const base = scratch();
  assert.deepEqual(removeTree(path.join(base, "nope")), { files: 0, dirs: 0 });
});

test("removeTree unlinks a directory symlink passed as the root", () => {
  const base = scratch();
  const outside = path.join(base, "outside");
  fs.mkdirSync(outside);
  const sentinel = path.join(outside, "keep.txt");
  fs.writeFileSync(sentinel, "keep");
  const link = path.join(base, "root-link");
  fs.symlinkSync(outside, link, "dir");
  assert.deepEqual(removeTree(link), { files: 1, dirs: 0 });
  assert.throws(() => fs.lstatSync(link), { code: "ENOENT" });
  assert.equal(fs.readFileSync(sentinel, "utf8"), "keep");
});

test("removeTree unlinks a plain file", () => {
  const base = scratch();
  const file = path.join(base, "f.txt");
  fs.writeFileSync(file, "x");
  assert.deepEqual(removeTree(file), { files: 1, dirs: 0 });
  assert.equal(fs.existsSync(file), false);
});

test("removeTree deletes read-only files and a read-only directory", () => {
  const base = scratch();
  const target = path.join(base, "objects");
  fs.mkdirSync(path.join(target, "ab"), { recursive: true });
  const file = path.join(target, "ab", "cdef");
  fs.writeFileSync(file, "blob");
  fs.chmodSync(file, 0o444);
  fs.chmodSync(path.join(target, "ab"), 0o555);
  removeTree(target);
  assert.equal(fs.existsSync(target), false);
});

const privileged = process.platform === "win32" || (typeof process.getuid === "function" && process.getuid() === 0);
test("removeTree leaves the mode of a read-only parent outside the target alone", { skip: privileged }, () => {
  const base = scratch();
  const outer = path.join(base, "outer");
  const target = path.join(outer, "tree");
  fs.mkdirSync(target, { recursive: true });
  fs.writeFileSync(path.join(target, "f.txt"), "x");
  fs.chmodSync(outer, 0o555);
  try {
    assert.throws(() => removeTree(target), (err) => err.code === "EACCES" || err.code === "EPERM");
    assert.equal(fs.statSync(outer).mode & 0o777, 0o555);
    assert.equal(fs.existsSync(path.join(target, "f.txt")), false, "the files inside the target are gone");
  } finally {
    fs.chmodSync(outer, 0o755);
  }
});

test("cleanupAll tries every scratch folder and throws one error that names the failures", { skip: privileged }, () => {
  // The first project lies under a parent that becomes read-only, so its own rmdir fails; the second must still go.
  const parent = scratch();
  const saved = process.env.TMPDIR;
  process.env.TMPDIR = parent;
  let locked;
  try {
    locked = makeProject();
  } finally {
    if (saved === undefined) delete process.env.TMPDIR;
    else process.env.TMPDIR = saved;
  }
  const free = makeProject();
  assert.ok(locked.base.startsWith(fs.realpathSync(parent)), "the first project lies under the read-only parent");
  fs.chmodSync(parent, 0o555);
  try {
    assert.throws(() => cleanupAll(), (err) => {
      assert.ok(err instanceof AggregateError);
      assert.equal(err.errors.length, 1);
      assert.ok(err.message.includes(locked.base), err.message);
      assert.ok(!err.message.includes(free.base), err.message);
      return true;
    });
    assert.equal(fs.existsSync(free.base), false, "the folder after the failure is removed");
    assert.equal(fs.existsSync(locked.base), true);
  } finally {
    fs.chmodSync(parent, 0o755);
  }
});

test("removeTree refuses an empty path, the root, home, the cwd and their ancestors", () => {
  assert.throws(() => removeTree(""), /empty path/);
  assert.throws(() => removeTree("   "), /empty path/);
  assert.throws(() => removeTree(undefined), /empty path/);
  assert.throws(() => removeTree(path.parse(process.cwd()).root), /root/);
  assert.throws(() => removeTree(os.homedir()), /refusing/);
  assert.throws(() => removeTree(path.dirname(os.homedir())), /refusing/);
  assert.throws(() => removeTree(process.cwd()), /refusing/);
  assert.throws(() => removeTree(path.dirname(process.cwd())), /refusing/);
  assert.throws(() => removeTree("."), /refusing/);
});

test("removeTree refuses a folder that holds the current folder under a name starting with two dots", () => {
  const base = fs.realpathSync(scratch());
  const current = path.join(base, "..b", "c");
  fs.mkdirSync(current, { recursive: true });
  const before = process.cwd();
  process.chdir(current);
  try {
    assert.throws(() => removeTree(base), /refusing/);
  } finally {
    process.chdir(before);
  }
  assert.equal(fs.existsSync(current), true, "nothing was deleted");
});

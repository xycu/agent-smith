import fs from "node:fs";
import path from "node:path";
import { constants, createCipheriv, createDecipheriv, createPublicKey, privateDecrypt, publicEncrypt, randomBytes } from "node:crypto";
import { gunzipSync, gzipSync } from "node:zlib";
import { isEntryPoint } from "../skills/10x-pipeline/scripts/pr-common.mjs";

// The raw evidence of a paid run holds private toolkit text, so it leaves the runner only encrypted to the owner's
// RSA public key (ADR-025). Each bundle gets a fresh AES-256-GCM key, wrapped with RSA-OAEP-SHA256.
const version = "agent-smith/live-kpi/diagnostics-v1";
const fileLimit = 32 * 1024 * 1024;
const totalLimit = 256 * 1024 * 1024;
const segment = /^[A-Za-z0-9._@+=,-]{1,200}$/;

export function publicKeyProblem(pem) {
  try {
    const key = createPublicKey(pem);
    if (key.asymmetricKeyType !== "rsa" || key.asymmetricKeyDetails.modulusLength < 3072) return "needs an RSA key of 3072 bits or more";
    return null;
  } catch { return "is not a PEM public key"; }
}

// Regular files only, depth first; symlinks and other entries are listed in the manifest but not followed.
function walk(root, prefix, files, manifest) {
  let entries;
  try { entries = fs.readdirSync(root, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name)); }
  catch (error) { manifest.push({ name: prefix, skipped: error.code ?? "unreadable" }); return; }
  for (const entry of entries) {
    const name = `${prefix}/${entry.name}`;
    const full = path.join(root, entry.name);
    if (!segment.test(entry.name)) manifest.push({ name: prefix + "/?", skipped: "unsafe name" });
    else if (entry.isDirectory()) walk(full, name, files, manifest);
    else if (entry.isFile()) addFile(files, manifest, name, full);
    else manifest.push({ name, skipped: "not a regular file" });
  }
}

function addFile(files, manifest, name, full) {
  const stat = fs.lstatSync(full, { throwIfNoEntry: false });
  if (!stat?.isFile()) { manifest.push({ name, skipped: stat ? "not a regular file" : "missing" }); return; }
  const used = [...files.values()].reduce((sum, b) => sum + b.length, 0);
  if (used >= totalLimit) { manifest.push({ name, bytes: stat.size, skipped: "bundle limit" }); return; }
  const limit = Math.min(fileLimit, totalLimit - used);
  const fd = fs.openSync(full, fs.constants.O_RDONLY | fs.constants.O_NOFOLLOW);
  try {
    // Keep the end of an oversized file: failures and final results are written last.
    const size = Math.min(stat.size, limit);
    const data = Buffer.alloc(size);
    fs.readSync(fd, data, 0, size, stat.size - size);
    files.set(name, data);
    manifest.push({ name, bytes: stat.size, ...(size < stat.size ? { truncatedToTail: size } : {}) });
  } finally { fs.closeSync(fd); }
}

// sources: [{ name, path }] for files, [{ name, dir }] for trees, [{ name, data }] for generated text.
export function collectFiles(sources) {
  const files = new Map();
  const manifest = [];
  for (const source of sources) {
    if (source.data !== undefined) { files.set(source.name, Buffer.from(source.data)); manifest.push({ name: source.name, bytes: files.get(source.name).length }); }
    else if (source.dir) {
      if (fs.lstatSync(source.dir, { throwIfNoEntry: false })?.isDirectory()) walk(source.dir, source.name, files, manifest);
      else manifest.push({ name: source.name, skipped: "missing" });
    } else addFile(files, manifest, source.name, source.path);
  }
  files.set("manifest.json", Buffer.from(JSON.stringify(manifest, null, 2) + "\n"));
  return files;
}

// Byte-preserving replacement of each secret value, applied before encryption as a second barrier.
export function redact(files, secrets) {
  const values = secrets.filter(v => typeof v === "string" && v.length >= 8);
  for (const [name, data] of files) {
    let text = data.toString("latin1");
    for (const value of values) text = text.split(value).join("[redacted]");
    files.set(name, Buffer.from(text, "latin1"));
  }
  return files;
}

export function encryptBundle(files, publicKeyPem, identity) {
  const payload = gzipSync(Buffer.from(JSON.stringify(Object.fromEntries([...files].map(([n, d]) => [n, d.toString("base64")])))));
  const key = randomBytes(32);
  const iv = randomBytes(12);
  const aad = Buffer.from(`${version}\0${JSON.stringify(identity)}`);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  cipher.setAAD(aad);
  const data = Buffer.concat([cipher.update(payload), cipher.final()]);
  const wrapped = publicEncrypt({ key: publicKeyPem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, key);
  return JSON.stringify({ version, identity, key: wrapped.toString("base64"), iv: iv.toString("base64"),
    tag: cipher.getAuthTag().toString("base64"), data: data.toString("base64") }) + "\n";
}

export function decryptBundle(text, privateKeyPem) {
  const envelope = JSON.parse(text);
  if (envelope.version !== version) throw new Error("unknown bundle version");
  const key = privateDecrypt({ key: privateKeyPem, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: "sha256" }, Buffer.from(envelope.key, "base64"));
  const decipher = createDecipheriv("aes-256-gcm", key, Buffer.from(envelope.iv, "base64"));
  decipher.setAAD(Buffer.from(`${version}\0${JSON.stringify(envelope.identity)}`));
  decipher.setAuthTag(Buffer.from(envelope.tag, "base64"));
  const payload = Buffer.concat([decipher.update(Buffer.from(envelope.data, "base64")), decipher.final()]);
  const files = JSON.parse(gunzipSync(payload).toString("utf8"));
  return { identity: envelope.identity, files: new Map(Object.entries(files).map(([n, d]) => [n, Buffer.from(d, "base64")])) };
}

// Writes into a new directory; every path segment is checked, so a bundle cannot write outside it.
export function writeFiles(files, outDir) {
  fs.mkdirSync(outDir, { mode: 0o700 });
  for (const [name, data] of files) {
    const parts = name.split("/");
    if (!parts.every(p => segment.test(p) && p !== "." && p !== "..")) throw new Error(`unsafe bundle path ${JSON.stringify(name)}`);
    const target = path.join(outDir, ...parts);
    fs.mkdirSync(path.dirname(target), { recursive: true, mode: 0o700 });
    fs.writeFileSync(target, data, { flag: "wx", mode: 0o600 });
  }
}

if (isEntryPoint(import.meta.url)) {
  const [command, bundle, privateKey, outDir] = process.argv.slice(2);
  if (command !== "decrypt" || !bundle || !privateKey || !outDir) {
    process.stderr.write("Usage: node tools/live-kpi-diagnostics.mjs decrypt <diagnostics.json> <private-key.pem> <new-output-dir>\n");
    process.exitCode = 2;
  } else {
    try {
      const { identity, files } = decryptBundle(fs.readFileSync(bundle, "utf8"), fs.readFileSync(privateKey, "utf8"));
      writeFiles(files, outDir);
      process.stdout.write(`${JSON.stringify(identity)}\n${files.size} files written to ${outDir}\n`);
    } catch (error) {
      process.stderr.write(`Decryption failed: ${error.message}\n`);
      process.exitCode = 1;
    }
  }
}

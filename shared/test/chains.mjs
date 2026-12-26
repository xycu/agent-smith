// Discover installed test fixtures independently of the production router.
import fs from "node:fs";

export const chains = [];
for (const name of ["10x-orchestrate", "openspec-orchestrate"]) {
  const dir = new URL(`../../skills/${name}/`, import.meta.url);
  if (fs.existsSync(dir)) chains.push(await import(new URL("test/fixture.mjs", dir)));
}
if (!chains.length) throw new Error("No chain fixtures installed");

export function chainFixture(id) {
  const found = chains.find(chain => chain.id === id);
  if (!found) throw new Error(`Missing test fixture for ${id}`);
  return found;
}

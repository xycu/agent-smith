import { writeArtifacts } from "./openspec-helpers.mjs";
export { makeOpenspecProject as makeProject, initOpenspec as init, policyPath, DATED_CHANGE, writeArtifacts, moveToArchive } from "./openspec-helpers.mjs";
export const id = "openspec";
export const firstStep = "os-propose";
export const firstSkill = "openspec-propose";
export const liveRoot = "openspec/changes";
export const archiveRoot = "openspec/changes/archive";
export const archiveStep = "os-archive";
export const skill = "openspec-orchestrate";

export const firstFile = "tasks.md";
export const changeFile = ".openspec.yaml";
export const secondStep = "os-apply";
export const codeStep = "os-apply";
export function writeFirstStep(project, rows = 1) {
  writeArtifacts(project, { proposal: true, specs: 1, tasks: { open: rows } });
}

export function writeVerifiedChange(project) {
  writeArtifacts(project, {
    proposal: true, specs: 1, tasks: { done: 1 },
    verify: "Verdict: PASS\nCritical: 0\nWarnings: 0\n",
  });
}

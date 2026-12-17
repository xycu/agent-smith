# Archive SHA repoint

- **Date:** 2026-12-17
- **Target:** `origin/main` @ `629cd5158c16816ce69006114d3c358fac7d9a17`
- **Integration commit:** `dc0648e3538e100eb57b5ac128ba2f51fbf96f96` "fix(codex-preflight-sync-output): Keep the Codex permission preflight's output on Linux (#312)"
- **Association:** [PR #312](https://github.com/xycu/agent-smith/pull/312), merged into `main` as a squash. Its commit list holds the three old SHAs and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; the integration commit exits 0. The integration commit changes the same 20 files as the PR, among them `run-codex.mjs`, `runner-toolkit.mjs`, `permission-probe.mjs`, `codex-runner.test.mjs`, `docs/REFERENCE.md` and ADR-024.
- **Decision:** the owner chose "Update and archive" on 2026-12-17.
- **Rows repointed:** 10

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `c901ad8f` (`c901ad8fba6bf52c3f91e293e6e125cd25991186`) | `dc0648e3` |
| 1.2 | `c901ad8f` (`c901ad8fba6bf52c3f91e293e6e125cd25991186`) | `dc0648e3` |
| 2.1 | `0d33b553` (`0d33b553dfaec3666431382f384580bb9d0a8f90`) | `dc0648e3` |
| 2.2 | `0d33b553` (`0d33b553dfaec3666431382f384580bb9d0a8f90`) | `dc0648e3` |
| 2.3 | `0d33b553` (`0d33b553dfaec3666431382f384580bb9d0a8f90`) | `dc0648e3` |
| 2.4 | `0d33b553` (`0d33b553dfaec3666431382f384580bb9d0a8f90`) | `dc0648e3` |
| 3.1 | `1a6e308f` (`1a6e308f167bd178d14721e35514dd3434321314`) | `dc0648e3` |
| 3.2 | `1a6e308f` (`1a6e308f167bd178d14721e35514dd3434321314`) | `dc0648e3` |
| 3.3 | `1a6e308f` (`1a6e308f167bd178d14721e35514dd3434321314`) | `dc0648e3` |
| 3.4 | `1a6e308f` (`1a6e308f167bd178d14721e35514dd3434321314`) | `dc0648e3` |

Rows 2.5, 3.5 and 3.6 are Manual rows with an evidence file and no SHA; they are unchanged. This note is provenance, not an implementation review.

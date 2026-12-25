# Archive SHA repoint

- **Date:** 2026-12-25
- **Target:** `main` of xycu/agent-smith @ `c6a27263e2804cb16f93a6915bf4b21ab932bb34`
- **Integration commit:** `4fe15a66c37d570d9675a8c20d9866a9e5c6fdbe` "refactor(chain-interface): Add the chain interface and split files by layer (stage 1, part 2 of the split) (#341)"
- **Association:** [PR #341](https://github.com/xycu/agent-smith/pull/341), merged into `main` as a squash. Its commit list holds the 5 old SHAs and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; for the integration commit it exits 0. The patch ID of the squash diff equals the patch ID of the whole branch diff (`c15ef3e5d7d852c3`).
- **Decision:** the owner chose "Update and archive" on 2026-12-25.
- **Rows repointed:** 19

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `7d2a45a3` (`7d2a45a38d313e25ae3e21a70da271951d8b1351`) | `4fe15a66` |
| 1.2 | `7d2a45a3` (`7d2a45a38d313e25ae3e21a70da271951d8b1351`) | `4fe15a66` |
| 1.3 | `7d2a45a3` (`7d2a45a38d313e25ae3e21a70da271951d8b1351`) | `4fe15a66` |
| 1.4 | `7d2a45a3` (`7d2a45a38d313e25ae3e21a70da271951d8b1351`) | `4fe15a66` |
| 2.1 | `da2561df` (`da2561dfcdc5864c37d9265aedaa00a819ede6b3`) | `4fe15a66` |
| 2.2 | `da2561df` (`da2561dfcdc5864c37d9265aedaa00a819ede6b3`) | `4fe15a66` |
| 2.3 | `da2561df` (`da2561dfcdc5864c37d9265aedaa00a819ede6b3`) | `4fe15a66` |
| 2.4 | `da2561df` (`da2561dfcdc5864c37d9265aedaa00a819ede6b3`) | `4fe15a66` |
| 2.5 | `da2561df` (`da2561dfcdc5864c37d9265aedaa00a819ede6b3`) | `4fe15a66` |
| 3.1 | `52865753` (`528657538f93801ccfb4b98365188bf0ebec1bb5`) | `4fe15a66` |
| 3.2 | `52865753` (`528657538f93801ccfb4b98365188bf0ebec1bb5`) | `4fe15a66` |
| 3.3 | `52865753` (`528657538f93801ccfb4b98365188bf0ebec1bb5`) | `4fe15a66` |
| 3.4 | `52865753` (`528657538f93801ccfb4b98365188bf0ebec1bb5`) | `4fe15a66` |
| 4.1 | `bfd96f59` (`bfd96f59118d89135f20039e384534bbad4077c2`) | `4fe15a66` |
| 4.2 | `bfd96f59` (`bfd96f59118d89135f20039e384534bbad4077c2`) | `4fe15a66` |
| 4.3 | `bfd96f59` (`bfd96f59118d89135f20039e384534bbad4077c2`) | `4fe15a66` |
| 4.4 | `bfd96f59` (`bfd96f59118d89135f20039e384534bbad4077c2`) | `4fe15a66` |
| 4.5 | `efb93778` (`efb93778ed3de4e23fc267e36725c494b473bfce`) | `4fe15a66` |
| 4.6 | `efb93778` (`efb93778ed3de4e23fc267e36725c494b473bfce`) | `4fe15a66` |

This note is provenance, not an implementation review.

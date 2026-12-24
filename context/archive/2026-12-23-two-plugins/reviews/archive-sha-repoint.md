# Archive SHA repoint

- **Date:** 2026-12-24
- **Target:** `main` of xycu/agent-smith @ `27cd212b1bebb27a1ebc1c65a15b3b44caeaf1b9`
- **Integration commit:** `79e2a8e42e0aac4446aa7a31f070654acc158b20` "build(two-plugins): Build two separately installable plugins from one repository (#345)"
- **Association:** [PR #345](https://github.com/xycu/agent-smith/pull/345), merged into `main` as a squash. Its commit list holds the five old SHAs and its merge commit is the integration commit.
- **Evidence:** each old SHA resolves to a commit and `git merge-base --is-ancestor <sha> <target>` exits 1; for the integration commit it exits 0. The tree of the integration commit is identical to the tree of the final branch commit `4c29ecbf`.
- **Decision:** the owner chose "Update and archive" on 2026-12-24.
- **Rows repointed:** 19

| Row | Old suffix (resolved OID) | New SHA |
| --- | --- | --- |
| 1.1 | `8d4c2a69` (`8d4c2a6933c3c7887ea9350746e7fba74a95c93b`) | `79e2a8e4` |
| 1.2 | `8d4c2a69` (`8d4c2a6933c3c7887ea9350746e7fba74a95c93b`) | `79e2a8e4` |
| 1.3 | `8d4c2a69` (`8d4c2a6933c3c7887ea9350746e7fba74a95c93b`) | `79e2a8e4` |
| 1.4 | `8d4c2a69` (`8d4c2a6933c3c7887ea9350746e7fba74a95c93b`) | `79e2a8e4` |
| 1.5 | `8d4c2a69` (`8d4c2a6933c3c7887ea9350746e7fba74a95c93b`) | `79e2a8e4` |
| 2.1 | `66e799a9` (`66e799a938d1ff9b1a45e9a3526810d71b432051`) | `79e2a8e4` |
| 2.2 | `66e799a9` (`66e799a938d1ff9b1a45e9a3526810d71b432051`) | `79e2a8e4` |
| 2.3 | `66e799a9` (`66e799a938d1ff9b1a45e9a3526810d71b432051`) | `79e2a8e4` |
| 2.4 | `66e799a9` (`66e799a938d1ff9b1a45e9a3526810d71b432051`) | `79e2a8e4` |
| 2.6 | `66e799a9` (`66e799a938d1ff9b1a45e9a3526810d71b432051`) | `79e2a8e4` |
| 3.1 | `da0f2ff5` (`da0f2ff5d92b7f5eb67cabea47438b4f077bd297`) | `79e2a8e4` |
| 3.2 | `da0f2ff5` (`da0f2ff5d92b7f5eb67cabea47438b4f077bd297`) | `79e2a8e4` |
| 3.3 | `da0f2ff5` (`da0f2ff5d92b7f5eb67cabea47438b4f077bd297`) | `79e2a8e4` |
| 3.4 | `da0f2ff5` (`da0f2ff5d92b7f5eb67cabea47438b4f077bd297`) | `79e2a8e4` |
| 4.1 | `51b7ccfd` (`51b7ccfd7dfb45f74e3278f8aa86956941a7dfde`) | `79e2a8e4` |
| 4.2 | `51b7ccfd` (`51b7ccfd7dfb45f74e3278f8aa86956941a7dfde`) | `79e2a8e4` |
| 4.3 | `51b7ccfd` (`51b7ccfd7dfb45f74e3278f8aa86956941a7dfde`) | `79e2a8e4` |
| 5.1 | `abc761af` (`abc761af4a8c3740729f07149356eb78a30933b9`) | `79e2a8e4` |
| 5.2 | `abc761af` (`abc761af4a8c3740729f07149356eb78a30933b9`) | `79e2a8e4` |

This note is provenance, not an implementation review.

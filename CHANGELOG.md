# Changelog

## [2.0.1](https://github.com/xycu/10x-orchestrate/compare/v2.0.0...v2.0.1) (2026-12-26)


### Bug Fixes

* **open-pr-git-timeout:** Let open-pr.mjs use isolation.gitTimeoutMs for its commit and push ([#387](https://github.com/xycu/10x-orchestrate/issues/387)) ([cceffa2](https://github.com/xycu/10x-orchestrate/commit/cceffa203e1336db65d25493c12bec3d77d525bd)), closes [#354](https://github.com/xycu/10x-orchestrate/issues/354)
* report a failed final commit at the end of a run ([#389](https://github.com/xycu/10x-orchestrate/issues/389)) ([0222321](https://github.com/xycu/10x-orchestrate/commit/022232158ca74867f5386598da0210d2661b4404)), closes [#353](https://github.com/xycu/10x-orchestrate/issues/353)

## [2.0.0](https://github.com/xycu/10x-orchestrate/compare/v1.21.1...v2.0.0) (2026-12-26)


### ⚠ BREAKING CHANGES

* the plugin agent-smith is replaced by 10x-orchestrate and openspec-orchestrate. Finish or archive open runs with the last 1.x release first, because version 2 stops on them. Then run `claude plugin marketplace update agent-smith`, and on Codex add the marketplace again. Move the keys of context/foundation/agent-smith-policy.json to context/foundation/orchestrate-policy.json (10x) or openspec/orchestrate-policy.json (OpenSpec), and replace /agent-smith:10x-pipeline and /agent-smith:openspec-pipeline with /10x-orchestrate and /openspec-orchestrate.

### Features

* **first-attempt-drop:** start implement on sonnet/high instead of opus/medium ([#384](https://github.com/xycu/10x-orchestrate/issues/384)) ([e5ed714](https://github.com/xycu/10x-orchestrate/commit/e5ed714336373a6e21ab90646392dae2eed454d2))
* rename to 10x-orchestrate and openspec-orchestrate ([31fbc03](https://github.com/xycu/10x-orchestrate/commit/31fbc03d76e5f9f8f350fd1600e9476737a0f526))

## [1.21.1](https://github.com/xycu/agent-smith/compare/v1.21.0...v1.21.1) (2026-12-26)


### Bug Fixes

* **remove-tree:** protect folders whose names start with two dots ([#369](https://github.com/xycu/agent-smith/issues/369)) ([b797372](https://github.com/xycu/agent-smith/commit/b79737212c46973900913ecf0810b12df1133e2b))
* **run-claude:** keep the probe folder of a cancelled preflight out of git ([#370](https://github.com/xycu/agent-smith/issues/370)) ([072c2f5](https://github.com/xycu/agent-smith/commit/072c2f51499693a7a24492793e7ebf788d3f8a63))

## [1.21.0](https://github.com/xycu/agent-smith/compare/v1.20.0...v1.21.0) (2026-12-26)


### Features

* **claude-capture-headless:** Headless print mode for the Claude capture launcher ([#364](https://github.com/xycu/agent-smith/issues/364)) ([90aa659](https://github.com/xycu/agent-smith/commit/90aa6599f7833debd49f3322c71cb1c7b98e6b03))


### Bug Fixes

* **native-handback-ending:** Verify native usage for a step that ends with a SubagentHandback call ([#376](https://github.com/xycu/agent-smith/issues/376)) ([a28e474](https://github.com/xycu/agent-smith/commit/a28e474f280cb379d0d98c428436933fbefc37fe))
* **open-pr:** ignore fork pull requests when looking up the run's PR ([#368](https://github.com/xycu/agent-smith/issues/368)) ([5fcb826](https://github.com/xycu/agent-smith/commit/5fcb826a68e39367a6467fb60a87f7dc98f12aea))
* **open-pr:** stop the push when a run adds a secret file ([#371](https://github.com/xycu/agent-smith/issues/371)) ([5a1982a](https://github.com/xycu/agent-smith/commit/5a1982af73b608b6afca32d801c8caf5ee7b98bd))
* **parallel-call-off-chain:** Verify usage for a step whose parallel tool results arrive out of order ([#378](https://github.com/xycu/agent-smith/issues/378)) ([0518b8d](https://github.com/xycu/agent-smith/commit/0518b8d6f7a9ba5c9651d0f17c5829a3988df339))
* **run-claude:** accept Claude Code 2.1.304 and later ([#367](https://github.com/xycu/agent-smith/issues/367)) ([96c4028](https://github.com/xycu/agent-smith/commit/96c402831e06031fcea3f26e45c748d017661833))

## [1.20.0](https://github.com/xycu/agent-smith/compare/v1.19.3...v1.20.0) (2026-12-24)


### Features

* **newest-models:** Update agent-smith to the newest Claude Code and Codex models ([#337](https://github.com/xycu/agent-smith/issues/337)) ([de0441f](https://github.com/xycu/agent-smith/commit/de0441fa1c15d3032315435a647cc4a55021a9c2))


### Bug Fixes

* **claude-runner:** let the commit proof pass inside the Claude Code sandbox ([#346](https://github.com/xycu/agent-smith/issues/346)) ([f428b20](https://github.com/xycu/agent-smith/commit/f428b2007120b9583cf3a2384a44686dfa454911))
* **claude-runner:** say why the headless permission preflight refused a step ([#347](https://github.com/xycu/agent-smith/issues/347)) ([7a5fa71](https://github.com/xycu/agent-smith/commit/7a5fa71c95c9cdc02d0ff7b053f311d96cc14f43))

## [1.19.3](https://github.com/xycu/agent-smith/compare/v1.19.2...v1.19.3) (2026-12-22)


### Bug Fixes

* **claude-usage-queued-command-prefix:** Claude token figures lost when the host puts queued commands before the step prompt ([#332](https://github.com/xycu/agent-smith/issues/332)) ([b8e1c78](https://github.com/xycu/agent-smith/commit/b8e1c78d7680dfccff7b536764314e9d8d46a495))

## [1.19.2](https://github.com/xycu/agent-smith/compare/v1.19.1...v1.19.2) (2026-12-22)


### Bug Fixes

* **codex-hook-args-ignored:** stop the plugin hooks from ending every Codex turn ([#330](https://github.com/xycu/agent-smith/issues/330)) ([681f693](https://github.com/xycu/agent-smith/commit/681f693b19a99981e677f233e513ba83c22954f6))

## [1.19.1](https://github.com/xycu/agent-smith/compare/v1.19.0...v1.19.1) (2026-12-22)


### Bug Fixes

* **test-shard-durations-refresh:** Refresh the test shard durations and stop them going stale ([#319](https://github.com/xycu/agent-smith/issues/319)) ([3255a38](https://github.com/xycu/agent-smith/commit/3255a38f4df30c36fbab0c36388a0026280fbdad))

## [1.19.0](https://github.com/xycu/agent-smith/compare/v1.18.3...v1.19.0) (2026-11-30)


### Features

* **live-kpi-runs:** choose the orchestrator model and effort per dispatch ([#309](https://github.com/xycu/agent-smith/issues/309)) ([9f29b36](https://github.com/xycu/agent-smith/commit/9f29b36adf631ee5a06d2bc709523411b2d0796e))
* **live-kpi-runs:** KPI run summary tables and Node 24 artifact actions ([#305](https://github.com/xycu/agent-smith/issues/305)) ([da317e4](https://github.com/xycu/agent-smith/commit/da317e4c1a4a75c798e02bbe1d84e140f9b2520a))
* **live-kpi-runs:** per-step job summary and encrypted diagnostics bundle ([#307](https://github.com/xycu/agent-smith/issues/307)) ([1e63d70](https://github.com/xycu/agent-smith/commit/1e63d70a9396c4380fd324bf76633a8f0b4d2953))
* **live-kpi-runs:** Scheduled live runs on a tiny fixture project that record speed, token and interactivity KPIs ([#302](https://github.com/xycu/agent-smith/issues/302)) ([afa97a8](https://github.com/xycu/agent-smith/commit/afa97a84dab2d302d88870bcf3481482928d91af))


### Bug Fixes

* **claude-usage:** accept a step that ends with a SubagentHandback call ([#308](https://github.com/xycu/agent-smith/issues/308)) ([07dcce2](https://github.com/xycu/agent-smith/commit/07dcce2a1b3d909b4b44625d1d688e981ed37915))
* **codex-preflight-linux-grants:** Fix Linux Codex preflight refusals on the gitdir probe and OpenSpec CLI proof ([#313](https://github.com/xycu/agent-smith/issues/313)) ([380ef60](https://github.com/xycu/agent-smith/commit/380ef603297d75fcc4051d0141025316d8a1f6c8))
* **codex-preflight-sync-output:** Keep the Codex permission preflight's output on Linux ([#312](https://github.com/xycu/agent-smith/issues/312)) ([dc0648e](https://github.com/xycu/agent-smith/commit/dc0648e3538e100eb57b5ac128ba2f51fbf96f96))
* **live-kpi-runs:** let the Codex sandbox start on hosted runners ([#311](https://github.com/xycu/agent-smith/issues/311)) ([9851ef2](https://github.com/xycu/agent-smith/commit/9851ef2ce5873d7b0fda8d1a1369bf8106edced7))
* **live-kpi-runs:** publish a lone artifact and name denials and asks in the summary ([#306](https://github.com/xycu/agent-smith/issues/306)) ([000d30d](https://github.com/xycu/agent-smith/commit/000d30dada8e389328eae62881a78a6daeb5c5bc))
* **live-kpi-runs:** read toolkit skills from .claude/skills and .ai/skills ([#303](https://github.com/xycu/agent-smith/issues/303)) ([817ed8c](https://github.com/xycu/agent-smith/commit/817ed8c35c4ec2178845a542dc14d86d2624c627))

## [1.18.3](https://github.com/xycu/agent-smith/compare/v1.18.2...v1.18.3) (2026-11-25)


### Bug Fixes

* **claude-usage-descriptor-contract:** Claude token counts lost because orchestrators send a malformed usage descriptor ([#300](https://github.com/xycu/agent-smith/issues/300)) ([9e8dcc0](https://github.com/xycu/agent-smith/commit/9e8dcc0d33098a96e9a121f707de66ef00bb19c2))

## [1.18.2](https://github.com/xycu/agent-smith/compare/v1.18.1...v1.18.2) (2026-11-25)


### Bug Fixes

* **claude-usage-host-version-mismatch:** Claude token counts lost when the orchestrator passes a mismatched host version ([#298](https://github.com/xycu/agent-smith/issues/298)) ([ed8087c](https://github.com/xycu/agent-smith/commit/ed8087c86326f4c831b391dbb1ad638d9858af5c))

## [1.18.1](https://github.com/xycu/agent-smith/compare/v1.18.0...v1.18.1) (2026-11-24)


### Bug Fixes

* **dev-test-scope-top-rule:** Add a top-level rule that testing scope during development stays minimal ([#294](https://github.com/xycu/agent-smith/issues/294)) ([e993466](https://github.com/xycu/agent-smith/commit/e9934666b16b516534dc6f82e5d5ae11c966c0fc))
* **record-archive-manual-decision:** Record explicit approval to archive with unresolved Manual checks ([#295](https://github.com/xycu/agent-smith/issues/295)) ([f48add0](https://github.com/xycu/agent-smith/commit/f48add050fa8ebad4a9286f4a87cbdc94b22ac37))

## [1.18.0](https://github.com/xycu/agent-smith/compare/v1.17.0...v1.18.0) (2026-11-24)


### Features

* **claude-transcript-capture:** Default Claude token capture to session transcripts instead of the launcher ([#290](https://github.com/xycu/agent-smith/issues/290)) ([2b4d011](https://github.com/xycu/agent-smith/commit/2b4d0117f6e6e0797c98193bd57a769682b5c506))

## [1.17.0](https://github.com/xycu/agent-smith/compare/v1.16.2...v1.17.0) (2026-11-24)


### Features

* **claude-capture-default-on:** Make token capture expected by default on Claude-hosted runs ([#288](https://github.com/xycu/agent-smith/issues/288)) ([cae3bf6](https://github.com/xycu/agent-smith/commit/cae3bf6f36ced6455fa4efdefd1c50c64af31b78))
* **codex-run-gitdir-grant:** Grant the run worktree gitdir to Codex per run and show why the preflight refused ([#285](https://github.com/xycu/agent-smith/issues/285)) ([79b6cc3](https://github.com/xycu/agent-smith/commit/79b6cc36bd9a8bbf70c0bc32e782c6d5fc1ab65f))
* **codex-worktree-gitdir-grant:** Pass the worktree gitdir write grant to Codex at launch ([#287](https://github.com/xycu/agent-smith/issues/287)) ([bc49c84](https://github.com/xycu/agent-smith/commit/bc49c844f044abfb1528601a5bba7423f491f28e))

## [1.16.2](https://github.com/xycu/agent-smith/compare/v1.16.1...v1.16.2) (2026-11-24)


### Bug Fixes

* **codex-usage-version-floor:** Accept Codex releases at or above the reviewed usage floor ([#276](https://github.com/xycu/agent-smith/issues/276)) ([30ead93](https://github.com/xycu/agent-smith/commit/30ead935ec9624b5574fd183bef21a9562d2ddcd))
* **first-attempt-drop-unmeasured:** ship first-attempt tier drop 0 until the A/B pairs prove a saving ([#275](https://github.com/xycu/agent-smith/issues/275)) ([f1443c7](https://github.com/xycu/agent-smith/commit/f1443c7c6f514e5570dcc405a0c415f9061ebef2))
* **prepare-run-setup-lock-and-residue-followups:** Close the three prepare-run follow-ups from the PR 252 review ([#280](https://github.com/xycu/agent-smith/issues/280)) ([d8fd459](https://github.com/xycu/agent-smith/commit/d8fd459788cb22ed6c449505fa5b1c09df88e11e))
* **run-root-cross-worktree-writes:** Stop a write hook from silently blocking step 1 in the run root ([#277](https://github.com/xycu/agent-smith/issues/277)) ([d5781f9](https://github.com/xycu/agent-smith/commit/d5781f93973314abf1ff9842bfbd1b5ccb32aeb2))
* **usage-capture-preflight:** Warn before the first step when token usage cannot be captured ([#278](https://github.com/xycu/agent-smith/issues/278)) ([bf8a105](https://github.com/xycu/agent-smith/commit/bf8a105ae59cd265c340d121f6183eca9040aed8))

## [1.16.1](https://github.com/xycu/agent-smith/compare/v1.16.0...v1.16.1) (2026-11-23)


### Bug Fixes

* **claude-capture-async-agent-launch:** Settle asynchronously launched Agent runs in Claude capture ([#274](https://github.com/xycu/agent-smith/issues/274)) ([3d8e0ce](https://github.com/xycu/agent-smith/commit/3d8e0ceeb39089e078080e0e9002707e637033d8))
* **claude-capture-version-floor:** Accept Claude Code releases at or above the reviewed floor ([#272](https://github.com/xycu/agent-smith/issues/272)) ([fdf6a7e](https://github.com/xycu/agent-smith/commit/fdf6a7e406368e177d60bd1141751859004111da))

## [1.16.0](https://github.com/xycu/agent-smith/compare/v1.15.4...v1.16.0) (2026-11-22)


### Features

* **claude-token-figures-default:** Decide how Claude-hosted steps get token figures without operator capture ([#270](https://github.com/xycu/agent-smith/issues/270)) ([72c957c](https://github.com/xycu/agent-smith/commit/72c957cb1ca940b8309c67d600a6d8ca1935e8ca))
* **codex-profile-and-gitdir-access:** Warn at init when the Codex profile or the worktree gitdir access is missing ([#257](https://github.com/xycu/agent-smith/issues/257)) ([de75326](https://github.com/xycu/agent-smith/commit/de7532602da7a89701bd247b9fdca3dc8868f900))


### Bug Fixes

* **ci-self-hosted-runner-exposure:** Disable lifecycle scripts for the OpenSpec install on the test shards ([#269](https://github.com/xycu/agent-smith/issues/269)) ([6437116](https://github.com/xycu/agent-smith/commit/6437116a669b63eeea27bb054d7e07e1e4158487))
* **first-unattended-delivery:** First unattended delivery ([#214](https://github.com/xycu/agent-smith/issues/214)) ([98ef04b](https://github.com/xycu/agent-smith/commit/98ef04b128a8608bf31f71182a7d6a19b19f6d5b))
* **open-pr-base-selection:** Pick the default branch as PR base when it is as near as any other candidate ([#264](https://github.com/xycu/agent-smith/issues/264)) ([264ded6](https://github.com/xycu/agent-smith/commit/264ded6f9a583a6bf05109a5d51cd7aec25ea04c))
* **replan-failure-halt-recoverable:** Let a run continue after a human fixes a failed re-plan ([#263](https://github.com/xycu/agent-smith/issues/263)) ([4daf162](https://github.com/xycu/agent-smith/commit/4daf162e8775dc6c3b44b6bb8b9c74b4efc3a8cb))

## [1.15.4](https://github.com/xycu/agent-smith/compare/v1.15.3...v1.15.4) (2026-11-21)


### Bug Fixes

* **meta-json-damage-halts:** Halt on a damaged meta.json instead of replacing it with defaults ([#253](https://github.com/xycu/agent-smith/issues/253)) ([aba1a4a](https://github.com/xycu/agent-smith/commit/aba1a4a50eb004c3f2abec6d07adb9e09765f168))
* **open-pr-base-prefix-collision:** Keep a short isolation.branchPrefix from hiding the base branch in open-pr ([#251](https://github.com/xycu/agent-smith/issues/251)) ([3aa8fef](https://github.com/xycu/agent-smith/commit/3aa8feffc98f5859c6e5bd9bcaf881cdba1c7569))
* **openspec-critical-none-placeholder:** Stop a "- None" line under Critical from failing an OpenSpec verification ([#250](https://github.com/xycu/agent-smith/issues/250)) ([519dedc](https://github.com/xycu/agent-smith/commit/519dedcbf35d8b876dce9c3e3eec09fd61473788))
* **prepare-run-retry-after-failed-setup:** Finish the change-folder copy when prepare-run is retried after a failed setup ([#252](https://github.com/xycu/agent-smith/issues/252)) ([f0e4912](https://github.com/xycu/agent-smith/commit/f0e4912b0e830c8eb41ac55d96fa1dcdf0721aeb))

## [1.15.3](https://github.com/xycu/agent-smith/compare/v1.15.2...v1.15.3) (2026-11-21)


### Bug Fixes

* **run-lock:** wait for the Codex process group to drain before calling it alive ([#248](https://github.com/xycu/agent-smith/issues/248)) ([f5ac242](https://github.com/xycu/agent-smith/commit/f5ac24269d53d3656bd9011cfa8a037ba5d3a96b))

## [1.15.2](https://github.com/xycu/agent-smith/compare/v1.15.1...v1.15.2) (2026-11-21)


### Bug Fixes

* **step-guard-bypass-forms:** Make the step guard deny forbidden commands behind common shell shapes ([#241](https://github.com/xycu/agent-smith/issues/241)) ([9e45fa7](https://github.com/xycu/agent-smith/commit/9e45fa79ff5268455b319bf4b84d331926c69869))

## [1.15.1](https://github.com/xycu/agent-smith/compare/v1.15.0...v1.15.1) (2026-11-21)


### Bug Fixes

* **codex-step-publication-guard:** Stop Codex steps from pushing, publishing or reading GitHub tokens ([#236](https://github.com/xycu/agent-smith/issues/236)) ([1393e5f](https://github.com/xycu/agent-smith/commit/1393e5ffc6af3d16e277fb27490f8aef24c88eba))
* **next-requires-isolated-init:** Make next refuse a run that init would refuse for missing isolation ([#237](https://github.com/xycu/agent-smith/issues/237)) ([b57c5d5](https://github.com/xycu/agent-smith/commit/b57c5d5a81d94c0af369c2ffb83b47ebed82a7d9))
* **plan-zero-rows-skips-implement:** Stop a plan with no readable Progress rows from skipping the implement step ([#239](https://github.com/xycu/agent-smith/issues/239)) ([bd30eb9](https://github.com/xycu/agent-smith/commit/bd30eb93cbe3f1fd6409037d6c14cbb9b5018cbe))
* **run-branch-must-match-change-id:** Refuse to run a change on another change's run branch ([#238](https://github.com/xycu/agent-smith/issues/238)) ([1135c2a](https://github.com/xycu/agent-smith/commit/1135c2ac812b18381096cfcf8013afc85baf72e9))
* **run-lock-stale-takeover-race:** Stop two router processes from both taking over a stale run lock ([#235](https://github.com/xycu/agent-smith/issues/235)) ([7ca53f7](https://github.com/xycu/agent-smith/commit/7ca53f7a8ebc1111b22c012fe4f5f1b0fc774a2b))

## [1.15.0](https://github.com/xycu/agent-smith/compare/v1.14.2...v1.15.0) (2026-11-20)


### Features

* **provider-mode-split:** Select a Claude, Codex or split provider mode for a run ([#231](https://github.com/xycu/agent-smith/issues/231)) ([0d0886f](https://github.com/xycu/agent-smith/commit/0d0886f57327697ab97718c60efca9691ef29882))

## [1.14.2](https://github.com/xycu/agent-smith/compare/v1.14.1...v1.14.2) (2026-11-19)


### Bug Fixes

* **step-guard-heredoc-false-positives:** Stop the step guard blocking heredocs and oversized commands it should allow ([#229](https://github.com/xycu/agent-smith/issues/229)) ([6834d2b](https://github.com/xycu/agent-smith/commit/6834d2b4f5bb833b8dfe331964e9f53bab701d74))

## [1.14.1](https://github.com/xycu/agent-smith/compare/v1.14.0...v1.14.1) (2026-11-19)


### Bug Fixes

* **codex-failure-native-lock-stuck:** Release the native lock after an ordinary Codex failure so the run can retry ([#225](https://github.com/xycu/agent-smith/issues/225)) ([d35e5f0](https://github.com/xycu/agent-smith/commit/d35e5f04662035481e6707b80f0f6685051355f5))
* **open-pr-unfinished-merge-commit:** Keep open-pr from committing and pushing an unfinished merge ([#224](https://github.com/xycu/agent-smith/issues/224)) ([6539688](https://github.com/xycu/agent-smith/commit/6539688dcaf168c2f5f876431a02abd8a64bcd2b))
* **review-verdict-unknown-passes:** Halt on an unknown or missing review verdict instead of ending the run as done ([#227](https://github.com/xycu/agent-smith/issues/227)) ([a41ae39](https://github.com/xycu/agent-smith/commit/a41ae39e4ef7be6e67ad35aadc2f9a6089be1e98))
* **usage-file-docs-drift:** Document --usage-file in the router usage text and AGENTS.md ([#223](https://github.com/xycu/agent-smith/issues/223)) ([238e81c](https://github.com/xycu/agent-smith/commit/238e81cb1221252f2bd1c99192689d8cdd707181))

## [1.14.0](https://github.com/xycu/agent-smith/compare/v1.13.1...v1.14.0) (2026-11-18)


### Features

* **delegated-token-accounting:** Report token usage for delegated pipeline steps ([#215](https://github.com/xycu/agent-smith/issues/215)) ([2ceca34](https://github.com/xycu/agent-smith/commit/2ceca343ae1f7119c6d8fe72f943f18753c7467d))


### Bug Fixes

* **adapt-to-astra-62:** Adapt to the newly released OpenAI models by updating Sol and Astra versions ([#218](https://github.com/xycu/agent-smith/issues/218)) ([8a88e70](https://github.com/xycu/agent-smith/commit/8a88e7052c1ea3619635fe64e0af3f31279665e5))

## [1.13.1](https://github.com/xycu/agent-smith/compare/v1.13.0...v1.13.1) (2026-11-18)


### Bug Fixes

* **isolation:** let run steps read installed skills outside the worktree ([#216](https://github.com/xycu/agent-smith/issues/216)) ([9f91c89](https://github.com/xycu/agent-smith/commit/9f91c89d84c4063895f57f1c62151658e89a2471))

## [1.13.0](https://github.com/xycu/agent-smith/compare/v1.12.2...v1.13.0) (2026-11-16)


### Features

* **openspec-2-upgrade:** upgrade the specification workflow to OpenSpec 2.0.0 ([#208](https://github.com/xycu/agent-smith/issues/208)) ([fed1cfb](https://github.com/xycu/agent-smith/commit/fed1cfb2ccb1ebd78227a97413a35baf323d33c0))

## [1.12.2](https://github.com/xycu/agent-smith/compare/v1.12.1...v1.12.2) (2026-11-16)


### Bug Fixes

* **compare-damaged-logs-not-comparable:** Reject damaged run logs as comparable savings evidence ([#201](https://github.com/xycu/agent-smith/issues/201)) ([a48269c](https://github.com/xycu/agent-smith/commit/a48269ced07949ec45f711e64a151001fd8f550a))
* **run-branch-prefix-consistency:** Honor the configured run-branch prefix throughout the workflow ([#203](https://github.com/xycu/agent-smith/issues/203)) ([bd669ad](https://github.com/xycu/agent-smith/commit/bd669ada87d7220c110552a6d13512f0a074c97b))

## [1.12.1](https://github.com/xycu/agent-smith/compare/v1.12.0...v1.12.1) (2026-11-16)


### Documentation

* **license:** adopt CC BY-NC-ND 4.0 and publish security policy ([#202](https://github.com/xycu/agent-smith/issues/202)) ([9dcf206](https://github.com/xycu/agent-smith/commit/9dcf206a78ee77efa6aac8cb429f2dda8dcc5a55))

## [1.12.0](https://github.com/xycu/agent-smith/compare/v1.11.2...v1.12.0) (2026-11-16)


### Features

* **nested-step-delegation:** enable bounded child delegation ([#199](https://github.com/xycu/agent-smith/issues/199)) ([d7e08ba](https://github.com/xycu/agent-smith/commit/d7e08ba680c7c8b10823d7f639e116a947d81ee1))

## [1.11.2](https://github.com/xycu/agent-smith/compare/v1.11.1...v1.11.2) (2026-11-15)


### Bug Fixes

* **stale-last-result-cleanup:** recover persisted step results safely ([367ed06](https://github.com/xycu/agent-smith/commit/367ed06c52d1b6fa208c9239369f31a2869f9f7c))
* **step-subagent-git-guard:** enforce routed step safety ([bc4d5ab](https://github.com/xycu/agent-smith/commit/bc4d5abce7be0b5434362059d0286f1c5b357597))

## [1.11.1](https://github.com/xycu/agent-smith/compare/v1.11.0...v1.11.1) (2026-11-15)


### Bug Fixes

* **workflow-pins-local-actions:** Check local actions outside .github in the pin guard ([9fb1344](https://github.com/xycu/agent-smith/commit/9fb13444f96ae1c739a51b06902eabd60ef19afa))

## [1.11.0](https://github.com/xycu/agent-smith/compare/v1.10.2...v1.11.0) (2026-11-14)


### Features

* **step-prompt-by-file:** Hand the step prompt to the subagent by file instead of through the orchestrator ([328842c](https://github.com/xycu/agent-smith/commit/328842c3f50eb7976051efe6615cc019e8599406))


### Bug Fixes

* **change-id-length-cap:** Refuse a change id longer than 100 characters at init ([294d8d5](https://github.com/xycu/agent-smith/commit/294d8d5bbac5b1c51cd2b9aa551c8e3dd360a0db))
* **docs-drift-fixes:** Fix the places where README, REFERENCE, the ADRs and the manifests disagree with the code ([62cc0dd](https://github.com/xycu/agent-smith/commit/62cc0dd64d0328557628dd98c27b560b84ae4f3b))
* **nested-subagent-hard-stop:** Enforce the nested-subagent ban outside the prompt ([60c2702](https://github.com/xycu/agent-smith/commit/60c2702c09ae05364e844eb97a0906488359fb47))

## [1.10.2](https://github.com/xycu/agent-smith/compare/v1.10.1...v1.10.2) (2026-11-14)


### Bug Fixes

* **ci-fail-on-unexpected-skips:** fail missing-tool checks in CI ([b8f02f9](https://github.com/xycu/agent-smith/commit/b8f02f90ffb31b4433e72fea1ad068695acb5e8a))
* **delete-guard-gaps:** close recursive-delete guard gaps ([0077614](https://github.com/xycu/agent-smith/commit/007761407a1489973ad7db709a71d7ff028c8f04))
* **skills-disable-model-invocation:** require explicit pipeline invocation ([68c377a](https://github.com/xycu/agent-smith/commit/68c377a9b50b1216111ea8768bd6bcb73c2c03a0))
* **stale-main-change-copy:** clean committed source copies safely ([eab471e](https://github.com/xycu/agent-smith/commit/eab471e7acb80c1847d9671819cafcb2e90949c9))

## [1.10.1](https://github.com/xycu/agent-smith/compare/v1.10.0...v1.10.1) (2026-11-14)


### Bug Fixes

* **agent-call-parameters:** align Agent calls and synchronize shutdown tests ([#161](https://github.com/xycu/agent-smith/issues/161)) ([650d3e3](https://github.com/xycu/agent-smith/commit/650d3e3a544300d47f3f10567f72dca960cfcaf9))
* **ci-scratch-in-runner-temp:** Put the test scratch folders of CI into the runner temp directory ([#164](https://github.com/xycu/agent-smith/issues/164)) ([d825e4d](https://github.com/xycu/agent-smith/commit/d825e4d9850ee55f2ce83a4d6f01ee064beb973b))
* **compare-failed-attempts-neutral:** Count failed attempts in compare with the router's isFailure rule ([#160](https://github.com/xycu/agent-smith/issues/160)) ([8b7f15d](https://github.com/xycu/agent-smith/commit/8b7f15df6035973391bada693e7b3e503542c964))
* **run-state-atomic-writes:** Write run.jsonl and meta.json atomically and stop dropping unreadable log lines ([#165](https://github.com/xycu/agent-smith/issues/165)) ([1a6a58a](https://github.com/xycu/agent-smith/commit/1a6a58a64bd12c2f559be66ab4f238673bad5dd0))
* **tests-strip-git-env:** Drop inherited GIT_ variables in the test helpers ([#162](https://github.com/xycu/agent-smith/issues/162)) ([ef5d406](https://github.com/xycu/agent-smith/commit/ef5d406a7b0744030712c685e8f279526a87d625))

## [1.10.0](https://github.com/xycu/agent-smith/compare/v1.9.0...v1.10.0) (2026-11-14)


### Features

* add OpenAI Codex pipeline support ([#157](https://github.com/xycu/agent-smith/issues/157)) ([da0725c](https://github.com/xycu/agent-smith/commit/da0725c41cf4e3e2ddd1f30024186a8cafa74b3f))

## [1.9.0](https://github.com/xycu/agent-smith/compare/v1.8.0...v1.9.0) (2026-11-13)


### Features

* **proper-structure-of-rules:** Hierarchical rule levels for skills, with OpenSpec definitions outside the 10x folder ([#155](https://github.com/xycu/agent-smith/issues/155)) ([377f259](https://github.com/xycu/agent-smith/commit/377f2592ed34440769aacf59edc2bc5c69d84736))

## [1.8.0](https://github.com/xycu/agent-smith/compare/v1.7.0...v1.8.0) (2026-11-13)


### Features

* **pr-comment-flag-in-meta:** Store the --pr-comment request in meta.json instead of a session task ([#152](https://github.com/xycu/agent-smith/issues/152)) ([d289387](https://github.com/xycu/agent-smith/commit/d289387c797fe787abb55733bdf7d4874cdb2bc5))
* **squash-merge-pr-title-lint:** lint PR titles and type run PR titles ([#145](https://github.com/xycu/agent-smith/issues/145)) ([a506d63](https://github.com/xycu/agent-smith/commit/a506d638d72d1c47fd9e25fc8f004faa99953b07))


### Bug Fixes

* **marketplace-entry-version:** Drop the duplicate version from the marketplace plugin entry ([#149](https://github.com/xycu/agent-smith/issues/149)) ([84000b6](https://github.com/xycu/agent-smith/commit/84000b6e3d5db18d9b4384a4268693b077ada620))
* **router-bash-timeout:** Run router and open-pr calls with a Bash timeout above the git timeouts ([#147](https://github.com/xycu/agent-smith/issues/147)) ([419a216](https://github.com/xycu/agent-smith/commit/419a21671d10a391ecd8567bdae72cebc893128d))

## [1.7.0](https://github.com/xycu/agent-smith/compare/v1.6.1...v1.7.0) (2026-11-12)


### Features

* **finished-changes-left-open:** report change.md status when a run ends done ([48a761d](https://github.com/xycu/agent-smith/commit/48a761d0a4f4257e07fcba8b5b44d00ffa33b112))


### Bug Fixes

* **agents-md-slim:** carry the lost catalog facts into the test index ([53259cc](https://github.com/xycu/agent-smith/commit/53259cc3145f23dad2b711215010691710fba0d5))
* **attach-result-persist-first:** assert routing on and kept result in the isolated case ([d5c3d91](https://github.com/xycu/agent-smith/commit/d5c3d910c4a475ff18fdc02f8be89a75b0e2dd0c))
* **attach-result-persist-first:** write run.jsonl before deleting last-result.json ([98191c8](https://github.com/xycu/agent-smith/commit/98191c84a03d5aade27a68437e5277e29fde2bb2))
* **plan-crlf-line-endings:** read CRLF plan.md like LF ([f8e4bfb](https://github.com/xycu/agent-smith/commit/f8e4bfb90f15b131f33b0d3eada093dffb69eafd))
* **release-after-green-ci:** document the head-check window and finish the run ([6812834](https://github.com/xycu/agent-smith/commit/6812834bcb28d8f699393c7cadd8457db0fe23b6))
* **release-after-green-ci:** document the head-check window of the release job ([ae333e3](https://github.com/xycu/agent-smith/commit/ae333e3b8507619dbd5f58d5d60d0792adff7316))
* **skill-dir-variable:** name script paths through CLAUDE_SKILL_DIR ([ef42c0f](https://github.com/xycu/agent-smith/commit/ef42c0f1d5a50609761302fd0cc3f31b04cd1575))

## [1.6.1](https://github.com/xycu/agent-smith/compare/v1.6.0...v1.6.1) (2026-11-12)


### Bug Fixes

* **router:** address open findings of the Wave 1 changes ([99777a9](https://github.com/xycu/agent-smith/commit/99777a936c184a7ad432bfc0a70473e45c5d5add))
* **router:** check narrow prompt templates and ladder effort at load ([c141d94](https://github.com/xycu/agent-smith/commit/c141d946ace13ba730a8965b274745a7776db928))

## [1.6.0](https://github.com/xycu/agent-smith/compare/v1.5.0...v1.6.0) (2026-11-12)


### Features

* **step-commit-code-under-chore:** implement-class prompts commit their code under a typed subject (p3) ([e3ec8b1](https://github.com/xycu/agent-smith/commit/e3ec8b141cb14b3ec28c13611859dd33a7afec00))
* **step-commit-code-under-chore:** open-pr.mjs reports the code of its leftover commit (p2) ([1ad61aa](https://github.com/xycu/agent-smith/commit/1ad61aabbaaa095b14da4c8cff4e263271a15375))
* **step-commit-code-under-chore:** record the paths a step commit takes outside the change folder (p1) ([74384b2](https://github.com/xycu/agent-smith/commit/74384b2b0a3aadad4195d45bf22cf91f4148b753))


### Bug Fixes

* **router:** align archive test title and override note with the policy check ([7fc7673](https://github.com/xycu/agent-smith/commit/7fc767364571a991df2add112c9655e7c5acfe26))
* **router:** halt on a prompt placeholder the router never fills (p2) ([5988b61](https://github.com/xycu/agent-smith/commit/5988b6132a3c3341f008413ce25adb9cbdf3686a))
* **router:** halt on malformed spend caps, ladder and step tiers at load ([c47b4e7](https://github.com/xycu/agent-smith/commit/c47b4e7938533f6e3c55335196c4eba6dca62709))
* **skill-rigor-flag:** keep --pr-comment parsed like --archive, not like --rigor ([a51115b](https://github.com/xycu/agent-smith/commit/a51115b1ef373b23f4994c22baf3588499e0e2cf))
* **step-commit-code-under-chore:** leave both sides of a staged archive move out of open-pr swept ([595e6d3](https://github.com/xycu/agent-smith/commit/595e6d3d1fa8dfd307d2dba79a07949978daf3fa))

## [1.5.0](https://github.com/xycu/agent-smith/compare/v1.4.13...v1.5.0) (2026-11-12)


### Features

* **agent-smith-coauthor:** open-pr.mjs leftovers commit (p2) ([56aaa75](https://github.com/xycu/agent-smith/commit/56aaa75d0296e9c4f7cc837d411eda098f50c3eb))
* **agent-smith-coauthor:** policy key and router commits (p1) ([854e1ca](https://github.com/xycu/agent-smith/commit/854e1ca0c8299f75d552a984ceff3577f7c889b8))


### Bug Fixes

* **agent-smith-coauthor:** apply impl-review fixes ([4650b1e](https://github.com/xycu/agent-smith/commit/4650b1ecec83650ef2f623b6ca5364b23f16b0cc))

## [1.4.13](https://github.com/xycu/agent-smith/compare/v1.4.12...v1.4.13) (2026-11-11)


### Bug Fixes

* **router:** status --report writes no report for a 10x change without change.md ([9e003b6](https://github.com/xycu/agent-smith/commit/9e003b6194200e1b86cd8a629927a19ecc0c5b4b))

## [1.4.12](https://github.com/xycu/agent-smith/compare/v1.4.11...v1.4.12) (2026-11-11)


### Bug Fixes

* **router:** halt on a project override that is not a JSON object ([435064a](https://github.com/xycu/agent-smith/commit/435064ad2c5f7a21f48516efc06312fd5a4e1c22))

## [1.4.11](https://github.com/xycu/agent-smith/compare/v1.4.10...v1.4.11) (2026-11-11)


### Bug Fixes

* keep the maxLevel comment above maxLevel ([a6b98e4](https://github.com/xycu/agent-smith/commit/a6b98e4cf333a7b9767f1f257c5baa4274e91490))

## [1.4.10](https://github.com/xycu/agent-smith/compare/v1.4.9...v1.4.10) (2026-11-11)


### Bug Fixes

* **run-state-lock:** remove the lock test scratch folders ([5e27f64](https://github.com/xycu/agent-smith/commit/5e27f6457865f9784bcce4b0b844979f1bdf4281))

## [1.4.9](https://github.com/xycu/agent-smith/compare/v1.4.8...v1.4.9) (2026-11-11)


### Bug Fixes

* **router:** log no skip on a budget halt ([4b89859](https://github.com/xycu/agent-smith/commit/4b898592f016ef4f14377991b9b255c7dbffbc98))

## [1.4.8](https://github.com/xycu/agent-smith/compare/v1.4.7...v1.4.8) (2026-11-11)


### Bug Fixes

* **isolation:** routerCommit reports a made commit apart from its hash ([56d1b9d](https://github.com/xycu/agent-smith/commit/56d1b9dcea3ecad235791d08278f63b61a1a6ab1))

## [1.4.7](https://github.com/xycu/agent-smith/compare/v1.4.6...v1.4.7) (2026-11-11)


### Bug Fixes

* **router:** read --key=value and halt init on unknown flags ([4fad616](https://github.com/xycu/agent-smith/commit/4fad6164d0fc17968b82acd719e6e73062e24bf4))

## [1.4.6](https://github.com/xycu/agent-smith/compare/v1.4.5...v1.4.6) (2026-11-11)


### Bug Fixes

* place label-form sentence in first review bullet ([542759d](https://github.com/xycu/agent-smith/commit/542759dd9272a85cd56708cd8cf537e4133bcd01))

## [1.4.5](https://github.com/xycu/agent-smith/compare/v1.4.4...v1.4.5) (2026-11-11)


### Bug Fixes

* **pr-scripts-shared:** write the zero-width space as an escape in pr-common.mjs ([ec5b568](https://github.com/xycu/agent-smith/commit/ec5b5681de4bff9c8c2def94a18de85b300ecf7f))

## [1.4.4](https://github.com/xycu/agent-smith/compare/v1.4.3...v1.4.4) (2026-11-11)


### Bug Fixes

* **tools:** read .yaml workflows and composite actions in the pin guard ([9b252c2](https://github.com/xycu/agent-smith/commit/9b252c2c334b59c796bb4a6017630de59ba8d41c))

## [1.4.3](https://github.com/xycu/agent-smith/compare/v1.4.2...v1.4.3) (2026-11-10)


### Bug Fixes

* **browser-row-proof:** Chrome rules cover every row that needs a browser ([2f9035d](https://github.com/xycu/agent-smith/commit/2f9035de75d7b27f28834156f1ab37b2b1e18618))
* **browser-row-proof:** outputs and report carry the browser-row reason (p2) ([4fafa5d](https://github.com/xycu/agent-smith/commit/4fafa5de6c966ea9efb6531513f00065ee93fa6b)), closes [#37](https://github.com/xycu/agent-smith/issues/37)
* **browser-row-proof:** router detects browser rows and rejects weak proof (p1) ([c3b5263](https://github.com/xycu/agent-smith/commit/c3b526342f8e05d6ce69c8784905aefdfdc7f71a)), closes [#37](https://github.com/xycu/agent-smith/issues/37)
* **browser-row-proof:** templates require Chrome first and recorded proof (p3) ([88f398b](https://github.com/xycu/agent-smith/commit/88f398b4ab0072e9c7a1e6062285bbd79e6c77e9)), closes [#37](https://github.com/xycu/agent-smith/issues/37)

## [1.4.2](https://github.com/xycu/agent-smith/compare/v1.4.1...v1.4.2) (2026-11-10)


### Bug Fixes

* **late-step-usage:** attach late usage figures before status in done and halt ([72ee545](https://github.com/xycu/agent-smith/commit/72ee5452975bdd88c7a32843f48b707f896baf4d))
* **late-step-usage:** Docs and ADR-019 for the usage command (p4) ([2d302df](https://github.com/xycu/agent-smith/commit/2d302df5391eb43ee74d07d764f4669fd1d9ce6f)), closes [#71](https://github.com/xycu/agent-smith/issues/71)
* **late-step-usage:** Late figure in the archive state (p2) ([da34d34](https://github.com/xycu/agent-smith/commit/da34d34e60632df7a6b548304eb55ae3d391cad1))
* **late-step-usage:** Orchestrator skills attach a late figure (p3) ([b7d2a9c](https://github.com/xycu/agent-smith/commit/b7d2a9cdd915a8d908175f1ebfd02256a4251aef)), closes [#71](https://github.com/xycu/agent-smith/issues/71)
* **late-step-usage:** REFERENCE says a bad usage value is refused, not dropped ([5adc43f](https://github.com/xycu/agent-smith/commit/5adc43f39c20d18590c20343c5990cb5a80d9d27))
* **late-step-usage:** The usage command for running and ended runs (p1) ([8b82c25](https://github.com/xycu/agent-smith/commit/8b82c2592e876d5a2da921ccd5cc7c79275c976f))

## [1.4.1](https://github.com/xycu/agent-smith/compare/v1.4.0...v1.4.1) (2026-11-10)


### Bug Fixes

* **no-nested-subagents:** ban the Agent tool also on the subagent's own judgment ([ab9ab8d](https://github.com/xycu/agent-smith/commit/ab9ab8d9e037ce426e06479d9e147e12ef8a784f))
* **no-nested-subagents:** Orchestrator rule in both skills (p2) ([afe5bde](https://github.com/xycu/agent-smith/commit/afe5bdeee1ff955f3cfd9f12d23550cd2eb37f6e))
* **no-nested-subagents:** Subagent-side rules (p1) ([b9ea360](https://github.com/xycu/agent-smith/commit/b9ea360eb972eb32bd85f4030099b4a5d82c5ac6))

## [1.4.0](https://github.com/xycu/agent-smith/compare/v1.3.0...v1.4.0) (2026-11-09)


### Features

* **no-recursive-delete:** put the deletion rule in the text agents follow (p3) ([8bb5ece](https://github.com/xycu/agent-smith/commit/8bb5eceebb8787a5fd839be8d086bc105a4c5c67))
* **no-recursive-delete:** the removeTree helper (p1) ([cb4ffd2](https://github.com/xycu/agent-smith/commit/cb4ffd2bb2840f979c5af3f990b96ea97462bf39))


### Bug Fixes

* **no-recursive-delete:** keep removeTree inside its target and catch bare delete calls ([52ca1b9](https://github.com/xycu/agent-smith/commit/52ca1b9784fb583133c2c038b99aeed30ecd97ca))
* **open-pr:** delete the temporary body folder with removeTree ([f0eba6b](https://github.com/xycu/agent-smith/commit/f0eba6be6e2d88fc7c8d2a421a7c776b34d3d3ad))
* **test:** allow "block" in the delete guard only as the ban's reason phrase ([1a301e1](https://github.com/xycu/agent-smith/commit/1a301e1645f0a26b01de043e1e6e2c6181eb47d5))
* **test:** let cleanupAll try every scratch folder before it throws ([1049f47](https://github.com/xycu/agent-smith/commit/1049f47906668f6e56c7d09f5f3d5505af6a06f4))
* **test:** match ban and forbid as whole words in the delete guard ([9e9f018](https://github.com/xycu/agent-smith/commit/9e9f018ef403f693768730401f9771b1f1b39c50))

## [1.3.0](https://github.com/xycu/agent-smith/compare/v1.2.0...v1.3.0) (2026-11-09)


### Features

* **worktree-pr-only:** open-pr script and its tests (p1) ([a679fb8](https://github.com/xycu/agent-smith/commit/a679fb8116c2c5586557d9236b2349a95a1cbf8d))
* **worktree-pr-only:** orchestrator skills run the pull request step (p2) ([ee83ab5](https://github.com/xycu/agent-smith/commit/ee83ab51d52ac162a940802a50bd66762c2f87fd))


### Bug Fixes

* **open-pr:** count base candidates in one call and unstage only the script's own add ([511189e](https://github.com/xycu/agent-smith/commit/511189e2f48455871d734fc39f30159a67c632a2))
* **skills:** keep the archive Manual gate working with the pull request step ([240c06b](https://github.com/xycu/agent-smith/commit/240c06bdac36ec24d760072e714a4f68ed7efef6))
* **worktree-pr-only:** open-pr always sets manual when nothing is pushed ([562e7e7](https://github.com/xycu/agent-smith/commit/562e7e765b2ec6b9e3f2fc5d567a3c71a1c1bf00))

## [1.2.0](https://github.com/xycu/agent-smith/compare/v1.1.1...v1.2.0) (2026-11-09)


### Features

* **neutral-orchestrator-retry:** Router core and the 10x chain (p1) ([2d9d6ec](https://github.com/xycu/agent-smith/commit/2d9d6ec61642811f3d3c461095411ca683225af3))
* **neutral-orchestrator-retry:** Visibility, OpenSpec chain and isolated runs (p2) ([7ee4f52](https://github.com/xycu/agent-smith/commit/7ee4f52fe144328df85ef266fa611502cbb242ae))


### Bug Fixes

* **neutral-orchestrator-retry:** treat a subagent orchestrator-error status as unknown ([1196803](https://github.com/xycu/agent-smith/commit/1196803147f6acc134b0eaaa25c234380e20033c))

## [1.1.1](https://github.com/xycu/agent-smith/compare/v1.1.0...v1.1.1) (2026-11-09)


### Miscellaneous Chores

* **license:** release the new license as 1.1.1 ([a28d351](https://github.com/xycu/agent-smith/commit/a28d3513d01eb2b44b2458c9f3c20511ffffd487))

## [1.1.0](https://github.com/xycu/agent-smith/compare/v1.0.1...v1.1.0) (2026-11-09)


### Features

* **run-cost-estimate:** cost in compare (p3) ([b01ad82](https://github.com/xycu/agent-smith/commit/b01ad8298ff906f22cb9bcec5250d4dcc9e6ecf6))
* **run-cost-estimate:** cost in report.md and status (p2) ([187f3e7](https://github.com/xycu/agent-smith/commit/187f3e782dee0bea8758de806d65df83bff658dc))
* **run-cost-estimate:** prices block and cost reader (p1) ([6a906fb](https://github.com/xycu/agent-smith/commit/6a906fb9b300b39f2e51b96d9e45202d1422b8c8))


### Bug Fixes

* **cost:** give compare cost.usd null when nothing is priced ([70f7f5f](https://github.com/xycu/agent-smith/commit/70f7f5f8366133dd5c508859bed252e72074a22c))

## [1.0.1](https://github.com/xycu/agent-smith/compare/v1.0.0...v1.0.1) (2026-11-09)


### Bug Fixes

* **openspec-pipeline:** read step usage from the task notification ([79f9fba](https://github.com/xycu/agent-smith/commit/79f9fbab95ed1c9831fe659b293dbda08e960692))

## [1.0.0](https://github.com/xycu/agent-smith/compare/v0.8.1...v1.0.0) (2026-11-09)


### Documentation

* **openspec-pipeline:** tick row 5.6 after the live run ([448c5ae](https://github.com/xycu/agent-smith/commit/448c5ae730013cce2a071eeb4f4ae7ed2720cea9))

## [0.8.1](https://github.com/xycu/agent-smith/compare/v0.8.0...v0.8.1) (2026-11-09)


### Bug Fixes

* **openspec-pipeline:** read tasks like the CLI, guard the readers, halt on a 10x run ([eafc2d2](https://github.com/xycu/agent-smith/commit/eafc2d2ee469bb7eaddb9e932a02f8ed86ee5bfb))

## [0.8.0](https://github.com/xycu/agent-smith/compare/v0.7.1...v0.8.0) (2026-11-09)


### Features

* **openspec-pipeline:** archive and read-only commands (p4) ([4714cd7](https://github.com/xycu/agent-smith/commit/4714cd7aa81831e123df0868c5c27bf0eaa2787e))
* **openspec-pipeline:** chain switch, run state and routing order (p2) ([8ee62e6](https://github.com/xycu/agent-smith/commit/8ee62e68cb25623a0c0f175e2ac252fdb3b3126f))
* **openspec-pipeline:** skill and documentation (p5) ([b5e9229](https://github.com/xycu/agent-smith/commit/b5e922990de8b49aaba1baf0adc23c3165aeb003))
* **openspec-pipeline:** step verification, verdict and fix loop (p3) ([7627434](https://github.com/xycu/agent-smith/commit/7627434f98c1a685240c8a6e33bb6a49265368b1))


### Bug Fixes

* **openspec-pipeline:** apply implementation review fixes ([454ce03](https://github.com/xycu/agent-smith/commit/454ce0394cbc55313ccb41c5df0d341c7d45257a))
* **openspec-pipeline:** apply implementation review retry fixes ([63d082c](https://github.com/xycu/agent-smith/commit/63d082c8a4b7fb0e1d9f41e53f0b17b3414040c7))

## [0.7.1](https://github.com/xycu/agent-smith/compare/v0.7.0...v0.7.1) (2026-11-07)


### Bug Fixes

* **pipeline:** name the rerun command in the open-findings halt ([cfee7d6](https://github.com/xycu/agent-smith/commit/cfee7d630816ed9d76e737e2cbfcf62e865a884f))

## [0.7.0](https://github.com/xycu/agent-smith/compare/v0.6.0...v0.7.0) (2026-11-06)


### Features

* **automate-manual-checks:** every row, every level, outside the pool (p1) ([907c3f2](https://github.com/xycu/agent-smith/commit/907c3f2e77426ae911456d7277e1fc20ee41211d))
* **automate-manual-checks:** record evidence kind and unproved reasons (p2) ([5e4732a](https://github.com/xycu/agent-smith/commit/5e4732a5ff0a50149d4c1b8d1f6ca29b3c8a4802))
* **automate-manual-checks:** the prompt, and Chrome on by default (p3) ([eb0619b](https://github.com/xycu/agent-smith/commit/eb0619ba791275f46eb8be0d21ec3e6d3acdf611))


### Bug Fixes

* **automate-manual-checks:** document --chrome false in the skill entry and AGENTS.md ([68a3aa7](https://github.com/xycu/agent-smith/commit/68a3aa75596f240382c98ce0aedfb1f12b40a3db))

## [0.6.0](https://github.com/xycu/agent-smith/compare/v0.5.0...v0.6.0) (2026-11-04)


### Features

* **review-open-findings:** add opt-in confirmation review round (p3) ([59b7db8](https://github.com/xycu/agent-smith/commit/59b7db83f2a4d9a42ed85a55537f643cf109acc3))
* **review-open-findings:** parse review findings and log the counts (p1) ([86a78fa](https://github.com/xycu/agent-smith/commit/86a78fa4c5ccef7dc3694b23920242120428130b))
* **review-open-findings:** route reviews on open findings (p2) ([5d90c95](https://github.com/xycu/agent-smith/commit/5d90c957317cfa5442043b0c88c969158de37e5f))


### Bug Fixes

* **review-open-findings:** read bold or backticked Decision words and the **Severity:** label ([5bae57f](https://github.com/xycu/agent-smith/commit/5bae57ffc33668f0d31cbc45e214c6fd85064517))

## [0.5.0](https://github.com/xycu/agent-smith/compare/v0.4.1...v0.5.0) (2026-11-04)


### ⚠ BREAKING CHANGES

* **worktree-step-commits:** a run started in the main checkout halts at init; set { "isolation": { "require": false } } in the project override to keep the old behaviour.

### Features

* **worktree-step-commits:** cheaper first implement attempt (p5) ([1cf0004](https://github.com/xycu/agent-smith/commit/1cf0004a38adf921217e886ed46547b106e35a3a))
* **worktree-step-commits:** failed-step rollback (p4) ([9a31a68](https://github.com/xycu/agent-smith/commit/9a31a68fc1b00cc1e2c2d706cc16ed07b4fbf9c7))
* **worktree-step-commits:** opus/medium rung and renumbering (p1) ([98605ce](https://github.com/xycu/agent-smith/commit/98605ce36560c62da42e47c55b6b764dceeacbaf))
* **worktree-step-commits:** per-step commits (p3) ([c720b00](https://github.com/xycu/agent-smith/commit/c720b00e73609d6a1914ec83c92b9f18f3ffea75))
* **worktree-step-commits:** run isolation gate (p2) ([edb2ec1](https://github.com/xycu/agent-smith/commit/edb2ec142aef5c812fc6b8b7355c1f8408eeb7d5))


### Bug Fixes

* **worktree-step-commits:** keep interactive escalation, run token in side ref, startSha halt, net cheap drop ([f864d1e](https://github.com/xycu/agent-smith/commit/f864d1efc9735473cd8cbae5dcfab17faaf9d43a))
* **worktree-step-commits:** rollback ref namespace, undo on router error, state before file times ([97bbdd3](https://github.com/xycu/agent-smith/commit/97bbdd392b5000be3bc11e2c7af04b74e8ad7139))

## [0.4.1](https://github.com/xycu/agent-smith/compare/v0.4.0...v0.4.1) (2026-11-02)


### Performance Improvements

* **pipeline:** keep subagent replies short and drop unread reply text ([3fc1592](https://github.com/xycu/agent-smith/commit/3fc1592b0d42793752237dc4820f43d94fb4db25))

## [0.4.0](https://github.com/xycu/agent-smith/compare/v0.3.0...v0.4.0) (2026-11-02)


### Features

* **orchestrator-anti-stall:** anti-stall rules in SKILL.md (p1) ([26de3ee](https://github.com/xycu/agent-smith/commit/26de3ee1bc7dd96dac56c6e134a3c9e78a77ad46))


### Bug Fixes

* **orchestrator-anti-stall:** scope rules 4 and 5 to the whole run ([384705e](https://github.com/xycu/agent-smith/commit/384705ed30bbc0ad85e4ffe44ef704d3b6b4d103))

## [0.3.0](https://github.com/xycu/agent-smith/compare/v0.2.0...v0.3.0) (2026-11-02)


### Features

* **managed-agent-patterns:** opt-in advisor and ADR-009 (p3) ([bf96928](https://github.com/xycu/agent-smith/commit/bf96928de37b741b90b5444aa6eb59c4ade6d654))
* **managed-agent-patterns:** run provenance (p1) ([6b337e2](https://github.com/xycu/agent-smith/commit/6b337e2591262b6ec8066bade5298230857db108))
* **managed-agent-patterns:** tool-restricted step agents (p2) ([c4935d6](https://github.com/xycu/agent-smith/commit/c4935d68f0c65e8df2532dfda782dd6135464ccc))

## [0.2.0](https://github.com/xycu/agent-smith/compare/v0.1.0...v0.2.0) (2026-11-02)


### Features

* **release:** add release-please pipeline and Semantic Versioning (p3) ([28a6a6d](https://github.com/xycu/agent-smith/commit/28a6a6dd9bfdc8edadac211a1a72a9fe192e909e))

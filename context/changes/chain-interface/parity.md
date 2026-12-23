# Routing parity

Compared the git archive export of `750e5e5295cc2a291e9995a4e5bfa3eaaa365e81` with the candidate using Node.js v24.19.0. All eight runs matched. The comparison checks the merged plugin policy and every JSON response and run log after init, each next and status. Steps use simulated results and fresh files. Archive runs stop at the real archive dispatch after the local pre-archive commit. Budget runs use a one-step limit.

| Chain | Rigor | Templates, outcomes and terminal action | Result |
| --- | --- | --- | --- |
| 10x | lean | plan → plan-review:SOUND → implement → impl-review:APPROVED → done | Match |
| 10x | standard | plan:orchestrator-error → plan:failed → plan → plan-review:RETHINK → plan-revise → plan-review:REVISE → plan-revise → plan-review:SOUND → implement → impl-review:NEEDS ATTENTION → fix → impl-review:REJECTED → fix → impl-review:APPROVED → done | Match |
| 10x | thorough | research → plan → plan-review:SOUND → implement → impl-review:APPROVED → archive | Match |
| openspec | lean | os-propose → os-apply → os-verify:PASS → done | Match |
| openspec | standard | os-propose:failed → os-propose → os-apply → os-verify:FAIL → os-apply-fix → os-verify:PASS WITH WARNINGS → done | Match |
| openspec | thorough | os-propose → os-apply → os-verify:PASS → archive | Match |
| 10x | lean | plan → halt | Match |
| openspec | lean | os-propose → halt | Match |

The only normalized values are scratch project roots, dispatch and completion times, retry and skip times, positive file modification times and the pre-archive commit ID in the archive result and reason. Provenance hashes in metadata are outside the comparison. The prompt references did not require path substitutions. No differences remained.

To repeat, run `node context/changes/chain-interface/parity.mjs <baseline-export> .` in the candidate checkout.

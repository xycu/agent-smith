# Test titles after the split

Compared the registrations at `750e5e5295cc2a291e9995a4e5bfa3eaaa365e81` and Phase 1 in `shared/test`, both skill test directories and `tools/test/live-kpi-workflow.test.mjs`. Other tooling tests were unchanged.

A Node 24 module hook replaced `node:test` during discovery, recording each test name and expanding describe callbacks and fixture loops without executing test bodies. Each baseline occurrence consumed one exact match from the new list, including duplicate titles. The covering tests ran separately with the real test runner. The two opt-in GitHub tests remain registered and skipped locally.

| Baseline | After split | Exact matches | Missing | Added |
| ---: | ---: | ---: | ---: | ---: |
| 2363 | 2378 | 2363 | 0 | 15 |

## Additional registrations

- 10x: fresh setup runs the locked bun command for bun@1.2.0 before readiness
- 10x: fresh setup runs the locked npm command for npm-shrinkwrap.json before readiness
- 10x: fresh setup runs the locked yarn command for 1.22.22 before readiness
- SIGINT: setup retains its lock through project process-group termination and can retry (openspec)
- SIGTERM: setup retains its lock through project process-group termination and can retry (openspec)
- configured Git deadline returns failure JSON before the outer helper deadline (openspec)
- fresh setup rejects a stale or divergent start without mutating the checkout (openspec)
- nested projects install at the nearest locked package root but run readiness in the selected root (openspec)
- openspec: fresh setup runs the locked bun command for bun.lockb before readiness
- openspec: fresh setup runs the locked npm command for npm@10.2.0 before readiness
- openspec: fresh setup runs the locked pnpm command for pnpm@9.0.0 before readiness
- openspec: fresh setup runs the locked yarn command for yarn@4.3.1+sha224.abc before readiness
- setup checks dependency links both after install and before retry, then requires ignored artifacts (openspec)
- setup deadline: setup retains its lock through project process-group termination and can retry (openspec)
- transcript counts each attributed message once for archive with children=false

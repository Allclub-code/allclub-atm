# Project Renaissance • 2.0.0 • Goldtide

## Baseline audit

- [x] Verify Allclub-code/allclub-atm main at 5d81ef83. No existing V2 branch.
- [x] Inventory public campus chooser, Main and West campus screens, member cash, goals, transfers, history, rewards, lottery, photo, leaderboard, loans, bills, missions, store, physical barcode, teller and merchant workstations, coach payroll, reports and developer console including recovery, challenge, bulk, emergency and feature controls. Keep original entry points for continuity.
- [x] Integrate d333f42 scanner and session work with current organization configuration. All five existing checks passed.
- [x] Inspect the linked Supabase project without changing it. The deployed allclub-secure v2 function uses V6 security, opaque expiring sessions, rate and PIN RPCs and version-checked updates to one club_state record. All five public tables have RLS enabled. The reviewed tables deny anon reads and updates, and all three V6 RPCs deny anon execute. Security advisor reported five informational deny-by-default tables without policies. Performance advisor returned no findings. A read-only aggregate found all members have hashes and nonnegative cent-precise account balances. This does not prove historical reconciliation.
- [x] Identify risks. Duplicated campus scripts, client-side legacy handlers overridden at runtime, developer whole-document updates, polling, browser prompts, bounded transaction lists, shared staff credentials, single-row contention and no durable financial request journal. Legacy and V2 should never be considered interchangeable security boundaries.
- [x] Verify additive ledger and isolated migration.
- [x] Build and exercise the new server and portals in Cloud staging.
- [x] Sweep desktop and phone layouts, run automated accessibility checks, verify offline navigation, create protected recovery snapshots and test one-time activation.
- [ ] Rehearse with approved staging infrastructure and review production authorization.

## Open release work

- [ ] Rehearse migration and recovery against an approved isolated Supabase clone. Compare each source account and history with an independently trusted backup. Validate real RPC grants, Edge routing, advisers, hosted scheduling and the full rollback procedure.
- [ ] Finish classic parity and gateway policy alignment. Card camera sign-in, existing payroll, loans, lottery, rewards, interest, missions, point marketplace and several developer tools remain available through the classic entry points. V6 has its own permission system, bounded histories and retry behavior.
- [ ] Validate a supported integration contract with The Pack. The official site can be requested in a sandboxed frame. Authenticated account linking, targeted chat routing and provider delivery remain unverified. Local support tickets are independent.
- [ ] Validate production performance, server-side history pagination and protected Realtime updates. The current build uses mutation responses, explicit refresh and refresh on return to the foreground. No private state is published to a public channel. Browser alerts require a live session.
- [ ] Expand cross-portal search, per-card controls for multiple simultaneous active cards, individual report templates and full deployment/version automation. The current dashboard includes organization totals, service switches, activity search, member lookup and sales and reconciliation exports.
- [ ] Complete manual WCAG 2.2 AA checks, browser install and update testing, physical scanning and Letter printer tests on school hardware. Verify clock, time-zone and schedule expectations with the school.
- [ ] Review the exact deployment diff, backup retention and production release with the owner. Get approval before production changes.

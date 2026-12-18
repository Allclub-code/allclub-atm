# Project Renaissance • 2.0.0 • Goldtide

## Baseline audit

- [x] Verify Allclub-code/allclub-atm main at 5d81ef83. No existing V2 branch.
- [x] Inventory public campus chooser, Main and West campus screens, member cash, goals, transfers, history, rewards, lottery, photo, leaderboard, loans, bills, missions, store, physical barcode, teller and merchant workstations, coach payroll, reports and developer console including recovery, challenge, bulk, emergency and feature controls. Keep original entry points for continuity.
- [x] Integrate d333f42 scanner and session work with current organization configuration. All five existing checks passed.
- [x] Inspect the linked Supabase project without changing it. The deployed allclub-secure v2 function uses V6 security, opaque expiring sessions, rate and PIN RPCs and version-checked updates to one club_state record. All five public tables have RLS enabled. The reviewed tables deny anon reads and updates, and all three V6 RPCs deny anon execute. Security advisor reported five informational deny-by-default tables without policies. Performance advisor returned no findings. A read-only aggregate found all members have hashes and nonnegative cent-precise account balances. This does not prove historical reconciliation.
- [x] Identify risks. Duplicated campus scripts, client-side legacy handlers overridden at runtime, developer whole-document updates, polling, browser prompts, bounded transaction lists, shared staff credentials, single-row contention and no durable financial request journal. Legacy and V2 should never be considered interchangeable security boundaries.
- [x] Verify additive ledger and isolated migration.
- [ ] Build and test new server and portals.
- [ ] Verify responsive layouts, accessibility, offline behavior and recovery.
- [ ] Rehearse with approved staging infrastructure and review production authorization.

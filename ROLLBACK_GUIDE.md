# Recovery before rollout

Keep the previous Pages deployment, matching allclub-secure bundle, database backup, verified member counts and totals, and the exact migration and Git revisions together in owner-only storage. Test recovery on another isolated project. No deploy until the owner approves.

1. Freeze writes at both gateways, stop scheduled jobs and record last confirmed request IDs. Revoke V2 sessions. Preserve a fresh encrypted snapshot including journal, orders, disputes and audit.
2. Compare each member and account with the journal. Investigate differences before reopening. Never replay an uncertain payment with a new key.
3. Restore the previous Pages artifact and gateway while frozen. The migration keeps V6 fields intact. Keep the journal and trigger active to capture later V6 updates. Do not discard post-cutover balances, locks or history, or restore an older database over new transactions.
4. If data recovery is needed, restore into isolation, compare versions, resolve each intervening operation and obtain owner approval for the reviewed correction. Check PIN verification, lock behavior, both campuses and reports before reopening. Use compensating entries, never delete journal rows.

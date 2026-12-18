# Data model

## Compatibility boundary

The existing `public.club_state` row with ID `main` contains both campuses. It remains the canonical source of V6 member numbers, PIN verifiers, account balances, histories, coach roster, card digests, locks and feature switches. Existing numeric and ACC-prefixed IDs are accepted. V2 adds fields to individual profiles without renaming existing ones. The standalone historical members and app_state tables are untouched.

The private `renaissance` schema has RLS and no browser policies. All requests flow through the service-only invoker RPC `public.renaissance_server`. Never add this schema to exposed API schemas.

| Table | Purpose |
| --- | --- |
| activation | Single opening revision and digest after owner verification |
| private_state | V2 service data including named staff, campus grants, tickets, classes, orders, stock, drawers, notes and approvals. Stored separately so classic saves cannot replace it |
| journal | Unique request UUID, unique revision, actor, campus, action, request fingerprint and summary receipt |
| lines | Signed whole cents per journal and account with an account index |
| sessions | SHA-256 token digest, identity and credential proof, indexed expiry |
| events | Timestamped security events without raw submissions |
| snapshots | Owner recovery copies of both state documents, including sensitive verifiers. Access restricted to trusted database operators |

## Posting and recovery

A state-changing V2 request is checked against the current identity, campus, lock state, permissions and feature switches. The server calculates amounts in integer cents. Under a PostgreSQL row lock the RPC checks session expiry, replay and revision, then writes the state and private extension together. A trigger computes exact numeric differences for every checking and savings wallet. Positive entries increase the member liability, negative entries reduce it. External flows post the opposite amount to the school clearing account. Each journal sums to zero. Nonfinancial requests may have zero lines. A failed trigger rolls back the entire change. A replay returns the original receipt when the actor and fingerprint match.

Legacy writes after activation have a generated journal ID and legacy actor. They lack V2 client request keys. Goals are earmarked amounts outside checking and savings, and post through clearing. Points, classroom attendance and drawer counts are separate measures. Reconciliation recomputes member wallet totals from lines and reports imbalanced journals and account discrepancies. Compensating entries preserve earlier postings.

## Limits

State updates serialize at the school row. Campus data is partitioned by application keys. The current design preserves compatibility for a small school but needs load tests before expansion. Profiles include 24 recent transactions and server spending totals. History views request additional revision-bound batches of up to 96 entries and display 12 at a time. The V6 gateway can truncate its historical lists. Keep independent backups and reconcile before relying on legacy statements.

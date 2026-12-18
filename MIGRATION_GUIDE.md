# Ledger migration and verification

Use an isolated PostgreSQL 17 or Supabase staging database first. The Cloud preview already has synthetic data. This guide is for the release operator. No production changes are authorized.

1. Inventory both campus counts, exact member IDs, permissions, PIN verifier coverage, cards, goals, balances, history and archived accounts. Store the signed-off comparison privately. Never copy identifiable student information to the preview or repository.
2. Preserve a complete encrypted backup outside the database, the original gateway source and Pages revision. Test restoration in isolation. Read [rollback](ROLLBACK_GUIDE.md).
3. On an authorized staging clone with the V6 schema, check PostgreSQL, pgcrypto, service_role grants, versioned club_state and the V6 PIN and rate RPCs. Keep the renaissance schema private. The test baseline SQL is only for throwaway local clusters.
4. Review the complete migration in [supabase/migrations](supabase/migrations). Run it once in the authorized staging SQL editor. It installs an inactive trigger, private tables and a service-only function. Its transaction does not rewrite anyone’s balance. Do not grant browser access.
5. Quiesce both gateways and all jobs. As the database owner, inspect the opening summary.

```sql
select renaissance.preflight();
```

The result contains a revision, member count, checking cents, savings cents and a digest of the sorted account amounts. Compare with the independently approved backup. In the secure database environment, compare every key and wallet too.

```sql
select account, cents
from public.club_state s cross join lateral renaissance.accounts(s.data)
where s.id = 'main'
order by account;
```

6. Stop on missing hashes, ambiguous numeric IDs, unsupported balances, permission drift, incomplete history or any mismatch. Never round, discard or rewrite records to force the comparison to pass.
7. After approval, submit the exact reviewed summary JSON as the argument to `renaissance.activate` in one owner transaction. Do not substitute a freshly computed summary. Hold writes until validation finishes. Example for the SQL editor, replacing the quoted placeholder with the approved object before executing.

```sql
begin;
select renaissance.activate($approved$REPLACE_WITH_APPROVED_JSON$approved$::jsonb);
select renaissance.checks();
rollback;
```

The example is a rollback rehearsal. The approved cutover transaction uses commit only after a successful rehearsal and matching counts. Activation takes the row lock, rechecks the digest and revision, preserves an opening snapshot and posts offsetting clearing lines. It refuses a second opening. Confirm the checks return active true, no mismatches and zero imbalances. Independently compare source histories and credentials after activation. No data cleanup is part of this procedure.

8. Run isolated authentication, authorization, duplicate payment, legacy update, inventory, archive and recovery drills. Re-run security and performance advisors against that environment. Actual production execution remains subject to separate owner approval.

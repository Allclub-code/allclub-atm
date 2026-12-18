# Staging and deployment

## Current release status

The private preview runs on the Cloud computer with generated accounts, a disposable PostgreSQL database and a static server. The bank module is shared with the Edge Function. This verifies neither the hosted Supabase gateway nor the production deployment. The preview server, database bootstrap and test directory are never a deployment target.

## Release operator checklist

1. In GitHub compare `v2-development` with the approved main revision. Review [open work](V2_ROADMAP.md), the [test report](TEST_REPORT.md), [security](SECURITY.md) and [rollback](ROLLBACK_GUIDE.md). Do not switch the live Pages source.
2. Use an authorized, isolated staging environment with the V6 schema, hashed synthetic credentials and both campuses. Follow the [migration guide](MIGRATION_GUIDE.md). Never use the production project for a dry run.
3. In Supabase Edge Functions create a separate `renaissance` function from both files in `supabase/functions/renaissance`. The entry point is `index.ts`. Retain the original allclub-secure deployment. The new function uses its own opaque session authentication. Apply the verify_jwt setting in supabase/config.toml to this function alone. Confirm every protected operation rejects missing or expired sessions. The service role is available inside the function only.
4. Configure ACCU_ORIGIN to the exact staging origin with no path. Use the staging project URL and its publishable key in bank.js and allow that origin in index.html’s connect policy. If classic routes are enabled, isolate their backend URLs and keys as well. Disable those routes in staging if that is impossible.
5. For unattended billing, store a separate random secret of at least 32 characters as ACCU_JOB_SECRET. Set a Supabase Cron job to POST to the function hourly with an empty JSON object, no browser Origin header, and that secret supplied securely from Vault in the x-accu-billing header. Never paste secret values into GitHub or store them in job SQL. If no scheduler is configured, developers can run **Process due payments** by campus. Test both methods and monitor failures. No job was installed by this branch.
6. Stage the static files on a separate HTTPS site under the intended Pages path. Include the assets directory, manifest, service worker, offline page, allclub-barcode.js, bank.js, bank.css, workstation.js and index.html. To enable classic services include the existing companion HTML, scripts, styles and images. Do not publish test harnesses, migrations, private keys, or backups in a deployment artifact. The school client requires no build.
7. Test on actual school Chromebooks, phones and tablets. Check card scanner and printer, statements, account recovery, The Pack sign-in behavior, notification permission, portal isolation, bad networks, lock and session invalidation, and accessibility. Confirm no billing or duplicate write occurs during a retry. Reconcile and restore an independent backup in isolation.
8. Obtain explicit production approval after those checks and before changing production data, Edge Functions, secrets, jobs or Pages. Record an approved release tag, gateway checksums, asset cache version, opening revision and rollback owner. Deploy under a write freeze, verify both campuses and reconciliation, then reopen. Roll back on any discrepancy.

The private Cloud preview can restart with fresh synthetic data after wake. It is intended for owner review only.

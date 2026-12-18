# All Club Credit Union 2.0.0

![All Club Credit Union](assets/all-club-credit-union.svg)

**Project Renaissance · Goldtide · Development branch**

ACCU is a school banking simulation. All balances, payments and cards are for classroom use. Never enter real financial information.

## Start here

The private Cloud preview uses an isolated PostgreSQL database and a sample member. Choose **Preview** to try the teller, coach, seller or developer portal. On small screens, use **Sign out** in the menu. Sample data can reset whenever the preview restarts. Nothing in this preview connects to production banking.

The GitHub Pages entry point is `index.html`. It expects a separately deployed Supabase gateway and an approved opening reconciliation. Production does not contain a demo login. **Do not replace the live Pages branch with this one yet.** No terminal or package installation is needed for school users.

- [Member manual](MEMBER_MANUAL.md) · [Staff manual](STAFF_MANUAL.md) · [Administrator manual](ADMIN_MANUAL.md)
- [Progress and remaining work](V2_ROADMAP.md) · [Tests](TEST_REPORT.md) · [Changes](CHANGELOG.md)
- [Data model](DATABASE_SCHEMA.md) · [Security](SECURITY.md) · [Migration](MIGRATION_GUIDE.md)
- [Deployment](DEPLOYMENT_GUIDE.md) · [Rollback](ROLLBACK_GUIDE.md)

## Layout

The shared interface lives in `bank.js` and `bank.css`. Staff screens load on demand from `workstation.js`. Assets and routes are relative to support GitHub Pages subdirectories. The service worker has a static resource allowlist and never queues payments. Classic workflows remain in `classic.html`, `main-campus.html`, `west-campus.html` and `dev.html`. The original server function remains deployed separately.

The V2 Edge Function and its domain logic live in `supabase/functions/renaissance`. Only the server reads the full V6-compatible state. The database serializes and reconciles financial changes. The staging-only Node harness uses the same domain module and PostgreSQL migration with locally generated credentials.

## Identity

The folded A combines navy and burgundy. [Vector logo](assets/all-club-credit-union.svg) · [Transparent PNG](assets/all-club-credit-union.png) · [Standalone mark](assets/accu.svg). Manrope and Lucide licenses are included under `assets`.

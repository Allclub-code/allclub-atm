# Verification report

Tested application revision `8c4651c38139c938e91a414c8800664d3f8f79dd`, based on main `5d81ef83f82b1fce847e6f769cd2ff0f15da156d`. Node 24.22.3, PostgreSQL 17.12 with pgcrypto, Chromium, Playwright and axe-core ran in isolated Cloud staging. All 22 automated test cases passed. Deno 2.9.9 also type-checked the Edge Function entry point.

| Suite | Cases | Observed passing checks |
| --- | ---: | --- |
| Legacy scanner and client | 5 | Camera cleanup and focus, logout races, uncertain writes, timeout and operation override |
| Staging migration | 1 | Incorrect approval rejection, exact cents, source preservation, one-time opening, service boundary, legacy posting and reconciliation |
| Banking domain and PostgreSQL | 10 | Authentication, throttling, membership, teller and owner grants, revocation, campus isolation, deposits, bulk, withdrawals, independent approvals, cents, overdraft, competing requests, inter-campus payment, duplicate replay, limits, stock, checkout, refund, goals, bills, support privacy, card issuance, verification, snapshots, scheduled job authorization, repeat runs, owner search, individual cards, revision-bound pagination and ledger reconciliation |
| Static route compatibility | 1 | Mocked Pages subpath and public responses, production login without a demo, both campus entries, developer entry, masked resets |
| Browser journeys | 5 | Keyboard navigation, 320–1440px layout sweep, light and dark, high contrast selection, member transactions, checkout and refund request, staff navigation, teller posting, printable card SVG, statement print content, CSV download, coach reply, activity search, snapshot and offline navigation |

The dashboard axe scan reported no violations for the selected WCAG A and AA tags. Staff page width checks ran at 360 pixels. Browser tests inspected printable markup and intercepted the print command. No physical card or real printer was used. Screenshots were also inspected at 390, 1024 and 1440 pixels.

## Reproduction for maintainers

The school app needs no local tools. For engineering tests only, use a dedicated disposable PostgreSQL 17 cluster bound to a private Unix socket. Create the three test roles with the first three role statements in tests/staging/baseline.sql. Do not run baseline.sql on Supabase. The harness creates fresh random databases with the remaining baseline and committed migration. It supplies synthetic identities and a local rate limiter.

Use the pinned dependencies in tests/staging/package-lock.json and an installed Chromium. Set PGHOST to the test socket directory, CHROMIUM to the executable if needed, and start tests/staging/server.mjs with Node. Use a clean simulation for each full run. Set STAGE_URL if serving somewhere other than localhost port 3000. Run from the repository root.

```sh
node --test tests/*.cjs tests/staging/*.test.*
deno check supabase/functions/renaissance/index.ts
```

## Limits

No live members, balances, PINs or orders were used in tests. The existing Supabase service was inspected read-only. Its V6 RPCs, full production authorization, hosted V2 Edge routing, Cron, backup restoration, The Pack sign-in, browser notification delivery, real hardware, all classic workflows and large-scale performance need separate verification. A passing automated scan does not establish WCAG conformance. No production release is authorized by this report.

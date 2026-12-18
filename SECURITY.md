# Security and reporting

Report a suspected disclosure privately to the school owner. Include the time, portal and request reference. Never post student records, session tokens, PINs, hashes, service keys, screenshots of active barcodes or database dumps in public issues.

## Controls

- The browser has only the publishable project key. The Edge Function reads its privileged key from Supabase environment variables. Use one allowed origin for each environment, short-lived opaque sessions and fresh server permission checks. CORS is supplemental.
- V2 uses the V6 PIN verification and hashing RPCs and existing developer PBKDF2 verifier. Tokens stay in memory. Their database digests expire after 45 minutes. Password changes, account locks and owner revocation invalidate access. Login and sensitive operations have server rate limits. Staging uses generated synthetic identities.
- The server limits member responses to the signed-in account. Campus directory, staff notes, tickets, inventories, controls and diagnostics are separately authorized. Prefer named staff and remove shared access once replacements have been verified.
- Raw card codes are generated on the server, returned once for printing, and stored as digests. They begin with AC5 and are unusable as payment-network numbers. Close the print screen after use and protect printed copies.
- V2 uses escaped user content, a restrictive page policy and a no-referrer sandbox for The Pack. The browser opens the official Pack site only on request. There is no automatic exchange of banking data, credentials or account identity. Ticket history stays in ACCU.
- A protected snapshot includes credential verifiers. It is a recovery aid within the same database. Keep a separate encrypted independent backup and control retention. Never give browser roles direct access to private tables or the service RPC.

## Before public use

Confirm the Edge proxy supplies a trustworthy client IP, configure secret rotation, review school data retention and named staff permissions, and rehearse recovery. Classic V6 login, state projections, feature rules and developer saves are independent of V2 grants. Restrict or upgrade the legacy gateway before relying on tighter V2-only rules. In particular V6 understands only Main and West. Do not create additional live campuses while that code can still serve them. Test for stale reads, concurrent changes, malformed imported data, browser session restoration, accessibility and cross-campus privacy. Do not send untrusted text to support that contains PINs, tokens or private financial details.

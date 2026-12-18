# Owner and developer guide

Use the Developer portal for the selected campus. The organization summary spans campuses. Opening a new campus signs you out. The security boundary is the server.

1. Review **System activity** before operations. Check the ledger, revision, account mismatches, security events and recent journal. Search by actor, event or reference. Use Refresh for a current reading and export audit records when required.
2. Create named staff by role and campus. Verify each account, review grants, and then decide whether to require named staff. Disabled controls are scoped as labeled. Shared accounts weaken individual attribution. Revoke sessions or disable a named login when access ends.
3. Create and edit members under **Members**. Suspend, archive or restore with confirmation. Archiving retains the balance and history. Use the account-wide card lock for an incident or use Status on an individual card to pause, resume or revoke it. Revocation is permanent. Review recovery requests in the support queue.
4. Use **Service controls** to pause a campus, the bank or an individual feature. Communicate changes through announcements. If a job is not configured, run **Process due payments** for each campus and review failures. Never bypass reconciliation to clear a discrepancy.
5. Create a recovery snapshot before high-impact administration. The list contains timestamps and revisions. Only a database operator can retrieve a protected snapshot. Test restoration with the independent backup in an isolated environment. Direct browser replacement of the database is intentionally unavailable.
6. Add campuses only after all legacy paths understand the new campus or are isolated. The legacy system is limited to Main and West.

Global search in the command center looks across campuses for member names, transaction references, tickets, products and orders. Results are limited to 60. The new interface also supports same-campus search, dashboard totals, system activity, selected feature switches and role grants. Classic-only operations, managed backups, job configuration, deployment permissions and incident recovery require the appropriate school owner or database operator. See SECURITY.md and ROLLBACK_GUIDE.md.

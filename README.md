# All Club Credit Union

![All Club Credit Union](assets/all-club-credit-union.svg)

[Open campus banking](https://allclub-code.github.io/allclub-atm/?v=renaissance) · Project Renaissance · Goldtide

All Club is a school banking simulation. Use your school-issued credentials and fictional funds only.

Choose your assigned campus, then open Member banking, Teller workstation, School store or Coach portal. The developer console has its own sign-in. A campus status comes from the existing public availability check.

## Member overview

Select Checking or Savings to open the matching history. The eye hides amounts on the overview. Open the menu on a small screen to reach Banking, Transactions, Pay members, My card, Savings goals, Insights, Rewards, Club Lab, Alerts and Settings. Sign out before leaving a shared device.

The spending chart groups outgoing entries from the available transaction history by type. It excludes points, transfers between your accounts, goals and adjustments. The bill planner lists active bills. The overview appearance switch offers light, dark and high contrast. The original campus forms retain their light palette.

## Website release

GitHub Pages serves this branch. The website uses the existing allclub-secure gateway and campus permissions. This release changes presentation and navigation only. No SQL, new Edge Function, credential changes, or data conversion are part of this rollout. The separate [development branch](https://github.com/Allclub-code/allclub-atm/tree/v2-development) contains the proposed ledger, migration guides and isolated test report.

### Recovery

The [pre-release tag](https://github.com/Allclub-code/allclub-atm/tree/backup-before-renaissance-5d81ef8) records the exact prior website at 5d81ef8. To roll back in GitHub, restore the previous index.html, main-campus.html, west-campus.html and dev.html from the tag in a new branch. Review the four files and merge the restoration into main. The added assets and styles can remain unreferenced. No database rollback is needed. Check Pages deployment, both campus status indicators and the role screens after reverting.

### Release verification

Before publishing, Chromium loaded both campus routes with synthetic, intercepted responses. The checks covered all eleven member destinations, transfer and payment form navigation, example balances, transaction details, spending, appearance controls, form retention during refresh, logout, staff dashboards, developer sign-in display and screen widths from 320 to 1366 pixels. Separate tests covered unavailable service, a paused campus and rejected credentials. Automated accessibility scans covered the campus chooser, role chooser, member sign-in, overview and banking forms. These checks do not establish full accessibility compliance. They did not submit real credentials or post transactions.

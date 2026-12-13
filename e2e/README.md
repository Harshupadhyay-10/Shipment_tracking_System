# End-to-end tests

Playwright suite for GoBetween Tracker. It covers the REST API, security controls and the React UI, and it runs against the real Express server and the real React client. Only the database is swapped: each test run gets a fresh in-memory MongoDB.

**116 tests, about 20 seconds locally.** They run on every push and pull request in [GitHub Actions](../.github/workflows/e2e.yml).

## Run it

```bash
npm ci --prefix server && npm ci --prefix client   # app dependencies
cd e2e
npm ci
npx playwright install chromium
npm test                    # everything
npm run test:api            # API, auth and security only (no browser)
npm run test:ui             # browser tests, desktop + mobile
npm run report              # open the HTML report
```

No `.env`, database or accounts are needed. Playwright starts the servers itself.

## What is covered

| Project    | Folder            | What it checks                                                                              |
| ---------- | ----------------- | ------------------------------------------------------------------------------------------- |
| `api`      | `tests/api`       | Shipment lifecycle, tracking number format, public data exposure, employee management, a role × endpoint access-control matrix, JWT tampering |
| `auth`     | `tests/auth`      | Signup validation and boundaries, duplicate emails, privilege escalation at signup, login, user enumeration |
| `security` | `tests/security`  | Account lockout after 5 failed logins, one-time admin setup, rate limiting (10 per 15 min)   |
| `chromium` | `tests/ui`        | Tracking page, signup/login/logout, route guards, admin dashboard (create, edit, status changes, Excel export, employees), employee dashboard, axe accessibility scans |
| `mobile`   | `tests/ui` `@mobile` | Key customer journeys on a Pixel 7 viewport                                              |

## How it is built

- **Isolated servers.** `scripts/start-api.cjs` boots `server/server.js` on top of `mongodb-memory-server`. Four API instances run side by side. The login rate limiter is per-process, so the suites that spend login attempts cannot starve each other. Servers are never reused, so a test can never reach a developer's real database.
- **Setup projects** (`tests/*.setup.ts`) create the one-time admin and an employee, then save their sessions. Browser tests start already logged in through `storageState`, without a UI login each time.
- **Page Object Model** in `pages/` for the screens. **Typed API client** in `support/api.ts` for seeding data and for the API tests.
- **Custom fixtures** (`support/fixtures.ts`, `support/ui.ts`) provide `adminApi`, `employeeApi`, a freshly registered `customer`, and page objects.
- **Network control.** The third-party India Post pincode API is stubbed in every browser test. Other tests use `page.route` for server errors and slow responses.
- **Data-driven tests** for required fields, transport modes and the access-control matrix.
- **Accessibility** with `@axe-core/playwright` against WCAG 2.1 A/AA. Results are attached to the report.
- **CI evidence.** Failures keep their trace, screenshot and video. The HTML report is uploaded as an artifact, and JUnit XML is written for CI dashboards.

## Bugs found

All 8 bugs below are **fixed**, and each issue was closed by the fix PR. The tests that first caught them (tagged `@known-bug` and wrapped in `test.fail()` until then) now run as ordinary regression tests. The fix for BUG-01 also removed an invalid `Pending` option from the employee dashboard's status dropdown, which a new test now covers.

| ID     | Severity | Area     | Bug                                                                                                                                       | Test |
| ------ | -------- | -------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ---- |
| [BUG-01](https://github.com/Harshupadhyay-10/Shipment_tracking_System/issues/2) | High     | API + UI | The status allow-list in `shipmentController.js` still says `Pending`, not `Booked`. The admin dropdown offers "Booked", the API rejects it with 400, and the admin sees "Failed to update status". | `api/shipments.spec.ts`, `ui/admin-dashboard.spec.ts` |
| [BUG-02](https://github.com/Harshupadhyay-10/Shipment_tracking_System/issues/3) | Medium   | API      | `Pending` passes the allow-list but fails the Mongoose enum, so the API returns 500, not 400.                                             | `api/shipments.spec.ts` |
| [BUG-03](https://github.com/Harshupadhyay-10/Shipment_tracking_System/issues/4) | Medium   | API      | `POST /auth/setup-admin` without a password crashes on `password.length` and returns 500, not 400.                                        | `security/hardening.spec.ts` |
| [BUG-04](https://github.com/Harshupadhyay-10/Shipment_tracking_System/issues/5) | Low      | API      | Creating a shipment with an unknown `mode` returns 500, not 400.                                                                         | `api/shipments.spec.ts` |
| [BUG-05](https://github.com/Harshupadhyay-10/Shipment_tracking_System/issues/6) | Low      | API      | `DELETE /employees/:id` with a malformed id returns 500 (CastError), not 404.                                                             | `api/employees.spec.ts` |
| [BUG-06](https://github.com/Harshupadhyay-10/Shipment_tracking_System/issues/7) | Low      | UI       | The public tracking card shows the "Mode:" line twice.                                                                                    | `ui/tracking.spec.ts` |
| [BUG-07](https://github.com/Harshupadhyay-10/Shipment_tracking_System/issues/8) | Medium   | a11y     | On the login and signup pages, the link in the helper text fails WCAG colour contrast (1.4.3) and is told apart from the text by colour alone (1.4.1). | `ui/tracking.spec.ts` |
| [BUG-08](https://github.com/Harshupadhyay-10/Shipment_tracking_System/issues/9) | Medium   | UI       | After login, employees land on the public tracking page, not on `/employee`. Only admins get redirected.                                  | `ui/auth.spec.ts` |

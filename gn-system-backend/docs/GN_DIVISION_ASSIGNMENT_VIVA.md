# GN Division Assignment — Viva Demo

## Setup

1. Start the backend and frontend using the repository's normal local setup.
2. Load or create test data with at least two `GNDivision` records, active GN officers, and one division without an assigned officer. The demo seed now binds its officers to their division records.
3. Sign in as an administrator and open **Officer Accounts → GN Division Assignments**.

## Demo steps

1. **Register a citizen first.** Choose a division that has no officer. Confirm the read-only field says **No GN officer assigned yet**, complete registration and OTP, then submit a service request. It should show **Waiting for officer**.
2. **Create an officer.** In Officer Accounts, select that existing division first, then enter the officer's full name, email, and initial password. Create the account and confirm the assigned division name/code and Active status appear in the table.
3. **Sign in as the new officer.** Complete the existing email OTP login and open the Officer dashboard. Open Citizens and confirm the citizen registered in step 1 now appears under Portal Accounts; confirm the division request is visible too.
4. **Register in an already assigned division.** Search the actual division by name/code. Point out the officer's read-only name before continuing. Finish registration and OTP, then show the same current officer on the citizen Dashboard and Profile.
5. **Replace the assigned officer.** Admins must use the explicit Replace control (or **Remove from Division**) when a division is occupied. Confirm the previous login is deactivated, the citizen retains the same division, and the new officer sees the division's current citizens.
6. **Check removal/history.** Remove an assigned officer with existing citizen/request history. Confirm the current officer becomes **No GN officer assigned**, the login cannot sign in, and appointments/documents/audit history remain. If the officer has no dependent data, the API reports a permanent deletion instead.

## Verification results

| Scenario | Result | Evidence / limitation |
|---|---|---|
| Division search returns stable division code and assigned officer | Passed | In-memory API integration test |
| Registration follows selected division despite conflicting client officer ID | Previously passed | Earlier in-memory API run; rerun required after replacing the unassigned-registration expectation |
| Citizen registers before officer assignment; profile and officer list update after assignment | Not run | Covered by the revised integration test; MongoDB Memory Server cannot start with current disk space |
| Admin creates a division-assigned GN account and completes OTP login | Not run | Covered by the revised integration test; MongoDB Memory Server cannot start with current disk space |
| Replacing/removing officer updates current visibility and deactivates the old login | Earlier replacement passed; new removal check not run | Revised tests also check login denial, historical preservation, and safe permanent deletion |
| Service request displays waiting status, then becomes assigned after officer creation | Not run | Covered by the revised integration test; MongoDB Memory Server cannot start with current disk space |
| Frontend production build and backend syntax/diagnostics | Passed | Latest frontend build and static diagnostics |
| Krishani Rajapaksha → Pathma correction in the local database | Not verified; no change made | Configured database host was non-local and was not queried; the repository's local memory Mongo instance was unavailable. Exact citizen/officer IDs and division could not be confirmed |

The expanded Jest suite is in `src/__tests__/divisionAssignment.test.js`. MongoDB Memory Server previously passed four earlier scenarios, but after disk space fell to about 48 MB it failed to start before the revised suite could run. The frontend production build and source diagnostics passed; a browser-driven UI walkthrough was not available in this verification pass.

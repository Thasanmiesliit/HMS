# HMS Demo Script (about 12 minutes)

## A. Before you present (10 minutes)
- [ ] PostgreSQL running; backend window shows `Backend running on http://localhost:5000`; frontend window shows `localhost:5173`.
- [ ] Open `http://localhost:5000/api/health` – it must say `ok`.
- [ ] Demo data loaded (README section 3.4) so every page has content.
- [ ] Passwords set (Doctors & Staff → key icon) for one **doctor**, one **nurse**, one **attendant**. Write the emails + passwords on paper.
- [ ] Browser: one normal window (admin) and one private window (other roles). Open **localhost**, not 127.0.0.1. Zoom 100%.
- [ ] Add a test patient name you will type live, e.g. "Nimal Perera", and a phone `077 123 4567`.
- [ ] Close notifications and other tabs. Keep README open as backup.

## B. Walkthrough
**1. Intro (30 s)** – "ABC Hospital HMS: React + TypeScript frontend, Node/Express backend, PostgreSQL. Designed in Figma, role-based, with an audit trail."

**2. Login (30 s)** – Show a wrong password (error is generic). Sign in as admin. Point out: passwords hashed, HttpOnly session cookie, lock after 5 tries.

**3. Top bar (30 s)** – Click the bell: low stock, urgent lab, unpaid invoices. Show the light/dark switch. Type "sar" in the search box (or press Ctrl+K) to show the global search. Point at the name box ("Admin").

**3b. Dashboard (45 s)** – Live counts, sparklines, patient-flow chart, bed occupancy, today's queue, alerts. "Refreshes every 30 s."

**4. Patients (1.5 min)** – Search/filter. **Add New Patient**: type phone `0771234567` → becomes `+94 77 123 4567`; try an invalid number to show validation. Open a patient: **View History**, **Admit Patient** (ward/bed).

**5. Appointments (1.5 min)** – Calendar and doctor schedule. **Schedule Appointment** for a doctor and time. Try the same slot again → refused (no double booking). Try a doctor's day off → refused. Then **Check in**, **Start visit**; show **Reschedule/Cancel**.

**6. Doctors & Staff (1 min)** – Doctor cards, **View profile** (today's timeline, working days). Show Nurses & Staff, Attendance and Leave tabs; mention the key icon sets passwords.

**7. EMR & Lab (1.5 min)** – **Save EMR** with a prescription; **Request Lab Test** → **Collect Sample** → **Enter Result**.

**8. Pharmacy (1 min)** – Low-stock and expiry warnings, **Urgent Reorder**, **Process Prescription**, **Restock**, **Dispose** (cannot dispose more than stock).

**9. Billing (1.5 min)** – **Generate Bill**, **Receive Payment** (part payment, then the rest; overpay is rejected), **View Receipt** → **Save as PDF**.

**10. Reports (45 s)** – Six report cards; **Export Reports** PDF.

**11. Audit Logs (45 s)** – "Everything we just did is recorded": sign-ins, bookings, payments. Filter by user/date. Mention delete actions are themselves logged.

**12. Roles (1.5 min)** – Private window → attendant: only 4 menu items. Type `/billing` in the address bar → blocked. Doctor: no Billing, Reports, Audit; pharmacy view-only.

**13. Security close (30 s)** – Hashed passwords, parameterised SQL (no injection), CSRF/Origin check, role checks in the backend, tested with scripted attacks.

## C. Likely questions
| Question | Answer |
|---|---|
| Why PostgreSQL? | Relational data with foreign keys and transactions (billing, bookings). |
| How are passwords stored? | Salted scrypt hash, never plain text. |
| How do you stop double bookings? | Database check inside a transaction; tested with parallel requests – exactly one succeeds. |
| What if someone edits the URL? | Backend returns 403 for roles without access; the frontend is only a convenience. |
| What would you improve? | HTTPS, automated tests, persistent lockouts, working notifications and search. |
| Is anything not working? | Be honest about what is left: no automated test suite, no HTTPS in development. |

## D. If something breaks
- Blank page / login loop → using `127.0.0.1`; switch to `localhost`.
- "Too many attempts" → restart the backend window (`Ctrl+C`, `node server.js`).
- Data error → check `/api/health`; confirm PostgreSQL is running.
- Last resort → show the README and screenshots, and explain the flow verbally.

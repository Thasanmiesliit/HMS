# ABC Hospital – Hospital Management System (HMS)

A web-based hospital management system built for a university assignment. It lets a hospital manage patients, appointments, doctors and staff, medical records and lab tests, the pharmacy, billing, and reports, with real sign-in, role-based access, and an audit trail. The interface follows a Figma design.

| | |
|---|---|
| **Frontend** | React 19, TypeScript, Vite, React Router 7, anime.js 4 (animations), plain CSS |
| **Backend** | Node.js, Express 5, `pg` (PostgreSQL driver), multer (file uploads) |
| **Database** | PostgreSQL (database name `hms`) |
| **Ports** | Backend `http://localhost:5000`, Frontend `http://localhost:5173` |

---

## 1. Features

| Module | What it does |
|---|---|
| **Login** | Sign in with email/username and password. Passwords are stored as salted scrypt hashes. Sessions use an HttpOnly cookie (8 hours). Five wrong tries lock that account on that device for 15 minutes. |
| **Dashboard** | Live numbers (patients, today's appointments, revenue, lab requests, pharmacy alerts) with 7-day sparklines, patient-flow chart, bed occupancy by ward, today's queue, and alerts. Refreshes every 30 seconds. |
| **Patient Management** | Register, edit, search and filter patients (department, blood group, outpatient/inpatient). Patient chart, history timeline, document upload, admit to a ward/bed, discharge. |
| **Appointments** | Month calendar with busy-day dots, active appointments list with status filters, doctor schedule board for the day, afternoon walk-in slots. Book, reschedule, cancel, check in, start visit, complete. Double-booking and booking on a doctor's day off are refused. |
| **Doctors & Staff** | Doctor cards with today's shift bar, department filter, Nurses & Staff tab, Attendance tab, Leave tab (request/approve/reject). Add/edit members, working days, set a member's password. **Doctor Profile** page with today's schedule timeline, appointments, details, and weekly availability. |
| **EMR & Laboratory** | Save medical records and prescriptions, treatment history, request lab tests, collect samples, enter results. |
| **Pharmacy Inventory** | Stock levels with expiry and low-stock warnings. Add medicine, restock, urgent reorder, dispose, process a prescription (dispense). |
| **Billing & Payments** | Generate bills from consultations, lab tests and pharmacy items; receive full or part payments; printable receipts; collected-so-far progress. |
| **Reports & Analytics** | Six live report cards (patients, finance, pharmacy, appointments, laboratory, staff) with a downloadable PDF for each, plus a combined export. PDFs have a hospital letterhead, summary tiles, charts (bars, donuts, ranked bars), numbered sections, status chips, page numbers, and a contents page in the combined pack. Invoices/receipts and lab results use the same style. |
| **Audit Logs** | Admin-only trail of who did what and when (sign-ins, record views, bookings, payments, stock disposals, …). Filter by user and date; delete all or older-than-2-weeks entries (the deletion itself is logged). |
| **Global search** | The top-bar box (shortcut Ctrl+K or `/`) searches patients, doctors & staff, appointments, medical records, lab tests, medicines and invoices at once, limited to what the signed-in role may open. Use ↑ ↓ Enter; a result opens the right page. |
| **Notification bell** | Live alerts built from the database and filtered by role: low or expired pharmacy stock, urgent lab requests, ready lab results, unpaid invoices, pending leave requests (admin), and today's appointments. Items can be marked as read. |
| **Theme & name** | Light/dark toggle in the top bar (remembered per browser). The signed-in person is shown by role and first name, e.g. *Nurse Emma*, *Dr. Emily*, *Admin Robert*. |
| **Role-based access** | Admin, Doctor, Nurse, Attendant, Staff each see and change only what their role allows (see section 5). |

Other details: Sri Lankan phone-number validation (`+94 77 123 4567`), animated heartbeat banners, entrance animations (respecting the "reduce motion" setting), mobile-friendly layouts.

---

## 2. Project structure

```
HMS/
├── Backend/
│   ├── server.js            Express app: security headers, CORS, sign-in check, role check, activity log, routes
│   ├── db.js                PostgreSQL connection (reads DATABASE_URL from .env)
│   ├── routes/              One file per module (patients, appointments, doctors, staff, emr, lab, pharmacy, billing, reports, dashboard, audit, auth, …)
│   ├── lib/                 Shared code: session.js, access.js (who may do what), activity.js (auto audit log), phone.js, wards.js, …
│   ├── scripts/create-admin.js   Creates (or resets) an administrator account
│   ├── sql/                 Database scripts (see section 3)
│   └── uploads/             Uploaded patient documents (not stored in the database)
├── Frontend/
│   └── src/
│       ├── pages/           One file per page
│       ├── components/      Modals, tables, layout, shared pieces
│       ├── lib/             Helpers: access rules, animation, phone, charts, printing
│       ├── api.ts           All calls to the backend, with types
│       └── index.css        All styling
└── README.md
```

---

## 3. Setup (Windows, PowerShell)

### 3.1 What you need
- **Node.js** 20 or newer (`node -v` to check)
- **PostgreSQL** (the guide uses version 18) and **pgAdmin 4**

### 3.2 Create the database
In pgAdmin: right-click **Databases → Create → Database…**, name it `hms`, and save.

### 3.3 Configure the backend
1. Open `Backend\.env.example`, copy it to a new file called `Backend\.env`.
2. Put your PostgreSQL password into the `DATABASE_URL` line (between `postgres:` and `@`).

### 3.4 Build the tables
Open PowerShell in the `Backend` folder and run the files **in this order** (change the path if your PostgreSQL version differs):

```powershell
cd HMS\Backend
$psql = "C:\Program Files\PostgreSQL\18\bin\psql.exe"
foreach ($f in "00-base","patients","doctors","appointments","emr","pharmacy","billing","team","reports","auth","profile","audit") {
  & $psql -U postgres -d hms -v ON_ERROR_STOP=1 -f "sql/$f.sql"
}
```

You will be asked for your password at each step (or set it once with `$env:PGPASSWORD = "your-password"`).

**Optional demo data** (makes every page look alive, matching the Figma design). Run after the step above:

```powershell
foreach ($f in "patients-demo","appointments-demo","emr-demo","pharmacy-demo","billing-demo","team-demo","reports-demo","dashboard-demo","audit-demo") {
  & $psql -U postgres -d hms -v ON_ERROR_STOP=1 -f "sql/$f.sql"
}
```

> Run each demo file only once. They are written to be safe to repeat, except `audit-demo.sql`, which adds more rows every time.

### 3.5 Install and create the administrator
```powershell
cd HMS\Backend
npm install
node scripts/create-admin.js admin@hospital.com YourStrongPassword1 "Dr. Robert Chen"
cd ..\Frontend
npm install
```

### 3.6 Run it (two PowerShell windows)
```powershell
# Window 1
cd HMS\Backend
node server.js          # "Backend running on http://localhost:5000"

# Window 2
cd HMS\Frontend
npm run dev             # opens at http://localhost:5173
```

Open **http://localhost:5173** (use `localhost`, not `127.0.0.1`) and sign in with the administrator account from step 3.5. To check the backend and database, open `http://localhost:5000/api/health` — you should see `{"ok":true,…}`.

### 3.7 Signing in as other roles
Doctors, nurses, attendants and staff sign in with **their email address** and a password the administrator sets:

1. Sign in as admin → **Doctors & Staff**.
2. On a person's card, click **View profile** to see their email, then click the **key icon** and set a password.
3. Sign out (power icon, top right) and sign in as that person.

Use a separate (private) browser window per role to test several at once.

---

## 4. Database overview

| Table | Purpose |
|---|---|
| `patients`, `admissions`, `documents` | Patients, ward stays, uploaded files |
| `doctors`, `staff`, `attendance`, `leave_requests` | Team directory, attendance, leave |
| `appointments` | Bookings (statuses: scheduled, confirmed, checked_in, in_progress, completed, cancelled) |
| `emr_records`, `lab_tests` | Medical records and lab work |
| `medicines`, `pharmacy_orders`, `disposals`, `dispenses`, `restock_log` | Pharmacy |
| `invoices`, `invoice_items`, `payments` | Billing |
| `users`, `sessions` | Administrator accounts and active sign-ins (only a hash of the session token is stored) |
| `audit_log` | The audit trail |

---

## 5. Roles and access

| Role | Can open | Can change |
|---|---|---|
| **Admin** | Everything | Everything |
| **Doctor** | Dashboard, Patients, Appointments, Doctors & Staff, EMR & Lab, Pharmacy | Patients, appointments, EMR/lab. Pharmacy is view-only. |
| **Nurse** | Same as Doctor | Same as Doctor, plus pharmacy |
| **Attendant** | Dashboard, Patients, Appointments, Doctors & Staff | Patients and appointments |
| **Staff** (receptionist, pharmacist, lab, accountant) | Same as Doctor, plus Billing | Patients, appointments, lab, pharmacy, billing. EMR is view-only. |

Reports and Audit Logs are **admin only**, as is editing the team, attendance, and approving leave. The rules are enforced **in the backend** (a blocked request returns 403 even if someone types the URL); the frontend also hides what a role cannot use. To change the rules, edit `Backend/lib/access.js` and `Frontend/src/lib/access.ts`.

---

## 6. Security measures

- Passwords: salted **scrypt** hashes, never stored or logged in plain text.
- Sessions: random token in an **HttpOnly, SameSite=Lax** cookie; only its SHA-256 hash is stored; logout invalidates it server-side.
- **Login protection**: 5 wrong tries per account+device → 15-minute lock; 30 wrong tries from one device across any usernames → 15-minute pause; identical error messages and timing for unknown accounts (no account enumeration).
- **SQL injection**: every query is parameterised; ids and inputs are validated.
- **Cross-site request forgery**: unsafe requests from any other origin are refused (on top of SameSite cookies); CORS only allows the React app.
- **XSS**: React escapes all output; printed receipts/reports escape their text.
- **Input validation** on both frontend and backend (sizes, types, ranges, Sri Lankan phone format, working days, money amounts, stock limits). Overpaying an invoice or disposing more stock than exists is rejected.
- Security headers (`nosniff`, `X-Frame-Options: DENY`, no-referrer, no-store), request size limit (100 KB JSON), JSON error responses without stack traces.
- **Audit trail** of sign-ins and changes, plus role-based access control.
- Race safety: simultaneous bookings of the same slot result in exactly one appointment.

### Before using this for real
1. **Change the database password** and keep `.env` out of Git (the included `.gitignore` does this).
2. Serve the site over **HTTPS** and set `NODE_ENV=production` so the cookie gets the `Secure` flag.
3. Use a strong, unique administrator password.

---

## 7. Known limitations (honest notes)

- Login lock-outs are kept in memory, so they reset when the backend restarts. If many users share one network address, repeated typos could pause that address for 15 minutes.
- HTTPS is not set up in development.
- No automated test suite is included; the system was verified with scripted browser and API tests during development.
- The Figma design shows some frames inconsistently with each other (for example the top-bar size); the layout follows the majority of frames.

### Intentional differences from the Figma design
- Phone placeholders and validation use Sri Lankan numbers (`+94 77 000 0000`).
- Doctors have **working days** (Monday to Friday by default, editable in the staff form); booking on a day off is refused.
- Paid invoices show **View Receipt** instead of a second *Receive Payment* button.
- The Audit Logs date filter starts empty (all dates) instead of a fixed date.
- Pharmacy shows an extra "1 expired" chip when an item is past its expiry date.

---

## 8. Troubleshooting

| Problem | Fix |
|---|---|
| `psql: ... No such file or directory` for a `.sql` file | You are not in the `Backend` folder, or the files were not copied into the real `HMS` folder. Run `cd HMS\Backend` and `dir sql`. |
| `password authentication failed` / health page shows `ok:false` | The password in `Backend\.env` does not match PostgreSQL's. Fix `DATABASE_URL`, restart `node server.js`. |
| Page loads but every request fails / you are sent back to login | Open the site as `http://localhost:5173`, not `127.0.0.1`. |
| `Too many failed attempts` | Wait 15 minutes or restart the backend (`Ctrl + C`, then `node server.js`). |
| `Port 5000 is already in use` | Another copy of the backend is running. Close it, or stop the old terminal. |
| Forgot the admin password | `node scripts/create-admin.js <email> <new-password> "<Full Name>"` resets it. |
| Medicine/row created by mistake | Delete it in pgAdmin's Query Tool, e.g. `DELETE FROM medicines WHERE id = 123;` (always include `WHERE`). |

## 9. Hosting online (Neon + Render, both free)

The backend also serves the built React app, so the whole system is **one web address**. Only a database and one web service are needed.

1. Put the project on GitHub (`.env` and `node_modules` are already ignored).
2. Create a free Postgres database at neon.tech. Copy its connection string (starts with `postgresql://`).
3. Build the tables on it from your own computer. In `Backend/.env` set `DATABASE_URL=<Neon string>`, then in PowerShell: `cd Backend`, `node scripts/setup-db.js --demo` (leave out `--demo` for empty tables).
4. Create the admin: `node scripts/create-admin.js you@example.com "StrongPass123" "Your Name"`.
5. At render.com choose New > Web Service, connect the GitHub repo, then set: Build Command `npm run build`, Start Command `npm start`.
6. Add environment variables on Render: `DATABASE_URL` (Neon string) and `NODE_ENV` = `production`.
7. Deploy, then open the `https://...onrender.com` link and sign in. `/api/health` should show `{"ok":true}`.

Notes: the free Render service sleeps when idle (first visit takes ~30 s, open it before a demo). Uploaded patient files live on Render's temporary disk and disappear on redeploy.


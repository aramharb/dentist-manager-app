# Dental Clinic Manager — User Guide

A web app for running a dental clinic: patients, appointments, treatments, payments, expenses, materials, and internal messaging. There are three kinds of accounts: **Doctor**, **Secretary** and **Admin**.

## 1. Starting the app

1. Start PostgreSQL (database `wajih`, user `postgres`, password `123456` by default): `docker compose up -d postgres`.
2. Start the backend: `cd dental_clinic_backend` then `mvn spring-boot:run` (or `./mvnw spring-boot:run`). It listens on http://localhost:8080. Database migrations run automatically.
3. Start the frontend: `cd dental-clinic-frontend`, `npm install` the first time, then `npm start`. Open http://localhost:4200.

Optional environment variables for the backend: `DB_URL`, `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`, `ADMIN_USERNAME` (default `admin`) and `ADMIN_PASSWORD`.

The admin account is created at first start only if `ADMIN_PASSWORD` is set. Without it, no admin exists.

## 2. Logging in

- Open the app and enter your username and password.
- The app sends you to the workspace for your role: `/doctor`, `/secretaire` or `/admin`.
- Default seeded accounts are `doctor` and `secretaire`. Their password is `drwajih`, so change it from the Admin page.
- Sessions last 8 hours. If your account is disabled, or your session expires, you return to the login page.
- A language switcher is available (top bar). The Doctor workspace also has a light/dark theme toggle.

## 3. Pages

### Secretary workspace

The left menu contains:

| Page | What it does |
|---|---|
| **Accueil (Home)** | Welcome page with quick overview and shortcuts. |
| **Clients** | Create, search, edit patient records. Fields include patient number, name, gender, birth date, contact details, blood type, allergies, treatment (catalog or custom), expected and paid amounts, CNAM details, visit dates, next appointment, notes. The unpaid balance is calculated automatically. Overpayment is rejected. |
| **Rendez-vous (Appointments)** | Book, edit, cancel and filter appointments by date, status or text. Pick the patient, doctor, date, start time, duration, priority and notes. |
| **Payments** | Follow what patients have paid and what remains. |
| **Expenses** | Record clinic expenses (category, amount, status, details). |
| **Messages** | Private chat with other staff (see section 4). |
| **Materials** | Inventory of clinic materials and their status. |
| **Insights** | Role-specific dashboard with key figures. |

The top bar has a global search (clients, visits, materials), a notifications bell, and a mobile menu button.

### Doctor workspace

Same pages as the secretary (Home, Clients, Rendez-vous, Payments, Expenses, Messages, Materials), plus:

- **Traitements (Treatments)**: pick a patient, then manage their treatment plan.
  - Add procedures on specific teeth using the tooth selector, or on the whole mouth, with descriptions.
  - Choose from the procedure catalog.
  - Follow the treatment timeline and history.
  - Upload photos.
  - Write prescriptions.
  - Mark treatments completed. Each treatment belongs to the doctor who created it.
- **Dashboard**: live indicators and the doctor's own appointments, filtered by the logged-in doctor.
- **Staff activity panel** (notifications): shows changes secretaries made to patients, appointments and expenses, with old and new values, in real time. The doctor can **Undo** a change, newest first. Undo is refused if the data was changed again afterwards. Patient creation cannot be undone.
- **Patient deletion** is doctor-only, and blocked while the patient has an unpaid balance.
- **Working hours**: the doctor's availability is used when scheduling appointments.

### Admin workspace

One page, **Staff accounts**:

- Summary: total, active, doctor and secretary counts.
- Search by name, username or role. Tick **Show inactive** to include disabled accounts.
- **+ New account**: create a doctor, secretary or admin.
- **Edit**: change name, username, role or password, and activate or deactivate the account.
- Admins do not see patient data.

## 4. Messaging

- Messages lists every staff member. A green dot means online, gray means offline. You cannot message yourself.
- Pick a person, type, then **Enter** to send or **Shift+Enter** for a new line. Maximum 4000 characters.
- Delivery is live. A toast and a bell notification appear for new messages, and clicking one opens that conversation.
- Drafts are kept per recipient. A failed send keeps your text.

## 5. Typical workflows

**New patient visit (secretary):** Clients → New patient → fill details and treatment → Save. Then Rendez-vous → New appointment for that patient.

**Treating a patient (doctor):** Treatments → select patient → add or open a treatment → add procedures per tooth → add photos or prescriptions → complete.

**Taking a payment:** Clients → edit the patient → update the paid amount. The remaining balance updates, and the doctor sees the change in the activity panel.

**Adding a staff member:** log in as admin → Staff accounts → + New account.

## 6. Troubleshooting

- **Cannot log in or the page is blank:** check the backend is running on port 8080. The frontend proxies `/api` and `/ws` there. An `ECONNREFUSED` message in the frontend terminal means the backend is down.
- **Backend will not start:** check PostgreSQL is running and the `wajih` database exists.
- **No admin account:** restart the backend with `ADMIN_PASSWORD` set.
- **Messages not live:** check the backend is running, then reload the page.

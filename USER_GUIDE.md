# Dental Clinic Manager — User Guide

A web app for running one or several dental cabinets: patients, appointments, treatments, payments, expenses, materials, internal messaging, and an online space where patients book appointments.

## 1. Who uses it

| Account | Sees | Main job |
|---|---|---|
| **Admin** | All cabinets, but no patient data | Creates cabinets and their manager, assigns accounts, unlocks accounts |
| **Manager** | Their own cabinet's team, identity and access journal | Creates the cabinet's doctors and secretaries, sets the cabinet's look |
| **Doctor** | Their own cabinet's data | Treats patients, follows the schedule, reviews and undoes secretary changes |
| **Secretary** | Their own cabinet's data | Manages patients, appointments, payments, expenses, materials, online requests |
| **Client (patient)** | Their own account only | Books appointments online |

Each cabinet is a closed group. Its patients, agenda, treatments, expenses, materials and messages are never visible to another cabinet.

## 2. Starting the app

1. Start PostgreSQL (database `wajih`, user `postgres`, password `123456` by default): `docker compose up -d postgres`.
2. Start the backend: `cd dental_clinic_backend`, then `mvn spring-boot:run` (or `./mvnw spring-boot:run`). It listens on http://localhost:8080. Database migrations (up to V23) run on startup.
3. Start the frontend: `cd dental-clinic-frontend`, `npm install` the first time, then `npm start`. Open http://localhost:4200.

Backend environment variables (all optional):

| Variable | Purpose | Default |
|---|---|---|
| `DB_URL`, `DB_USER`, `DB_PASSWORD` | Database connection | local `wajih` database |
| `JWT_SECRET` | Token signing secret. Change it outside local development | development value |
| `ADMIN_USERNAME`, `ADMIN_PASSWORD` | First admin account, created only if it does not exist and a password is given | `admin`, none |
| `CORS_ALLOWED_ORIGINS` | Allowed browser origins | `localhost:4200` |
| `IDLE_TIMEOUT_SECONDS` | Inactivity before a staff session ends | 7200 (2 hours) |
| `MAX_SESSIONS` | Devices one account can be signed in on at once | 3 |

## 3. Signing in

**Staff** (doctor, secretary, manager, admin): open the app and enter username and password. You are sent to your own workspace.

**Clients:** use the link "Vous êtes patient ? Accédez à l'espace client" under the staff form, or open `/client`.

Security rules you may run into:
- After 5 failed sign-ins within 15 minutes the account is locked, for longer each time. An admin, or the manager for their own cabinet's members, can unlock it (**Unlock** / **Déverrouiller** button).
- A session ends after the inactivity timeout, on logout, when the password changes, or when the account is deactivated. Signing in on a fourth device signs out the oldest session.
- Every access to a client file is recorded in the cabinet's access journal.

Interface options:
- **Language:** the AR / EN / FR switcher, in the sidebar for doctors and secretaries.
- **Dark / Light:** the button in the sidebar. The choice is remembered.
- **Sidebar:** the menu button at the left of the top bar shows or hides it. The choice is remembered. On phones it slides over the page and a bottom bar gives quick access to the main pages.

## 4. Secretary workspace

| Page | What it does |
|---|---|
| **Accueil (Home)** | Overview and shortcuts. |
| **Clients** | Create, search, edit patient files: patient number, name, gender, birth date, contact, blood type, allergies, treatment (catalog or custom), expected and paid amounts, CNAM details, visit dates, notes. The unpaid balance is calculated automatically and overpayment is rejected. Duplicate client files are refused. |
| **Rendez-vous** | Book, edit, cancel, filter appointments by date, status or text. Choose patient, doctor, date, start time, duration, priority, notes. |
| **Online requests** | Appointment requests sent by clients (see section 7). A badge shows how many are waiting. |
| **Payments** | What patients have paid and what remains. |
| **Expenses** | Clinic expenses by category, amount and status. |
| **Messages** | Private chat with the cabinet's staff (section 8). |
| **Materials** | Inventory and stock status. |
| **Insights** | Role-specific dashboard figures. |

The top bar holds a global search, the notification bell, and your name with the current date.

## 5. Doctor workspace

Same pages as the secretary (except Online requests and Insights, which is the doctor **Home** dashboard), plus:

- **Traitements:** pick a patient, then manage their treatment plan. Add procedures per tooth with the tooth selector, or for the whole mouth, with descriptions and prices from the procedure catalog. Follow the timeline, attach photos, write prescriptions, and mark the treatment completed. Each treatment belongs to the doctor who created it.
- **Home dashboard:** live indicators (today's visits, next 7 days, active treatments, assigned clients, unread messages, pending expenses) and the doctor's own appointments.
- **Staff activity panel** (bell icon): shows what secretaries changed in patients, appointments and expenses, with old and new values, live. **Undo** reverses a change, newest first. It is refused if the data changed again afterwards, and patient creation cannot be undone.
- **Patient deletion** is doctor-only, and blocked while the patient has an unpaid balance.
- **Working hours:** the doctor's availability controls which times can be booked.

## 6. Admin and manager

### Admin ("Cabinets & staff")
- **Cabinets tab:** statistics at the top (totals, patients and appointments per cabinet, items needing attention), then one card per cabinet. **+ New cabinet** creates a cabinet together with its manager. A card has **Edit** and **Disable/Enable**; clicking the card also opens the cabinet's page.
- **Cabinet page** (back arrow returns to the list): **Details** (and delete, only when empty), **Team & passwords** (set or replace the manager, reset password, unlock, deactivate), **Logo & identity**, and **Screens, texts & order**, which opens the interface studio for the doctor and secretary workspaces. Click text to edit it, drag the purple handle to place a field in the selected device view, or right-click to change or remove it. Restore removed fields from **Réglages de l’écran**. Studio changes stay a draft until **Publier** is pressed. The sign-in page is shared by all clinics.
- **Accounts tab:** search by name, username, role or cabinet; **+ New account**, **Edit**, **Unlock**, send an invitation link, activate or deactivate.

### Manager ("Team accounts")
- **Équipe:** create, edit and deactivate the cabinet's doctors and secretaries, unlock them, send invitation links.
- **Identité du cabinet:** owner name, tagline, colour, logo and cover (2 MB per image). The colour also becomes the accent colour of the staff screens.
- **Journal d'accès:** who opened which client file, and when.

### Invitation links
New accounts have no password. The admin or manager generates a one-time link (valid 72 hours) and sends it to the person. They open `/invite/...` and choose their own password. The same link works for a forgotten password, so ask for a new one.

## 7. Client space and online booking

1. The client creates an account with their full name, phone number and password, then signs in.
2. They choose a cabinet. Cabinet cards show its logo, owner and tagline.
3. They send their details, pick a doctor, then a free time. Only free times are shown.
4. **Mes rendez-vous** lists their requests and status. A pending request can be cancelled by the client.
5. A secretary opens **Online requests**, links the client to an existing file or creates one, then confirms. The real appointment is then created using the normal agenda rules. A request can also be rejected with a reason.
6. **Mon compte et mes données:** the client can download their data or delete their account. A file already created by a cabinet stays in that cabinet's medical archive.

## 8. Messaging

- Messages lists the cabinet's staff. Green means online, gray means offline. You cannot message yourself.
- Pick a person, type, **Enter** to send, **Shift+Enter** for a new line. Limit 4000 characters.
- Delivery is live, with a toast and a bell notification. Clicking one opens that conversation.
- Drafts are kept per recipient, and a failed send keeps your text.

## 9. Typical workflows

**Setting up a new cabinet:** admin creates the cabinet and its manager and sends the manager an invitation link. The manager sets the cabinet identity and creates doctors and secretaries, each with their own invitation link.

**Public cabinet page:** open **Client Workspace** in the Interface Studio. Click text to edit it, drag the purple handle to place an element, or right-click a photo to replace it. Publish the draft with **Publier**. Visitors at `/clinics` can search active cabinets and open their pages. The appointment button opens the patient portal with that cabinet selected.

**Walk-in patient (secretary):** Clients → New patient → Save, then Rendez-vous → New appointment.

**Treating a patient (doctor):** Traitements → select patient → add procedures per tooth → photos and prescriptions → complete.

**Taking a payment:** Clients → edit the patient → update the paid amount. The balance updates and the doctor sees it in the activity panel.

**Handling an online request:** Online requests → open the request → link or create the client file → confirm.

## 10. Troubleshooting

- **Blank page or cannot sign in:** check the backend is running on port 8080. `ECONNREFUSED` in the frontend terminal means it is down.
- **Backend will not start:** check PostgreSQL is running and the `wajih` database exists.
- **Account locked:** wait, or ask an admin or manager to unlock it.
- **Signed out unexpectedly:** inactivity timeout, or you signed in on more devices than allowed.
- **No admin account:** restart the backend with `ADMIN_PASSWORD` set.
- **Invitation link expired:** generate a new one from the admin or manager page.
- **Messages not live:** check the backend is running, then reload.

# Campus Helpdesk Wrapper (`frappe-helpdesk-wrapper`)

A small campus helpdesk interface where students and staff can report software issues and the support team can track them through resolution. **Frappe Helpdesk** is used as the system of record for tickets and their history.

## Architecture & Flow

```text
React (Browser) → Python API (FastAPI) → Frappe Helpdesk (HD Ticket + History)
```

- All ticket requests from the React frontend go exclusively through the Python API (no direct browser requests to Frappe).
- The Python API exposes specific ticket operations, validates inputs and workflow transitions, and returns only the fields React needs.
- **Out of scope:** Login flows, email notifications, SLA configuration, public deployment, and a separate PostgreSQL database.

---

## Repository Structure

```text
frappe-helpdesk-wrapper/
├── backend/          # FastAPI backend, validation, transition guard, Frappe client, sample-data loader
├── frontend/         # React frontend (single shared demo interface)
├── frappe/           # Frappe configuration notes/exports (including "In Progress" status setup)
├── .env.example      # Placeholder environment variables and private access instructions
├── AI_USAGE.md       # Two documented AI-use examples with verification steps
└── README.md         # Setup, run commands, consistency notes, and verification checklist
```

---

## Versions & Commit IDs

Upstream Frappe and Helpdesk follow moving branches. Record the exact versions/commit hashes you ran before submitting:

- **Frappe Framework:** `<replace with exact version or git commit SHA>`
- **Frappe Helpdesk:** `<replace with exact version or git commit SHA>`
- **Python:** `3.12+` (virtual environment at `backend/.venv`)
- **Node.js / npm / yarn:** `<replace with node -v / yarn -v>`
- **OS Setup:** Windows 10/11 + WSL2 (Ubuntu) for Frappe Bench, MariaDB, and Redis

To check your exact Frappe and Helpdesk commit IDs inside WSL2:

```bash
cd ~/frappe-bench/apps/frappe && git rev-parse HEAD
cd ~/frappe-bench/apps/helpdesk && git rev-parse HEAD
```

---

## Prerequisites & Setup

### 1. Frappe Bench, MariaDB & Redis (WSL2 / Ubuntu)

On Windows, run Frappe Bench inside **WSL2 (Ubuntu)** rather than native Windows Command Prompt/PowerShell:

```bash
# Install base tools inside Ubuntu
sudo apt update && sudo apt upgrade -y
sudo apt install -y git python3-dev python3-setuptools python3-pip python3-venv \
  software-properties-common curl build-essential pkg-config libmysqlclient-dev

# Install MariaDB and Redis
sudo apt install -y mariadb-server redis-server
sudo mariadb-secure-installation

# Verify services
git --version
python3 --version
node -v
npm -v
yarn -v
sudo service mysql status
redis-cli ping   # Expected: PONG
```

Verify your Frappe site has both `frappe` and `helpdesk` installed:

```bash
bench --site <your-site-name> list-apps
```

### 2. Configure `In Progress` Status & Private API Access in Frappe

1. In Frappe Helpdesk, add/configure the **`In Progress`** ticket status on `HD Ticket` so the workflow supports `Open → In Progress → Resolved`.
2. Generate an **API Key** and **API Secret** for a service/demo user in Frappe.
3. Copy `.env.example` to `backend/.env` and fill in your private credentials (never commit `backend/.env`):
   - `FRAPPE_URL`: Base URL of your running Frappe Helpdesk instance (e.g., `http://127.0.0.1:8001`, **no trailing slash**)
   - `FRAPPE_API_KEY`: Generated API key
   - `FRAPPE_API_SECRET`: Generated API secret

### 3. Backend Setup & Run Commands (PowerShell)

From the repository root (`frappe-helpdesk-wrapper`), update `FRAPPE_URL` in `backend/.env` to match Frappe's port (do **not** use the same port as FastAPI to avoid a self-calling loop):

```powershell
# Verify Frappe is reachable from Windows
Test-NetConnection -ComputerName 127.0.0.1 -Port 8001

# Confirm FRAPPE_URL in backend/.env (without printing secrets)
Select-String -Path .\backend\.env -Pattern '^FRAPPE_URL='
```

Activate the virtual environment and start FastAPI on port **`8010`**:

```powershell
cd .\backend
.\.venv\Scripts\Activate.ps1
uvicorn <APP_MODULE> --reload --host 127.0.0.1 --port 8010
```

*(Replace `<APP_MODULE>` with your FastAPI entry point, e.g. `main:app` or `app.main:app`. To list Python files in `backend/`, run: `Get-ChildItem -Recurse -Filter *.py | Select-Object FullName`.)*

### 4. Quick API Smoke Test (PowerShell)

Valid categories accepted by the Python API are: `bug`, `billing`, `access`, or `general`.

```powershell
$baseUrl = "http://127.0.0.1:8010"
$body = @{
  title           = "VPN token expired"
  description     = "Cannot connect to internal VPN after password reset"
  category        = "access"
  requester_email = "user@example.com"
} | ConvertTo-Json

Invoke-RestMethod -Method Post -Uri "$baseUrl/tickets" -ContentType "application/json" -Body $body
```

### 5. Frontend Setup & Run Commands

```powershell
cd .\frontend
npm install
npm run dev
```

Open the local URL shown by Vite/React in your browser. Ensure all API calls target `http://127.0.0.1:8010` (the Python API).

### 6. Load Sample Data

Run the fictional sample-ticket loader script in `backend/` to populate initial tickets across `Open`, `In Progress`, and `Resolved` states for demoing filters and history.

---

## How Ticket Status & History Stay Consistent

- **Strict validation in Python:** Every ticket creation validates required fields (`title`, `description`, `category`, `requester_email`) and email format before creating an `HD Ticket` with status `Open`. Categories map to Frappe's ticket type.
- **Explicit transition rules:** Status updates enforce `Open → In Progress → Resolved`. Any invalid transition (e.g., `Open → Resolved`) or blank resolution note when resolving is rejected by the Python API with a `4xx` error before mutating state.
- **History persistence & failure handling:** Each status change made through the application records the status transition, timestamp, and any resolution note in Frappe. If writing the history entry fails after updating the ticket status (or vice versa), the Python API compensates/rolls back the prior write and returns an error response so Frappe and the UI never drift out of sync.

---

## Manual Verification Checklist

Use this checklist from a fresh clone to verify all required behaviours:

- [ ] **Start services:** Frappe Helpdesk is running and ready; Python API is running on `http://127.0.0.1:8010`; React UI is running in the browser.
- [ ] **Verify request boundary:** Open Browser DevTools → **Network** tab and confirm all requests go to the Python API (`8010`), with no direct calls from React to Frappe.
- [ ] **Create a ticket:** Submit a new ticket with title, description, valid category (`bug`, `billing`, `access`, or `general`), and requester email. Confirm it is created in Frappe as `Open`.
- [ ] **Validation check:** Confirm invalid category or missing/invalid email is rejected by Python (`422`).
- [ ] **Browse & filter:** Confirm tickets list newest first, filter by `status` and `category`, and open ticket details.
- [ ] **Complete workflow:** Transition the ticket `Open → In Progress → Resolved` with a non-blank resolution note.
- [ ] **Persisted history:** Verify each status change, timestamp, and resolution note appears in the ticket history and persists across page reloads.
- [ ] **Reject invalid transition:** Attempt an invalid jump (e.g., `Open → Resolved`) and confirm the Python API rejects it.
- [ ] **Reject blank resolution note:** Attempt to resolve a ticket with an empty/whitespace-only resolution note and confirm the Python API rejects it.

---

## 20-Minute Demo Guide

| Time | What to Cover |
| --- | --- |
| 5 min | Setup, versions/commit IDs, `In Progress` config, and `.env` wiring (no secrets shown) |
| 3 min | Create a ticket, filter it, take it `Open → In Progress → Resolved`, show history and one rejected action |
| 3 min | Trace a status update `React → Python → Frappe` (validation, status/history write, DevTools Network tab) |
| 4 min | Walk through the two entries in `AI_USAGE.md` and how outputs were verified |
| 10 min | Q&A |
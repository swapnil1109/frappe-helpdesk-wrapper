# AI Usage Log

This document records two representative ways AI was used during the development of the Campus Helpdesk Wrapper (`React → Python API → Frappe Helpdesk`), covering **one programming/debugging task** and **one non-coding planning/documentation task**.

## Entry 1: Diagnosing FastAPI-to-Frappe Integration & Validation Errors (Programming / Debugging Task)

* **Area / Files Referenced:** `backend/.env`, `backend/main.py` (or FastAPI app entry point), `POST /tickets` endpoint

* **Representative Prompt:**

  > "My PowerShell `POST /tickets` call first failed with `422` on `category: 'IT'`, and after changing it to `'access'` it now returns `500 Internal Server Error`. Here is the traceback from `uvicorn`: `httpx.ConnectError: [Errno 11001] getaddrinfo failed`. How do I fix the connection between FastAPI and Frappe?"

* **What I Accepted, Changed, or Rejected:**

  * **Accepted:** Changing the test payload's `category` to match the allowed literal values (`bug`, `billing`, `access`, `general`) enforced by Pydantic validation in the Python API.

  * **Accepted:** Replacing the unresolvable hostname in `backend/.env` (`FRAPPE_URL`) with `http://127.0.0.1:<port>` (no trailing slash) so Windows could route the request properly.

  * **Changed (Where My Judgment Changed the Outcome):** The AI initially suggested pointing `FRAPPE_URL` to `http://127.0.0.1:8000`, which collided with the port FastAPI (`uvicorn`) was already listening on. To avoid a self-calling request loop, I separated the ports—keeping `FRAPPE_URL` pointed strictly at Frappe's port and moving FastAPI to port `8010` (`uvicorn <APP_MODULE> --reload --host 127.0.0.1 --port 8010`)—and updated the client base URL accordingly.

  * **Rejected:** Skipping hostname/port verification or disabling validation to get the request through.

* **How I Verified the Result:**

  1. Checked port reachability from PowerShell using `Test-NetConnection -ComputerName 127.0.0.1 -Port <frappe_port>`.

  2. Confirmed the updated `FRAPPE_URL` line in `backend/.env` via `Select-String -Path .\backend\.env -Pattern '^FRAPPE_URL='`.

  3. Restarted `uvicorn` on port `8010` and re-ran the `POST /tickets` PowerShell test against `http://127.0.0.1:8010/tickets` to verify the `httpx.ConnectError` was resolved and requests moved cleanly to Frappe.

## Entry 2: Clarifying Local Setup & Repository Documentation (Non-Coding / Documentation Task)

* **Area / Files Referenced:** `README.md`, `.env.example`, repository folder layout (`backend/`, `frontend/`, `frappe/`)

* **Representative Prompt:**

  > "I am setting up Frappe Helpdesk locally on a Windows machine with a React frontend and FastAPI backend. What is the cleanest way to install the prerequisites without running into Windows compatibility issues, and what should I include in my `README.md` checklist so reviewers can verify the ticket workflow from a fresh clone?"

* **What I Accepted, Changed, or Rejected:**

  * **Accepted:** Installing Frappe Bench, MariaDB, and Redis inside **WSL2 (Ubuntu)** on Windows while using VS Code on Windows with the WSL extension, rather than attempting a native Windows Frappe install.

  * **Accepted:** Structuring the `README.md` manual verification checklist around the core workflow (create ticket, filter by status/category, move `Open → In Progress → Resolved`, check persisted history, and confirm both invalid transitions and blank resolution notes are rejected).

  * **Changed (Where My Judgment Changed the Outcome):** The AI suggested a longer setup guide covering optional tooling and a multi-day roadmap. I trimmed the `README.md` down to exact copy-paste commands, pinned Frappe/Helpdesk versions, and an explicit `.env.example` placeholder section so someone cloning the repo can reproduce the demo quickly without wading through out-of-scope setup steps (login, email notifications, SLAs, PostgreSQL).

* **How I Verified the Result:**

  1. Verified base tool availability inside Ubuntu (`git --version`, `python3 --version`, `node -v`, `redis-cli ping`, and MariaDB status).

  2. Walked through the `README.md` setup commands and manual verification checklist against the assignment brief to confirm nothing required was missing.
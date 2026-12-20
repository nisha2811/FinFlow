# FinFlow — Expense Management Suite

Submit expenses with receipts, route them through a manager/admin approval workflow, and analyse spending — in a modern, animated, light/dark UI.

**Stack:** FastAPI · SQLAlchemy · Alembic · JWT · React 19 · Vite · MUI · Framer Motion · Recharts

## Features

| Area | Highlights |
|---|---|
| Roles | Employee, Manager, single Administrator (enforced in code *and* by a DB index) |
| **Policies & budgets** | Per-claim limits that **flag** or **auto-reject**; monthly budgets for the company, a category, a team or an employee with progress bars and warnings; live "policy & budget impact" preview while filing |
| **Approval workflow** | Amount-based routing (manager → admin above a threshold), **manager delegation** for leave, **auto-escalation** of overdue reviews, bulk approve/reject, request-more-info with a discussion thread ("Needs info" status) |
| **Reimbursement** | `PAID` status with payment reference/date, bulk "mark paid", payroll batch export (Excel/CSV) |
| **Expense reports** | Group drafts from a trip/project and submit them together |
| **Drafts, multi-currency** | Save drafts; file in USD/EUR/GBP…; the exchange rate is frozen on each expense |
| **Calculators** | Global calculator (basic, currency, GST & bill-split), budget planner (burn rate, safe daily spend, month-end projection, what-if), currency converter in the form |
| **Analytics** | MoM / YoY comparison, department & cost-centre breakdown, click-to-drill-down charts, "email me this report" |
| **Email** | Durable outbox with retries: decisions, approvals needed, comments, daily digest, monthly Excel report; per-user preferences |
| **Admin** | Settings page (categories, currencies & rates, thresholds, lockout rules, retention), trash with restore/purge, user directory with departments, audit log |
| Data safety | Soft delete + configurable retention, full audit trail with IP |
| Security | Account lockout, rate limiting, verified email for registration, single-use reset links, strong-password rules, security headers |
| UI | Indigo/blue finance palette, light + dark themes, animated transitions/counters/charts, skeleton loaders, responsive |

## Quick start

### 1. Configure (all secrets live in `.env`)
```bash
cp .env.example .env
python -c "import secrets; print(secrets.token_urlsafe(48))"   # paste into SECRET_KEY
# set ADMIN_EMAIL and a strong ADMIN_PASSWORD in .env
```
The frontend needs only the API address: `expense-management-ui/.env` → `VITE_API_URL=http://localhost:8000/api/v1` (not a secret).

### 2. Backend
```bash
python -m venv .venv && source .venv/bin/activate      # Windows: .venv\Scripts\activate
pip install -r requirements-dev.txt
uvicorn app.main:app --reload                           # http://localhost:8000  (docs at /docs in development)
```
Local SQLite tables (and any new columns on an older local DB) are created automatically. For PostgreSQL / production set `AUTO_CREATE_TABLES=false` and run `alembic upgrade head`.

### 3. Frontend
```bash
cd expense-management-ui
npm install
npm run dev                                             # http://localhost:5173
```


## Tests
```bash
pytest -q                          # backend: 85 tests (auth, admin seeding, workflow, policies, budgets, email, payments ...)
cd expense-management-ui
npm run lint && npm test && npm run build
```
CI (`.github/workflows/ci.yml`) runs the same checks.

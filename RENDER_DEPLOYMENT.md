# Deploy FinFlow to Render (Free Plan)

This is a first-time deployment walkthrough for Render's free services. It
deploys the React/Vite frontend, FastAPI backend, and PostgreSQL database by
creating each service separately in the Render Dashboard. **You do not need to
use a Blueprint.**

A Blueprint is a way to create and manage services from `render.yaml`; it is
not itself the hosting plan. Each resource still needs to be on a free plan.
If the Blueprint flow is asking you to upgrade or is confusing, skip it and
follow the manual steps below.

> **Use this free setup for learning and demos only, not for real financial or
> personal data.** Render's free PostgreSQL database expires 30 days after
> creation, and the free API has no persistent disk. Database expiration can
> eventually delete all your app data, while uploaded receipt files can vanish
> whenever the API restarts, redeploys, or spins down. Free services are not a
> reliable production or backup solution.

## What you will create

| Resource | Render type | What to expect on free |
|---|---|---|
| FinFlow API | Python web service | Sleeps after 15 minutes without traffic; first request after sleep can take about a minute. |
| FinFlow UI | Static site | Hosted free; the frontend itself does not sleep. |
| FinFlow database | PostgreSQL | 1 GB maximum and expires 30 days after creation. |

Render's free API filesystem is temporary. FinFlow stores receipt uploads there,
so do not rely on uploaded receipts being retained. The API's startup command
runs Alembic migrations because Render only supports a separate pre-deploy
command on paid web services. The migration command is safe to repeat: after
the initial migration, later API starts should find the database up to date.

Other free-tier constraints:

- The free API can take about a minute to wake after inactivity. This is normal.
- Free API instances share a monthly allowance of 750 instance hours per
  workspace. If the allowance runs out, free web services are suspended until
  the next month.
- Render may restart free services or databases for maintenance.
- Free Render Postgres has no backups and no managed connection pooling. It is
  limited to one active free database per workspace.
- Free web services cannot send outbound SMTP on ports 25, 465, or 587.
  FinFlow's registration verification, password recovery, and email features
  therefore won't send mail from this free API.
- Static-site bandwidth and build-pipeline minutes are subject to your
  workspace's included usage. Check the Render Dashboard's **Billing** page.

See Render's current [free instance limits](https://render.com/docs/free)
before deploying; Render can change its plans and limits.

## Before you start

1. Sign in to [Render](https://dashboard.render.com/).
2. Make sure the project is in a GitHub repository Render can access. This
   repository is already configured with a GitHub remote.
3. Keep `.env`, local SQLite databases, receipt files, `.venv`, and
   `node_modules` out of GitHub. Never paste `.env` values into the frontend or
   commit them.
4. If you have local data you want to keep, read
   [Existing local data](#existing-local-data) before deploying.

### Push the project to GitHub (Windows PowerShell)

Open PowerShell in the project folder. Review what will be committed:

```powershell
git status
git check-ignore .env
```

`git check-ignore .env` should print `.env`. In `git status`, check that no
`.env`, database file, receipt, `.venv`, or `node_modules` is staged. If a
secret or private data file appears, stop and remove it from the commit before
continuing.

If you have not committed the current changes yet:

```powershell
git add .
git status
git commit -m "Prepare FinFlow for Render"
git push
```

If Git asks you to set an upstream branch, use the command Git prints. If this
is a different local copy without a GitHub remote, create an empty GitHub
repository first, then connect it using Git's **HTTPS** or **SSH** remote
instructions. Do not run `git init` in this existing repository.

## Create the free Render services manually

Create the database first, then the API, then the frontend. Keep all three in
the same Render region where possible. Render's free Postgres is limited to one
active free database per workspace.

### 1. Create a PostgreSQL database

1. In the Render Dashboard, click **New → PostgreSQL**.
2. Give it a name such as `finflow-db`, select a region, and choose the
   **Free** plan. Check the estimated cost before creating it.
3. Create the database and wait until its status is **Available**.
4. Open the database's **Connect** page and copy its **Internal Database URL**.
   Keep this URL private; you will add it to the API environment in the next
   step. Do not put it in GitHub or in the frontend.

The free database is limited to 1 GB, has no backups, and expires 30 days after
creation. See [Free Postgres limits](https://render.com/docs/free#free-postgres).

### 2. Create the FastAPI web service

1. Click **New → Web Service**, connect GitHub if asked, and select the
   `nisha2811/FinFlow` repository and the branch you pushed (usually `main`).
2. Configure the service:

   | Setting | Value |
   |---|---|
   | Name | `finflow-api` (or another available name) |
   | Language/runtime | Python 3 |
   | Branch | The branch containing your deployment code |
   | Root Directory | Leave blank |
   | Build Command | `pip install -r requirements.txt` |
   | Start Command | `alembic upgrade head && uvicorn app.main:app --host 0.0.0.0 --port $PORT --proxy-headers` |
   | Instance Type | **Free** |

3. Before creating/deploying the service, add these environment variables in
   the **Advanced** or **Environment Variables** section (the label can vary):

   | Key | Value |
   |---|---|
   | `PYTHON_VERSION` | `3.12.10` |
   | `ENVIRONMENT` | `production` |
   | `AUTO_CREATE_TABLES` | `false` |
   | `DATABASE_URL` | The Internal Database URL copied from the Render Postgres service |
   | `SECRET_KEY` | A new random secret; generate it locally with `python -c "import secrets; print(secrets.token_urlsafe(48))"` |
   | `ADMIN_NAME` | `FinFlow Administrator` |
   | `ADMIN_EMAIL` | The email address you will use to sign in |
   | `ADMIN_PASSWORD` | A unique password with 8+ characters, including uppercase, lowercase, a number, and a symbol |
   | `AUTO_SEED_ADMIN` | `true` |
   | `ADMIN_SYNC_ON_STARTUP` | `true` |
   | `FRONTEND_URL` | Set this to the actual frontend URL after creating the static site |
   | `CORS_ORIGINS` | Set this to the actual frontend URL after creating the static site |
   | `UPLOAD_DIR` | `/opt/render/project/src/uploads/receipts` |
   | `BACKGROUND_JOBS_ENABLED` | `true` |

   Do not use the example credentials in `.env.example`. The `SECRET_KEY`,
   `DATABASE_URL`, and `ADMIN_PASSWORD` are secrets: enter them only in Render,
   never in the code repository.

4. Create the web service. In its **Logs**, wait for `alembic upgrade head` to
   finish before Uvicorn starts. The migration runs on each free-service start
   because Render only supports a separate pre-deploy command on paid web
   services. Re-running Alembic after a successful migration should be a no-op.

### 3. Create the React static site

1. Click **New → Static Site**, connect the same GitHub repository, and select
   the same branch.
2. Configure:

   | Setting | Value |
   |---|---|
   | Name | `finflow-ui` (or another available name) |
   | Root Directory | `expense-management-ui` |
   | Build Command | `npm ci && npm run build` |
   | Publish Directory | `dist` |

3. Add this environment variable before deploying:

   | Key | Value |
   |---|---|
   | `VITE_API_URL` | The API service's URL followed by `/api/v1`, for example `https://finflow-api.onrender.com/api/v1` |

   Use the API URL shown on the API service page, not necessarily the example
   above. `VITE_API_URL` is included in the frontend build.
4. Create the static site. In its **Redirects/Rewrites** settings, add a
   **Rewrite** from `/*` to `/index.html` so the app's client-side routes work
   on refresh.

### 4. Connect the actual service URLs

Copy the API and frontend URLs from their Render service pages. In the API
service's **Environment**, set both `FRONTEND_URL` and `CORS_ORIGINS` to the
exact frontend origin (scheme and hostname only, no path or trailing slash),
for example `https://finflow-ui.onrender.com`. Save changes and redeploy the
API.

In the static site's **Environment**, confirm `VITE_API_URL` is the API URL
plus `/api/v1`. Saving a changed Vite variable triggers a new build; if not,
choose **Manual Deploy → Deploy latest commit**. If the names `finflow-api` or
`finflow-ui` were unavailable, use Render's actual URLs everywhere.

### If a service does not become live

- Check that the selected instance type says **Free**. A paid instance choice
  is separate from the GitHub/Blueprint workflow.
- Check API **Logs** for the first error. Confirm the database is **Available**
  and that `DATABASE_URL` is the database's Internal Database URL.
- If the migration fails, do not set `AUTO_CREATE_TABLES=true`. Correct the
  issue shown in the logs, then use **Manual Deploy → Deploy latest commit**.
- If the UI loads but requests fail, verify `VITE_API_URL`, `FRONTEND_URL`,
  and `CORS_ORIGINS`, then redeploy the affected service.

## Verify the deployment

1. Open `https://YOUR-API.onrender.com/health`. Expect:
   `{"status":"ok"}`. If it has been idle, wait for the service to wake.
2. Open `https://YOUR-API.onrender.com/health/ready`. Expect a response with
   `"status":"ready"`. This confirms the API can connect to PostgreSQL.
3. Open the frontend's `onrender.com` URL. Sign in with the administrator
   email and password you entered in the API environment variables.
4. Create a test expense. You can try uploading a small test receipt, but treat
   it as temporary. Do not upload a real receipt or other sensitive document.
5. The production API's `/docs` endpoint is intentionally disabled.

## Admin password and environment variables

To edit variables, open the relevant service in Render and choose
**Environment**. The API uses `ADMIN_EMAIL` and `ADMIN_PASSWORD` to seed the
single administrator. Because `ADMIN_SYNC_ON_STARTUP=true`, FinFlow syncs the
administrator with these variables each time the API starts. If you change
the password in the app, update the Render variable too or it will be reset to
the configured value at the next start.

Keep `SECRET_KEY` private and do not change it casually: changing it invalidates
existing login tokens.

Email is not available on the free Render web service because outbound SMTP
ports are blocked. The seeded administrator can sign in without email
configuration, but verification and password-reset emails cannot be delivered.

## Moving beyond the free demo

Before putting real users or data on FinFlow, plan for persistent storage and
backups. At minimum, the API needs a paid Render web service with a persistent
disk for receipt uploads, and the database needs a plan without the free
30-day expiry and with a suitable backup strategy. Review current
[Render pricing](https://render.com/pricing),
[Postgres documentation](https://render.com/docs/postgresql), and
[persistent disk documentation](https://render.com/docs/disks) before
upgrading. Do not assume upgrading one resource automatically upgrades the
others.

## Existing local data

Creating the Render database does **not** copy data from `expense_management.db`
or `expense_management_backup.db`. The hosted app starts with a new PostgreSQL
database and a newly seeded administrator. If you need to preserve local users,
expenses, or receipt files, plan and test a separate SQLite-to-PostgreSQL data
migration and copy the matching receipt files to persistent storage. Do not
commit the SQLite databases or receipts to GitHub as a migration method.

## Troubleshooting

| Symptom | Check |
|---|---|
| The API seems slow on its first request | A free web service may be waking from sleep; allow about a minute. |
| API deploy fails before starting | Check API logs, admin email/password requirements, and whether PostgreSQL is available. |
| Migration step fails | Check API logs and confirm `DATABASE_URL` references `finflow-db`. The migration runs in the start command on free service. |
| UI loads but API requests fail | Confirm `VITE_API_URL` is the API URL plus `/api/v1`, and redeploy the static site after changing it. |
| Browser reports a CORS error | Set API `CORS_ORIGINS` and `FRONTEND_URL` to the exact frontend origin, then redeploy the API. |
| Verification or reset email is not received | Render free web services cannot send SMTP over ports 25, 465, or 587. |
| A receipt disappears or returns 404 | This is expected after a free API restart, redeploy, or spin-down; the free filesystem is temporary. |
| Existing local login does not work | Render has a separate, new database unless you performed a data migration. Use the seeded Render administrator. |
| Database becomes unavailable after a month | Free Render Postgres expires 30 days after creation. Upgrade it during the grace period to retain it; otherwise plan for the data to be deleted. |

Render references: [Web Services](https://render.com/docs/web-services),
[Static Sites](https://render.com/docs/static-sites),
[Postgres](https://render.com/docs/postgresql),
[Blueprints](https://render.com/docs/blueprint-spec),
[free instance limits](https://render.com/docs/free),
[Postgres backups](https://render.com/docs/postgresql-backups), and
[persistent disks](https://render.com/docs/disks).

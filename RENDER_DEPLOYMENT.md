# Deploy FinFlow to Render (Free Plan)

This is a first-time deployment walkthrough for Render's free services. It
deploys the React/Vite frontend, FastAPI backend, and a Render PostgreSQL
database using the root `render.yaml` Blueprint.

> **Use this free setup for learning and demos only, not for real financial or
> personal data.** Render's free PostgreSQL database expires 30 days after
> creation, and the free API has no persistent disk. Database expiration can
> eventually delete all your app data, while uploaded receipt files can vanish
> whenever the API restarts, redeploys, or spins down. Free services are not a
> reliable production or backup solution.

## What the free Blueprint creates

| Resource | Render type | What to expect on free |
|---|---|---|
| `finflow-api` | Python web service | Sleeps after 15 minutes without traffic; first request after sleep can take about a minute. |
| `finflow-ui` | Static site | Hosted free; the frontend itself does not sleep. |
| `finflow-db` | PostgreSQL | 1 GB maximum and expires 30 days after creation. |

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

## Create the free Render services

1. In the Render Dashboard, click **New → Blueprint**. Do not create a
   standalone web service; the Blueprint creates and connects all three
   resources for you.
2. Connect GitHub if asked, then choose the `nisha2811/FinFlow` repository and
   the branch containing your latest code (usually `main`).
3. Render reads `render.yaml` from the repository root and shows the services
   it will create. Confirm that the API and database plans say **Free** and
   that no persistent disk is listed. Review the resources before continuing.
4. Render asks for `ADMIN_EMAIL` and `ADMIN_PASSWORD`, which are intentionally
   not stored in Git. Enter the email you will use to sign in and a unique
   password with at least 8 characters, including uppercase, lowercase, a
   number, and a symbol. Do not use the example credentials from
   `.env.example`.
5. Apply the Blueprint. Wait for the database, API, and static site to finish
   creating and deploying. The API's **Logs** should show
   `alembic upgrade head` completing before Uvicorn starts. The first build can
   take several minutes.

### If the first deploy does not become live

- Open the API service and inspect **Logs** for the first error. Confirm
  `DATABASE_URL` is present in **Environment** and that the database finished
  provisioning.
- If Render says a service name is already in use, it may assign a different
  public URL. Use the actual URLs shown in the service pages and follow
  [If Render assigns different URLs](#if-render-assigns-different-urls).
- If the database migration fails, do not set `AUTO_CREATE_TABLES=true`.
  Check the API build/deploy logs and database status; correct the cause, then
  use **Manual Deploy → Deploy latest commit**.

## Connect the frontend and API

The Blueprint uses these expected URLs when the service names are available:

- Frontend: `https://finflow-ui.onrender.com`
- API: `https://finflow-api.onrender.com`
- API health endpoint: `https://finflow-api.onrender.com/health`

### If Render assigns different URLs

Copy the actual URL from each service's Render page. In the API service's
**Environment**, set both `FRONTEND_URL` and `CORS_ORIGINS` to the exact
frontend origin, for example `https://your-ui-name.onrender.com`. Use only the
scheme and hostname: no trailing slash and no path. Save changes and let the API
redeploy.

In the static site service's **Environment**, set `VITE_API_URL` to the API URL
plus `/api/v1`, for example
`https://your-api-name.onrender.com/api/v1`. Because this value is embedded
during the frontend build, changing it requires a new static-site build and
deploy. Save the change and choose **Manual Deploy → Deploy latest commit** if
Render does not redeploy automatically.

If you change these values in Render's dashboard, also update `render.yaml` in
GitHub to match. Otherwise, a later Blueprint sync may restore the values in
the file.

## Verify the deployment

1. Open `https://YOUR-API.onrender.com/health`. Expect:
   `{"status":"ok"}`. If it has been idle, wait for the service to wake.
2. Open `https://YOUR-API.onrender.com/health/ready`. Expect a response with
   `"status":"ready"`. This confirms the API can connect to PostgreSQL.
3. Open the frontend's `onrender.com` URL. Register or sign in with the
   administrator email and password entered during Blueprint creation.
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

The Blueprint generates `SECRET_KEY` for the API. Keep it private and do not
change it casually: changing it invalidates existing login tokens.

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

Render references: [Blueprints](https://render.com/docs/blueprint-spec),
[free instance limits](https://render.com/docs/free),
[Postgres backups](https://render.com/docs/postgresql-backups), and
[persistent disks](https://render.com/docs/disks).

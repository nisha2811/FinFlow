# Deploy FinFlow to Render

This guide deploys the complete app: a FastAPI backend, a React/Vite frontend,
PostgreSQL, and persistent receipt storage. It assumes this is your first Render
deployment and that you want a fresh production database.

## What this setup creates

The root `render.yaml` is a Render Blueprint. Render uses it to create:

| Resource | Purpose |
|---|---|
| `finflow-api` | FastAPI backend, database migrations, admin account and background jobs |
| `finflow-ui` | React frontend served as a static site |
| `finflow-db` | PostgreSQL database for application data |
| `receipts` disk | Persistent storage for uploaded receipts |

The API and database are configured on paid plans so the API can run Alembic
migrations and keep receipt files across restarts. The UI is a static site.
Review [Render pricing](https://render.com/pricing) before creating resources;
charges depend on your account, selected plans, storage, and usage. Render's
free web services have an ephemeral filesystem, and free Postgres databases
expire after 30 days, so they are not suitable for this data-persisting setup.

## Before you start

1. Create/sign in to [Render](https://dashboard.render.com/).
2. Put this project in a GitHub repository that Render can access. Do not upload
   `.env`, a local `.db` file, `node_modules`, `.venv`, or real receipt files.
   The project's `.gitignore` excludes these.
3. If you have existing local data, read [Existing local data](#existing-local-data)
   before you switch users to the hosted app.

### Push the project to GitHub (Windows PowerShell)

Create an empty repository on GitHub (do not add a README or license there), then
open PowerShell in this project folder and run:

```powershell
git init
git add .
git status
```

Check `git status` carefully: `.env`, database files, and receipt images should
not appear. If they do, stop and fix `.gitignore` before proceeding. Then commit
and replace the URL with your own GitHub repository:

```powershell
git commit -m "Prepare FinFlow for Render"
git branch -M main
git remote add origin https://github.com/YOUR-USERNAME/YOUR-REPOSITORY.git
git push -u origin main
```

If Git reports that this folder is already a repository, do not run `git init`;
check `git status` and use the repository's existing remote/branch workflow.

## Create the Render services

1. In the Render Dashboard choose **New → Blueprint**.
2. Connect your GitHub account, select the repository, and select the `main`
   branch.
3. Render finds the root `render.yaml` and shows the resources it will create.
   Review the resources and costs before confirming.
4. Render asks for `ADMIN_EMAIL` and `ADMIN_PASSWORD` because they are marked
   private in the Blueprint. Enter the email you will use to sign in and a
   unique password with at least 8 characters, including uppercase, lowercase,
   a number, and a symbol. Do not use the example credentials from `.env.example`.
5. Confirm the Blueprint and wait for the services to finish their first deploy.
   The API's pre-deploy step runs `alembic upgrade head` before it starts.

The API and UI URLs are initially configured as:

- UI: `https://finflow-ui.onrender.com`
- API: `https://finflow-api.onrender.com`

If Render assigns different URLs (for example, because a name is unavailable),
replace `https://finflow-ui.onrender.com` in the API's `FRONTEND_URL` and
`CORS_ORIGINS` values, and replace the API URL in the UI's `VITE_API_URL`.
`VITE_API_URL` is included in the frontend build, so changing it requires
**Save, rebuild, and deploy** for the UI. The UI variable must end in
`/api/v1`.

## Check that the deployment works

1. Open the API's **Logs** page. Confirm the migration command completed and
   the service is live.
2. Open `https://YOUR-API.onrender.com/health`. Expected response:
   `{"status":"ok"}`.
3. Open `https://YOUR-API.onrender.com/health/ready`. Expected response has
   `"status":"ready"`. This checks the database connection.
4. Open the UI's `onrender.com` URL. Register/sign in and try the main screens.
   The initial administrator is created from the values you entered.
5. Create a test expense, upload a small receipt, then open that receipt again.
   After a later API restart/deploy, verify the receipt is still accessible.

Production API documentation (`/docs`) is intentionally disabled by the app.

## Important settings and how to change them

In the Render Dashboard, open a service and choose **Environment** to edit its
environment variables.

### Administrator

`ADMIN_EMAIL` and `ADMIN_PASSWORD` seed the single administrator. Because
`ADMIN_SYNC_ON_STARTUP=true`, the app syncs this administrator's email and
password from these Render variables each time the API starts. If you change
the admin password, update `ADMIN_PASSWORD` in Render as well or it will be
reset to the configured value on a restart.

### Email and account registration

Email is not preconfigured. Without working SMTP settings, the seeded
administrator can sign in, but public self-registration and password recovery
cannot send verification/reset messages. To enable email, add these variables
to the **API** service in Render:

| Variable | Value |
|---|---|
| `MAIL_USERNAME` | SMTP account username |
| `MAIL_PASSWORD` | SMTP password or provider app password |
| `MAIL_FROM` | Verified sender email address |
| `MAIL_FROM_NAME` | `FinFlow` (optional) |
| `MAIL_SERVER` | SMTP server hostname |
| `MAIL_PORT` | Provider's SMTP port, commonly `587` |
| `MAIL_STARTTLS` | `true` for STARTTLS, commonly used with port `587` |
| `MAIL_SSL_TLS` | `false` for STARTTLS; use `true` only for implicit TLS |

Use your email provider's SMTP instructions. Do not put credentials in the
repository or in the frontend. Save and deploy the API after adding the
variables. Free Render web services cannot send outbound SMTP on ports 465/587;
this Blueprint uses a paid API service.

### Receipts and backups

The API writes receipt files to the mounted `receipts` disk. Do not remove the
disk or change `UPLOAD_DIR` without migrating existing receipt files first.
The disk is attached to one API instance, so keep the service at one instance.
Render documents daily disk snapshots with seven-day retention; these do not
replace a separate backup plan.

PostgreSQL contains users, expenses, settings, and receipt file paths; the
actual receipt files live on the disk. Back up both before making destructive
changes. Review Render's [Postgres backup and recovery guide](https://render.com/docs/postgresql-backups)
and [disk documentation](https://render.com/docs/disks).

### Database migrations

Normal Git deployments run `alembic upgrade head` as the API's pre-deploy
command. Do not set `AUTO_CREATE_TABLES=true` in production. For local
development, keep using `.env` and the existing SQLite configuration.

## Existing local data

Creating the Render database does **not** copy data from
`expense_management.db` or `expense_management_backup.db`. The hosted app starts
with a new PostgreSQL database and a newly seeded administrator. If you need to
preserve local users, expenses, or receipt files, plan and test a separate
SQLite-to-PostgreSQL data migration and copy the matching receipt files before
pointing real users to Render. Do not commit the SQLite databases or receipts to
GitHub as a migration method.

## Troubleshooting

| Symptom | Check |
|---|---|
| API deploy fails before starting | API logs; confirm the admin email/password meet the requirements and PostgreSQL is available. |
| Migration step fails | API deploy logs; check that `DATABASE_URL` is set from `finflow-db` and the database is available. |
| UI loads but API requests fail | Confirm the UI's `VITE_API_URL` is the API URL plus `/api/v1`; rebuild the UI after changing it. |
| Browser reports a CORS error | Set API `CORS_ORIGINS` to the exact UI origin (scheme and hostname, no path or trailing slash), then redeploy the API. |
| Verification/reset email is not received | Check that every required `MAIL_*` value is configured correctly and inspect API logs. |
| Receipt disappears or returns 404 | Confirm the API disk is mounted and `UPLOAD_DIR` exactly matches its mount path. |
| A local login does not work on Render | Render has a separate, new database unless you performed a data migration. Use the seeded Render administrator. |

For Render's current behavior and limitations, see [Blueprints](https://render.com/docs/blueprint-spec),
[persistent disks](https://render.com/docs/disks), and [free service limits](https://render.com/docs/free).

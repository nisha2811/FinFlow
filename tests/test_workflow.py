"""Policies, budgets, multi-level approvals, delegation, escalation, drafts, currency, trash, payments."""
import asyncio
import io
from datetime import timedelta

import pytest

from app.core.time import utcnow
from app.db.database import SessionLocal
from app.models.expense import Expense
from app.models.misc import AppSetting, Budget, EmailOutbox, Policy
from tests.conftest import USER_PASSWORD
from tests.test_expenses import PNG, _create


@pytest.fixture(autouse=True)
def clean_config():
    yield
    db = SessionLocal()
    for model in (Policy, Budget, AppSetting):
        db.query(model).delete()
    db.query(EmailOutbox).delete()
    db.commit()
    db.close()


def _expense(client, team, **kw):
    response = _create(client, team["employee"], **kw)
    assert response.status_code == 200, response.text
    return response.json()


def _get(client, headers, expense_id):
    return client.get(f"/api/v1/expenses/{expense_id}", headers=headers).json()


# ----------------------------------------------------------------- multi-level approval
def test_large_claims_need_manager_then_admin(client, team, admin_headers):
    big = _expense(client, team, amount=30000)["id"]
    assert _get(client, team["employee"], big)["needs_admin"] is True
    forwarded = client.post(f"/api/v1/approvals/{big}/approve", headers=team["manager"]).json()
    assert forwarded["outcome"] == "forwarded"
    detail = _get(client, team["employee"], big)
    assert detail["status"] == "PENDING" and detail["awaiting"] == "ADMIN" and detail["manager_approved_by"]
    assert client.post(f"/api/v1/approvals/{big}/approve", headers=team["manager"]).status_code == 403  # no longer theirs
    assert client.post(f"/api/v1/approvals/{big}/approve", headers=admin_headers).json()["outcome"] == "approved"
    assert _get(client, team["employee"], big)["status"] == "APPROVED"


def test_small_claims_need_only_the_manager(client, team):
    small = _expense(client, team, amount=500)["id"]
    assert client.post(f"/api/v1/approvals/{small}/approve", headers=team["manager"]).json()["outcome"] == "approved"


def test_employee_without_manager_goes_straight_to_admin(client, make_user, admin_headers):
    _, _, loner = make_user("EMPLOYEE")
    expense_id = _create(client, loner).json()["id"]
    assert _get(client, loner, expense_id)["awaiting"] == "ADMIN"
    assert client.post(f"/api/v1/approvals/{expense_id}/approve", headers=admin_headers).status_code == 200


def test_threshold_is_configurable_in_settings(client, team, admin_headers):
    assert client.put("/api/v1/settings", headers=admin_headers, json={"admin_approval_threshold": 0}).status_code == 200
    expense_id = _expense(client, team, amount=90000)["id"]
    assert _get(client, team["employee"], expense_id)["needs_admin"] is False


# ----------------------------------------------------------------- delegation & escalation
def test_delegate_can_approve_while_delegation_is_active(client, team, make_user):
    delegate_id, _, delegate = make_user("MANAGER")
    expense_id = _expense(client, team)["id"]
    assert client.post(f"/api/v1/approvals/{expense_id}/approve", headers=delegate).status_code == 403

    until = (utcnow() + timedelta(days=3)).date().isoformat()
    assert client.put("/api/v1/auth/delegation", headers=team["manager"], json={"delegate_id": delegate_id, "until": until}).status_code == 200
    assert client.get(f"/api/v1/expenses/{expense_id}", headers=delegate).status_code == 200
    assert client.post(f"/api/v1/approvals/{expense_id}/approve", headers=delegate).status_code == 200

    assert client.put("/api/v1/auth/delegation", headers=team["manager"], json={}).status_code == 200
    other = _expense(client, team)["id"]
    assert client.post(f"/api/v1/approvals/{other}/approve", headers=delegate).status_code == 403


def test_delegation_validation(client, team, make_user):
    me = team["manager_id"]
    yesterday = (utcnow() - timedelta(days=1)).date().isoformat()
    other_id, _, _ = make_user("MANAGER")
    assert client.put("/api/v1/auth/delegation", headers=team["manager"], json={"delegate_id": me, "until": "2999-01-01"}).status_code == 422
    assert client.put("/api/v1/auth/delegation", headers=team["manager"], json={"delegate_id": other_id, "until": yesterday}).status_code == 422
    assert client.put("/api/v1/auth/delegation", headers=team["employee"], json={}).status_code == 403


def test_stale_claims_escalate_to_admin(client, team, admin_headers):
    from app.services.approval_service import escalate_stale

    expense_id = _expense(client, team)["id"]
    db = SessionLocal()
    db.query(Expense).filter(Expense.id == expense_id).update({"submitted_at": utcnow() - timedelta(days=10)})
    db.commit()
    assert escalate_stale(db) >= 1
    db.close()
    detail = _get(client, admin_headers, expense_id)
    assert detail["awaiting"] == "ADMIN" and detail["escalated_at"]
    assert client.post(f"/api/v1/approvals/{expense_id}/approve", headers=team["manager"]).status_code == 403
    assert client.post(f"/api/v1/approvals/{expense_id}/approve", headers=admin_headers).status_code == 200


# ----------------------------------------------------------------- policies
def test_policy_flags_and_auto_rejects(client, team, admin_headers):
    flag = client.post("/api/v1/policies", headers=admin_headers, json={"name": "Meal cap", "category": "Food", "max_amount": 1500, "action": "FLAG"})
    assert flag.status_code == 200
    flagged = _expense(client, team, amount=2000, category="Food")
    assert flagged["status"] == "PENDING" and flagged["flags"][0]["code"] == "POLICY_LIMIT"
    assert _expense(client, team, amount=1000, category="Food")["flags"] == []

    client.post("/api/v1/policies", headers=admin_headers, json={"name": "Hard cap", "max_amount": 50000, "action": "REJECT"})
    rejected = _expense(client, team, amount=60000, category="Travel")
    assert rejected["status"] == "REJECTED"
    detail = _get(client, team["employee"], rejected["id"])
    assert detail["approved_by"] == "Policy Engine" and "Auto-rejected" in detail["review_comment"]


def test_policy_check_endpoint_previews_findings(client, team, admin_headers):
    client.post("/api/v1/policies", headers=admin_headers, json={"name": "Meal cap", "category": "Food", "max_amount": 1500, "action": "FLAG"})
    check = client.post("/api/v1/policies/check", headers=team["employee"], json={"category": "Food", "amount": 3000}).json()
    assert check["flags"] and check["blocked"] is False and check["needs_admin"] is False
    assert client.post("/api/v1/policies/check", headers=team["employee"], json={"category": "Nope", "amount": 5}).status_code == 422


def test_only_admin_manages_policies(client, team):
    body = {"name": "X cap", "max_amount": 10}
    assert client.post("/api/v1/policies", headers=team["manager"], json=body).status_code == 403
    assert client.get("/api/v1/policies", headers=team["employee"]).status_code == 200


# ----------------------------------------------------------------- budgets
def test_budget_usage_warning_and_overrun_flag(client, team, admin_headers):
    created = client.post("/api/v1/budgets", headers=admin_headers, json={"scope_type": "EMPLOYEE", "scope_id": team["employee_id"], "amount": 1000})
    assert created.status_code == 200 and created.json()["spent"] == 0
    _expense(client, team, amount=850)
    mine = client.get("/api/v1/budgets", headers=team["employee"]).json()
    assert len(mine) == 1 and mine[0]["spent"] == 850 and mine[0]["state"] == "warning" and mine[0]["remaining"] == 150
    over = _expense(client, team, amount=300)
    assert any(f["code"] == "BUDGET_EXCEEDED" for f in over["flags"])
    assert client.get("/api/v1/budgets", headers=team["employee"]).json()[0]["state"] == "over"


def test_budget_visibility_and_validation(client, team, admin_headers, make_user):
    budget = client.post("/api/v1/budgets", headers=admin_headers, json={"scope_type": "TEAM", "scope_id": team["manager_id"], "amount": 5000}).json()
    assert [b["id"] for b in client.get("/api/v1/budgets", headers=team["manager"]).json()] == [budget["id"]]
    assert [b["id"] for b in client.get("/api/v1/budgets", headers=team["employee"]).json()] == [budget["id"]]  # their team's budget
    _, _, stranger = make_user("EMPLOYEE")
    assert client.get("/api/v1/budgets", headers=stranger).json() == []
    assert client.post("/api/v1/budgets", headers=admin_headers, json={"scope_type": "EMPLOYEE", "amount": 10}).status_code == 422
    assert client.post("/api/v1/budgets", headers=admin_headers, json={"scope_type": "CATEGORY", "amount": 10}).status_code == 422
    assert client.post("/api/v1/budgets", headers=team["manager"], json={"scope_type": "ORG", "amount": 10}).status_code == 403


def test_category_budget_counts_only_that_category(client, team, admin_headers):
    client.post("/api/v1/budgets", headers=admin_headers, json={"scope_type": "CATEGORY", "category": "Food", "amount": 10000000})
    spent = lambda: client.get("/api/v1/budgets", headers=admin_headers).json()[0]["spent"]  # noqa: E731
    before = spent()
    _expense(client, team, amount=400, category="Food")
    assert spent() == before + 400
    _expense(client, team, amount=999, category="Travel")
    assert spent() == before + 400


# ----------------------------------------------------------------- info requests / comments
def test_request_info_then_employee_reply_resumes_review(client, team):
    expense_id = _expense(client, team)["id"]
    assert client.post(f"/api/v1/approvals/{expense_id}/request-info", headers=team["employee"], json={"body": "hi"}).status_code == 403
    assert client.post(f"/api/v1/approvals/{expense_id}/request-info", headers=team["manager"], json={"body": "Please attach the invoice"}).status_code == 200
    assert _get(client, team["employee"], expense_id)["status"] == "NEEDS_INFO"
    assert client.post(f"/api/v1/approvals/{expense_id}/approve", headers=team["manager"]).status_code == 400

    reply = client.post(f"/api/v1/expenses/{expense_id}/comments", headers=team["employee"], json={"body": "Invoice attached"}).json()
    assert reply["status"] == "PENDING"
    thread = client.get(f"/api/v1/expenses/{expense_id}/comments", headers=team["manager"]).json()
    assert [c["kind"] for c in thread] == ["INFO_REQUEST", "COMMENT"]
    assert client.post(f"/api/v1/approvals/{expense_id}/approve", headers=team["manager"]).status_code == 200


def test_comments_are_private_to_people_who_can_see_the_expense(client, team, make_user):
    expense_id = _expense(client, team)["id"]
    _, _, stranger = make_user("EMPLOYEE")
    assert client.post(f"/api/v1/expenses/{expense_id}/comments", headers=stranger, json={"body": "hello"}).status_code == 403


# ----------------------------------------------------------------- drafts, currency, trash
def test_draft_lifecycle(client, team):
    made = _create(client, team["employee"], save_as_draft="true", file=None)
    # TestClient cannot send "no file" through _create; use a direct request instead
    response = client.post("/api/v1/expenses/create-with-receipt", headers=team["employee"],
                           data={"title": "Half done", "amount": "120", "category": "Office", "save_as_draft": "true"})
    assert response.status_code == 200 and response.json()["status"] == "DRAFT"
    draft_id = response.json()["id"]
    assert made.status_code in (200, 422)
    assert client.get(f"/api/v1/expenses/{draft_id}", headers=team["manager"]).status_code == 403  # drafts are private
    assert client.post(f"/api/v1/expenses/{draft_id}/submit", headers=team["employee"]).status_code == 422  # needs receipt
    uploaded = client.post(f"/api/v1/expenses/{draft_id}/receipt", headers=team["employee"], files={"file": ("r.png", io.BytesIO(PNG), "image/png")})
    assert uploaded.status_code == 200
    submitted = client.post(f"/api/v1/expenses/{draft_id}/submit", headers=team["employee"])
    assert submitted.status_code == 200 and submitted.json()["status"] == "PENDING"
    assert client.get(f"/api/v1/expenses/{draft_id}", headers=team["manager"]).status_code == 200


def test_drafts_are_excluded_from_totals(client, team):
    client.post("/api/v1/expenses/create-with-receipt", headers=team["employee"], data={"title": "Draft only", "amount": "777", "category": "Food", "save_as_draft": "true"})
    data = client.get("/api/v1/dashboard/employee_dashboard", headers=team["employee"]).json()
    assert data["drafts"] == 1 and data["total_amount"] == 0 and data["total_expenses"] == 0


def test_manager_cannot_save_draft_for_someone(client, team):
    response = client.post("/api/v1/expenses/create-with-receipt", headers=team["manager"],
                           data={"title": "x y", "amount": "5", "category": "Food", "employee_id": team["employee_id"], "save_as_draft": "true"})
    assert response.status_code == 422


def test_multi_currency_conversion_uses_configured_rate(client, team, admin_headers):
    usd = _expense(client, team, amount=100, currency="USD")["id"]
    detail = _get(client, team["employee"], usd)
    assert detail["currency"] == "USD" and detail["original_amount"] == 100 and detail["amount"] == 100 * detail["exchange_rate"]
    client.put("/api/v1/settings", headers=admin_headers, json={"exchange_rates": {"USD": 80}})
    again = _get(client, team["employee"], _expense(client, team, amount=100, currency="USD")["id"])
    assert again["amount"] == 8000 and again["exchange_rate"] == 80
    assert _get(client, team["employee"], usd)["exchange_rate"] != 80  # historic rate is preserved
    assert _create(client, team["employee"], currency="XXX").status_code == 422


def test_soft_delete_trash_restore_and_purge(client, team, admin_headers):
    expense_id = _expense(client, team)["id"]
    assert client.delete(f"/api/v1/expenses/{expense_id}", headers=team["employee"]).status_code == 200
    assert client.get(f"/api/v1/expenses/{expense_id}", headers=team["employee"]).status_code == 404
    assert expense_id in [e["id"] for e in client.get("/api/v1/expenses/trash", headers=admin_headers).json()["data"]]
    assert client.get("/api/v1/expenses/trash", headers=team["manager"]).status_code == 403
    assert client.post(f"/api/v1/expenses/{expense_id}/restore", headers=admin_headers).status_code == 200
    assert client.get(f"/api/v1/expenses/{expense_id}", headers=team["employee"]).status_code == 200
    client.delete(f"/api/v1/expenses/{expense_id}", headers=team["employee"])
    assert client.delete(f"/api/v1/expenses/{expense_id}/purge", headers=admin_headers).status_code == 200
    assert client.get(f"/api/v1/expenses/{expense_id}/timeline", headers=admin_headers).status_code == 404


def test_retention_job_purges_old_trash(client, team, admin_headers):
    from app.services.jobs import purge_trash

    expense_id = _expense(client, team)["id"]
    client.delete(f"/api/v1/expenses/{expense_id}", headers=team["employee"])
    db = SessionLocal()
    db.query(Expense).filter(Expense.id == expense_id).update({"deleted_at": utcnow() - timedelta(days=400)})
    db.commit()
    assert purge_trash(db) >= 1
    assert db.query(Expense).filter(Expense.id == expense_id).first() is None
    db.close()


# ----------------------------------------------------------------- payments
def test_payment_flow_and_payroll_export(client, team, admin_headers):
    expense_id = _expense(client, team, amount=400)["id"]
    client.post(f"/api/v1/approvals/{expense_id}/approve", headers=team["manager"])
    assert client.post("/api/v1/payments/mark-paid", headers=team["manager"], json={"expense_ids": [expense_id], "reference": "UTR1234"}).status_code == 403
    payroll = client.get("/api/v1/payments/payroll/export", headers=admin_headers)
    assert payroll.status_code == 200 and payroll.content[:2] == b"PK"
    assert client.get("/api/v1/payments/summary", headers=admin_headers).json()["unpaid_count"] >= 1

    paid = client.post("/api/v1/payments/mark-paid", headers=admin_headers, json={"expense_ids": [expense_id], "reference": "UTR1234"}).json()
    assert paid["succeeded"] == [expense_id]
    detail = _get(client, team["employee"], expense_id)
    assert detail["status"] == "PAID" and detail["payment_reference"] == "UTR1234" and detail["paid_at"]
    again = client.post("/api/v1/payments/mark-paid", headers=admin_headers, json={"expense_ids": [expense_id], "reference": "UTR9"}).json()
    assert again["failed"]
    assert any(n["kind"] == "EXPENSE_PAID" for n in client.get("/api/v1/notifications", headers=team["employee"]).json()["data"])


def test_pending_expense_cannot_be_paid(client, team, admin_headers):
    expense_id = _expense(client, team)["id"]
    result = client.post("/api/v1/payments/mark-paid", headers=admin_headers, json={"expense_ids": [expense_id], "reference": "REF1"}).json()
    assert result["failed"] and not result["succeeded"]


# ----------------------------------------------------------------- expense reports
def test_expense_report_groups_and_submits_drafts(client, team):
    report = client.post("/api/v1/expense-reports", headers=team["employee"], json={"title": "Mumbai client visit"}).json()
    ids = []
    for amount in (100, 250):
        r = client.post("/api/v1/expenses/create-with-receipt", headers=team["employee"], files={"file": ("r.png", io.BytesIO(PNG), "image/png")},
                        data={"title": f"Trip {amount}", "amount": str(amount), "category": "Travel", "save_as_draft": "true", "report_id": report["id"]})
        assert r.status_code == 200, r.text
        ids.append(r.json()["id"])
    detail = client.get(f"/api/v1/expense-reports/{report['id']}", headers=team["employee"]).json()
    assert detail["count"] == 2 and detail["total"] == 350

    submitted = client.post(f"/api/v1/expense-reports/{report['id']}/submit", headers=team["employee"])
    assert submitted.status_code == 200 and submitted.json()["status"] == "SUBMITTED"
    assert all(_get(client, team["manager"], i)["status"] == "PENDING" for i in ids)
    assert any(r["id"] == report["id"] for r in client.get("/api/v1/expense-reports", headers=team["manager"]).json())
    assert client.get(f"/api/v1/expense-reports/{report['id']}/export", headers=team["manager"]).content[:2] == b"PK"
    assert client.post(f"/api/v1/expense-reports/{report['id']}/submit", headers=team["employee"]).status_code == 400


def test_empty_report_cannot_be_submitted_and_others_cannot_touch_it(client, team, make_user):
    report = client.post("/api/v1/expense-reports", headers=team["employee"], json={"title": "Empty one"}).json()
    assert client.post(f"/api/v1/expense-reports/{report['id']}/submit", headers=team["employee"]).status_code == 422
    _, _, stranger = make_user("EMPLOYEE")
    assert client.delete(f"/api/v1/expense-reports/{report['id']}", headers=stranger).status_code == 404


# ----------------------------------------------------------------- settings
def test_settings_admin_only_and_categories_are_dynamic(client, team, admin_headers):
    assert client.get("/api/v1/settings", headers=team["manager"]).status_code == 403
    assert client.put("/api/v1/settings", headers=team["employee"], json={"retention_days": 5}).status_code == 403
    assert client.put("/api/v1/settings", headers=admin_headers, json={"retention_days": 0}).status_code == 422
    assert _create(client, team["employee"], category="Gifts").status_code == 422
    client.put("/api/v1/settings", headers=admin_headers, json={"categories": ["Food", "Gifts"]})
    assert _create(client, team["employee"], category="gifts").status_code == 200
    public = client.get("/api/v1/settings/public", headers=team["employee"]).json()
    assert public["categories"] == ["Food", "Gifts"] and public["exchange_rates"]["INR"] == 1.0


def test_lockout_rules_come_from_settings(client, team, admin_headers, make_user):
    client.put("/api/v1/settings", headers=admin_headers, json={"login_max_attempts": 3})
    _, email, _ = make_user("EMPLOYEE")
    for _ in range(3):
        client.post("/api/v1/auth/login", data={"username": email, "password": "Wrong#Pass1"})
    assert client.post("/api/v1/auth/login", data={"username": email, "password": USER_PASSWORD}).status_code == 429


# ----------------------------------------------------------------- analytics
def test_analytics_comparison_and_departments(client, team, admin_headers):
    client.patch(f"/api/v1/auth/users/{team['employee_id']}", headers=admin_headers, json={"department": "Sales", "cost_center": "CC-9"})
    _expense(client, team, amount=500)
    data = client.get("/api/v1/dashboard", headers=admin_headers).json()
    assert "Sales" in [d["department"] for d in data["departments"]]
    comp = data["comparison"]
    assert comp["current_month"]["amount"] >= 500 and "mom_pct" in comp and "yoy_pct" in comp
    sales = client.get("/api/v1/expenses", headers=admin_headers, params={"department": "Sales"}).json()
    assert sales["total"] >= 1


# ----------------------------------------------------------------- email
def test_email_outbox_respects_preferences_and_delivers(client, team, monkeypatch):
    from app.core import email as mail
    from app.core.config import settings

    monkeypatch.setattr(settings, "MAIL_USERNAME", "sender@example.com")
    monkeypatch.setattr(settings, "MAIL_PASSWORD", "not-a-real-password")
    sent = []

    async def fake_deliver(to, subject, html, attachment=None):
        sent.append((to, subject))
        return True

    monkeypatch.setattr(mail, "deliver", fake_deliver)
    _expense(client, team)
    db = SessionLocal()
    assert db.query(EmailOutbox).filter(EmailOutbox.status == "PENDING").count() >= 1
    assert asyncio.run(mail.process_outbox(db)) >= 1
    assert sent and all("FinFlow" in s for _, s in sent)
    assert db.query(EmailOutbox).filter(EmailOutbox.status == "PENDING").count() == 0

    client.put("/api/v1/auth/preferences", headers=team["manager"], json={"email_on_approval_needed": False})
    before = db.query(EmailOutbox).count()
    _expense(client, team)
    assert db.query(EmailOutbox).count() == before  # manager opted out
    db.close()


def test_no_email_is_queued_when_mail_is_not_configured(client, team):
    _expense(client, team)
    db = SessionLocal()
    assert db.query(EmailOutbox).count() == 0
    db.close()


def test_daily_digest_is_sent_once(client, team, monkeypatch, admin_headers):
    from app.core.config import settings
    from app.services.jobs import send_digests

    monkeypatch.setattr(settings, "MAIL_USERNAME", "sender@example.com")
    monkeypatch.setattr(settings, "MAIL_PASSWORD", "not-a-real-password")
    client.put("/api/v1/settings", headers=admin_headers, json={"digest_hour_utc": 0})
    _expense(client, team)
    db = SessionLocal()
    first = send_digests(db)
    assert first >= 1 and send_digests(db) == 0
    db.close()


def test_monthly_report_attachment(client, team, monkeypatch):
    from app.core.config import settings
    from app.services.jobs import send_report_to

    monkeypatch.setattr(settings, "MAIL_USERNAME", "sender@example.com")
    monkeypatch.setattr(settings, "MAIL_PASSWORD", "not-a-real-password")
    _expense(client, team)
    db = SessionLocal()
    from app.models.user import User

    manager = db.query(User).filter(User.id == team["manager_id"]).one()
    assert send_report_to(db, manager, utcnow() - timedelta(days=1), utcnow() + timedelta(days=1), "test", force=True)
    db.commit()
    row = db.query(EmailOutbox).filter(EmailOutbox.to_email == manager.email).order_by(EmailOutbox.created_at.desc()).first()
    assert row.attachment_data[:2] == b"PK"
    db.close()


def test_backfill_repairs_legacy_rows(client, team):
    from app.db.backfill import backfill

    expense_id = _expense(client, team)["id"]
    db = SessionLocal()
    db.query(Expense).filter(Expense.id == expense_id).update({"currency": None, "original_amount": None, "awaiting": None})
    db.commit()
    backfill(db)
    row = db.query(Expense).filter(Expense.id == expense_id).one()
    assert row.currency == "INR" and row.original_amount == row.amount and row.awaiting == "MANAGER"
    db.close()

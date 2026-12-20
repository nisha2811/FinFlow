import io

from tests.test_expenses import PNG, _create


def _expense(client, team, **kw):
    response = _create(client, team["employee"], **kw)
    assert response.status_code == 200, response.text
    return response.json()["id"]


def test_manager_approves_and_employee_is_notified(client, team):
    expense_id = _expense(client, team)
    response = client.post(f"/api/v1/approvals/{expense_id}/approve", headers=team["manager"], json={"comment": "Looks good"})
    assert response.status_code == 200
    detail = client.get(f"/api/v1/expenses/{expense_id}", headers=team["employee"]).json()
    assert detail["status"] == "APPROVED" and detail["review_comment"] == "Looks good"
    assert detail["approved_at"] is not None
    inbox = client.get("/api/v1/notifications", headers=team["employee"]).json()
    assert any(n["kind"] == "EXPENSE_APPROVED" for n in inbox["data"])


def test_rejection_requires_a_reason(client, team):
    expense_id = _expense(client, team)
    assert client.post(f"/api/v1/approvals/{expense_id}/reject", headers=team["manager"]).status_code == 422
    ok = client.post(f"/api/v1/approvals/{expense_id}/reject", headers=team["manager"], json={"comment": "Missing invoice"})
    assert ok.status_code == 200
    assert client.get(f"/api/v1/expenses/{expense_id}", headers=team["employee"]).json()["status"] == "REJECTED"


def test_cannot_decide_twice(client, team):
    expense_id = _expense(client, team)
    assert client.post(f"/api/v1/approvals/{expense_id}/approve", headers=team["manager"]).status_code == 200
    assert client.post(f"/api/v1/approvals/{expense_id}/approve", headers=team["manager"]).status_code == 400


def test_employee_cannot_approve(client, team):
    expense_id = _expense(client, team)
    assert client.post(f"/api/v1/approvals/{expense_id}/approve", headers=team["employee"]).status_code == 403


def test_manager_cannot_approve_outside_team(client, team, make_user):
    expense_id = _expense(client, team)
    _, _, other_manager = make_user("MANAGER")
    assert client.post(f"/api/v1/approvals/{expense_id}/approve", headers=other_manager).status_code == 403


def test_admin_can_approve_any_expense(client, team, admin_headers):
    expense_id = _expense(client, team)
    assert client.post(f"/api/v1/approvals/{expense_id}/approve", headers=admin_headers).status_code == 200


def test_bulk_decision(client, team, make_user):
    ids = [_expense(client, team) for _ in range(3)]
    outsider_id, _, outsider = make_user("EMPLOYEE")
    foreign = _create(client, outsider).json()["id"]

    result = client.post(
        "/api/v1/approvals/bulk", headers=team["manager"],
        json={"expense_ids": ids + [foreign], "action": "approve"},
    ).json()
    assert sorted(result["succeeded"]) == sorted(ids)
    assert [f["id"] for f in result["failed"]] == [foreign]

    no_reason = client.post(
        "/api/v1/approvals/bulk", headers=team["manager"], json={"expense_ids": ids, "action": "reject"}
    )
    assert no_reason.status_code == 422


def test_timeline_records_the_lifecycle(client, team):
    expense_id = _expense(client, team)
    client.post(f"/api/v1/approvals/{expense_id}/reject", headers=team["manager"], json={"comment": "Duplicate claim"})
    events = client.get(f"/api/v1/expenses/{expense_id}/timeline", headers=team["employee"]).json()
    assert [e["action"] for e in events] == ["EXPENSE_CREATED_WITH_RECEIPT", "EXPENSE_SUBMITTED", "EXPENSE_REJECTED"]
    assert events[-1]["details"]["comment"] == "Duplicate claim"


def test_notifications_can_be_marked_read(client, team):
    _expense(client, team)
    inbox = client.get("/api/v1/notifications", headers=team["manager"]).json()
    first = inbox["data"][0]["id"]
    assert client.post(f"/api/v1/notifications/{first}/read", headers=team["manager"]).status_code == 200
    assert client.post("/api/v1/notifications/read-all", headers=team["manager"]).status_code == 200
    assert client.get("/api/v1/notifications", headers=team["manager"]).json()["unread_count"] == 0
    assert client.post(f"/api/v1/notifications/{first}/read", headers=team["employee"]).status_code == 404

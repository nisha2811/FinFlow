import io
import uuid

PNG = b"\x89PNG\r\n\x1a\n" + b"0" * 64
PDF = b"%PDF-1.4\n" + b"0" * 64


def _create(client, headers, employee_id=None, title=None, amount=250.5, category="Travel", file=None, **extra):
    data = {"title": title or f"Trip {uuid.uuid4().hex[:6]}", "amount": str(amount), "category": category, "description": "d"}
    if employee_id:
        data["employee_id"] = employee_id
    data.update(extra)
    files = {"file": file or ("receipt.png", io.BytesIO(PNG), "image/png")}
    return client.post("/api/v1/expenses/create-with-receipt", headers=headers, data=data, files=files)


def test_health_and_readiness(client):
    assert client.get("/health").json() == {"status": "ok"}
    ready = client.get("/health/ready")
    assert ready.status_code == 200 and ready.json()["status"] == "ready"


def test_security_headers_present(client):
    response = client.get("/health")
    assert response.headers["x-content-type-options"] == "nosniff"
    assert response.headers["x-frame-options"] == "DENY"
    assert response.headers["x-request-id"]


def test_unauthenticated_access_rejected(client):
    assert client.get("/api/v1/expenses").status_code == 401


def test_employee_submits_and_manager_is_notified(client, team):
    created = _create(client, team["employee"])
    assert created.status_code == 200, created.text
    inbox = client.get("/api/v1/notifications", headers=team["manager"]).json()
    assert inbox["unread_count"] >= 1
    assert any(n["kind"] == "EXPENSE_SUBMITTED" for n in inbox["data"])


def test_validation_rejects_bad_input(client, team):
    assert _create(client, team["employee"], amount=-5).status_code == 422
    assert _create(client, team["employee"], category="Nonsense").status_code == 422
    assert _create(client, team["employee"], expense_date="2999-01-01").status_code == 422
    too_far = client.post(
        "/api/v1/expenses", headers=team["employee"],
        json={"title": "x" * 3, "amount": 10_000_001, "category": "Food"},
    )
    assert too_far.status_code == 422


def test_receipt_content_must_match_extension(client, team):
    fake = ("receipt.png", io.BytesIO(b"this is not a png at all"), "image/png")
    assert _create(client, team["employee"], file=fake).status_code == 400
    exe = ("malware.exe", io.BytesIO(b"MZ..."), "application/octet-stream")
    assert _create(client, team["employee"], file=exe).status_code == 400
    pdf = ("bill.pdf", io.BytesIO(PDF), "application/pdf")
    assert _create(client, team["employee"], file=pdf).status_code == 200


def test_listing_filters_sorting_and_pagination(client, team):
    for amount, category in ((100, "Food"), (900, "Travel"), (500, "Food")):
        assert _create(client, team["employee"], amount=amount, category=category).status_code == 200
    base = client.get("/api/v1/expenses", headers=team["employee"], params={"limit": 2}).json()
    assert base["total"] == 3 and base["pages"] == 2 and len(base["data"]) == 2

    food = client.get("/api/v1/expenses", headers=team["employee"], params={"category": "Food"}).json()
    assert food["total"] == 2

    top = client.get(
        "/api/v1/expenses", headers=team["employee"], params={"sort_by": "amount", "order": "desc"}
    ).json()
    assert [e["amount"] for e in top["data"]] == [900, 500, 100]

    ranged = client.get("/api/v1/expenses", headers=team["employee"], params={"min_amount": 400, "max_amount": 600}).json()
    assert ranged["total"] == 1
    assert base["summary"]["by_status"]["PENDING"] == 3


def test_employee_cannot_see_others_expenses(client, team, make_user):
    created = _create(client, team["employee"]).json()
    _, _, stranger = make_user("EMPLOYEE")
    assert client.get(f"/api/v1/expenses/{created['id']}", headers=stranger).status_code == 403
    assert client.get(f"/api/v1/expenses/{created['id']}/receipt", headers=stranger).status_code == 403
    _, _, other_manager = make_user("MANAGER")
    assert client.get(f"/api/v1/expenses/{created['id']}", headers=other_manager).status_code == 403
    assert client.get(f"/api/v1/expenses/{created['id']}", headers=team["manager"]).status_code == 200


def test_receipt_download_and_edit_delete_rules(client, team):
    created = _create(client, team["employee"]).json()
    receipt = client.get(f"/api/v1/expenses/{created['id']}/receipt", headers=team["employee"])
    assert receipt.status_code == 200 and receipt.content.startswith(b"\x89PNG")

    update = client.put(
        f"/api/v1/expenses/{created['id']}", headers=team["employee"],
        json={"title": "Edited title", "amount": 42, "category": "Office", "description": ""},
    )
    assert update.status_code == 200 and update.json()["title"] == "Edited title"

    client.post(f"/api/v1/approvals/{created['id']}/approve", headers=team["manager"])
    assert client.delete(f"/api/v1/expenses/{created['id']}", headers=team["employee"]).status_code == 400
    assert client.put(
        f"/api/v1/expenses/{created['id']}", headers=team["employee"],
        json={"title": "Too late", "amount": 1, "category": "Food"},
    ).status_code == 400


def test_delete_pending_expense_removes_it(client, team):
    created = _create(client, team["employee"]).json()
    assert client.delete(f"/api/v1/expenses/{created['id']}", headers=team["employee"]).status_code == 200
    assert client.get(f"/api/v1/expenses/{created['id']}", headers=team["employee"]).status_code == 404


def test_manager_files_expense_for_team_member_only(client, team, make_user):
    assert _create(client, team["manager"], employee_id=team["employee_id"]).status_code == 200
    assert _create(client, team["manager"]).status_code == 422  # employee required
    outsider_id, _, _ = make_user("EMPLOYEE")
    assert _create(client, team["manager"], employee_id=outsider_id).status_code == 403


def test_exports_are_role_gated_and_valid(client, team):
    _create(client, team["employee"], title="=HYPERLINK(evil)")
    assert client.get("/api/v1/expenses/export/excel", headers=team["employee"]).status_code == 403
    xlsx = client.get("/api/v1/expenses/export/excel", headers=team["manager"])
    assert xlsx.status_code == 200 and xlsx.content[:2] == b"PK"
    csv_response = client.get("/api/v1/expenses/export/csv", headers=team["manager"])
    assert csv_response.status_code == 200
    text = csv_response.content.decode("utf-8-sig")
    assert "'=HYPERLINK(evil)" in text  # formula injection neutralised


def test_categories_endpoint(client, team):
    categories = client.get("/api/v1/expenses/meta/categories", headers=team["employee"]).json()["categories"]
    assert "Travel" in categories and "Other" in categories

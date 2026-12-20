from tests.test_expenses import _create


def test_admin_dashboard_shape(client, admin_headers, team):
    _create(client, team["employee"], amount=300, category="Food")
    data = client.get("/api/v1/dashboard", headers=admin_headers).json()
    for key in ("total_expenses", "pending", "total_amount", "monthly", "categories", "top_spenders", "employees", "managers", "recent"):
        assert key in data
    assert len(data["monthly"]) == 6
    assert data["total_expenses"] >= 1


def test_manager_dashboard_is_scoped_to_team(client, team, make_user):
    _create(client, team["employee"], amount=111)
    _, _, other_employee = make_user("EMPLOYEE")
    _create(client, other_employee, amount=999)
    data = client.get("/api/v1/dashboard/manager_dashboard", headers=team["manager"]).json()
    assert data["total_expenses"] == 1 and data["total_amount"] == 111 and data["team_size"] == 1


def test_employee_dashboard_and_reports(client, team):
    _create(client, team["employee"], amount=50, category="Office")
    data = client.get("/api/v1/dashboard/employee_dashboard", headers=team["employee"]).json()
    assert data["total_expenses"] == 1 and data["pending"] == 1
    overview = client.get("/api/v1/reports/overview", params={"months": 3}, headers=team["employee"]).json()
    assert len(overview["monthly"]) == 3 and overview["categories"][0]["category"] == "Office"
    assert client.get("/api/v1/reports/employee-wise", headers=team["employee"]).status_code == 403
    assert client.get("/api/v1/reports/employee-wise", headers=team["manager"]).status_code == 200


def test_audit_log_is_admin_only_and_filterable(client, admin_headers, team):
    _create(client, team["employee"])
    logs = client.get("/api/v1/audit", headers=admin_headers, params={"action": "USER_LOGIN"}).json()
    assert logs["total"] >= 1 and all(r["action"] == "USER_LOGIN" for r in logs["data"])
    assert "USER_LOGIN" in logs["actions"]
    assert logs["data"][0]["user_name"]
    assert client.get("/api/v1/audit", headers=team["manager"]).status_code == 403

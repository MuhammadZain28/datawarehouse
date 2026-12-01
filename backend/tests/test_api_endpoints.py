import uuid

from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_health_check():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json()["status"] == "healthy"


def test_attendance_risk_threshold_rejects_out_of_range_value():
    login_response = client.post(
        "/api/v1/auth/login",
        json={"username_or_email": "admin", "password": "12345678"},
    )
    assert login_response.status_code == 200
    headers = {"Authorization": f"Bearer {login_response.json()['access_token']}"}

    response = client.get(
        "/api/v1/dashboard/attendance?risk_threshold=101",
        headers=headers,
    )

    assert response.status_code == 422
    valid_response = client.get(
        "/api/v1/dashboard/attendance?risk_threshold=65",
        headers=headers,
    )
    assert valid_response.status_code == 200
    assert "at_risk_students" in valid_response.json()


def test_auth_and_etl_workflow():
    # 1. Login with bootstrapped admin
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"username_or_email": "admin", "password": "12345678"}
    )
    assert login_resp.status_code == 200
    data = login_resp.json()
    assert data["admin"]["role"] == "data_admin"
    token = data["access_token"]
    headers = {"Authorization": f"Bearer {token}"}

    # 2. Who am I
    me_resp = client.get("/api/v1/auth/me", headers=headers)
    assert me_resp.status_code == 200
    assert me_resp.json()["username"] == "admin"
    assert me_resp.json()["role"] == "data_admin"

    # 3. Get loadable entities
    entities_resp = client.get("/api/v1/etl/entities", headers=headers)
    assert entities_resp.status_code == 200
    assert len(entities_resp.json()["entities"]) == 15
    assert entities_resp.json()["dependency_order"][0] == "departments"

    # 4. Upload CSV for fee_types
    u_code = f"T_{uuid.uuid4().hex[:4].upper()}"
    csv_bytes = f"code,name\n{u_code},Tuition Fee\nBUS,Transport Fee\n".encode("utf-8")
    
    upload_resp = client.post(
        "/api/v1/etl/upload",
        data={"target_entity": "fee_types"},
        files={"file": (f"test_fees_{u_code}.csv", csv_bytes, "text/csv")},
        headers=headers,
    )
    assert upload_resp.status_code == 200
    up_data = upload_resp.json()
    import_file_id = up_data["import_file_id"]

    # 5. Validate import
    val_resp = client.post(
        "/api/v1/etl/validate",
        json={"import_file_id": import_file_id},
        headers=headers,
    )
    assert val_resp.status_code == 200
    val_data = val_resp.json()
    assert val_data["valid_records"] == 2
    run_id = val_data["run_id"]

    # 6. Approve and execute load
    appr_resp = client.post(
        "/api/v1/etl/approve",
        json={"import_file_id": import_file_id, "run_id": run_id},
        headers=headers,
    )
    assert appr_resp.status_code == 200
    assert appr_resp.json()["success"] is True

    # 7. Check reconciliation endpoint
    recon_resp = client.get("/api/v1/etl/reconciliation", headers=headers)
    assert recon_resp.status_code == 200
    assert len(recon_resp.json()) > 0

    # 8. Check executive overview dashboard
    dash_resp = client.get("/api/v1/dashboard/overview", headers=headers)
    assert dash_resp.status_code == 200
    dash_data = dash_resp.json()
    assert "students" in dash_data
    assert "data_quality" in dash_data
    assert dash_data["data_quality"]["total_loaded"] >= 2


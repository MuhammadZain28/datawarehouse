import pytest
from app.api.v1.auth import require_data_admin
from fastapi import HTTPException


def test_data_admin_role_is_allowed():
    admin = {"admin_id": 1, "role": "data_admin"}
    assert require_data_admin(admin) is admin


def test_school_admin_cannot_access_data_admin_endpoints():
    with pytest.raises(HTTPException) as exc_info:
        require_data_admin({"admin_id": 2, "role": "school_admin"})

    assert exc_info.value.status_code == 403

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database.session import get_db
from app.services.alert_service import AlertService
from app.api.v1.auth import get_current_admin

router = APIRouter(prefix="/alerts", tags=["Alerts & Exception Monitoring"])


class UpdateRuleRequest(BaseModel):
    threshold: float


def _reject_school_admin_quality_alert(alert_id: int, admin: dict, db: Session) -> None:
    if admin["role"] != "school_admin":
        return
    category = db.execute(
        text("""
            SELECT r.category
            FROM management.alerts a
            JOIN management.alert_rules r ON r.rule_id = a.rule_id
            WHERE a.alert_id = :alert_id
        """),
        {"alert_id": alert_id},
    ).scalar()
    if category == "data_quality":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Data Admin access required")


@router.get("")
def get_alerts(
    status: str | None = None,
    limit: int = 50,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """List detected system alerts."""
    service = AlertService(db)
    return service.get_alerts(
        status_filter=status,
        limit=limit,
        include_data_quality=admin["role"] == "data_admin",
    )


@router.post("/evaluate")
def evaluate_alerts(
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Trigger evaluation of all active alert rules."""
    service = AlertService(db)
    return service.evaluate_all_rules(include_data_quality=admin["role"] == "data_admin")


@router.post("/{alert_id}/acknowledge")
def acknowledge_alert(
    alert_id: int,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Acknowledge an open alert."""
    _reject_school_admin_quality_alert(alert_id, admin, db)
    service = AlertService(db)
    success = service.acknowledge_alert(alert_id)
    if not success:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Alert could not be acknowledged")
    return {"message": f"Alert #{alert_id} acknowledged"}


@router.post("/{alert_id}/resolve")
def resolve_alert(
    alert_id: int,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Resolve an alert."""
    _reject_school_admin_quality_alert(alert_id, admin, db)
    service = AlertService(db)
    success = service.resolve_alert(alert_id)
    if not success:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Alert could not be resolved")
    return {"message": f"Alert #{alert_id} resolved"}


@router.get("/rules")
def get_rules(
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """List configured analytical alert rules."""
    service = AlertService(db)
    return service.get_alert_rules(include_data_quality=admin["role"] == "data_admin")


@router.put("/rules/{rule_id}")
def update_rule(
    rule_id: int,
    req: UpdateRuleRequest,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """Update threshold for an alert rule."""
    if admin["role"] == "school_admin":
        rule_category = db.execute(
            text("SELECT category FROM management.alert_rules WHERE rule_id = :id"),
            {"id": rule_id},
        ).scalar()
        if rule_category == "data_quality":
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Data Admin access required")
    service = AlertService(db)
    success = service.update_rule_threshold(rule_id, req.threshold, actor=admin["username"])
    if not success:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Rule not found")
    return {"message": f"Rule #{rule_id} threshold updated to {req.threshold}"}


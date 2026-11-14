from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.database.session import get_db, get_readonly_db
from app.services.nlq_service import NLQService
from app.api.v1.auth import get_current_admin

router = APIRouter(prefix="/ask-data", tags=["Ask the Data (Natural Language Analytics)"])


class QueryRequest(BaseModel):
    question: str


@router.post("/query")
def ask_question(
    req: QueryRequest,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db),
    readonly_db: Session = Depends(get_readonly_db)
):
    """
    Ask an analytical question in plain natural language.
    Validates SQL using SQLGlot over approved views, executes via read-only connection,
    and returns verified table results with business explanation.
    """
    if not req.question.strip():
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Question cannot be empty")

    service = NLQService(db, readonly_db)
    result = service.answer_question(req.question, actor=admin["username"])
    return result


@router.get("/catalog")
def get_column_catalog(
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """List approved views and column descriptions from management.nlq_approved_columns."""
    rows = db.execute(
        text("""
            SELECT view_name, column_name, data_type, description, is_enabled
            FROM management.nlq_approved_columns
            WHERE is_enabled = true
            ORDER BY view_name, column_name;
        """)
    ).fetchall()

    return [
        {
            "view_name": r[0],
            "column_name": r[1],
            "data_type": r[2],
            "description": r[3],
            "is_enabled": r[4],
        }
        for r in rows
    ]


@router.get("/history")
def get_query_history(
    limit: int = 50,
    admin: dict = Depends(get_current_admin),
    db: Session = Depends(get_db)
):
    """List recent Ask the Data queries and their validation outcomes."""
    rows = db.execute(
        text("""
            SELECT nlq_id, question, generated_sql, was_validated,
                   rejection_reason, row_count, duration_ms, executed_at
            FROM management.nlq_query_log
            ORDER BY executed_at DESC
            LIMIT :limit;
        """),
        {"limit": limit}
    ).fetchall()

    return [
        {
            "nlq_id": r[0],
            "question": r[1],
            "generated_sql": r[2],
            "was_validated": r[3],
            "rejection_reason": r[4],
            "row_count": r[5],
            "duration_ms": r[6],
            "executed_at": r[7].isoformat() if r[7] else None,
        }
        for r in rows
    ]


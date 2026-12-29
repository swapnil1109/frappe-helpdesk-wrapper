import json
import os
from datetime import datetime, timezone
from enum import Enum
from pathlib import Path
from typing import Any
from urllib.parse import quote

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field, field_validator

REPO_ROOT = Path(__file__).resolve().parent.parent
load_dotenv(REPO_ROOT / ".env")
load_dotenv(Path(__file__).resolve().parent / ".env", override=True)

FRAPPE_BASE_URL = os.environ["FRAPPE_BASE_URL"].rstrip("/")
FRAPPE_API_KEY = os.environ["FRAPPE_API_KEY"]
FRAPPE_API_SECRET = os.environ["FRAPPE_API_SECRET"]
HISTORY_DOCTYPE = os.getenv("FRAPPE_HISTORY_DOCTYPE", "HD Ticket History")
CORS_ORIGINS = [
    o.strip() for o in os.getenv("CORS_ORIGINS", "http://localhost:5173").split(",") if o.strip()
]

CATEGORY_TO_TICKET_TYPE = {
    "bug": "Bug",
    "billing": "Billing",
    "feature": "Feature Request",
    "access": "Access Request",
    "general": "Question",
}

ALLOWED_TRANSITIONS = {
    "Open": {"In Progress"},
    "In Progress": {"Resolved"},
    "Resolved": set(),
}


class TicketStatus(str, Enum):
    OPEN = "Open"
    IN_PROGRESS = "In Progress"
    RESOLVED = "Resolved"


class TicketCreate(BaseModel):
    title: str = Field(..., min_length=1, max_length=200)
    description: str = Field(..., min_length=1, max_length=5000)
    category: str = Field(..., min_length=1)
    requester_email: EmailStr

    @field_validator("title", "description")
    @classmethod
    def must_be_non_blank(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("Field cannot be blank.")
        return cleaned

    @field_validator("category")
    @classmethod
    def normalize_category(cls, v: str) -> str:
        key = v.strip().lower()
        if key not in CATEGORY_TO_TICKET_TYPE:
            raise ValueError(f"Unsupported category. Allowed: {sorted(CATEGORY_TO_TICKET_TYPE)}")
        return key


class StatusUpdate(BaseModel):
    status: TicketStatus
    resolution_note: str | None = None


class TicketSummary(BaseModel):
    id: str
    title: str
    description: str
    category: str
    status: TicketStatus
    requester_email: str
    resolution_note: str | None = None
    created_at: str | None = None


class HistoryEntry(BaseModel):
    id: str
    ticket_id: str
    from_status: str
    to_status: str
    changed_at: str
    resolution_note: str | None = None


class StatusUpdateResponse(BaseModel):
    ticket: TicketSummary
    history_id: str


app = FastAPI(title="Helpdesk BFF", version="1.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PATCH"],
    allow_headers=["*"],
)


def frappe_headers() -> dict[str, str]:
    return {
        "Authorization": f"token {FRAPPE_API_KEY}:{FRAPPE_API_SECRET}",
        "Content-Type": "application/json",
    }


def reverse_category(ticket_type: str | None) -> str:
    if not ticket_type:
        return "general"
    for cat, mapped in CATEGORY_TO_TICKET_TYPE.items():
        if mapped.lower() == ticket_type.lower():
            return cat
    return ticket_type.lower()


def to_summary(doc: dict[str, Any]) -> TicketSummary:
    return TicketSummary(
        id=doc["name"],
        title=doc.get("subject", ""),
        description=doc.get("description", ""),
        category=reverse_category(doc.get("ticket_type")),
        status=doc.get("status", "Open"),
        requester_email=doc.get("raised_by", ""),
        resolution_note=doc.get("resolution_details"),
        created_at=doc.get("creation"),
    )


async def frappe_request(method: str, path: str, **kwargs: Any) -> dict[str, Any]:
    url = f"{FRAPPE_BASE_URL}{path}"
    async with httpx.AsyncClient(timeout=15.0) as client:
        resp = await client.request(method, url, headers=frappe_headers(), **kwargs)
    if resp.status_code >= 400:
        raise HTTPException(status_code=502, detail=f"Frappe error ({resp.status_code}): {resp.text}")
    return resp.json()


@app.post("/tickets", response_model=TicketSummary, status_code=201)
async def create_ticket(payload: TicketCreate) -> TicketSummary:
    payload_frappe = {
        "subject": payload.title,
        "description": payload.description,
        "ticket_type": CATEGORY_TO_TICKET_TYPE[payload.category],
        "raised_by": str(payload.requester_email),
        "status": TicketStatus.OPEN.value,
    }
    data = await frappe_request("POST", "/api/resource/HD Ticket", json=payload_frappe)
    return to_summary(data["data"])


@app.get("/tickets", response_model=list[TicketSummary])
async def list_tickets(
    status: TicketStatus | None = Query(default=None),
    category: str | None = Query(default=None),
) -> list[TicketSummary]:
    filters: list[list[Any]] = []
    if status is not None:
        filters.append(["HD Ticket", "status", "=", status.value])
    if category is not None:
        key = category.strip().lower()
        if key not in CATEGORY_TO_TICKET_TYPE:
            raise HTTPException(status_code=400, detail="Invalid category filter.")
        filters.append(["HD Ticket", "ticket_type", "=", CATEGORY_TO_TICKET_TYPE[key]])

    fields = json.dumps(
        ["name", "subject", "description", "ticket_type", "status", "raised_by", "resolution_details", "creation"]
    )
    params: dict[str, Any] = {
        "fields": fields,
        "order_by": "creation desc",
        "limit_page_length": 100,
    }
    if filters:
        params["filters"] = json.dumps(filters)

    data = await frappe_request("GET", "/api/resource/HD Ticket", params=params)
    return [to_summary(doc) for doc in data.get("data", [])]


@app.get("/tickets/{ticket_id}/history", response_model=list[HistoryEntry])
async def get_ticket_history(ticket_id: str) -> list[HistoryEntry]:
    encoded_doctype = quote(HISTORY_DOCTYPE, safe="")
    filters = json.dumps([[HISTORY_DOCTYPE, "ticket", "=", ticket_id]])
    fields = json.dumps(["name", "ticket", "from_status", "to_status", "changed_at", "resolution_note"])
    data = await frappe_request(
        "GET",
        f"/api/resource/{encoded_doctype}",
        params={"filters": filters, "fields": fields, "order_by": "changed_at desc", "limit_page_length": 100},
    )
    return [
        HistoryEntry(
            id=row["name"],
            ticket_id=row.get("ticket", ticket_id),
            from_status=row.get("from_status", ""),
            to_status=row.get("to_status", ""),
            changed_at=row.get("changed_at", ""),
            resolution_note=row.get("resolution_note"),
        )
        for row in data.get("data", [])
    ]


@app.patch("/tickets/{ticket_id}/status", response_model=StatusUpdateResponse)
async def update_ticket_status(ticket_id: str, payload: StatusUpdate) -> StatusUpdateResponse:
    encoded_id = quote(ticket_id, safe="")
    encoded_history_doctype = quote(HISTORY_DOCTYPE, safe="")

    current_data = await frappe_request("GET", f"/api/resource/HD Ticket/{encoded_id}")
    current_doc = current_data["data"]
    previous_status = current_doc.get("status", "Open")
    previous_resolution = current_doc.get("resolution_details")

    target_status = payload.status.value
    if target_status == previous_status:
        raise HTTPException(status_code=409, detail=f"Ticket is already {previous_status}.")

    allowed_next = ALLOWED_TRANSITIONS.get(previous_status, set())
    if target_status not in allowed_next:
        raise HTTPException(
            status_code=409,
            detail=f"Invalid status transition: {previous_status} -> {target_status}.",
        )

    note: str | None = None
    if target_status == TicketStatus.RESOLVED.value:
        note = (payload.resolution_note or "").strip()
        if not note:
            raise HTTPException(
                status_code=422,
                detail="resolution_note is required and cannot be blank when resolving a ticket.",
            )

    update_body: dict[str, Any] = {"status": target_status}
    if note is not None:
        update_body["resolution_details"] = note

    updated = await frappe_request("PUT", f"/api/resource/HD Ticket/{encoded_id}", json=update_body)
    updated_doc = updated["data"]

    changed_at = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    history_payload = {
        "ticket": ticket_id,
        "from_status": previous_status,
        "to_status": target_status,
        "changed_at": changed_at,
        "resolution_note": note,
    }

    try:
        history_resp = await frappe_request("POST", f"/api/resource/{encoded_history_doctype}", json=history_payload)
        history_id = history_resp["data"]["name"]
    except HTTPException as hist_exc:
        rollback_body: dict[str, Any] = {
            "status": previous_status,
            "resolution_details": previous_resolution,
        }
        try:
            await frappe_request("PUT", f"/api/resource/HD Ticket/{encoded_id}", json=rollback_body)
        except HTTPException as rb_exc:
            raise HTTPException(
                status_code=500,
                detail=(
                    "History write failed AND compensating rollback failed; "
                    f"manual reconciliation required for {ticket_id}. "
                    f"history_error={hist_exc.detail} | rollback_error={rb_exc.detail}"
                ),
            ) from rb_exc

        raise HTTPException(
            status_code=502,
            detail=f"History persistence failed; ticket status was rolled back to {previous_status}. ({hist_exc.detail})",
        ) from hist_exc

    return StatusUpdateResponse(ticket=to_summary(updated_doc), history_id=history_id)

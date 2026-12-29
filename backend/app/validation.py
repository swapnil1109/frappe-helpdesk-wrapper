from typing import Literal
from pydantic import BaseModel, EmailStr, Field

CategoryType = Literal["bug", "billing", "access", "general"]
TicketStatus = Literal["Open", "In Progress", "Resolved"]

CATEGORY_TO_FRAPPE_TYPE: dict[CategoryType, str] = {
    "bug": "Bug",
    "billing": "Billing",
    "access": "Access Request",
    "general": "General Inquiry",
}

FRAPPE_TYPE_TO_CATEGORY: dict[str, CategoryType] = {
    v.lower(): k for k, v in CATEGORY_TO_FRAPPE_TYPE.items()
}


class TicketCreateRequest(BaseModel):
    title: str = Field(..., min_length=3, max_length=140)
    description: str = Field(..., min_length=5, max_length=4000)
    category: CategoryType
    requester_email: EmailStr


class TicketStatusPatchRequest(BaseModel):
    status: TicketStatus
    resolution_note: str | None = None


class TicketResponse(BaseModel):
    id: str
    title: str
    category: CategoryType
    ticket_type: str
    status: TicketStatus
    requester_email: str
    resolution_note: str | None = None
    creation: str

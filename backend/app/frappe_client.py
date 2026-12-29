import os
from datetime import datetime, timezone
from uuid import uuid4
import httpx

from .validation import FRAPPE_TYPE_TO_CATEGORY


class FrappeClient:
    def __init__(self) -> None:
        self.base_url = os.getenv("FRAPPE_BASE_URL", "").rstrip("/")
        self.api_key = os.getenv("FRAPPE_API_KEY", "")
        self.api_secret = os.getenv("FRAPPE_API_SECRET", "")
        self.use_mock = not (self.base_url and self.api_key and self.api_secret)
        self._mock_tickets: list[dict] = []

    def _headers(self) -> dict[str, str]:
        return {
            "Authorization": f"token {self.api_key}:{self.api_secret}",
            "Content-Type": "application/json",
        }

    def _normalize_doc(self, doc: dict, fallback_category: str = "general") -> dict:
        ticket_type = doc.get("ticket_type") or "General Inquiry"
        category = FRAPPE_TYPE_TO_CATEGORY.get(ticket_type.lower(), fallback_category)
        return {
            "id": doc["name"],
            "title": doc.get("subject", ""),
            "category": category,
            "ticket_type": ticket_type,
            "status": doc.get("status", "Open"),
            "requester_email": doc.get("raised_by", ""),
            "resolution_note": doc.get("resolution_details"),
            "creation": doc.get("creation", ""),
        }

    async def create_ticket(self, payload: dict) -> dict:
        if self.use_mock:
            record = {
                "id": f"HD-{uuid4().hex[:6].upper()}",
                "title": payload["title"],
                "description": payload["description"],
                "category": payload["category"],
                "ticket_type": payload["ticket_type"],
                "status": "Open",
                "requester_email": payload["requester_email"],
                "resolution_note": None,
                "creation": datetime.now(timezone.utc).isoformat(),
            }
            self._mock_tickets.append(record)
            return record

        body = {
            "doctype": "HD Ticket",
            "subject": payload["title"],
            "description": payload["description"],
            "ticket_type": payload["ticket_type"],
            "raised_by": payload["requester_email"],
            "status": "Open",
        }
        async with httpx.AsyncClient(timeout=15.0) as client:
            res = await client.post(
                f"{self.base_url}/api/resource/HD Ticket",
                headers=self._headers(),
                json=body,
            )
            res.raise_for_status()
            return self._normalize_doc(res.json()["data"], payload["category"])

    async def list_tickets(
        self,
        status: str | None = None,
        category: str | None = None,
    ) -> list[dict]:
        if self.use_mock:
            items = list(self._mock_tickets)
        else:
            params = {
                "fields": '["name","subject","ticket_type","status","raised_by","resolution_details","creation"]',
                "order_by": "creation desc",
                "limit_page_length": 100,
            }
            async with httpx.AsyncClient(timeout=15.0) as client:
                res = await client.get(
                    f"{self.base_url}/api/resource/HD Ticket",
                    headers=self._headers(),
                    params=params,
                )
                res.raise_for_status()
                items = [
                    self._normalize_doc(row)
                    for row in res.json().get("data", [])
                ]

        if status:
            items = [t for t in items if t["status"] == status]
        if category:
            items = [t for t in items if t["category"] == category]

        items.sort(key=lambda t: t["creation"], reverse=True)
        return items

    async def get_ticket(self, ticket_id: str) -> dict | None:
        if self.use_mock:
            return next((t for t in self._mock_tickets if t["id"] == ticket_id), None)

        async with httpx.AsyncClient(timeout=15.0) as client:
            res = await client.get(
                f"{self.base_url}/api/resource/HD Ticket/{ticket_id}",
                headers=self._headers(),
            )
            if res.status_code == 404:
                return None
            res.raise_for_status()
            return self._normalize_doc(res.json()["data"])

    async def update_status(
        self,
        ticket_id: str,
        status: str,
        resolution_note: str | None,
    ) -> dict:
        if self.use_mock:
            ticket = await self.get_ticket(ticket_id)
            if not ticket:
                raise KeyError(ticket_id)
            ticket["status"] = status
            if resolution_note is not None:
                ticket["resolution_note"] = resolution_note
            return ticket

        body: dict[str, str] = {"status": status}
        if resolution_note is not None:
            body["resolution_details"] = resolution_note

        async with httpx.AsyncClient(timeout=15.0) as client:
            res = await client.put(
                f"{self.base_url}/api/resource/HD Ticket/{ticket_id}",
                headers=self._headers(),
                json=body,
            )
            res.raise_for_status()
            return self._normalize_doc(res.json()["data"])

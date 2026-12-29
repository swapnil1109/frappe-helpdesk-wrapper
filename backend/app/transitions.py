from fastapi import HTTPException

ALLOWED_TRANSITIONS: dict[str, set[str]] = {
    "Open": {"In Progress"},
    "In Progress": {"Resolved"},
    "Resolved": set(),
}


def validate_transition(
    current_status: str,
    target_status: str,
    resolution_note: str | None,
) -> str | None:
    allowed = ALLOWED_TRANSITIONS.get(current_status, set())
    if target_status not in allowed:
        raise HTTPException(
            status_code=409,
            detail=f"Invalid status transition: {current_status} -> {target_status}",
        )

    cleaned_note = (resolution_note or "").strip()
    if target_status == "Resolved" and not cleaned_note:
        raise HTTPException(
            status_code=422,
            detail="Resolution note is required when resolving a ticket.",
        )

    return cleaned_note if target_status == "Resolved" else (cleaned_note or None)

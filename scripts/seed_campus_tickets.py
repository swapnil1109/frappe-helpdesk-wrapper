import json
import os
import sys
import urllib.error
import urllib.request

BFF_URL = os.getenv("BFF_URL", "http://127.0.0.1:8001").rstrip("/")

SAMPLE_TICKETS = [
    {
        "title": "Campus Wi-Fi captive portal timeout in Library Wing B",
        "requester_email": "arjun.mehta@campus.edu",
        "category": "access",
        "description": "Students on 5GHz APs are dropped every 15 minutes during exams.",
    },
    {
        "title": "Lab 304 projector HDMI handshake failure",
        "requester_email": "priya.nair@campus.edu",
        "category": "bug",
        "description": "Display stays blank until the wall controller is power-cycled.",
    },
    {
        "title": "Hostel mess card top-up not reflected after UPI",
        "requester_email": "rohan.desai@campus.edu",
        "category": "billing",
        "description": "Payment succeeded in bank app, but meal balance still shows zero.",
    },
    {
        "title": "Requesting GitLab group access for capstone team",
        "requester_email": "ananya.iyer@campus.edu",
        "category": "access",
        "description": "Need Maintainer access on cs-capstone-2027 before Monday demo.",
    },
    {
        "title": "Print quota reset inquiry for architecture studio",
        "requester_email": "kabir.joshi@campus.edu",
        "category": "general",
        "description": "Plotter queue is blocked after semester rollover.",
    },
]


def req_json(method: str, path: str, payload=None):
    data = None if payload is None else json.dumps(payload).encode("utf-8")
    request = urllib.request.Request(
        f"{BFF_URL}{path}",
        data=data,
        method=method,
        headers={"Content-Type": "application/json"},
    )
    try:
        with urllib.request.urlopen(request, timeout=10) as resp:
            body = resp.read().decode("utf-8")
            return resp.status, json.loads(body) if body else None
    except urllib.error.HTTPError as exc:
        body = exc.read().decode("utf-8", errors="replace")
        return exc.code, body


def main() -> int:
    status, existing = req_json("GET", "/tickets")
    if status != 200 or not isinstance(existing, list):
        print(f"ERROR: Could not list tickets from {BFF_URL}/tickets ({status}): {existing}", file=sys.stderr)
        return 1

    seen = {
        (str(t.get("title", "")).strip().lower(), str(t.get("requester_email", "")).strip().lower())
        for t in existing
    }

    created = 0
    skipped = 0
    for item in SAMPLE_TICKETS:
        key = (item["title"].strip().lower(), item["requester_email"].strip().lower())
        if key in seen:
            skipped += 1
            print(f"SKIP: {item['title']}")
            continue

        code, body = req_json("POST", "/tickets", item)
        if code in (200, 201):
            created += 1
            seen.add(key)
            print(f"CREATED: {item['title']}")
        else:
            print(f"ERROR ({code}) creating '{item['title']}': {body}", file=sys.stderr)
            return 1

    print(f"Done. created={created}, skipped={skipped}, total_seen={len(seen)}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())

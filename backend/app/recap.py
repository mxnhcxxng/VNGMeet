"""Year recap (/recap): one user's own room bookings made through VNG Meet.

Open to every signed-in user. Only the caller's own `user_activity` rows are
read, and only aggregates leave the server — no subjects, attendees or other
people.

A booking "counts" when the room was really held (SUCCESS_STATUSES) and its
date has come. Rooms Outlook released because nobody checked in
(note = room_auto_canceled) are counted separately as `unusedHolds`; bookings
the user cancelled themself are ignored.

The booking style (`persona`) and `unusedHolds` only look at USAGE_SINCE
onwards, when room usage was tracked reliably, and the style only at rooms that
were really used (finished, note "finished_at HH:MM").
"""

from __future__ import annotations

import threading
import time
from collections import Counter
from datetime import date as date_cls, datetime
from zoneinfo import ZoneInfo

from fastapi import APIRouter, HTTPException, Request

from .admin import SUCCESS_STATUSES, _fetch_all, _minutes, _sb
from .app_context import log, settings
from .availability import _parse_iso_aware
from .profiles import _read_user_profile, _request_identity
from .room_flags import room_flag

router = APIRouter()

RECAP_YEAR = 2026
TOP_ROOMS = 4
_CACHE_TTL_SECONDS = 300
_cache: dict[str, tuple[float, dict]] = {}
_cache_lock = threading.Lock()

USAGE_SINCE = date_cls(2026, 9, 1)

# Booking style: two yes/no questions over the rooms the user really used.
STYLE_MIN_USED = 3        # fewer -> "loading" (shown as "Một ẩn số" / "A mystery")
AHEAD_DAYS = 2            # booked at least this many days before ...
AHEAD_SHARE = 0.5         # ... for at least this share -> plans ahead
FAMILIAR_MIN_VISITS = 2   # one room used at least this often ...
FAMILIAR_SHARE = 0.25     # ... and for at least this share -> has a usual room


def _duration_minutes(row: dict) -> int:
    s, e = _minutes(row.get("start_time")), _minutes(row.get("end_time"))
    if s is None or e is None or e <= s:
        return 0
    return e - s


def _was_used(row: dict) -> bool:
    return row.get("status") == "finished" and str(row.get("note") or "").startswith("finished_at")


def pick_persona(used: list[dict], tz: ZoneInfo) -> str:
    """Pure: the booking style for rows that were really used."""
    total = len(used)
    if total < STYLE_MIN_USED:
        return "loading"
    ahead = 0
    for r in used:
        created = _parse_iso_aware(r.get("created_at"))
        if created and (date_cls.fromisoformat(str(r["date"])[:10]) - created.astimezone(tz).date()).days >= AHEAD_DAYS:
            ahead += 1
    visits = Counter((r.get("room_email") or "").lower() for r in used).most_common(1)[0][1]
    plans_ahead = ahead / total >= AHEAD_SHARE
    familiar = visits >= FAMILIAR_MIN_VISITS and visits / total >= FAMILIAR_SHARE
    if plans_ahead:
        return "principled" if familiar else "nomad"
    return "habit" if familiar else "spontaneous"


def compute_recap(
    *,
    rows: list[dict],
    rooms: list[dict],
    today: date_cls,
    tz: ZoneInfo,
    year: int = RECAP_YEAR,
) -> dict:
    """Pure: the recap payload from one user's user_activity rows and the room
    metadata (name, email, thumbnail_link)."""
    by_email: dict[str, dict] = {}
    for r in rooms:
        email = (r.get("email") or "").lower()
        if email and (email not in by_email or (r.get("thumbnail_link") and not by_email[email].get("thumbnail_link"))):
            by_email[email] = r

    def room_name(row: dict) -> str:
        meta = by_email.get((row.get("room_email") or "").lower()) or {}
        return (meta.get("name") or row.get("room_name") or row.get("room_email") or "").strip()

    last_day = min(today, date_cls(year, 12, 31))

    def day_of(row: dict) -> date_cls | None:
        try:
            d = date_cls.fromisoformat(str(row.get("date"))[:10])
        except ValueError:
            return None
        return d if d.year == year and d <= last_day else None

    held = [r for r in rows if r.get("status") in SUCCESS_STATUSES and day_of(r)]
    unused = [
        r for r in rows
        if r.get("status") == "canceled" and r.get("note") == "room_auto_canceled"
        and (day_of(r) or date_cls.min) >= USAGE_SINCE
    ]
    used = [r for r in held if _was_used(r) and day_of(r) >= USAGE_SINCE]  # type: ignore[operator]

    minutes_total = sum(_duration_minutes(r) for r in held)
    names = [room_name(r) for r in held]
    keys = [n.lower() for n in names]

    # Rooms
    per_room: dict[str, dict] = {}
    for r, name, key in zip(held, names, keys):
        entry = per_room.setdefault(key, {"name": name, "count": 0, "minutes": 0, "email": r.get("room_email")})
        entry["count"] += 1
        entry["minutes"] += _duration_minutes(r)
    ranked = sorted(per_room.values(), key=lambda e: (-e["count"], -e["minutes"], e["name"]))
    top_rooms = []
    for e in ranked[:TOP_ROOMS]:
        meta = by_email.get((e["email"] or "").lower()) or {}
        top_rooms.append(
            {
                "name": e["name"],
                "flag": room_flag(e["name"]),
                "count": e["count"],
                "hours": round(e["minutes"] / 60, 1),
                "thumbnail": meta.get("thumbnail_link"),
                "building": meta.get("building"),
                "floor": meta.get("floor"),
            }
        )

    # Passport: every flagged room once per name, lit if the user met there.
    passport: dict[str, dict] = {}
    for r in rooms:
        name = (r.get("name") or "").strip()
        flag = room_flag(name)
        if flag and name.lower() not in passport:
            passport[name.lower()] = {"name": name, "flag": flag, "visited": False}
    first_visit: dict[str, date_cls] = {}
    for r, key in zip(held, keys):
        d = day_of(r)
        if d and (key not in first_visit or d < first_visit[key]):
            first_visit[key] = d
    for key in set(keys):
        if key not in passport and room_flag(key):  # booked a flagged room missing from metadata
            passport[key] = {"name": per_room[key]["name"], "flag": room_flag(key), "visited": False}
        if key in passport:
            passport[key].update(
                visited=True,
                count=per_room[key]["count"],
                firstVisit=first_visit[key].isoformat(),
            )
    # Visited first, in the order the user first met there (the stamp order);
    # then the rooms still waiting, by name.
    stamps = sorted(
        passport.values(),
        key=lambda p: (not p["visited"], p.get("firstVisit") or "", p["name"].lower()),
    )

    # Longest run of consecutive weeks (Mon-Sun) with at least one booking.
    streak = run = 0
    prev_week = None
    for week in sorted({(d.toordinal() - 1) // 7 for d in map(day_of, held)}):  # ordinal 1 is a Monday
        run = run + 1 if prev_week is not None and week == prev_week + 1 else 1
        streak = max(streak, run)
        prev_week = week

    first = min((day_of(r) for r in held), default=None)
    return {
        "year": year,
        "through": last_day.isoformat(),
        "bookings": len(held),
        "hours": round(minutes_total / 60, 1),
        "weekStreak": streak,
        "firstBooking": first.isoformat() if first else None,
        "topRooms": top_rooms,
        "passport": {
            "visited": sum(1 for p in stamps if p["visited"]),
            "total": len(stamps),
            "countries": len({p["flag"] for p in stamps if p["visited"]}),
            "stamps": stamps,
        },
        "persona": pick_persona(used, tz),
        "unusedHolds": len(unused),
    }


def _build(profile_id: str) -> dict:
    tz = ZoneInfo(settings.timezone)
    sb = _sb()
    rows = _fetch_all(
        lambda: sb.table("user_activity")
        .select("room_email, room_name, date, start_time, end_time, created_at, status, note")
        .eq("user_id", profile_id)
        .gte("date", f"{RECAP_YEAR}-01-01")
        .lte("date", f"{RECAP_YEAR}-12-31")
        .order("date")
    )
    rooms = _fetch_all(
        lambda: sb.table("meeting_room_metadata").select("email, name, building, floor, thumbnail_link").order("email")
    )
    recap = compute_recap(rows=rows, rooms=rooms, today=datetime.now(tz).date(), tz=tz)
    account = sb.table("user_profiles").select("created_at").eq("id", profile_id).limit(1).execute().data
    created = _parse_iso_aware(account[0].get("created_at")) if account else None
    return {
        **recap,
        "passportNo": profile_id[:8].upper(),
        "memberSince": created.astimezone(tz).date().isoformat() if created else None,
    }


@router.get("/api/recap/2026")
def recap_2026(request: Request):
    """The caller's own 2026 recap."""
    if not settings.supabase_enabled:
        raise HTTPException(503, "Supabase is not configured.")
    _, email = _request_identity(request)
    profile = _read_user_profile(None, email) if email else None
    profile_id = (profile or {}).get("id")
    if not profile_id:
        raise HTTPException(404, "No profile for this account.")
    with _cache_lock:
        hit = _cache.get(profile_id)
        if hit and time.monotonic() - hit[0] < _CACHE_TTL_SECONDS:
            return hit[1]
    try:
        payload = _build(profile_id)
    except Exception as e:  # noqa: BLE001 - surface a clean 502 to the page
        log.exception("recap failed")
        raise HTTPException(502, "Could not load your recap.") from e
    with _cache_lock:
        _cache[profile_id] = (time.monotonic(), payload)
    return payload

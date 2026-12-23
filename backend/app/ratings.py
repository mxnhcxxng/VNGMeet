"""1-5 ratings, shared by every place in the app that asks for one.

Each submission is a new row in `ratings`; the latest one is the user's current
score. `SOURCES` is the list of places that may ask and how many times one user
may submit for the same thing (`ref`). To add a place: add a line there.
"""

from __future__ import annotations

from dataclasses import dataclass

from fastapi import APIRouter, HTTPException, Request
from pydantic import BaseModel, Field

from .admin import _require_admin, _sb
from .app_context import log, settings
from .profiles import _read_user_profile, _request_identity

router = APIRouter()


@dataclass(frozen=True)
class Source:
    refs: frozenset[str]
    max_attempts: int
    admin_only: bool = False


SOURCES = {
    # Last page of the year recap; admin-only for as long as the recap is.
    "recap": Source(refs=frozenset({"2026"}), max_attempts=3, admin_only=True),
}


class RatingRequest(BaseModel):
    source: str = Field(max_length=40)
    ref: str = Field(default="", max_length=80)
    score: int = Field(ge=1, le=5, strict=True)


def _authorize(request: Request, source: str, ref: str) -> tuple[str, Source]:
    """The caller's profile id and the source's rules, or an HTTP error."""
    if not settings.supabase_enabled:
        raise HTTPException(503, "Supabase is not configured.")
    _, email = _request_identity(request)
    rules = SOURCES.get(source)
    if rules is None or ref not in rules.refs:
        raise HTTPException(404, "Unknown rating source.")
    if rules.admin_only:
        _require_admin(request)
    profile = _read_user_profile(None, email) if email else None
    profile_id = (profile or {}).get("id")
    if not profile_id:
        raise HTTPException(404, "No profile for this account.")
    return str(profile_id), rules


def _latest(profile_id: str, source: str, ref: str) -> tuple[int | None, int]:
    """(latest score, submissions so far)."""
    rows = (
        _sb()
        .table("ratings")
        .select("score, attempt")
        .eq("user_id", profile_id)
        .eq("source", source)
        .eq("ref", ref)
        .order("attempt", desc=True)
        .limit(1)
        .execute()
        .data
    )
    return (rows[0]["score"], rows[0]["attempt"]) if rows else (None, 0)


def _state(score: int | None, attempts: int, rules: Source) -> dict:
    return {"score": score, "remaining": max(0, rules.max_attempts - attempts)}


@router.get("/api/ratings")
def get_rating(request: Request, source: str, ref: str = ""):
    """The caller's current score and how many submissions are left."""
    profile_id, rules = _authorize(request, source, ref)
    try:
        return _state(*_latest(profile_id, source, ref), rules)
    except Exception as e:  # noqa: BLE001 - e.g. the migration has not run yet
        log.warning("ratings read failed: %s", e)
        raise HTTPException(502, "Could not load your rating.") from e


@router.post("/api/ratings")
def submit_rating(request: Request, payload: RatingRequest):
    """Save a score and return the resulting state.

    Nothing is written when the score is unchanged or no submissions are left;
    the caller sees that in the returned state.
    """
    profile_id, rules = _authorize(request, payload.source, payload.ref)
    try:
        # A parallel request may take the same attempt number; then look again.
        for _ in range(rules.max_attempts + 1):
            score, attempts = _latest(profile_id, payload.source, payload.ref)
            if score == payload.score or attempts >= rules.max_attempts:
                return _state(score, attempts, rules)
            try:
                _sb().table("ratings").insert(
                    {
                        "user_id": profile_id,
                        "source": payload.source,
                        "ref": payload.ref,
                        "attempt": attempts + 1,
                        "score": payload.score,
                    }
                ).execute()
            except Exception as e:  # noqa: BLE001
                if getattr(e, "code", None) == "23505":  # unique_violation
                    continue
                raise
            return _state(payload.score, attempts + 1, rules)
        raise RuntimeError("too many parallel submissions")
    except Exception as e:  # noqa: BLE001
        log.exception("rating save failed")
        raise HTTPException(502, "Could not save your rating.") from e

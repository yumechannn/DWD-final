from __future__ import annotations

from config import AppError
from storage.repository import edit_data, load_data


def get_summary() -> dict:
    data = load_data()
    years = sorted(
        {int(y) for y in data.get("years", [])}
        | {int(r["year"]) for r in data["records"]}
        | {int(t["year"]) for t in data["journal_totals"]}
    )
    active_journals = sorted({r["journal"] for r in data["records"]})
    types = sorted({j["type"] for j in data["journals"]})
    tiers = sorted({j["tier"] for j in data["journals"]})

    return {
        "total_countries": len(data["countries"]),
        "total_journals": len(data["journals"]),
        "active_journals": active_journals,
        "years": years,
        "types": types,
        "tiers": tiers,
    }


def list_countries() -> list[dict]:
    return load_data()["countries"]

def create_country(body: dict) -> dict:
    code = str(body.get("code", "")).strip().upper()
    english = str(body.get("english", "")).strip()
    chinese = str(body.get("chinese", "")).strip()

    if not code or not english:
        raise AppError("Code and English name are required", status=400)

    with edit_data() as data:
        if any(c["code"] == code for c in data["countries"]):
            raise AppError(f"Country code '{code}' already exists", status=409)
        new_country = {"code": code, "english": english, "chinese": chinese or english}
        data["countries"].append(new_country)
        return new_country
    

def delete_country(code: str) -> dict:
    target = code.strip().upper()
    if not target:
        raise AppError("Country code is required", status=400)

    with edit_data() as data:
        before_countries = len(data["countries"])
        data["countries"] = [c for c in data["countries"] if c["code"] != target]
        if len(data["countries"]) == before_countries:
            raise AppError(f"Country '{target}' not found", status=404)

        before_records = len(data["records"])
        data["records"] = [r for r in data["records"] if r["country"] != target]
        removed_records = before_records - len(data["records"])

    return {
        "status": "ok",
        "deleted_country": target,
        "removed_records": removed_records,
    }


def list_journals() -> list[dict]:
    return load_data()["journals"]


def create_journal(body: dict) -> dict:
    abbr = str(body.get("abbr", "")).strip()
    full = str(body.get("full", "")).strip()
    j_type = str(body.get("type", "")).strip()
    tier = str(body.get("tier", "")).strip().upper()

    if not abbr or not full or not j_type or not tier:
        raise AppError("All journal fields are required", status=400)

    with edit_data() as data:
        if any(j["abbr"].lower() == abbr.lower() for j in data["journals"]):
            raise AppError(f"Journal '{abbr}' already exists", status=409)
        new_journal = {"abbr": abbr, "full": full, "type": j_type, "tier": tier}
        data["journals"].append(new_journal)
        return new_journal
    

def delete_journal(abbr: str) -> dict:
    target = abbr.strip()
    if not target:
        raise AppError("Journal abbr is required", status=400)

    target_lower = target.lower()
    with edit_data() as data:
        matched = next(
            (j for j in data["journals"] if j["abbr"].lower() == target_lower),
            None,
        )
        if not matched:
            raise AppError(f"Journal '{target}' not found", status=404)

        exact_abbr = matched["abbr"]
        data["journals"] = [
            j for j in data["journals"] if j["abbr"].lower() != target_lower
        ]

        before_records = len(data["records"])
        data["records"] = [
            r for r in data["records"] if r["journal"].lower() != target_lower
        ]
        removed_records = before_records - len(data["records"])

        data["journal_totals"] = [
            t for t in data["journal_totals"] if t["journal"].lower() != target_lower
        ]

    return {
        "status": "ok",
        "deleted_journal": exact_abbr,
        "removed_records": removed_records,
    }


def list_records(country: str | None = None) -> list[dict]:
    records = load_data()["records"]
    if country:
        target = country.strip().upper()
        return [r for r in records if r["country"] == target]
    return records


def bulk_update_records(body: dict) -> dict:
    country = str(body.get("country", "")).strip().upper()
    entries = body.get("entries", [])

    if not country or not isinstance(entries, list):
        raise AppError("Invalid payload: 'country' and 'entries' are required", status=400)

    with edit_data() as data:
        record_map = {
            (r["country"], r["journal"], int(r["year"])): int(r["count"])
            for r in data["records"]
        }
        totals_map = {
            (t["journal"], int(t["year"])): int(t["total"])
            for t in data["journal_totals"]
        }

        updated_count = 0
        for item in entries:
            journal = str(item.get("journal", "")).strip()
            try:
                year = int(item.get("year", 0))
                count = max(0, int(item.get("count", 0)))
            except (TypeError, ValueError) as exc:
                raise AppError("Year and count must be valid integers", status=400) from exc

            if journal and year > 0:
                old_val = record_map.get((country, journal, year), 0)
                record_map[(country, journal, year)] = count
                if (journal, year) in totals_map and count != old_val:
                    totals_map[(journal, year)] = max(
                        0, totals_map[(journal, year)] + (count - old_val)
                    )
                updated_count += 1

        data["records"] = [
            {"country": c, "journal": j, "year": y, "count": cnt}
            for (c, j, y), cnt in sorted(
                record_map.items(), key=lambda x: (x[0][2], x[0][0], x[0][1])
            )
        ]
        data["journal_totals"] = [
            {"journal": j, "year": y, "total": tot}
            for (j, y), tot in sorted(totals_map.items(), key=lambda x: (x[0][1], x[0][0]))
        ]

    return {"status": "ok", "updated": updated_count}


def create_year(body: dict) -> dict:
    try:
        year = int(body.get("year", 0))
    except (TypeError, ValueError) as exc:
        raise AppError("Year must be a valid integer", status=400) from exc

    if year < 1900 or year > 2100:
        raise AppError("Year must be between 1900 and 2100", status=400)

    with edit_data() as data:
        existing = (
            {int(y) for y in data.get("years", [])}
            | {int(r["year"]) for r in data["records"]}
            | {int(t["year"]) for t in data["journal_totals"]}
        )
        if year in existing:
            raise AppError(f"Year {year} already exists", status=409)
        existing.add(year)
        data["years"] = sorted(existing)
        return {"year": year}


def delete_year(year: int) -> dict:
    with edit_data() as data:
        existing = (
            {int(y) for y in data.get("years", [])}
            | {int(r["year"]) for r in data["records"]}
            | {int(t["year"]) for t in data["journal_totals"]}
        )
        if year not in existing:
            raise AppError(f"Year {year} not found", status=404)

        existing.discard(year)
        data["years"] = sorted(existing)

        before_records = len(data["records"])
        data["records"] = [r for r in data["records"] if int(r["year"]) != year]
        data["journal_totals"] = [
            t for t in data["journal_totals"] if int(t["year"]) != year
        ]
        removed = before_records - len(data["records"])

    return {"status": "ok", "deleted_year": year, "removed_records": removed}
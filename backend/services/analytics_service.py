from __future__ import annotations

from collections import defaultdict

from storage.repository import load_data


def _filter_years(all_years: list[int], range_param: str) -> list[int]:
    if not all_years:
        return []
    sorted_years = sorted(set(all_years))
    if range_param == "5":
        return sorted_years[-5:]
    if range_param == "10":
        return sorted_years[-10:]
    return sorted_years


def _compute_ols_trend(years: list[int], values: list[int]) -> tuple[float, float]:
    """回傳 (年化趨勢百分比 %/yr, OLS 回歸斜率 篇/yr)。"""
    n = len(years)
    if n < 2 or len(values) != n:
        return 0.0, 0.0

    mean_t = sum(years) / n
    mean_y = sum(values) / n
    if mean_y <= 0:
        return 0.0, 0.0

    var_t = sum((t - mean_t) ** 2 for t in years)
    if var_t == 0:
        return 0.0, 0.0

    cov_ty = sum((t - mean_t) * (y - mean_y) for t, y in zip(years, values))
    slope = cov_ty / var_t
    trend_rate = round((slope / mean_y) * 100.0, 1) or 0.0
    slope_rounded = round(slope, 2) or 0.0
    return trend_rate, slope_rounded


def analyze_countries(
    countries_raw: str = "",
    range_param: str = "all",
    filter_type: str = "",
    filter_tier: str = "",
    filter_journal: str = "",
) -> dict:
    data = load_data()
    country_lookup = {c["code"]: c["english"] for c in data["countries"]}

    selected_codes = [c.strip().upper() for c in countries_raw.split(",") if c.strip()]
    if not selected_codes:
        if "US" in country_lookup:
            selected_codes = ["US"]
        elif data["countries"]:
            selected_codes = [data["countries"][0]["code"]]

    valid_journals = {
        j["abbr"]
        for j in data["journals"]
        if (not filter_type or j["type"] == filter_type)
        and (not filter_tier or j["tier"] == filter_tier)
        and (not filter_journal or j["abbr"] == filter_journal)
    }

    all_years = [int(r["year"]) for r in data["records"]]
    years = _filter_years(all_years, range_param)
    year_set = set(years)

    per_country_year: dict[str, dict[int, int]] = defaultdict(lambda: defaultdict(int))
    per_journal_total: dict[str, int] = defaultdict(int)

    for r in data["records"]:
        y = int(r["year"])
        if r["country"] in selected_codes and r["journal"] in valid_journals and y in year_set:
            cnt = int(r["count"])
            per_country_year[r["country"]][y] += cnt
            if len(selected_codes) == 1:
                per_journal_total[r["journal"]] += cnt

    series = []
    for code in selected_codes:
        values = [per_country_year[code].get(y, 0) for y in years]
        total = sum(values)
        growth_rate, trend_slope = _compute_ols_trend(years, values)
        series.append({
            "code": code,
            "name": country_lookup.get(code, code),
            "values": values,
            "total": total,
            "growth_rate": growth_rate,
            "trend_slope": trend_slope,
        })

    if len(selected_codes) == 1:
        pie = [
            {"label": abbr, "value": val}
            for abbr, val in sorted(per_journal_total.items(), key=lambda x: x[1], reverse=True)
            if val > 0
        ]
        single = series[0] if series else {"total": 0, "growth_rate": 0.0, "trend_slope": 0.0}
        metrics = {
            "mode": "single",
            "total_volume": single["total"],
            "growth_rate": single["growth_rate"],
            "trend_slope": single["trend_slope"],
        }
    else:
        pie = [
            {"label": s["name"], "value": s["total"]}
            for s in sorted(series, key=lambda x: x["total"], reverse=True)
            if s["total"] > 0
        ]
        most = max(series, key=lambda x: x["total"]) if series else None
        active_series = [s for s in series if s["total"] > 0]
        best_pool = active_series or series
        best = max(best_pool, key=lambda x: x["growth_rate"]) if best_pool else None
        metrics = {
            "mode": "multiple",
            "most_contribute": f"{most['name']} ({most['total']})" if most else "-",
            "best_growth": f"{best['name']} ({best['growth_rate']:+.1f}%/yr)" if best else "-",
        }

    return {
        "years": years,
        "series": series,
        "pie": pie,
        "metrics": metrics,
    }


def analyze_journals(
    mode: str = "journal",
    target: str = "",
    range_param: str = "all",
    year_param: str = "all",
) -> dict:
    data = load_data()
    country_lookup = {c["code"]: c["english"] for c in data["countries"]}

    if mode == "journal":
        matched_journals = {j["abbr"] for j in data["journals"] if j["abbr"] == target}
    elif mode == "type":
        matched_journals = {j["abbr"] for j in data["journals"] if j["type"] == target}
    elif mode == "tier":
        matched_journals = {j["abbr"] for j in data["journals"] if j["tier"] == target}
    else:
        matched_journals = set()

    all_years = (
        [int(t["year"]) for t in data["journal_totals"]]
        or [int(r["year"]) for r in data["records"]]
    )
    range_years = _filter_years(all_years, range_param)
    year_set = set(range_years)
    specific_year = int(year_param) if year_param.isdigit() else None

    official_year_total: dict[int, int] = defaultdict(int)
    for t in data["journal_totals"]:
        y = int(t["year"])
        if t["journal"] in matched_journals and y in year_set:
            official_year_total[y] += int(t["total"])

    by_country_pie: dict[str, int] = defaultdict(int)
    by_year_country: dict[int, dict[str, int]] = defaultdict(lambda: defaultdict(int))
    by_country_range: dict[str, int] = defaultdict(int)

    for r in data["records"]:
        if r["journal"] not in matched_journals:
            continue
        y = int(r["year"])
        if y not in year_set:
            continue
        c = r["country"]
        cnt = int(r["count"])
        by_year_country[y][c] += cnt
        by_country_range[c] += cnt
        if specific_year is None or y == specific_year:
            by_country_pie[c] += cnt

    if specific_year is not None:
        total_volume = official_year_total.get(specific_year, sum(by_country_pie.values()))
    else:
        total_volume = sum(official_year_total.values()) or sum(by_country_pie.values())

    sorted_countries = sorted(by_country_pie.items(), key=lambda x: x[1], reverse=True)
    pie = [
        {"label": country_lookup.get(code, code), "value": val}
        for code, val in sorted_countries[:6]
        if val > 0
    ]
    recorded_top6 = sum(val for _, val in sorted_countries[:6])
    if len(sorted_countries) > 6:
        others_recorded = sum(val for _, val in sorted_countries[6:])
        if others_recorded > 0:
            pie.append({"label": "Others", "value": others_recorded})

    denom = total_volume if total_volume > 0 else max(1, recorded_top6)
    top_contributors = [
        {
            "code": code,
            "name": country_lookup.get(code, code),
            "volume": val,
            "share": round((val / denom) * 100, 1),
        }
        for code, val in sorted_countries[:6]
        if val > 0
    ]

    top3_codes = [
        c for c, _ in sorted(by_country_range.items(), key=lambda x: x[1], reverse=True)[:3]
    ]
    bar_years = [specific_year] if specific_year is not None else range_years
    segments = [
        {
            "label": country_lookup.get(code, code),
            "values": [by_year_country[y].get(code, 0) for y in bar_years],
        }
        for code in top3_codes
    ]

    other_vals = []
    for y in bar_years:
        top3_sum = sum(by_year_country[y].get(c, 0) for c in top3_codes)
        y_total = official_year_total.get(y, sum(by_year_country[y].values()))
        other_vals.append(max(0, y_total - top3_sum))
    if any(v > 0 for v in other_vals):
        segments.append({"label": "Others", "values": other_vals})

    return {
        "total_volume": total_volume,
        "pie": pie,
        "bar": {"years": bar_years, "segments": segments},
        "top_contributors": top_contributors,
        "available_years": range_years,
    }
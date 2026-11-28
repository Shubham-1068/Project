LEVEL_NAMES = ("low", "moderate", "high", "severe", "no_travel")


def attribute_miles(miles: list[float]) -> list[float]:
    if not miles:
        return []
    result = []
    destination = miles[-1]
    for i, mile in enumerate(miles):
        left = mile if i == 0 else (miles[i - 1] + mile) / 2
        right = mile if i == len(miles) - 1 else (mile + miles[i + 1]) / 2
        owned = right - left
        result.append(max(0.0, min(destination, owned)))
    return result


def summarize(
    destination_mi: float,
    owned_miles: list[float],
    final_levels: list[int],
    clamped_count: int,
) -> dict:
    miles_by_level = {name: 0.0 for name in LEVEL_NAMES}
    weighted_risk = 0.0
    for owned, level in zip(owned_miles, final_levels):
        miles_by_level[LEVEL_NAMES[level]] += owned
        weighted_risk += (level + 1) * owned
    avg_risk = weighted_risk / destination_mi if destination_mi else 0.0
    max_level = max(final_levels) if final_levels else 0
    return {
        "miles_by_level": {
            name: round(value, 3) for name, value in miles_by_level.items()
        },
        "avg_risk": round(avg_risk, 3),
        "max_level": LEVEL_NAMES[max_level],
        "has_no_travel": 4 in final_levels,
        "clamped_count": clamped_count,
    }

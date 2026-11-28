def route_sort_key(route: dict) -> tuple:
    summary = route["summary"]
    miles = summary["miles_by_level"]
    return (
        miles["severe"],
        miles["high"],
        summary["avg_risk"],
        route["duration_min"],
    )


def rank_routes(routes: list[dict]) -> list[dict]:
    sorted_routes = sorted(routes, key=route_sort_key)
    for index, route in enumerate(sorted_routes, start=1):
        route["rank"] = index
        route["id"] = f"r{index}"
        route["label"] = f"Route {chr(64 + index)}"
    return sorted_routes


def recommendation_reason(routes: list[dict]) -> str:
    if len(routes) == 1:
        return "Only one route was available."
    winner = routes[0]
    runner_up = routes[1]
    winner_summary = winner["summary"]
    runner_summary = runner_up["summary"]
    keys = (
        ("severe", "severe miles"),
        ("high", "high miles"),
    )
    for key, label in keys:
        w = winner_summary["miles_by_level"][key]
        r = runner_summary["miles_by_level"][key]
        if w != r:
            return (
                f"{winner['label']} has {w:g} {label} vs {r:g} on {runner_up['label']}."
            )
    w = winner_summary["avg_risk"]
    r = runner_summary["avg_risk"]
    if w != r:
        return f"{winner['label']} has lower average risk ({w:.3g} vs {r:.3g})."
    difference = abs(winner["duration_min"] - runner_up["duration_min"])
    if difference:
        faster = winner["label"]
        return f"Routes tie on weather risk; {faster} is {difference:g} minutes faster."
    return "Routes tie on weather risk and duration."

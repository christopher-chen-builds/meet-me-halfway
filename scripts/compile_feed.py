"""Compile a pinned regular subway feed into three local schedule slices."""
import csv
import hashlib
import io
import json
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path
from zipfile import ZipFile

DATA = Path(__file__).resolve().parents[1] / "data"
SHA = "acb122715bd90aeacf61f4559722ccf0b7de9c63317200a6dd7480246488f1e6"
WINDOWS = {"am": ("20261215", 8), "pm": ("20261215", 18), "sat": ("20261219", 11)}


def seconds(value):
    h, m, s = map(int, value.split(":"))
    if not (0 <= h < 48 and 0 <= m < 60 and 0 <= s < 60):
        raise ValueError(value)
    return h * 3600 + m * 60 + s


def services(day, calendar, exceptions):
    weekday = "monday tuesday wednesday thursday friday saturday sunday".split()[date.fromisoformat(day).weekday()]
    active = {row["service_id"] for row in calendar
              if row["start_date"] <= day <= row["end_date"] and row[weekday] == "1"}
    for row in exceptions:
        if row["date"] == day:
            if row["exception_type"] == "1":
                active.add(row["service_id"])
            elif row["exception_type"] == "2":
                active.discard(row["service_id"])
            else:
                raise ValueError(row)
    return active


def transfer_graph(rows, stations):
    # This snapshot uses station-level rules only, inherited by child platforms.
    edges = {key: {} for key in stations}
    for row in rows:
        a, b = row["from_stop_id"], row["to_stop_id"]
        if a not in stations or b not in stations:
            raise ValueError("Unexpected platform-specific rule")
        kind = int(row["transfer_type"])
        if kind not in (0, 1, 2, 3):
            raise ValueError(kind)
        if kind != 3:
            edges[a][b] = int(row["min_transfer_time"]) if kind == 2 else 0
    # Only reciprocal links define a complex. Never route via these groups.
    groups = {}
    for key in sorted(edges):
        if key in groups:
            continue
        stack = [key]
        while stack:
            node = stack.pop()
            if node not in groups:
                groups[node] = key
                stack.extend(b for b in edges[node] if node in edges[b])
    return edges, groups


def rows(feed, name):
    with feed.open(name + ".txt") as raw:
        yield from csv.DictReader(io.TextIOWrapper(raw, encoding="utf-8-sig"))


def save(name, data):
    (DATA / (name + ".json")).write_text(json.dumps(data, separators=(",", ":")) + "\n")


def compile_feed(path):
    if hashlib.sha256(Path(path).read_bytes()).hexdigest() != SHA:
        raise ValueError("Archive does not match the pinned snapshot")
    with ZipFile(path) as feed:
        info, = rows(feed, "feed_info")
        print(info)
        calendar, exceptions = list(rows(feed, "calendar")), list(rows(feed, "calendar_dates"))
        active = {key: services(day, calendar, exceptions) for key, (day, _) in WINDOWS.items()}
        print(active, "Christmas", services("20261225", calendar, exceptions))
        stops = {r["stop_id"]: r for r in rows(feed, "stops")}
        nodes = {k: r for k, r in stops.items() if r["location_type"] == "1"}
        edges, groups = transfer_graph(rows(feed, "transfers"), nodes)
        trips = {r["trip_id"]: r for r in rows(feed, "trips")
                 if r["route_id"] != "SI" and any(r["service_id"] in x for x in active.values())}
        paths = defaultdict(list)
        for row in rows(feed, "stop_times"):
            key = row["trip_id"]
            if key in trips:
                stop = row["stop_id"]
                parent = stops[stop]["parent_station"]
                if parent not in nodes:
                    raise ValueError(stop)
                paths[key].append((int(row["stop_sequence"]), parent, seconds(row["arrival_time"]),
                                   seconds(row["departure_time"]), stop))
        lines = defaultdict(set)
        for key, path in paths.items():
            path.sort()
            last = -1
            for _, node, arr, dep, _ in path:
                if not last <= arr <= dep:
                    raise ValueError(key)
                last = dep
                lines[node].add(trips[key]["route_id"])
        for name, (day, hour) in WINDOWS.items():
            start, end = hour * 3600, (hour + 3) * 3600
            output = []
            for key, path in paths.items():
                row = trips[key]
                if row["service_id"] in active[name] and path[-1][2] >= start and path[0][3] <= end:
                    segment = [p[1:] for p in path if p[3] >= start and p[2] <= end]
                    if len(segment) > 1:
                        output.append([row["route_id"], key, row["trip_headsign"], segment])
            print(name, len(output), "trips")
            save(name, dict(day=day, start=start, end=end, trips=output))
        stations = {key: dict(name=r["stop_name"], lat=float(r["stop_lat"]), lon=float(r["stop_lon"]),
                              group=groups[key], lines=sorted(lines[key]), walk=edges[key])
                    for key, r in nodes.items() if key in lines}
        print(len(stations), "parents", len({s["group"] for s in stations.values()}), "complexes")
        save("stations", stations)


if __name__ == "__main__":
    compile_feed(sys.argv[1])

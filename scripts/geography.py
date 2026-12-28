"""Reduce NYC shoreline geometry to a compact diagram and classify stations."""
from pathlib import Path
import json
import hashlib
import sys

ROOT = Path(__file__).resolve().parents[1] / "data"
SHA = "be770a4463b68c2bacc0b0443380fe77936be0fb9c1835b5e9de53ff21effc34"


def simplify(points, tolerance):
    x, y = points[0]
    u, v = points[-1]
    dx, dy = u-x, v-y
    length = dx*dx + dy*dy
    worst, cut = 0, 0
    for i, (a, b) in enumerate(points):
        t = max(0, min(1, ((a-x)*dx + (b-y)*dy) / (length or 1)))
        distance = (a-x-t*dx)**2 + (b-y-t*dy)**2
        if distance > worst:
            worst, cut = distance, i
    if worst <= tolerance**2:
        return [points[0], points[-1]]
    return simplify(points[:cut+1], tolerance)[:-1] + simplify(points[cut:], tolerance)


def inside(x, y, polygon):
    result = False
    for (a, b), (c, d) in zip(polygon, polygon[1:]):
        if (b > y) != (d > y) and x < a + (c-a)*(y-b)/(d-b):
            result = not result
    return result


def build(path):
    raw = Path(path).read_bytes()
    if hashlib.sha256(raw).hexdigest() != SHA:
        raise ValueError("Unexpected boundary revision")
    land = {}
    for feature in json.loads(raw)["features"]:
        shapes = []
        land[feature["properties"]["boroname"]] = shapes
        for polygon in feature["geometry"]["coordinates"]:
            ring = simplify(polygon[0], .00042)
            if len(ring) > 4:
                shapes.append([[round(x, 5), round(y, 5)] for x, y in ring])
    places = {}
    for key, station in json.loads((ROOT / "stations.json").read_text()).items():
        matches = [name for name, rings in land.items()
                   if any(inside(station["lon"], station["lat"], ring) for ring in rings)]
        if len(matches) != 1:
            raise ValueError((key, matches))
        places[key] = matches[0]
    (ROOT / "geography.json").write_text(json.dumps(dict(land=land, places=places), separators=(",", ":"))+"\n")


if __name__ == "__main__":
    build(sys.argv[1])

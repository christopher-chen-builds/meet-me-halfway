"""Cross-check the browser engine's examples against original platform events."""
import json
import subprocess
import sys
from zipfile import ZipFile
from scripts.compile_feed import rows, seconds

QUERY = """
import fs from 'node:fs'
import {journeys, compare, rank} from './src/route.js'
const load=n=>JSON.parse(fs.readFileSync('data/'+n+'.json'))
const s=load('stations')
const result=[]
for(const [a,b,window] of [['A15','L17','am'],['701','D26','pm'],['120','420','sat']]){
  const t=load(window)
  const best=rank(compare(journeys(s,t,a,2),journeys(s,t,b,2),t.start),'worst')[0]
  result.push([a,b,window,t.start,best])
}
console.log(JSON.stringify(result))
"""


def check(path):
    examples = json.loads(subprocess.check_output(["node", "--input-type=module", "-e", QUERY]))
    wanted = {leg["trip"] for *_, w in examples for side in "AB" for leg in w[side]["legs"]}
    with ZipFile(path) as z:
        trips = {r["trip_id"]: r for r in rows(z, "trips") if r["trip_id"] in wanted}
        times = {key: [] for key in wanted}
        for row in rows(z, "stop_times"):
            if row["trip_id"] in times:
                times[row["trip_id"]].append((int(row["stop_sequence"]), row["stop_id"],
                                              seconds(row["arrival_time"]), seconds(row["departure_time"])))
        walks = {(r["from_stop_id"], r["to_stop_id"]): int(r["min_transfer_time"])
                 for r in rows(z, "transfers") if r["transfer_type"] == "2"}
        parents = {r["stop_id"]: r["parent_station"] for r in rows(z, "stops")}
    for a, b, window, start, w in examples:
        print(window, a, b, "=>", w["id"], w["a"], w["b"])
        for side, origin in zip("AB", (a, b)):
            last, previous = start, None
            for leg in w[side]["legs"]:
                key = leg["trip"]
                assert trips[key]["service_id"] == ("Saturday" if window == "sat" else "Weekday")
                assert trips[key]["route_id"] == leg["line"]
                events = sorted(times[key])
                i, = [i for i, (_, stop, _, dep) in enumerate(events)
                      if stop == leg["on"] and dep == leg["board"]]
                j, = [j for j, (_, stop, arr, _) in enumerate(events)
                      if stop == leg["off"] and arr == leg["arrive"]]
                assert i < j and [parents[e[1]] for e in events[i:j+1]] == leg["path"]
                here = parents[leg["on"]]
                if previous is None:
                    assert here == origin or (origin, here) in walks
                else:
                    assert walks[previous, here] == leg["walk"]
                assert last + leg["walk"] <= leg["board"]
                previous, last = parents[leg["off"]], leg["arrive"]
                print(side, key, leg["on"], leg["board"], leg["off"], last)
            assert previous == w["id"] or (previous, w["id"]) in walks
            assert last - start == w[side.lower()]


if __name__ == "__main__":
    check(sys.argv[1])

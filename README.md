# Meet Me Halfway

Where should two New Yorkers meet if neither wants the longest trip? Compare the fastest combined journey with the smallest possible maximum, using scheduled trains at 423 subway complexes.

![Blue and orange routes converge at 1 Av, 18½ minutes from 79 St on the Upper West Side and 18 minutes from Myrtle–Wyckoff Avs in Bushwick.](docs/desktop.png)

[Phone view](docs/mobile.png) · [Wide preview](docs/share.png) · [Sources and rights](docs/sources.md)

## Run locally

Use Node 22 or newer, npm and Python 3.11 or newer. The three compiled schedules and simplified shoreline are included.

```sh
npm ci --ignore-scripts
npm run build
python3 -m http.server 0 --bind 127.0.0.1 --directory dist
```

Open the loopback address and port printed by Python. The build uses relative paths, including its worker and font. Serving the files over HTTP enables the worker. No API keys, map service or runtime package downloads are needed.

## Reproduce the opening trip

Choose **Upper West Side to Bushwick** or append `#fall26/122/L17/am` to the local URL. Leave the transfer limit at two. Both travelers start at 8 AM on Tuesday, December 15, 2026.

| Goal | Meet at | A | B | Total | Difference |
| --- | --- | ---: | ---: | ---: | ---: |
| Minimize longer trip | 1 Av | 18.5 | 18 | 36.5 | 0.5 |
| Minimize total time | Myrtle–Wyckoff Avs | 33.5 | 0 | 33.5 | 33.5 |

All figures are minutes. A boards the 1 at 79 St at 8:00, reaches 72 St at 8:01:30 and catches the 2 at 8:02. At 14 St, A has three minutes to walk to 6 Av and 30 seconds to wait for the L. It leaves at 8:14:30 and reaches 1 Av at 8:18:30. B boards the L at Myrtle–Wyckoff Avs at 8:02:30 and reaches 1 Av at 8:18.

Meeting at 1 Av adds three minutes overall and cuts 15 minutes off the longer trip. Select **Hunters Point Av** below the itineraries to compare the geographic midpoint. Trips there take 19½ and 30 minutes.

## What three extra minutes buy on Saturday

Choose **Uptown to Downtown** or open `#fall26/120/420/sat`. At 11 AM on December 19, meeting at Fulton St takes 22½ minutes from 96 St and 5½ from Bowling Green. Meeting at Grand Central–42 St takes 15½ minutes each. A saves seven minutes and B adds ten. The total rises from 28 to 31 minutes, and the 17-minute gap disappears.

Swap travelers to reverse the two itineraries while keeping the station you’re inspecting. For stations with the same name, use the line list and ID. For example, A15 and 621 are different 125 St stations.

## How the result is calculated

The [Python compiler](scripts/compile_feed.py) applies calendar exceptions, orders platform events and keeps three hours per departure. The [worker](src/worker.js) runs a [round-based search](src/route.js) for each traveler. Each round boards one more train. A rider stays aboard through intermediate stops. Between trains only a direct permitted transfer can make the next platform ready. Each arrival retains the boarding, walk, path and prior legs.

For every shared destination, compute the sum, maximum and absolute difference of elapsed seconds. Sort by the selected metric, the other metric, total transfers, then stable station ID. Origin complexes are eligible. Selecting a dot or ranked row shows the actual journeys to that choice. Links store just the snapshot, origins and departure. They reset the goal, transfer limit and selection.

## Boundaries

This is a dated, scheduled-only replay. Choose December 15 at 8 AM or 6 PM, or Saturday, December 19 at 11 AM, all in 2026 New York time. Choose zero, one or two transfers per person. Entry and exit walks, finding one another within a complex, delays, fares, accessible routing, buses and Staten Island Railway are outside the model. Check [current MTA alerts](https://www.mta.info/alerts) before traveling.

## Verify

```sh
npm test
npm run build
npm run browser
```

The browser check launches installed Google Chrome headlessly on a random loopback port. It checks layouts, controls, keyboard use, network isolation and WCAG rules with axe. Set `CAPTURE=1` for the last command to refresh the desktop, mobile, share and high-resolution portfolio captures. See the [source ledger](docs/sources.md) for the optional pinned rebuild and raw trip cross-check.

An independent personal project by Christopher Chen. [Portfolio caption and image descriptions](docs/caption.md).

# Source ledger

## Schedules

The [Metropolitan Transportation Authority’s developer resources](https://www.mta.info/developers) list the [regular subway GTFS archive](https://rrgtfsfeeds.s3.amazonaws.com/gtfs_subway.zip). Retrieved December 28, 2026. The pinned archive has SHA-256 `acb122715bd90aeacf61f4559722ccf0b7de9c63317200a6dd7480246488f1e6`. Feed version `20261028-fall-2026-pick-with-long-term-supplements` covers November 1, 2026 through May 15, 2027.

The compiler reads station names, IDs, WGS84 coordinates in degrees, route IDs, train destinations, platform calls, transfers and calendars using the [GTFS Schedule reference](https://gtfs.org/documentation/schedule/reference/). Public files contain a local subset of schedule facts, with clocks expressed as integer seconds since service-day midnight. Hours above 23 retain their service-day offset. Display names use typographic dashes. The regular feed can differ from service operated on the day.

- Tuesday, December 15 uses Weekday service. The 08:00 and 18:00 slices contain 1,878 and 1,751 trips respectively. Saturday, December 19 uses Saturday service with 1,213 trips from 11:00. Each slice retains boardable segments through three hours after departure.
- Ten exception records replace Weekday service with Sunday service on November 26, December 25 and January 1, and Saturday service on January 18 and February 15. None changes the replay dates.
- Stations inherit the feed’s platform relationships. The 475 subway parents form 423 groups via reciprocal links. The alphabetically first parent ID represents each group. Search includes other names and IDs. Both travelers can start at any platform of their origin group. First arrival at any platform in a destination group ends that traveler’s clock. Distinct platforms can be some distance apart.
- The pinned transfer table uses station-level type 2 minimums, including zeros. These are modeled as transfer walks or change time. No change is inferred where a direct rule is absent. A type 3 prohibition cannot create a walk. Group membership never supplies a connecting walk. Boarding exactly at the ready time is allowed. No reliability buffer is assumed.
- Times, ranks, gaps and the geographic comparison are calculated. Origin choices, transfer cap and departure are user selections. The midpoint uses mean coordinates and a local longitude correction. The closest station is a comparison point, irrespective of reachability.

The [MTA data feed terms](https://www.mta.info/developers/terms-and-conditions) apply. The schedule subset is stored with this independent application and served locally. It is provided as is, without assurance of accuracy, completeness or timeliness. No affiliation or endorsement is implied. No agency artwork, route emblems or official map are included. See the [licensing program](https://www.mta.info/doing-business-with-us/licensing-program) for separate restrictions on agency intellectual property.

## Diagram

[NYC Department of City Planning borough boundaries, water excluded](https://data.cityofnewyork.us/d/gthc-hcne), revision 26c, retrieved December 28, 2026 via [NYC Open Data GeoJSON](https://data.cityofnewyork.us/resource/gthc-hcne.geojson). Input SHA-256 `be770a4463b68c2bacc0b0443380fe77936be0fb9c1835b5e9de53ff21effc34`. See the [City’s terms of use](https://www.nyc.gov/main/terms-of-use).

The geography script simplifies exterior rings to 0.00042 degrees, rounds to five decimals, drops tiny rings and assigns each parent a borough by point containment. The canvas scales longitude by 0.93 for the diagram. The adjacent mainland, park silhouettes, neighborhood labels and grid are illustrative. Lines connect calls in travel order and are not surveyed tracks. No street navigation or location lookup is performed.

## Rebuild from pinned inputs

Use Python 3.11+ and Node 22+. The upstream URLs rotate. Supply matching copies outside the checkout. The scripts reject different digests. A normal build uses the checked-in output and needs neither raw file.

```sh
python3 scripts/compile_feed.py "$SUBWAY_ZIP"
python3 scripts/geography.py "$BOROUGH_GEOJSON"
git diff --exit-code -- data
python3 -m scripts.verify_routes "$SUBWAY_ZIP"
npm test
npm run build
```

The last Python command re-reads original platform sequences, board and arrival events, service IDs and minimum connections for both legs of each example. The independent exhaustive test enumerates every permissible boarding and alighting pair on a small directed timetable.

## Code and type

Original code, illustrations and interface © 2026 Christopher Chen. All rights reserved. Third-party materials retain their own terms. DM Sans is bundled locally under the [SIL Open Font License 1.1](font-license.txt), also copied to the build. Playwright (Apache-2.0) and axe-core (MPL-2.0) are development-only checks. Their license files are included with their installed packages.

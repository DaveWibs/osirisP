# Road cameras, aircraft and vessels

The home map has shortcuts for aircraft, ship reports and the UK road directory. An explicit layers URL still takes precedence over defaults. The aircraft shortcut enables commercial traffic and zooms out. A count refers to records from the service, including points outside the current viewport.

## UK road cameras

The directory links to individual publisher views. Images are hosted by each operator. It is possible for a camera to be disabled temporarily or to have been retired. The four directories are a reference snapshot, independent of TfL's existing JamCams. Camera coordinates are never inferred from a place name.

| Provider | Mapped sites | Other direct views | Provenance |
|---|---:|---:|---|
| National Highways | 2,823 | 0 | [AllThePlaces](https://data.alltheplaces.xyz/runs/latest/output/traffic_england_gb.geojson) CC0 Traffic England reference locations from June 2026. [National Highways](https://nationalhighways.co.uk/roads-and-travel/live-travel-updates/traffic-cameracctv-services/) hosts the camera pages. |
| Traffic Scotland | 415 | 0 | [Site directory](https://www.traffic.gov.scot/tsis/cameras). A site may provide more than one direction. [Image access](https://www.traffic.gov.scot/traffic-scotland-developer-hub) is a separate service. |
| Traffic Wales | 0 | 233 | [Public road lists](https://traffic.wales/road-cameras) with direct links to the selected camera. [DATEX II locations](https://traffic.wales/developers) require provider access. |
| TrafficWatchNI | 0 | 127 | [Department for Infrastructure, Northern Ireland](https://trafficwatchni.com/twni/cameras), Crown copyright, [Open Government Licence](https://www.trafficwatchni.com/twni/crown-copyright). Repeated IDs appear once. |

Refresh reference metadata from the project root with `node tools/build-uk-cameras.mjs`. Review changes to IDs, URLs, copyright conditions and coverage before committing. This step collects public location metadata and links, never image files. In `/api/cctv?region=uk`, cameras and total count only locations with coordinates. Directory-only links have separate directory and total_directory fields. A worldwide inventory is available at `/api/cctv?region=all`. Counts do not establish that all images are online.

## Ships and aircraft

Vessel reports are from [Fintraffic / Digitraffic](https://www.digitraffic.fi/en/marine-traffic/), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). OSIRIS joins metadata by MMSI, classifies broad ship types, removes stale or invalid positions, and plots observations under ten minutes old. Locations are requested at most once per minute per web process. Static information is refreshed every 15 minutes. The keyless source has regional Baltic coverage. When an AISStream subscription is already configured it remains available, with the most recent observation per vessel taking precedence. Missing coverage must not be read as an empty port. Not for navigation.

The existing flight sources include OpenSky and public ADS-B feeds. Availability, reporting delays and receiver coverage vary. The commercial layer is on by default and draws every returned position. Switching back to a background tab requests fresh transport data. The separate sampled network graphic does not determine aircraft positions.

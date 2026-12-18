# Explain the Light

[Check a past sky sighting](https://coolcode.ca/explainthelight/) by place, time, direction and appearance. By Jeffrey Dyer.

<!-- coolcode:guide -->
Try the Manitoba flash at 20:12 on September 10, 2026 in The Pas. A NASA/JPL sensor peak came 11 seconds later, about 99 km northeast. Switch the direction to southwest and check again to see why a time match alone cannot identify a sighting.
<!-- /coolcode:guide -->

## Try a comparison

The sightings are hypothetical. The observations and orbital elements come from the [December 18, 2026 edition](web/editions/2026-12-18.json). The browser compares evidence, without assigning probabilities.

| Example | What to check |
|---|---|
| [Manitoba flash](https://coolcode.ca/explainthelight/?example=manitoba) | On September 10, 2026, 20:12 in The Pas (53.825° N, 101.254° W) corresponds to September 11, 01:12 UTC. [Fireball Ledger](https://coolcode.ca/fireballledger/?day=2026-09-11) includes the 01:12:11 UTC sensor peak at 54.4° N, 100.1° W, 38 km high. From the preset, the model gives a 49° bearing and 20.5° elevation. The Sun was just below the horizon. |
| [Halifax storm](https://coolcode.ca/explainthelight/?example=storm) | May 10, 2024 at 22:30 in Halifax falls in the first May 11 UTC bin, Kp 9. This planet-wide measurement cannot establish whether anyone saw an aurora at the site. Compare [Aurora Trace](https://coolcode.ca/auroratrace/) for ground measurements. |
| [Vancouver ISS](https://coolcode.ca/explainthelight/?example=iss) | December 17, 2026 at 07:11 in Vancouver was 14:11 UTC. The ISS model places NORAD 25544 around 39° above the southwest horizon, using the 12:20:24 UTC epoch. The ISS was outside the modelled full shadow. A calculation gives no record of an actual sighting. |

Choose a Canadian city or enter coordinates in decimal degrees with west and south negative. Changing the city fills its time zone. Check the zone separately when typing coordinates or a camera time. Use a 24-hour clock, with optional seconds, and an IANA zone or UTC. The parser rejects skipped hours and offers both UTC times for an ambiguous hour. Historical offsets use the browser database. As in [Satellite Pass](https://github.com/jsdyer/satpasses), we account for the 2026 clock changes in [BC](https://news.gov.bc.ca/releases/2026AG0013-000209), [Alberta](https://www.alberta.ca/albertas-new-time-system-abt) and the [Northwest Territories](https://www.gov.nt.ca/en/newsroom/northwest-territories-ends-seasonal-time-change) at the affected presets. Always check the displayed UTC conversion.

## Inputs, interpretation and credit

- **Fireballs.** The original [NASA/JPL CNEOS](https://cneos.jpl.nasa.gov/fireballs/) [API v1.2](https://ssd-api.jpl.nasa.gov/doc/fireball.html) returned 1,074 U.S. Government sensor detections from April 15, 1988 to October 4, 2026. 888 include coordinates. Publication can lag months, records can change and many meteors go undetected. Match peak brightness time within the inclusive clock window. The edition stores UTC, signed latitude and longitude, and altitude in kilometres. Empty fields stay null. Distances use the haversine formula with radius 6,371 km. Look angles use Earth-fixed WGS84 coordinates, sea level at the observer, and approximate geoid height as ellipsoid height at the peak. A low angle is especially sensitive to this approximation, terrain and refraction. Direction describes the view **toward** peak brightness, independent of the object's path. An unknown altitude or a peak below the geometric horizon precludes a positive peak match.
- **Magnetic conditions.** Adapted Kp only from the [GFZ historical file](https://kp.gfz.de/app/files/Kp_ap_Ap_SN_F107_since_1932.txt) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). Geomagnetic Observatory Niemegk, GFZ Helmholtz Centre for Geosciences. Matzka, J., Stolle, C., Yamazaki, Y., Bronkalla, O. and Morschhauser, A. (2021), [The geomagnetic Kp index and derived indices of geomagnetic activity](https://doi.org/10.1029/2020SW002641). Data credited to Matzka, J., Bronkalla, O., Tornow, K., Elger, K. and Stolle, C. (2021), [Geomagnetic Kp index, V. 1.0](https://doi.org/10.5880/Kp.0001). Each successive UTC day from 1932-01-01 through 2026-12-17 occupies nine characters in the initial edition. D means definitive (source flag 1 or 2), P provisional (0). The following eight base-36 digits encode Kp1 to Kp8 in thirds, starting at 00 UTC in three-hour bins. Divide by three. An underscore denotes a gap. Sunspot data are excluded. The chart shows four bins on either side of the sighting bin, independent of the time window. Kp ≥5 meets the [NOAA storm threshold](https://www.swpc.noaa.gov/products/planetary-k-index). Sky brightness, weather and magnetic latitude still matter.
- **Orbital calculation.** Seven [CelesTrak](https://celestrak.org/NORAD/documentation/gp-data-formats.php) GP records from [Satellite Pass](https://coolcode.ca/satpasses/elements.json) retrieved on December 18, 2026 at 02:28:55 UTC. Select each object's closest epoch in the loaded sets. Only search windows entirely within 48 hours either side of that epoch qualify. Sample SGP4 at ten-second intervals. The spacecraft must be at least 10° high, outside the approximate conical umbra, with the Sun at least 6° below the horizon. Show the qualifying sample closest in time for each object. Elements can be newer than the sighting. The screen can miss short glints. Manoeuvres, errors in the orbital model, partial shade, brightness and local conditions can change visibility. Missing coverage precludes a reconstruction. Never infer empty skies from an empty list.
- **Models and places.** The [U.S. Naval Observatory solar algorithm](https://aa.usno.navy.mil/faq/sun_approx) gives the Sun vector. [Satellite.js 6.0.1](https://github.com/shashwatak/satellite-js) is vendored for browser and offline calculation under [MIT](web/vendor/SATELLITE-LICENSE.md). The package integrity matches Satellite Pass. The timezone adaptations, city list and orbital screening build on [CoolCode’s Satellite Pass](https://github.com/jsdyer/satpasses), with rounded or adapted city centres credited to [GeoNames](https://www.geonames.org/) under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- **Reading the chart.** North is at the top, east on the right, horizon at the rim and zenith in the centre. A reported direction uses a broad ±45° sector. Direction and appearance influence the headline. All evidence remains visible. The checks cannot exclude aircraft, other orbital objects, planets, atmospheric effects or reflections.

## Privacy and optional updates

The tool runs locally after downloading its saved edition. No automatic location request or storage of form data. Shared CoolCode navigation and aggregate counting use the tool identity. A link created by **Copy link** carries the city, time, zone and other settings in a fragment. It excludes optional downloads and is disabled for custom locations. **Save report** creates plain text with the observer coordinates. Opening Fireball Ledger passes a UTC day. Satellite Pass can receive a NORAD number.

**Check for updates** makes fixed, credential-free requests to CoolCode’s Fireball Ledger index and any newer capture, CoolCode’s Satellite Pass, and [NOAA SWPC’s recent Kp series](https://services.swpc.noaa.gov/products/noaa-planetary-k-index.json). Hosts see network information including the IP address. No sighting parameters or referrer are sent. A failed source leaves prior data in place. NOAA estimates fill missing Kp bins only. The live orbit file covers a small period, so gaps between editions are expected. Reload to clear optional records. This project has no scheduled collector.

## Expand or customize

1. Edit [web/config.json](web/config.json) to add sites (unique id, name, lat, lon, zone), examples (one of the supported shape, direction and minute choices plus an edition), or the orbital age and elevation checks. Confirm the underlying sources and field names before changing download URLs. Add tests for new units or rules.
2. To retain another dated edition, run `python3 scripts/capture.py "$(date -u +%F)"` on a later date. It performs one request per source, sequentially. Follow [JPL fair use](https://ssd-api.jpl.nasa.gov/) and [CelesTrak usage](https://celestrak.org/usage-policy.php). If the source is unavailable, keep the last edition. No automatic retries. To reuse original bytes, provide `--from-dir /path/to/responses` with files named `fireball`, `kp` and `satellite`. Checked time records ingestion. Orbital retrieval and observation epochs are separate. The importer validates the three feeds, rejects suspect shrinkage, and preserves source URLs and SHA-256 hashes. Review revisions before accepting a new baseline. Keep old files and example dates. The edition chooser can restore each saved file.
3. Run the checks below and compare the three examples with their source fields. Inspect `git diff --check`. Commit the configuration, new files, edition index, documentation and tests using the GitHub noreply identity. Push to main with GitHub Pages configured for Actions. The workflow checks and deploys only `dist/`. Confirm all three public links, then synchronize the [catalogue lifecycle](https://github.com/jsdyer/jsdyer.github.io/blob/main/docs/tool-lifecycle.md).

## Build and verification

Use Python 3.12 and Node 24. The build has no network dependency. Browser test setup needs Playwright and Chromium.

```sh
node --test tests/*.test.mjs
python3 -m unittest discover -s tests -v
python3 scripts/build.py
python3 -m pip install -r tests/browser-requirements.txt
python3 -m playwright install chromium
python3 tests/browser_smoke.py
python3 -m http.server 8000 --directory dist
```

Set `CHROMIUM_PATH` to use a local executable. The smoke suite verifies time conversion, repeated and skipped hours, chart evidence, sharing, exports and unavailable feeds at 360 and 1280 pixels. It uses fixed responses for optional network calls.

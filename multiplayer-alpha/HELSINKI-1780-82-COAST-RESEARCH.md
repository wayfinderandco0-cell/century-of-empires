# Helsinki 1780–82 shoreline and navigation: research only

**Do not merge as a map change.** Based on the staged Marmara pilot, ddb5e483b04fad9608bf5e06640b0ef31415dcda; no runtime file, port, road, route, owner, territory count, timing, save or rule changed.

## Primary evidence
- City of Helsinki geographic catalogue, [Map of Helsinki, 1780–82](https://kartta.hel.fi/paikkatietohakemisto/pth/?id=465). The city assembled original Swedish War Archives reconnaissance sheets in GK25, approximately 1:20,000. The catalogue explicitly warns that individual features may not be perfectly georeferenced. Treat it as evidence of period coast, islands, roads/harbours, **not exact positional survey**. Original sheets in the Swedish National Archives; archive terms apply. [Open-data collection](https://avoindata.suomi.fi/data/en_GB/dataset/helsingin-historialliset-kartat); catalogue references archive terms, so use chart for research, do not include raw copyrighted modern compilation in game.
- [City Archives 1781 archipelago and boundary map](https://finna.fi/Record/hka.139878320783000_141269047076200), separate corroboration lead; original 1781. Further review needed for island and harbour naming.
- [WMS service](https://kartta.hel.fi/ws/geoserver/avoindata/wms), layer avoindata:Rekognosointikartta_1780_1782, CRS:84, BBOX 24.764732945863038,60.008010779565915,25.289558715996222,60.322459882254456, 1800×2150 PNG, SHA-256 edb833ddc1de1e4db48fb163c5ea4a7ae2b8584f8056cc619b6737976527f818. Retrieved 2026-12-31. Chart has blank/unfinished sheets and uneven georeferencing; don't treat paper margins as land/water.
- Modern independent physical reference [ESA WorldCover 2021 tile N60E024](https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/ESA_WorldCover_10m_2021_v200_N60E024_Map.tif), SHA-256 8d2aae1bcb416cbf58c80c29ee6fbb72d276e0c6fb7f904cb777346368077e8b. CC BY 4.0; © ESA WorldCover project 2021 / Contains modified Copernicus Sentinel data (2021) processed by ESA WorldCover consortium. Modern land cover cannot establish an eighteenth-century shoreline; land uplift, reclaimed fill, bridges and harbours are potential false positives.

## Exact diagnostic
World SHA-256 9d8797bf5c4d5614d663f0964b60f188df22461f51d8bd0c9e75a6adcbfe38ef; route atlas b61373b1bd4714f4e1da2e57313682607013338f85bad1e380d87509a979da0a. Use those exact files from the parent. Scope is the 1780–82 chart bounds only. Current game world and Helsinki owner mask coincide within 0.000001 map-square units in this window. Current 50.74024 map² of land versus modern 49.58400, with 5.03988 currently dry/modern water and 3.88363 currently water/modern land. Neither difference is a historically verified correction. The historical chart visibly shows finer islands, peninsulas and estuaries omitted or oversimplified in current map. Existing town near period city is on land; current offshore port approach (25.11885 E, 60.16221 N) is water but only 0.00685 game units from modern land. All five atlas sea lanes touching this port are water-only against current world but crossed modern land in 10×10-native-pixel modal classification.

| Existing route | modern overlap (map length) | current land overlap |
|---|---:|---:|
| Helsinki–Stockholm | 1.66939 | 0 |
| Helsinki–Königsberg | 0.43674 | 0 |
| Helsinki–St Petersburg | 0.22063 | 0 |
| Helsinki–Stettin | 0.43481 | 0 |
| Åbo–Helsinki | 0.43367 | 0 |

These are **diagnostic route atlas polylines**, not a claim that game navigation presently violates its own geography. At least part of the Stockholm/Åbo paths crosses archipelago shown in historical chart. Need exact period islands corroboration and full effective movement graph before proposing change.

## Next practical pilot
1. Define one smaller coherent Helsinki shoreline window from archival and modern evidence, not the whole Gulf of Finland. Identify historic offshore anchorage and chart-confirmed archipelago components; reject modern fill, blank chart edges and doubtful geography. Compare separate 1781 city archive sheet.
2. Prototype a **joint** coast/port/route correction; preserve Helsinki owner and province identity. Rejoin existing corridors at unchanged offshore nodes. Retain every existing route, reachability, travel time, legal rules and save compatibility; if exact existing ETA is incompatible, flag rather than silently change. Check all graph edges and effective land anchors, reversibility, saved active journeys and port migration before candidate.
3. Only then actual mobile both engines: close zoom shoreline water/land tap, legal port order, arrival, restart, no hidden data or ownership/diplomacy changes. Compare against the approved living atlas visual standard. Hold if no safe seam or route solution. Never move countries or add provinces without explicit decision.

Reproduction scripts in research/; use locally downloaded source files with the given hashes. Raw third-party maps are not bundled. No production release.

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

## Dec 31 second pass — route feasibility, still NOT gameplay
- Finna archive 1781 original record 270Ia:19 is catalogued, no available digital image; related 270Ia:18 has CC BY 4.0 scan of 1870 copy of 1805 partial copy, download unavailable in this run. Do not imply it was reviewed. Independent city museum chart by Carl P. Hagström, 1776–77, inventory XIV-118, [image and source record](https://commons.wikimedia.org/wiki/File:Helsingfors_Map_1776-1777.png), image SHA-256 a98641ce07cb0be2ce9113c29ed8bed072ba5423d194d79eb44530d835cad204. Credit Helsingfors stadsmuseum, CC BY-SA 4.0; research only, no bundled scan/derivative. Viewed authentic city shore and islands, demonstrates post-1780 reclaimed modern harbor/land must not be blindly copied. 
- [Helsinki City historical harbour account](https://historia.hel.fi/en/ilmiot/heading-out-to-sea-and-into-the-wide-world/a-tricky-route-from-the-sea-to-the-city) describes approach through Isosaari roadstead, then between Susisaari/Vallisaari to Kruunuvuori; [official Suomenlinna history](https://suomenlinna.fi/en/explore/history/) confirms eighteenth-century island fortress; [Metsähallitus Vallisaari history](https://www.luontoon.fi/en/destinations/vallisaari/history) confirms eighteenth-century pilot station. At game scale adopt a schematic *offshore approach*, not claim an exact berth or historical sailing track.
- Actual visual overlay of chart against disagreement components found large natural candidates W1 western bay, W2 waters east of Laajasalo, W4 around south archipelago, L1 Santahamina area, L12/L15 island groups south of Helsinki. W9/W12 central harbour changes may include reclamation or chart distortion, L14 outside visible sheet, reject until supported. Modern full cover cannot be used without period island and shoreline review. Script component-review generates research map; exact modern cell shapes are diagnostics only.
- Conservative trial common offshore point 24.997E,60.116N (954.478899,328.785225) south of historic island cluster visually charted as offshore water. Clear of current ground and modern cover by .39223 map units; rejected 25.07E,60.105N with .02861 clearance. No claim exact historical anchorage. Using union of current plus modern land with .035 buffer and a .07 game-unit search, each existing endpoint route can reconnect to unchanged tail beyond chart. Local shape lengths change; **engine seaDistance derives only city coordinates, not polyline distance**, so preserving towns and graph preserves ETA and routing costs. Rejoin nodes and local polyline saved in diagnostic JSON, not used by game. 
| lane | old local | proposed local | minimum clearance | retained tail points |
|---|---:|---:|---:|---:|
| Stockholm | 17.3656 | 13.8026 | .05249 | 79 |
| Königsberg | 9.9745 | 6.7391 | .03926 | 87 |
| St Petersburg | 5.9462 | 9.0117 | .04751 | 46 |
| Stettin | 9.9956 | 6.7568 | .03572 | 153 |
| Åbo | 9.3272 | 6.1012 | .04205 | 49 |

The route prototype is a feasibility check, not a gameplay patch nor all-world modern safety proof. The western chart has a blank sheet margin; do not infer water from blank. Candidate should use source-supported component geometries only, preferably coherent archipelago first, with shared ground and existing Helsinki owner mask. Existing point-index interpolation for Königsberg, St Petersburg and Stettin vs arc-length for Stockholm and Åbo means sparse prefix must not simply replace existing points: resample and test saved active-progress continuity. Verify stationary fleet display / engine harbour anchor, incoming/outgoing directions, naval combat/sight and save/restart. No new nation, ownership, territory count, ETA, rules or port identity. If candidate cannot pass whole actual route graph, hold. 

# Marmara and Bosporus geographic research — 1780 campaign

**Status: read-only research. Do not ship the proposed shape.** This branch contains no gameplay or map edits. Base candidate c2412fbfb5bb4687b1af74512ef24b054a016ee2, world blob 4093446438777a30efe6c0346813b4366fbf7707, atlas b45143c6b8b72fb7fb7917f8d58535be42788c81, land-route data e384c92265b349e8b107b633ae0b32e7c693e038.

## Period evidence

François Kauffer and Jacques Foucherot, chart surveyed on location in 1776 and published 1784. Bibliothèque nationale de France, Gallica btv1b53119416h. The BnF subject catalogue identifies the 1776 survey and 1784 publication: https://catalogue.bnf.fr/rechercher.do?index=SujConstr&numNotice=15239984_ . Both Commons scans are marked Public Domain Mark 1.0.

- Sheet 1 (western Sea of Marmara, Gallipoli, Dardanelles, Marmara Island), https://commons.wikimedia.org/wiki/File:1784_-_Carte_de_la_mer_de_Marmara,_du_canal_des_Dardanelles_%26_de_celui_de_Constantinople_-_Sheet_1.jpg ; downloaded SHA256 21253898bfa1f3495492c9355b9af3b8e15cf67d8a9d2fe72f3defd5a10e3bc0, original SHA1 matches Commons 357345ad713500ead4c94f47948209287607e4e2.
- Sheet 2 (Constantinople, Bosporus, Princes' Islands, Gulf of Izmit/Nicomedia), https://commons.wikimedia.org/wiki/File:1784_-_Carte_de_la_mer_de_Marmara,_du_canal_des_Dardanelles_%26_de_celui_de_Constantinople_-_Sheet_2.jpg ; SHA256 6ceae2a240821f48d47ada937dfcb25e15b079ad181b59ff729f1a7b03be591b, original SHA1 ff191b69c785db14b66ce0dce46c37e7b48e1445.

The chart clearly depicts Marmara Island and the Gulf of Izmit before 1780, as well as the curving narrow straits. Preliminary registration uses chart longitude marks 44–47, consistent with a Ferro-like prime meridian, offset approximately 17°40' W per the [Library of Congress](https://guides.loc.gov/maps-genealogy-eastern-europe/coordinates/latitude-longitude). Not a precise survey georeference: confirm meridian, projection, scan control points and stable modern shoreline correspondence before tracing. At preview width 1650, chart sheet 1 pixel (1310,770) inside Marmara Island and sheet 2 pixel (1240,667) securely within the Gulf give preliminary (27.5953,40.5696) and (29.5192,40.6726). At ±0.05° nine-sample probes the former is all water in current game and the latter all land. These are diagnoses, not source town/port anchors.

## Contemporary reference and diagnostic

Pinned Natural Earth 1:10m public-domain land archive https://naturalearth.s3.amazonaws.com/10m_physical/ne_10m_land.zip SHA256 e547d749445eaa0964aba76738090ec88f5e63c4585122170f98c67a7ea922dc. Its coordinates serve as physical reference, not proof of precise 1780 coastline, and must be cross-checked against period evidence (particularly modern reclamation).

Run read-only script with Shapely 2.2.0 and pyshp 3.2.1:
`python marmara-1776-coast-audit.py --game-dir <checkout>/multiplayer-alpha --land-shp <extracted>/ne_10m_land.shp`
The script repairs invalid comparison rings via buffer(0) and XOR for area diagnostics; do not serialize those repaired full-world shapes to gameplay.

Full test window 26–30.4°E, 39.9–41.6°N: 199.7255 map² modern-land/old-water, 159.7024 old-land/modern-water. Full restoration intersects five existing naval tracks (Constantinople–Izmir 30.2961 path units, –Salonika 28.1374, –Naples 29.1391, –Varna/–Sinop 3.9706 each). Thus no blind whole-Marmara replacement.

Promising pilot: connected natural false-dry component that includes the source Gulf of Izmit. 52.5457035 map², bounds x1051.03049–1077.01595 y754.22622–760.88425; 2.90970 units contact with existing coast and zero arbitrary outer window contact. Entire component currently in Constantinople region; no territory count/owner transfer. Nearest existing province raw town anchor 2.8512 units (Constantinople); nearest existing port and actual sampled naval line 3.8471. No intersection found with 171 terrain-route records' waypoint sequences plus raw endpoint segments. This is NOT validated complete runtime graph: authored routes, any effective anchors/paths, current land/sea predicates and save compatibility must be checked. Merely clipping rectangular Izmit box leaves an artificial disconnected inland hole (32.811 area, no coast contact), explicitly reject that shortcut.

Next: derive period-shape corroboration and explicit non-reclaimed shoreline geometry, use connected cut only if genuinely valid and historical. Rebuild the same coastline segment and matching province shape from shared exact source geometry, not two independent approximations. Preserve 122 province IDs, sovereign/control, resources, town and port anchors, all legal road and naval pairs and ETA, route samplings and migrations. Invert exact patch to old checks; run all automated, actual both mobile engines, selection/capture/fog/order/campaign save-restart; verify comparison screenshot. No new land or ownership until separately approved. If any route or historical source conflict, hold.

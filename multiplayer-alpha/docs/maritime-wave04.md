# Remaining priority maritime corridors, wave 04

This version adds 19 existing strategic lanes, totaling 34 historical-atlas records of 47 existing legal connections. No server, region, territory, nation, movement, fleet speed or ETA changes. Geometry is smoothed and densely water-sampled against the current schematic European coast, using shared historically informed offshore approach anchor coordinates; it is not a claim of exact 1780 voyage tracks. Pre/on-1780 nautical charts are linked in the atlas data and distinguish older regional chart evidence from exact modern georeferencing, which is not available. The offline generator reproduces the 33 enhanced records byte-for-byte, with the original Nantes–Plymouth manually checked record unchanged. The denser 0.05-map-unit water validation found a near-tangent coast crossing at Jutland; Amsterdam–Copenhagen remains unchanged, Edinburgh–Oslo is the replacement. Lisbon–Seville is resampled at approximately one map unit under the tighter validation; other records approximately two. Bristol–Dublin, Naples–Venice, Lisbon–Barcelona, Seville–Valencia and Nantes–Bordeaux remain on the original fallback because the existing coastline/approach representation does not support a satisfactory historically plausible shared anchor and smooth validation. Other unreviewed short routes remain untouched.

New lanes:
- lisbon:plymouth
- bordeaux:plymouth
- bilbao:bordeaux
- bilbao:porto
- lisbon:porto
- edinburgh:oslo
- copenhagen:oslo
- copenhagen:stettin
- copenhagen:koenigsberg
- koenigsberg:stettin
- helsinki:koenigsberg
- helsinki:st_petersburg
- st_petersburg:stockholm
- constantinople:izmir
- constantinople:salonika
- izmir:salonika
- constantinople:naples
- izmir:palermo
- barcelona:valencia

Actual WebKit/Chromium mobile browser voyages verify Plymouth–Lisbon, Copenhagen–Oslo, St Petersburg–Stockholm, Constantinople–Izmir and Barcelona–Valencia travel with unchanged server ETA, route and water-only samples. All original route and map QA run afterward.

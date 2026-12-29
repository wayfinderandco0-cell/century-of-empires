# Source-backed inland relief and bounded Porto–Viseu Douro extension (1780)
 
## Intent and limits
 
Stanley's reference is the Amsterdam area: source-derived, dense flowing geography, not decorative cartoon symbols. Amsterdam's coastline and Dutch lake/shoreline detail originate in the validated Natural Earth and historical Dutch geography work, while its light-toned terrain uses the existing broad atlas. This pilot carries the same separation inland: true physical detail in a restrained noninteractive layer and a small authoritative shared boundary based on a documented historic geographic divide.
 
- **No new provinces, towns, owners, tax/yield/production weights, routes, paths, route costs or game rule changes.** Porto and Viseu remain separate existing Portuguese provinces with both city anchors and initial ownership intact. The remaining 119 polygons and entire land mask are byte-identical. The three-cell exterior and area are exactly conserved. The earlier Viseu–Bragança source-aligned river reach stays unchanged except its short inherited connector.
- France, Sweden, Poland and Ottoman outline work remain separate. The proposed whole Porto–Viseu seam was previously deferred because of a 5.75%/7.38% area exchange; this locally bounded reach keeps 2.63% maximum exchange in the three same-owner polygons (Porto −1.91%, Viseu +2.63%, Bragança −0.079%), preserving every third-party join and route graph. This is not a survey of the entire historic regional frontier.
 
## Historical and physical source
 
Portugal's [Instituto Geográfico do Exército atlas catalogue, PDF p.29](https://www.igeoe.pt/downloads/Mapas_das_Regioes_Portugal_t.pdf#page=29) documents Charles Grandpré's 1730 Beira map and describes the Douro as the northern Beira limit. The [1778 Tomás López Portugal map catalogue](https://contenido.ign.es/web/catalogo-cartoteca/resources/html/030971.html) provides period confirmation. The Porto game region is the northern neighboring strategic cell, not a literal surveyed jurisdiction.
 
The exact physical segment is the public-domain Natural Earth [1:10m rivers and lake centerlines v5.0.0](https://www.naturalearthdata.com/downloads/10m-physical-vectors/10m-rivers-lake-centerlines/), archive SHA-256 ded71b01870855ccfe19b51f2ec14c9bb48fae23c0e9f3c11974d426433b5c38, feature Duero/Douro NE ID 1159116751, vertex indices 290–301 and 268–269. Project the vertices using the project's existing map Mercator fit to 4 decimals. The first half of the old seam remains straight and the small west connector is explicitly a schematic join. The inherited narrow angular junction seen in the first real browser comparison is removed by locating the exact existing Porto–Bragança border intersection with the projected source river segment, (145.4494,750.0595). The two feature parts have a tiny ~0.064-map-unit seam gap (index302, a backtracking vertex, omitted). Apply the precisely reversed shared western/eastern sequences to all three polygons, maintaining the original outside edges; the existing Viseu–Bragança river reach east of the old river connector point (146.48,750.03) remains unchanged. The actual displayed river graphic uses the same source vertices and tripoint. Modern channel line is a geographic proxy, not proof of precise 1780 banks.
 
## Terrain
 
The two local elevation relief overlays use NOAA [ETOPO 2022 CC0-1.0](https://doi.org/10.25921/fd45-gt74), 15-arcsecond physical elevations N45W015 (Douro uplands) and N60E000 (Alpine corridor). The generator uses exactly the original atlas projection, bilinear sampling and illuminated elevation gradients; warm restrained highlights, green-gray shadows, low 48/255 alpha cap and 12-map-unit feathering. The existing 3000×1850 terrain raster and generator remain unchanged. No trees/houses/modern transport/satellite labels are invented or new overlays added to hit geometry. Existing SVG regional relief zoom fade and non-interactive clipping apply.
 
Both optional sources are pinned by SHA and generated WebPs by SHA. Compressed payloads are about 75 KB and 90 KB, loaded with the existing atlas, with no runtime source downloads. The relief shows natural inland terrain across the Douro uplands and Alpine corridor, not a false historical forest survey.
 
## Verification
 
The dedicated test proves exact current world/atlas reversal, shared three-cell partition with no gaps, overlap or anchor changes, unchanged earlier shared Douro geometry, all existing adjacent routes remaining within their existing legal two-cell unions, and real asset hashes. Earlier Douro/wave05 tests reverse **only** this declared independent later boundary for their original historic split assertions and preserve actual new partition proof separately. The original terrain route generator's exact regeneration is untouched.
 
Isolated matched baseline/candidate actual mobile Chromium and WebKit sessions capture before/after Douro probe, Alpine view, capture/ownership recolor, route commitment, fog/production, and save/restart. No live seats or deployment.

## Combined exact #157 replay
The final isolated candidate applies these same three inland region sequences to exact #157 source, preserving the Morea coast, grounded markers, dry movement graph and zoom-sensitive roads. A disjoint Drina physical river layer is brought in from independently verified #158; it does not alter Serbian/Ottoman ownership, boundaries or travel. Historical exact atlas regression first reverses the independently verified inland changes and then Drina, recovering the exact #157 atlas; older Morea and Iberian proofs retain original hashes. The dedicated current-world checks examine all three actual new polygons and preserve the exact prior #157 world outside their explicit edges.

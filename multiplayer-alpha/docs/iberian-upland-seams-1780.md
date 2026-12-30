# Toledo-centered natural terrain gameplay sectors

This is a limited inland improvement, not a redraw of Spain or a historical administrative boundary reconstruction. Two same-owner sector seams locally follow robust topographic divides in the Central System: Madrid–Toledo (western Guadarrama/Gredos foothills) and Seville–Toledo (Sierra de Béjar / western Gredos). The game province names denote strategic sectors, not the geographic location of these ridges. No ownership, country or province count, resources, external boundary, town anchor or route is changed; the new seams do not introduce water barriers or imply surveyed drainage boundaries.

## Public geographic data and reproducibility

NOAA NCEI ETOPO 2022 60-arcsecond surface elevation ([DOI](https://doi.org/10.25921/fd45-gt74), CC0 1.0). Native subset 480 × 780 cells; 36.008333–43.991667° N; −8.991667–3.991667° E. Source hash: 494f5ed497928a8db9b68a3bd7cb6324056c6c4327bfcb4f8836071200ae53ec. Grid spacing ~1.85 km north/south, ~1.33–1.50 km east/west. This modern coarse surface raster does not justify a precise historical border or actual named watershed.

```sh
curl --globoff -fL 'https://www.ngdc.noaa.gov/thredds/dodsC/global/ETOPO2022/60s/60s_surface_elev_netcdf/ETOPO_2022_v1_60s_N90W180_surface.nc.dods?z[7560:1:8039][10260:1:11039]' -o etopo-spain.dods
/usr/bin/python3 scripts/map-geography/build-iberian-upland-seams.py /path/to/exact-prior-alpha etopo-spain.dods /path/to/candidate-data
```

Requires NumPy, SciPy, GDAL/OGR Python, and Node. Original world Git blob must be 03fd686027365548552125823767f279feaf4aea (#249); resulting blob 4093446438777a30efe6c0346813b4366fbf7707. Source artifact not redistributed; compact source edges and hashes are recorded in data/iberian-upland-seams-1780-source.json.

Priority flood over rectangular domain, latitude-adjusted D8 with deterministic flood-parent flat routing. Contributing-cell thresholds 300, 600, 1200 (local tributary scale, factor four), requiring exact cell-edge agreement across all three. Threshold counts 46,356 / 32,178 / 21,585, common edges 17,817, retained upland edges 10,767 after >250 m elevation, >18 m 3×3 relief, <2 m fill. Both chosen spans have zero fill; broader thresholds 600/1200/2400 returned no stable substantial candidate and are not used. Original seam crossings are retained, simplify at 0.22 map units, less than one native cell spacing.

- Madrid–Toledo: 10.107 map-unit span, path 18.493 → 17.342 units, 54 → 22 vertices, elevations 636–1,705 m, local relief ≥19.79 m, max deviation 0.1817 units; reverse sampled max 0.1511.
- Seville–Toledo: 10.450 map-unit span, path 28.365 → 25.628 units, 82 → 28 vertices, elevations 908–2,287 m, local relief ≥38.09 m, max deviation 0.2042; reverse sampled max 0.1764.

Independent physical terrain context: [IGN Central System](https://www.ign.es/web/resources/docs/IGNCnig/QSM-CNIG-Becas-Temario-E.pdf#page=7), [IGME Sierra de Béjar](https://info.igme.es/ielig/LIGInfo.aspx?Codigo=CI081), [Madrid regional relief](https://www.comunidad.madrid/sites/default/files/platercam_bocm140519.pdf#page=56), [MITECO Guadarrama](https://www.miteco.gob.es/es/parques-nacionales-oapn/red-parques-nacionales/parques-nacionales/guadarrama.html). These references substantiate terrain context; neither they nor the source raster prove an exact historical/political line.

## Checks

Exact three-sector outer directed-edge cancellation; 108,484 dense lobe probes (35,223 exchanged), no third-sector overlap or wet/gap exchange; 122 dry land anchors, exact raw town membership, 207 reciprocal roads 384,813 dry probes, all 124 lanes 666,576 wet probes, 56 ports unchanged. Prior exact world hashes recover via a hash-guarded inverse only for the known three changed paths. The new browser script checks both old/new SVG fill and physical touch hit at each seam, actual capture/route ETA, save migration/restart and hidden opponent view in a local isolated campaign; does not use public host. Actual mobile validation must pass before merge.

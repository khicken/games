# CWRU streets: carriageways, lane paint, kerbs, grades

## What works
- **A street check** (`scripts/street-test.mjs`, `node scripts/street-test.mjs http://localhost:PORT/cwru`; with no URL
  only the data sections 1-6 run). Data: overlapping parallel ribbons, crossings with no shared node, width steps,
  dead ends short of a road, squeezed lane plans. Page: holes, buried and floating asphalt, kinks along lane lines
  (second difference of `heightAt` over 10 % in 1 m), paint whose triangles are not on a street, drive, crosswalk or
  car park. First run FAIL 113 (data) and 100 paint off road, 244 kinks; now FAIL 126 in all: 17 data, 1 hole, 94 kinks
  (from 244), 17 paint off road (from 100), 0 buried, 0 floating.
- **Side-by-side carriageways meet instead of overlapping** (`fitCarriageways` in `scripts/campus-streets.mjs`, run
  by build-campus after fitPavement). OSM draws a divided avenue as two centre lines with widths; where the median is
  narrower than the half-widths add up to, the two ribbons overlap, giving double asphalt and two sets of lane lines.
  Each facing half-width is cut to the line between the two, in proportion. 28 pairs, 497 edge points (Euclid at
  Uptown up to 5.8 m deep, Euclid and the HealthLine at E 105th).
- **Lane lines stop at junctions** (`paintClip` and `clipQuad` in `world-markings.ts`). Paint is cut into 0.75 m
  pieces and a piece is dropped where it lies inside another street's ribbon (a parallel one, or a crossing one,
  unless that one only ends on it as a side street), or inside a junction box: a circle round any node where 3 or
  more street arms meet, radius = widest half-width + 1 m. A main road (or the busway) keeps its paint through a side
  street's mouth.
- **Lanes no wider than 3.5 m** (`parseSection`): extra width goes into a parking strip at the kerb (one-way) or
  both kerbs (two-way). Before, a 3-lane plan on a 19 m ribbon drew 6.3 m lanes.
- **Raised kerbs**: the kerb strip is 13 cm over the asphalt (`KERB` in world-paths.ts) with faces down to the
  gutter and the verge (`KerbFaces`, one mesh named `kerb-faces`, +1 draw call). It is part of the paving, so feet and
  wheels feel it. The kerb is cut where a street, drive, crosswalk, footway or cycleway runs across the kerb line
  (a ramp), not where a sidewalk runs along it (crossing angle check, |cos| < 0.6), and 0.6 m past a walk's end.
- **Graded streets** (`smoothStreetGrades` in campus-streets.mjs, on the terrain grid before ground structures). A
  Gaussian along each street's centre line (sigma 6 m main, 5 m street, 4 m drive) plus a kerb-to-kerb cross slope of
  at most 4 %, fading to the ground 2 grid steps past the kerb. Lane kinks over 10 %/m in the grid: 1198 to 351;
  in the game: 244 to 94.
- **E 105th and Wilbur under the Clinic skywalk** were tagged tunnel / layer -1 and dropped: OSM_FIX makes them at
  grade, closing 3.5 m gaps at (-591,390) and (-560,402).
- **Parking stalls only where both side lines and the far end are on the lot**: 50 to 17 paint finds.

## What failed
- Smoothing the grade without limits: sigma 8 m and no cap pulled sidewalk edges ~10 cm off the lidar.
  ground-error rms 0.12 to 0.15 m (walks 0.06 to 0.11). Capping every move at 1 m kept rms 0.13 but left 718 kinks:
  the big moves are the kerb-side cliff and bank nodes. Kept: no cap under the lanes or within 4 m of the kerb (up
  to 4 m), and beyond that steps over 1.5 m are left as real ones (garage ramps, cuts). Final ground rms 0.15 m
  (walks 0.11).
- A first junction rule (clip paint only where it lies inside a crossing ribbon) left dashes inside wide junctions
  (E 105th and Euclid): the box is wider than either ribbon. Junction circles fixed it.
- The raised kerb first gave 685 walks with a 13 cm step (placement-test section 6): walks cross kerbs everywhere.
  Cutting kerbs under crossing walks brought it to 27; the rest are older steps (most are 4-5 cm paving over terrain,
  not kerbs).
- Comparing a street's own tangent to find its facing side (not the pair's average) was needed: opposite-direction
  carriageways flipped it.

## Sources
- Cuyahoga County fall 2026 aerial (gis.cuyahogacounty.gov ArcGIS services, read 2026-12): carriageway edges,
  medians, stalls, junction shapes. Overlays: `scripts/place-overlay.mjs`'s `aerial()`.
- OpenStreetMap lane tags (turn:lanes, lanes, busway, parking:lane) via build-campus `laneSection()`.
- USGS 3DEP 1 m lidar (2019) for the ground (spatial-ref.mjs), checked with `scripts/ground-error.mjs`.

## Facts with positions
- Euclid / E 105th (-596,38): Euclid general lanes, the HealthLine busway (lane plan `fB`) in the middle, E 105th 22 m
  wide south of Euclid. The junction box is now clear of lane lines; crosswalks and stop bars stay.
- Euclid / MLK (-231,-54): a split junction of five OSM nodes; a few short dashes remain at its edges.
- Uptown, Euclid #2080/#2082 (320,-640): the two Euclid carriageways overlapped up to 5.8 m; now meet.
- Cedar Ave on Cedar Hill (680,425): the escarpment is within one grid step of the kerb; a node 3.5 m above the road
  tipped the north lane (94 %/m kink). Pulled to road level now; one kink remains at (681,425).

## Still open (street-test, Dec 2026)
- Crossings without a node: Stearns #31 x #378 (-264,61), Ambleside #109 x MLK #566 (248,678), #260 x MLK #321 (2,261).
- Overlaps left: Stearns #31/#378 (-264,61), E 105th #859/#2296 (-582,868), Euclid #895 / HealthLine #1102 (-698,50).
- Width steps at shared ends: MLK Dr #9 to Chester #123 (-346,-86), Stokes #27 to E 107th #48 (-417,-158), Euclid
  #84 to #3538 (591,-921). Needs a taper.
- Short ends: E 120th #2478 17.5 m short (534,-1322), E 126th #53 16.5 m short of Mayfield (1027,-539).
- Squeezed: Euclid #2082 at Uptown, E 105th #2993 (12.3 m, 5 lanes).
- Hole: service #974 (-570,275). Kinks: service drives on ramps (#858 at -498,227, #500 at 280,159, #252 at -150,-696).
- Not yet surveyed: signals and signs, street lights, HealthLine station platforms, bike lanes against the aerial.
  Guess: Bellflower Rd and Ford Dr are asphalt in the data and look asphalt on the aerial; brick not drawn.

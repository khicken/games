# CWRU streets: carriageways, lane paint, kerbs, grades

## What works
- **A street check** (`scripts/street-test.mjs`, `node scripts/street-test.mjs http://localhost:PORT/cwru`; with no URL
  only the data sections 1-6 run). Data: overlapping parallel ribbons, crossings with no shared node, width steps,
  dead ends short of a road, squeezed lane plans. Page: holes, buried and floating asphalt, kinks along lane lines,
  paint off the street. First run FAIL 113 (data) + 244 kinks + 100 paint; now PASS: data 0, holes 0, kinks 0, paint 0.
  Kinks are split: "10." fails only where the lane surface itself bends (lane height step over 7 cm against the
  terrain's own second difference); "10a." (graded drives / ramps) and "10b." are listed, not failed. A lane sample
  past a sharp bend that lies outside the next segment's carriageway is skipped (`past()`).
- **Junction nodes kept** (`joinStreetEnds`, before fitWidths): build-campus's 0.3 m `simplify` dropped 351 nodes
  where a street meets another mid-segment, so the two had no shared node (36 bogus crossings). They are spliced back;
  ramp ends inside the other street are straightened; ends that stop short of or overshoot a street are joined to it;
  an end within 3 m of the map edge runs on 30 m (E 126th). E 120th's brick alley really ends at the cemetery fence.
- **fitWidths keeps T and X junctions shared** (campus-pavement.mjs): a node inside a street moves with that street,
  drives and walks on a moved node move with it (E 117th's service had a 0.6 m gap).
- **Lane plans get their width** (`fitLanePlans`): fixed parts + lanes x 3.0 m + 0.6, on sides not pulled in by
  fitCarriageways; 52 streets. `STREET_FIX` (campus-streets.mjs, merged into OSM_FIX): E 105th Euclid-Chester 4 lanes.
- **Width steps tapered** (`taperSteps`): where exactly two pieces continue, both ends meet at the mean width and blend
  back over 15-30 m (smoothstep); 17 joints.
- **Split drives closed** (`closeDriveGaps`): in and out lanes drawn under 1.5 m apart meet (40 drives; the Clinic lot
  entrance off E 105th at -570,275 was an 8 m hole).
- **Joints cut on the bend** (`carryOn` in world-paths.ts): a street piece's end took its own last segment as the
  tangent, so two pieces meeting at an angle left a grass wedge on one side and an overlap on the other (75 joints;
  MLK -506,-761 1.2 m, E 107th -419,-316 3.2 m). Ends that carry on now use the other piece's point; kerbs too.
- **Signal poles off the carriageway** (campus-street.mjs): 58 of 155 poles stood in the road at split or flared
  junctions. Each pole now steps back from the junction and out to the right (0.5 m grid, up to 10 and 8 m) until it is
  1 m off every carriageway, off walks and buildings, and its arm grows by the step: 142 poles, 13 dropped.
- **Canopies** (buildings.ts, `building=roof`): a 0.5 m fascia on posts every 7 m or less (0.3 m in, or 0.4 m out
  where that is a drive or walk), not a 1.5 m brick storey floating over the drive (672,-1040 and 14 more).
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
  Also cut (`covered()` in curbCutter): a walk segment at a slant (|cos| > 0.6) whose ends are on opposite sides of
  the kerb line, and a sidewalk whose OSM line jogs over the kerb. placement-test section 6 steps 18 to 2 (both left
  are terrain: 898,-32 a 40 % bank, 592,-904 the rail-bed slope; place's).
- **Kerbs and lane lines mitred at bends** (`offsetLine` in world-paths.ts and world-markings.ts): chord normals
  without a mitre pulled the kerb 0.4-0.5 m into the lane at every bend (Wade Park 721,-1364; Cedar Glen), which was
  most of the kinks. Offset = bisector, scaled 1/max(0.5, cos).
- **Paint stops at the kerb**: `clipQuad` bisects piece ends against the carriageway; stop bars use `paintClip.any`;
  parking stall lines are clipped to the lot and the clear area. Paint off the road 19 to 0.
- **Euclid / MLK filled** (`world-junctions.ts`, `JUNCTION_FILLS`): one asphalt ring between slip lane #117, MLK #568
  and Euclid #866 (-276..-208, -94..-59) with the real triangular island (-246,-80 / -229,-77 / -237,-69) kerbed and
  paved. Kerbs inside the ring are cut (`inJunctionFill`), storm grates skipped.
- **Ford Drive's painted median** (`HATCHED` in world-markings.ts, token `h`): two solid yellow lines 1 m apart with
  60 cm yellow blocks across every 6 m, as on the aerial (25,-727 to 185,-576), instead of a double yellow line.
- **Street grades belong to place** now: the 2.5 m terrain grid's LiDAR solve has road smoothing terms
  (campus-geo.mjs `roadTerms`); `smoothStreetGrades` was removed from campus-streets.mjs.
- **E 105th and Wilbur under the Clinic skywalk** were tagged tunnel / layer -1 and dropped: OSM_FIX makes them at
  grade, closing 3.5 m gaps at (-591,390) and (-560,402).
- **Parking stalls only where both side lines and the far end are on the lot**: 50 to 17 paint finds.

## What failed
- (Old, my smoothStreetGrades, now gone) smoothing the grade without limits: sigma 8 m and no cap pulled sidewalk edges ~10 cm off the lidar.
  ground-error rms 0.12 to 0.15 m (walks 0.06 to 0.11). Capping every move at 1 m kept rms 0.13 but left 718 kinks:
  the big moves are the kerb-side cliff and bank nodes. Kept: no cap under the lanes or within 4 m of the kerb (up
  to 4 m), and beyond that steps over 1.5 m are left as real ones (garage ramps, cuts). Final ground rms 0.15 m
  (walks 0.11).
- A first junction rule (clip paint only where it lies inside a crossing ribbon) left dashes inside wide junctions
  (E 105th and Euclid): the box is wider than either ribbon. Junction circles fixed it.
- The raised kerb first gave 685 walks with a 13 cm step (placement-test section 6): walks cross kerbs everywhere.
  Cutting kerbs under crossing walks brought it to 27; the rest are older steps (most are 4-5 cm paving over terrain,
  not kerbs).
- Joining street ends before restoring the junction nodes gave 36 false "crossed" joins. A taper first fired at a
  corner (E 126th / Mayfield): it needs the two pieces to carry on (away directions dot < -0.7).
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
- Euclid / MLK (-231,-54): a split junction of five OSM nodes, now one filled area. The grass diamond east of it
  (~-222,-62) stands in for the real mulch median nose; Euclid #2335 is drawn ~2 m east of the aerial (guess: OSM).
- Ford Drive: sharrows (OSM shared_lane, drawn), painted median (drawn). Bellflower and Ford are asphalt.
- HealthLine (Euclid -700..-430, z 30-40): busway `fB` lanes; the fall 2026 aerial shows grey asphalt there, no red
  bus-lane paint, so none is drawn. Stations with shelters are in details-mapped / details-props.
- Street lights: 1697, nearest-neighbour spacing p10 15 m, median 22 m, p90 32 m; types by street (lampSpec: wood
  poles on WOOD_STREETS, steel arm on other streets within half-width + 3.2 m, modern / old post lamps off-street).
- Stop and street-name signs: placed by rule at named-street nodes without a signal pole within 26 m (details-auto).
  Bike lanes: OSM `b` tokens (Euclid, E 105th, Edgehill) drawn with a bike symbol.
- Uptown, Euclid #2080/#2082 (320,-640): the two Euclid carriageways overlapped up to 5.8 m; now meet.
- Cedar Ave on Cedar Hill (680,425): the escarpment is within one grid step of the kerb; a node 3.5 m above the road
  tipped the north lane (94 %/m kink). Pulled to road level now; one kink remains at (681,425).

## Still open (Dec 2026)
- placement-test: 1 thing on pavement that is not a street (ashlar wall of w1045544470 at -487,-757 on a footway;
  the other 3 earlier finds are gone) and the 2 terrain steps above: place's.
- Fixed 2026-12-22: zebra bars that stopped short of the kerb now run to the walk (`toKerb` in `world-paths.ts`).
  Checked in the game at -324,19. The general fault is still open.
- E 123rd: the kerb looks ~1 m out from the aerial (guess, not measured).
- Walks no longer follow moved street nodes once a street is bent in over 8 m.
- Signal heads not compared with Street View this round; sign and lamp placement checked only by rule and count.

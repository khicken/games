// Hand-built halls north of Euclid Avenue, keyed by OSM id (buildings.ts draws these in place of the generic
// extrusion). Sources and what is guessed: memory/cwru-buildings-north.md.
import type { Building, XZ } from "./contracts";
import type { Kit } from "./buildings-kit";
import { covenant, thwing } from "./north2-euclid";
import { tinkham } from "./north2-tink";
import { lewis } from "./north2-pbl";
import { moca, uptown } from "./north2-uptown";
import { dively, gund } from "./north2-bell";
import { allen, cmaHall } from "./north2-civic";
import { natural } from "./north2-nature";
import { denison, leutner, sprung, tubbsJones, wadeCommons, wyant } from "./north2-nrv";
import { ciaMain, ciaNew, ciaTheatre, mandelSchool } from "./north2-mandel";
import { botanical } from "./north2-garden";
import { glidden, HOUSES, linsalata, mandelCenter, wolstein } from "./north2-houses";
import { frontPorch, history, instituteOfMusic } from "./north2-museum";
import { greyHouse, tanHouse } from "./north2-dorms";
import { clark, guilford, harkness, haydn, matherHouse, memorial } from "./north2-mather";

import { den } from "./north2-den";

export const NORTH2: Record<string, ((k: Kit, b: Building) => void) | undefined> = {
  w108349142: den,
  w108358309: thwing,
  w409566395: covenant,
  r13244243: tinkham,
  w108349160: lewis,
  w108357457: clark,
  r18151387: harkness,
  r18151390: guilford,
  w108357458: haydn,
  w108358034: matherHouse,
  r18151393: memorial,
  w208907499: uptown,
  w174828095: uptown,
  w174828096: uptown,
  w190818686: moca,
  w108349143: gund,
  w108358035: dively,
  w109114109: cmaHall,
  w108445641: allen,
  w108335021: leutner,
  w108334914: wadeCommons,
  w108334918: denison,
  w981454311: sprung,
  w463523483: wyant,
  w463523417: tubbsJones,
  w108349153: mandelSchool,
  w408883602: ciaMain,
  w408883603: ciaNew,
  w408883604: ciaTheatre,
  r14277162: botanical,
  w109733156: glidden,
  w109733154: linsalata,
  w108358036: wolstein,
  w108349158: mandelCenter,
  ...HOUSES,
  r6346803: history,
  w109339732: instituteOfMusic,
  w992585398: frontPorch,
  r1548581: natural,
  w108349150: tanHouse,
  w108349156: tanHouse,
  w108349139: tanHouse,
  w108335022: tanHouse,
  w108291897: greyHouse,
  w108291896: greyHouse,
  w108291893: greyHouse,
  w108291895: greyHouse,
  w108334915: greyHouse,
  w108334916: greyHouse,
  w108334917: greyHouse,
  w108334919: greyHouse,
};
export type { XZ };
/** Open porches mapped as buildings of their own: no entrance is made up for them. */
export const OPEN = new Set(["w992585398"]);

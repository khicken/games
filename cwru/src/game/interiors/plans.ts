// Which buildings have their own interior. Everything else gets a themed room (interiors-build.ts).
import type { Building } from "../contracts";
import type { Builder } from "./kit";
import { AMASA, COVENANT, HARKNESS, ROCKEFELLER, SCHMITT, SEVERANCE, STROSACKER } from "./halls";
import { ADELBERT, BINGHAM, CLAPP, CLARK, CMA, CRAWFORD, DEGRACE, DIVELY, ELDRED, GLENNAN, GUILFORD, GUND, HAYDN, HOVORKA, KENT_SMITH, MANDEL, MATHER_HOUSE, MATHER_MEM, MILLIS, MORLEY, NORD, OLIN, SEARS_LIB, SMITH_AW, TOMLINSON, WHITE, WICKENDEN, WOLSTEIN } from "./class";
import { KSL } from "./ksl";
import { FRIBLEY, LEUTNER, THINKBOX, VEALE, WYANT } from "./life";
import { ALLEN, CBG, CMNH, MOCA } from "./museums";
import { NATATORIUM } from "./natatorium";
import { ISEB } from "./susi";
import { PBL, THWING, TINK } from "./union";

export interface Plan {
  rect: { x0: number; x1: number; d: number };
  H: number;
  title?: string;
  sub?: string;
  build(b: Builder, name: string, bd: Building): void;
}

const BY_LANDMARK: Record<string, Plan> = { ksl: KSL, tink: TINK, thwing: THWING, pbl: PBL, severance: SEVERANCE, strosacker: STROSACKER, amasa: AMASA, leutner: LEUTNER, fribley: FRIBLEY, veale: VEALE, sears: THINKBOX, nord: NORD, adelbert: ADELBERT, clark: CLARK, cma: CMA, iseb: ISEB, cmnh: CMNH, cbg: CBG, moca: MOCA };
const BY_ID: Record<string, Plan> = { w108445641: ALLEN, w463523483: WYANT, w108445966: SEARS_LIB, w108535176: HOVORKA, w1563671790: ISEB, w108358034: MATHER_HOUSE, r18151393: MATHER_MEM, w108358036: WOLSTEIN, w1389656150: NATATORIUM };
const BY_NAME: [RegExp, Plan][] = [
  [/^rockefeller/i, ROCKEFELLER],
  [/harkness memorial chapel/i, HARKNESS],
  [/church of the covenant/i, COVENANT],
  [/schmitt/i, SCHMITT],
  [/^bingham/i, BINGHAM],
  [/^white building/i, WHITE],
  [/^olin building/i, OLIN],
  [/^glennan/i, GLENNAN],
  [/^wickenden/i, WICKENDEN],
  [/^(a\. ?w\. |albert w\. )smith/i, SMITH_AW],
  [/^kent (hale|h\.) smith/i, KENT_SMITH],
  [/^morley/i, MORLEY],
  [/^clapp/i, CLAPP],
  [/^degrace/i, DEGRACE],
  [/^millis/i, MILLIS],
  [/^crawford/i, CRAWFORD],
  [/^tomlinson/i, TOMLINSON],
  [/^guilford/i, GUILFORD],
  [/^haydn/i, HAYDN],
  [/gund hall/i, GUND],
  [/^mandel school/i, MANDEL],
  [/dively/i, DIVELY],
  [/^eldred/i, ELDRED],
];

export function planFor(b: Building): Plan | null {
  if (b.landmark && BY_LANDMARK[b.landmark]) return BY_LANDMARK[b.landmark];
  if (BY_ID[b.id]) return BY_ID[b.id];
  const n = b.name;
  if (n) for (const [re, p] of BY_NAME) if (re.test(n)) return p;
  return null;
}

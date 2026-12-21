import type { MapDef, MapId } from "../shared/contracts";
import { sf } from "./sf";
import { ny } from "./ny";
import { sr } from "./sr";

export const MAPS: Record<MapId, MapDef> = { sf, ny, sr };

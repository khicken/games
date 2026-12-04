// CaseCard access, modeled on the real campus: students tap their CaseCard and get into every building (residence
// halls and labs too); visitors can walk into the places that are open to the public. Only applies when sign-in is
// set up (NEXT_PUBLIC_GOOGLE_CLIENT_ID); without it every building stays open to everyone.
import type { Building, LandmarkId } from "./contracts";

const PUBLIC_LANDMARKS = new Set<LandmarkId>([
  "ksl", // Kelvin Smith Library
  "tink", // Tinkham Veale University Center
  "thwing", // Thwing Center
  "amasa", // Amasa Stone Chapel
  "severance", // Severance Hall
  "sears", // Sears think[box]
  "cma", // Cleveland Museum of Art
  "allen", // Allen Memorial Medical Library (Dittrick Museum)
  "uptown", // Uptown shops and cafes
]);

// Named places a visitor could walk into: museums, libraries, churches, concert halls, shops and cafes.
const PUBLIC_NAME =
  /museum|library|chapel|church|cathedral|temple|synagogue|botanical|garden|gallery|institute of art|history center|music settlement|severance|university center|thwing|think ?\[?box|theat(?:er|re)|cafe|café|coffee|restaurant|market|store|shop|bookstore|hotel/i;

/** Can a guest (no CaseCard) go in? */
// Homes are never public, whatever else the name says ("Library Lofts", "Uptown Apartments").
const PRIVATE_NAME = /apartment|loft|residen|dorm|condo|townhome/i;

export function isPublicBuilding(b: Pick<Building, "landmark" | "name" | "kind">): boolean {
  if (b.name && PRIVATE_NAME.test(b.name)) return false;
  if (b.landmark && PUBLIC_LANDMARKS.has(b.landmark)) return true;
  if (b.kind === "church") return true;
  return !!b.name && PUBLIC_NAME.test(b.name);
}

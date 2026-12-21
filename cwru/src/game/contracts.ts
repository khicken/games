// CWRU Simulator: shared types and module interfaces.
// Every module is a createX() factory that returns a plain object with update() and dispose().
// game.ts owns the one requestAnimationFrame loop and routes GameEvent[] to audio, camera, net and UI.
// Change this file only by agreement: several agents build against it in parallel.

import type * as THREE from "three";

// ---------------------------------------------------------------------------------------------
// World space
// Meters. +x = east, +z = south (so -z = north), +y = up. Origin = ORIGIN in campus data.
// Projection (equirectangular about the origin, WGS84 meters per degree at phi = ORIGIN.lat):
//   x = (lon - ORIGIN.lon) * (111412.84 cos(phi) - 93.5 cos(3 phi))      (~83,491 m/deg)
//   z = -(lat - ORIGIN.lat) * (111132.92 - 559.82 cos(2 phi) + 1.175 cos(4 phi))   (~111,064 m/deg)
// Yaw: radians, 0 = facing -z (north), increasing counter-clockwise seen from above (three.js rotation.y).
// ---------------------------------------------------------------------------------------------

export type XZ = [x: number, z: number];

export type BuildingKind = "brick" | "stone" | "modern" | "glass" | "dorm" | "house" | "church" | "garage" | "other";
export type RoofKind = "flat" | "gable" | "hip" | "dome" | "spire";

// Hand-modeled or specially styled landmarks. buildings.ts may replace or decorate the OSM footprint.
export type LandmarkId =
  | "ksl" // Kelvin Smith Library
  | "tink" // Tinkham Veale University Center
  | "adelbert" // Adelbert Hall (admin, Case Quad)
  | "pbl" // Peter B. Lewis Building (Gehry, wavy steel roof)
  | "severance" // Severance Hall (orchestra, columns)
  | "amasa" // Amasa Stone Chapel (gothic tower)
  | "thwing" // Thwing Center
  | "strosacker" // Strosacker Auditorium
  | "nord" // Nord Hall
  | "glennan" // Glennan Building
  | "sears" // Sears think[box] / Sears Library
  | "veale" // Veale Center (athletics)
  | "harcourt" // Harcourt House / Mather Quad
  | "guilford" // Guilford House
  | "clark" // Clark Hall
  | "mather" // Mather Memorial / Flora Stone Mather quad buildings
  | "wade" // Wade Commons (NRV)
  | "leutner" // Leutner Commons (dining)
  | "fribley" // Fribley Commons (dining)
  | "cma" // Cleveland Museum of Art (neighbor)
  | "allen" // Allen Memorial Medical Library
  | "uptown" // Uptown shops on Euclid
  | "iseb" // Roger E. Susi Interdisciplinary Research Building (ISEB, 2026), west edge of the Case Quad
  | "moca" // Museum of Contemporary Art Cleveland (black steel prism)
  | "cmnh" // Cleveland Museum of Natural History
  | "cbg" // Cleveland Botanical Garden
  | "other";

export interface Building {
  id: string; // OSM way/relation id, e.g. "w12345"
  name?: string;
  poly: XZ[]; // outer ring, counter-clockwise, not closed (first != last)
  holes?: XZ[][];
  height: number; // meters, top of walls (roof sits on top)
  minHeight?: number; // for bridges / overhangs
  levels?: number;
  kind: BuildingKind;
  roof: RoofKind;
  roofHeight?: number; // extra meters for pitched / dome roofs
  landmark?: LandmarkId;
  color?: string; // OSM building:colour if present
  // From the real-building facts table (scripts/campus-buildings.mjs); absent for generic buildings.
  style?: BuildingStyle; // facade family
  tint?: string; // wall color multiplier (near white: a light variation on the family's own color)
  trim?: string; // cornice / sill / parapet color
  features?: BuildingFeature[];
  towerAt?: XZ; // where a "bigtower" stands
  // Taller (or differently roofed) parts measured from LiDAR: towers, stage houses, high wings, penthouses. Each is
  // drawn from the ground up to its own height in the same facade, overlapping the main footprint.
  parts?: BuildingPart[];
}
export interface BuildingPart {
  poly: XZ[]; // counter-clockwise like Building.poly, inside the footprint
  height: number; // meters above the building's lowest ground (same reference as Building.height)
  roof: RoofKind;
  roofHeight?: number;
}
export type BuildingStyle = "gothic" | "stone" | "limestone" | "georgian" | "midcentury" | "buff" | "modbrick" | "glass" | "modern" | "concrete" | "precast" | "ribbed" | "punched" | "warehouse" | "greystone";
export type BuildingFeature = "tower" | "bigtower" | "crenel" | "cupola" | "porch" | "chimneys" | "dormers" | "turret" | "fins" | "cornice" | "quoins" | "base" | "gables" | "midtower" | "masts" | "pavilion" | "letters" | "granite" | "glassstair" | "bays" | "obsdome" | "storefront" | "coping" | "whitewin" | "blockbase" | "stairtower" | "glasspav";

export type PathKind = "footway" | "road" | "major" | "service" | "steps" | "cycleway" | "rail";
export interface Path {
  pts: XZ[];
  width: number; // meters
  kind: PathKind;
  name?: string;
  /** Half-widths left, right at each point (2 per point), where the paving is trimmed beside a wall; else width / 2. */
  sides?: Float32Array;
}

export type AreaKind = "grass" | "water" | "parking" | "plaza" | "wood" | "sports" | "garden";
export interface Area {
  poly: XZ[];
  holes?: XZ[][];
  kind: AreaKind;
  name?: string;
}

// Species family (sets shape, bark and seasonal color). Conifers are "spruce" (pyramidal) and "pine" (open, tall trunk).
export type TreeSpecies = "maple" | "oak" | "honeylocust" | "plane" | "elm" | "linden" | "ginkgo" | "ornamental" | "spruce" | "pine" | "norway" | "tulip" | "cherry" | "crabapple" | "magnolia" | "redbud" | "pear";

export interface Tree {
  x: number;
  z: number;
  kind: "deciduous" | "conifer";
  h: number; // meters
  sp?: TreeSpecies; // missing in synthetic test data: renderer picks by kind
  r?: number; // crown radius in meters (from the canopy mask); missing: about h / 3
  // Filled in by the tree renderer: the climbable trunk (base radius, fork height, lean of its top), in world meters.
  // Missing for conifers, whose branches reach the ground.
  trunk?: { r: number; top: number; lx: number; lz: number };
}

// A named place: HUD location label, minimap label, fast travel, quest targets.
export interface Zone {
  id: string; // stable slug, e.g. "case-quad", "ksl", "wade-lagoon"
  name: string; // shown in HUD, e.g. "Case Quad"
  x: number;
  z: number;
  r: number; // radius in meters for "you are here"
  kind: "quad" | "building" | "dorm" | "dining" | "park" | "street" | "sports" | "landmark";
}

// Point features: benches, lamps, bike racks, the Spartie statue, bus stops, etc.
export interface Prop {
  kind: "bench" | "lamp" | "bikerack" | "bin" | "statue" | "busstop" | "fountain" | "sign" | "table";
  x: number;
  z: number;
  yaw?: number;
  name?: string;
}

export interface CampusData {
  origin: { lat: number; lon: number };
  bounds: { minX: number; maxX: number; minZ: number; maxZ: number };
  // Terrain: row-major grid of ground heights (meters), spacing `step`, starting at (bounds.minX, bounds.minZ).
  // University Circle is mostly flat but rises toward Cedar Hill / SRV in the southeast.
  terrain: { step: number; cols: number; rows: number; h: ArrayLike<number> };
  buildings: Building[];
  paths: Path[];
  areas: Area[];
  trees: Tree[];
  props: Prop[];
  zones: Zone[];
  spawn: { x: number; z: number; yaw: number }; // Freiberger Field, facing the club fair and Tink
}

// ---------------------------------------------------------------------------------------------
// World (campus-data agent): data + ground + collision. Buildings are added by buildings.ts.
// ---------------------------------------------------------------------------------------------

export interface Collider {
  minX: number;
  minY: number;
  minZ: number;
  maxX: number;
  maxY: number;
  maxZ: number;
}

export interface World {
  readonly data: CampusData;
  readonly group: THREE.Group; // ground, paths, water, trees, props (NOT buildings)
  heightAt(x: number, z: number): number; // ground height incl. terrain; 0 at origin area
  surfaceAt(x: number, z: number): "grass" | "path" | "road" | "water" | "snow" | "stone";
  // Axis-aligned box colliders in a spatial hash. buildings.ts registers its boxes here too.
  addColliders(boxes: Collider[]): void;
  // Push a vertical capsule (feet at pos.y) out of colliders. Mutates pos. Returns true if it touched anything.
  collide(pos: THREE.Vector3, radius: number, height: number): boolean;
  // Highest walkable top under (x, z) from feet height y (for standing on benches, steps, low walls), or ground.
  floorAt(x: number, z: number, y: number, radius: number): number;
  // On a flight of outdoor stairs (bikes, scooters and boards cannot ride them). Optional for mocks.
  onStairs?(x: number, z: number): boolean;
  // Ray vs colliders + ground. Returns distance or -1. For camera occlusion and throws.
  // soft (the camera): passes trees unless the far end would be inside a trunk.
  raycast(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number, soft?: boolean): number;
  // Greenery round a body: 0 none .. 1 low boughs and twigs, 2 a hedge. Slows walkers and riders. Optional for mocks.
  brushAt?(x: number, y: number, z: number): number;
  // Swimmable / wadeable water under (x, z) for feet at y: fills out.level (surface) and out.bed (the bottom under it).
  // False on dry land, frozen water, or water far below y (a bridge). Optional for mocks (player-swim.ts).
  swimAt?(x: number, z: number, y: number, out: { level: number; bed: number }): boolean;
  zoneAt(x: number, z: number): Zone | null; // nearest zone whose radius contains the point
  zone(id: string): Zone | undefined;
  update(dt: number, focus: THREE.Vector3): void; // e.g. water animation, LOD
  dispose(): void;
}
// export function createWorld(scene: THREE.Scene, data: CampusData, quality: Quality): World

// ---------------------------------------------------------------------------------------------
// Buildings (buildings agent): merged OSM extrusions + hand-built landmarks.
// ---------------------------------------------------------------------------------------------

export interface Buildings {
  readonly group: THREE.Group;
  // Colliders are registered on world during create. Interior spaces are not walkable (doors are decoration).
  update(dt: number, camPos: THREE.Vector3, night: number): void; // night 0..1 lights windows
  dispose(): void;
}
// export function createBuildings(scene: THREE.Scene, world: World, quality: Quality): Buildings

// ---------------------------------------------------------------------------------------------
// Render / sky (campus-data agent)
// ---------------------------------------------------------------------------------------------

export type Quality = "low" | "medium" | "high" | "ultra";
export type Weather = "clear" | "cloudy" | "snow" | "rain";

export interface Render {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene: THREE.Scene;
  readonly camera: THREE.PerspectiveCamera;
  setQuality(q: Quality): void;
  // Hours 0..24 local Cleveland time. Drives sun position, sky color, fog, lamp/window glow.
  setTime(hours: number): void;
  setWeather(w: Weather): void;
  /** What lies on the ground from earlier weather (live data): snow cover and wetness 0..1, kept under any weather. */
  setGroundCover(snow: number, wet: number): void;
  readonly night: number; // 0 day .. 1 full night, for buildings/lamps
  update(dt: number, focus: THREE.Vector3): void; // shadow camera follows focus (texel snapped), snow particles
  render(): void;
  resize(w: number, h: number): void;
  dispose(): void;
}
// export function createRender(canvas: HTMLCanvasElement, quality: Quality): Render

// ---------------------------------------------------------------------------------------------
// Input (player agent). Keyboard + mouse, gamepad, touch. Read once per frame.
// ---------------------------------------------------------------------------------------------

export type EmoteId = "wave" | "dance" | "cheer" | "sit" | "clap" | "point" | "laugh" | "flex";

export interface InputState {
  moveX: number; // -1..1 strafe right
  moveY: number; // -1..1 forward
  run: boolean; // Shift held (or stick pushed far)
  jump: boolean; // pressed this frame
  crawl: boolean; // C toggles crouch/crawl
  primary: boolean; // F / left click pressed this frame: jab, or throw if holding something
  guard: boolean; // G / right mouse held
  interact: boolean; // E pressed this frame: talk, feed squirrel, sit, buy coffee
  grab: boolean; // R pressed this frame: pick up frisbee / make snowball / drop
  lookX: number; // camera yaw delta this frame (radians)
  lookY: number; // camera pitch delta this frame (radians)
  zoom: number; // wheel delta this frame (+ = out)
  emote: EmoteId | null; // number keys 1-8 or emote wheel
  map: boolean; // M pressed this frame
  chat: boolean; // Enter / T pressed this frame (UI opens chat box and calls input.setEnabled(false))
  menu: boolean; // Esc pressed this frame
  device: "keyboard" | "gamepad" | "touch";
  // Activities (bike, Spartan Dash, tag, nearby chat). Optional so older constructors still type-check.
  interactHeld?: boolean; // E is down (hold it with nothing in front of you to call a bike or skateboard)
  bike?: boolean; // call the bike this frame (from the ride menu, not a key)
  board?: boolean; // call the skateboard this frame (from the ride menu, not a key)
  bell?: boolean; // Q / L3 pressed this frame: ring the bike bell
  tag?: boolean; // T / D-pad left pressed this frame: challenge, accept or join a tag game
  no?: boolean; // N / D-pad down pressed this frame: "Not now" on a tag invite
  giveUp?: boolean; // H / D-pad down held: give up the Spartan Dash or leave tag
  nearChat?: boolean; // "/" pressed this frame: UI opens the chat box in nearby mode
}

export type TouchButton = "jump" | "primary" | "guard" | "interact" | "grab" | "run" | "crawl" | "bell" | "tag" | "no" | "giveUp";

export interface Input {
  readonly state: InputState;
  update(): void; // poll gamepad, latch per-frame presses; call once at frame start
  setEnabled(on: boolean): void; // false while typing in chat or in menus: all zeros
  setTouchStick(x: number, y: number): void; // from the on-screen joystick
  setTouchButton(b: TouchButton, down: boolean): void;
  dispose(): void;
}
// export function createInput(dom: HTMLElement): Input

// ---------------------------------------------------------------------------------------------
// Avatar (player agent). Used for the local player, remote players and NPCs. Procedural animation.
// ---------------------------------------------------------------------------------------------

export type HairStyle = "buzz" | "short" | "curly" | "afro" | "long" | "bun" | "ponytail" | "bald";
export type TopStyle = "hoodie" | "tee" | "jersey" | "jacket" | "puffer" | "sweater" | "labcoat";
export type BottomStyle = "jeans" | "joggers" | "shorts" | "skirt";
export type HatStyle = "none" | "beanie" | "cap" | "earmuffs" | "grad";
export type Held = "none" | "frisbee" | "snowball" | "coffee" | "book" | "phone";

export interface AvatarLook {
  skin: string; // hex
  hair: HairStyle;
  hairColor: string;
  top: TopStyle;
  topColor: string;
  topPrint: "none" | "case" | "cwru" | "spartans" | "thinkbox" | "number"; // chest print
  bottom: BottomStyle;
  bottomColor: string;
  shoes: string;
  hat: HatStyle;
  hatColor: string;
  backpack: boolean;
  glasses: boolean;
}

export type AnimState =
  | "idle"
  | "walk"
  | "run"
  | "jump"
  | "fall"
  | "crouch"
  | "crawl"
  | "sit"
  | "jab"
  | "guard"
  | "throw"
  | "hit"
  | "knocked"
  | "talk"
  | "ride" // on a bike: seated, hands on bars, legs pedal with the speed phase
  | "scoot" // on an e-scooter: standing, both hands on the T-bar, left foot forward on the deck
  | "skate" // on a skateboard: side stance (regular, left foot forward), knees bent, arms out for balance
  | "push" // on a skateboard: front foot on the board, back foot kicks the ground
  | "swim" // in deep water: front crawl at the surface (speed = stroke rate), breaststroke when slow
  | "tread" // in deep water, not moving: treading water, head up
  | "dive" // off a board or pool edge into deep water: arms overhead, tipping head first
  | EmoteId;

/** What a player rides. "none" = on foot. */
export type Vehicle = "none" | "bike" | "scooter" | "skate";
/** Spartan Dash leaderboard a run counts on: the fastest thing ridden during the run. */
export type DashMode = "foot" | "skate" | "scooter" | "bike";

export interface Avatar {
  readonly root: THREE.Group; // feet at local origin, faces -z
  readonly height: number; // top of head, meters (~1.75)
  setLook(look: AvatarLook): void;
  setHeld(h: Held): void;
  // speed m/s drives the walk cycle phase; anim picks the pose. Blends between poses internally.
  update(dt: number, anim: AnimState, speed: number): void;
  dispose(): void;
}
// export function createAvatar(look: AvatarLook): Avatar
// export const DEFAULT_LOOK: AvatarLook; export function randomLook(seed: number): AvatarLook

// ---------------------------------------------------------------------------------------------
// Local player + camera (player agent)
// ---------------------------------------------------------------------------------------------

export interface PlayerState {
  x: number;
  y: number; // feet
  z: number;
  yaw: number;
  vy: number;
  speed: number; // horizontal m/s
  anim: AnimState;
  grounded: boolean;
  held: Held;
  stamina: number; // 0..1, running drains
  stunned: number; // seconds left knocked
}

export interface Player {
  readonly state: PlayerState;
  readonly avatar: Avatar;
  // camYaw: movement is relative to camera. Returns events (footstep, jump, land, primary action).
  update(dt: number, input: InputState, camYaw: number): GameEvent[];
  setHeld(h: Held): void;
  setAnimOverride(a: AnimState | null): void; // emotes / sitting / talking, cleared by moving
  knock(fromX: number, fromZ: number, power: number): void; // got jabbed / hit by snowball
  teleport(x: number, z: number, yaw: number): void;
  dispose(): void;
}
// export function createPlayer(scene: THREE.Scene, world: World, look: AvatarLook): Player

export interface CameraRig {
  readonly yaw: number;
  readonly pitch: number;
  // Third person orbit behind the player; avoids walls via world.raycast; shake on hits.
  update(dt: number, target: THREE.Vector3, input: InputState, playerYaw: number, moving: boolean): void;
  shake(amount: number): void;
  dispose(): void;
}
// export function createCameraRig(camera: THREE.PerspectiveCamera, world: World): CameraRig

// ---------------------------------------------------------------------------------------------
// Network (net agent). Serverless WebRTC mesh via trystero (nostr relays), like ../cars and ../minecraft.
// One world: everyone who plays is on the same campus.
// ---------------------------------------------------------------------------------------------

export interface NetPlayerSnap {
  x: number;
  y: number;
  z: number;
  yaw: number;
  speed: number;
  anim: AnimState;
  held: Held;
  veh?: Vehicle; // what they ride (state byte 27: bit 0 = bike, bits 1-2 = 1 scooter / 2 skateboard; absent = on foot)
}

export interface RemotePlayer extends NetPlayerSnap {
  id: string;
  name: string;
  look: AvatarLook;
  talking: boolean; // voice activity
  ping: number; // ms, -1 unknown
}

export type NetEvent =
  | { t: "chat"; text: string }
  | { t: "emote"; emote: EmoteId }
  | { t: "throw"; kind: "frisbee" | "snowball"; x: number; y: number; z: number; vx: number; vy: number; vz: number; seq: number }
  | { t: "jab"; target: string; x: number; z: number } // attacker claims a hit; victim applies knock
  | { t: "catch"; seq: number; owner: string } // someone caught a frisbee
  | { t: "look"; look: AvatarLook; name: string }
  // Activities. Every one is validated in net-wire.ts cleanEvent.
  | { t: "near"; text: string } // nearby chat: sent only to peers within NEAR_CHAT_M; receivers check the distance again
  | { t: "bell"; x: number; z: number } // bike bell, heard nearby
  | { t: "car"; i: number; on: boolean; x: number; z: number; yaw: number } // drivable car i: sender got in (on) or left it at x, z, yaw
  | { t: "rack"; i: number; full: number } // bike rack / scooter dock i now has slot bitmask `full` (taken / docked)
  | { t: "dash"; ms: number; bike: boolean; mode?: DashMode } // finished the Spartan Dash: everyone shows a system line (bike kept for older clients)
  | { t: "tagInvite"; to: string; rid: string } // challenge `to` to a round of tag (rid: round id chosen by the inviter)
  | { t: "tagReply"; to: string; rid: string; ok: boolean }
  | { t: "tagJoin"; rid: string } // a nearby player asks to join a running round
  | { t: "tagState"; rid: string; ids: string[]; it: string; n: number; left: number } // players, who is it, tag count, seconds left
  | { t: "tagHit"; rid: string; target: string; n: number } // "it" touched target; n = tag count after this tag
  | { t: "tagLeave"; rid: string }
  | { t: "tagEnd"; rid: string; it: string };

export const NEAR_CHAT_M = 25; // nearby chat range (meters)

export interface ChatLine {
  id: number;
  from: string; // peer id, "me", or "system"
  name: string;
  text: string;
  at: number; // Date.now()
  near?: boolean; // nearby chat (only players within NEAR_CHAT_M got it)
}

export interface Net {
  readonly selfId: string;
  readonly status: "connecting" | "online" | "offline";
  online(): number; // including me
  // Interpolated remote players for "now" (call each frame). Same object instances between calls.
  players(): ReadonlyMap<string, RemotePlayer>;
  sendState(s: NetPlayerSnap): void; // call every frame; net throttles to up to 30 Hz by distance and skips if unchanged
  send(ev: NetEvent): void;
  onEvent: ((from: string, name: string, ev: NetEvent) => void) | null;
  onJoin: ((id: string, name: string, joined: boolean) => void) | null;
  setProfile(name: string, look: AvatarLook): void;
  // Proximity voice: mic stream to every peer; receivers pan + attenuate by distance (0 at 30 m).
  voice: {
    enable(): Promise<boolean>; // asks for mic permission; false if denied
    disable(): void;
    readonly on: boolean;
    setListener(x: number, y: number, z: number, yaw: number): void; // call each frame
    selfLevel(): number; // 0..1 mic level for the HUD
  };
  leave(): void;
}
// export function createNet(opts: { name: string; look: AvatarLook }): Net
// export function cleanName(s: string): string  (length cap, profanity-light, no control chars)

// ---------------------------------------------------------------------------------------------
// Campus life (life agent): NPC students, squirrels, frisbees, snowballs, coffee, quests, XP.
// ---------------------------------------------------------------------------------------------

export interface LifeContext {
  player: PlayerState;
  input: InputState;
  hours: number; // local time of day
  weather: Weather;
  remotes: ReadonlyMap<string, RemotePlayer>;
}

export interface Quest {
  id: string;
  title: string; // "Grab a coffee at KSL"
  detail: string; // "Walk into Kelvin Smith Library and press E at the counter"
  target: { x: number; z: number; y?: number } | null; // world marker + compass + live distance
  progress?: { n: number; of: number };
  xp: number;
  timer?: number; // seconds left, for "get to class before the bell"
}

export interface Progress {
  xp: number;
  level: number;
  title: string; // "Freshman", "Sophomore", ... "Grad Student", "Spartan Legend"
  coins: number; // "CaseCash"
  unlocked: string[]; // cosmetic ids
  done: string[]; // quest ids completed
  stats: Record<string, number>; // squirrelsFed, snowballHits, frisbeeCatches, coffees, classesOnTime, ...
}

export interface Life {
  readonly group: THREE.Group;
  update(dt: number, ctx: LifeContext): GameEvent[];
  // The best thing to do right now near the player, e.g. "E  Feed squirrel", "R  Make snowball", "E  Talk"
  prompt(): { key: string; label: string } | null;
  quest(): Quest | null;
  progress(): Progress;
  // Remote throws/catches so everyone sees the same frisbees and snowballs.
  onNet(from: string, ev: NetEvent): GameEvent[];
  // Local actions that must be broadcast (throws). game.ts forwards these to net.send.
  drainOutgoing(): NetEvent[];
  dispose(): void;
}
// export function createLife(scene: THREE.Scene, world: World, player: Player, mkAvatar: (look: AvatarLook) => Avatar): Life

// ---------------------------------------------------------------------------------------------
// Events: modules return these; game.ts routes them.
// ---------------------------------------------------------------------------------------------

export type Surface = "grass" | "path" | "road" | "water" | "snow" | "stone" | "wood";

export type GameEvent =
  | { t: "step"; x: number; z: number; surface: Surface; run: boolean }
  | { t: "rustle"; x: number; z: number; k: number; me: boolean } // pushing through branches or a hedge, k 0..1
  | { t: "jump" }
  | { t: "land"; speed: number }
  | { t: "primary" } // player pressed primary with nothing to throw: jab swing
  | { t: "whoosh"; x: number; y: number; z: number } // throw / swing
  | { t: "hit"; x: number; y: number; z: number; me: boolean; by?: string } // snowball or jab landed
  | { t: "catch"; x: number; z: number }
  | { t: "squirrel"; x: number; z: number } // fed / chittered
  | { t: "flutter"; x: number; z: number } // a flock of birds took off near the player
  | { t: "coffee" }
  | { t: "bell" } // class bell (Amasa chapel bells / Severance) for class quest
  | { t: "quest"; id: string; done: boolean; title: string; xp: number }
  | { t: "level"; level: number; title: string }
  | { t: "toast"; text: string; icon?: string }
  | { t: "zone"; id: string; name: string } // entered a new zone
  | { t: "place"; name: string; fact: string; n: number; of: number } // found a campus tour stop, the n-th of `of`
  | { t: "say"; who: string; text: string; x: number; y: number; z: number } // NPC speech bubble
  | { t: "shake"; amount: number }
  | { t: "splash"; x: number; z: number; k: number } // into the water (k 0..1 how hard) or a swim stroke (k small)
  // Activities
  | { t: "bike"; kind: "summon" | "mount" | "dismount" | "bell" | "brake" | "crash"; x: number; z: number; far?: boolean; veh?: Vehicle; car?: boolean } // car: from life-cars (door, horn)
  // Racks, scooters and skateboards: take / dock at a rack, board down / picked up, ollie pop, landing clack, kerb bump
  | { t: "ride"; kind: "take" | "dock" | "board" | "pickup" | "pop" | "clack" | "bump"; veh: Vehicle; x: number; z: number; car?: boolean }
  | { t: "dash"; kind: "count" | "go" | "check" | "finish" | "best" | "quit" }
  | { t: "tag"; kind: "invite" | "start" | "it" | "tagged" | "end" | "win" | "lose" | "no" };

// ---------------------------------------------------------------------------------------------
// Audio. Web Audio; ambience and world sounds are recordings from public/sfx (audio-samples.ts), synthesis only for
// UI cues. Create AudioContext on the Play click.
// ---------------------------------------------------------------------------------------------

export interface Audio {
  play(ev: GameEvent): void;
  /** x, z: the player; inside: behind walls (outdoor beds muffled); room: "pool" in a natatorium, else room tone. */
  setAmbience(o: { hours: number; weather: Weather; zone: string | null; crowd: number; x?: number; z?: number; inside?: boolean; room?: "pool" | "room" | null }): void;
  /** Where place sounds come from (lagoon, brook, Euclid, the fair). Set once after the world is built. */
  setPlaces?(p: AmbPlaces): void;
  setVolume(master: number): void;
  ui(kind: "click" | "hover" | "open" | "close" | "chat" | "join" | "leave" | "xp"): void;
  /** Continuous ride sound for the local player: e-scooter whine, skateboard wheel roll. Call every frame. */
  ride?(veh: Vehicle | "car", speed: number, grounded: boolean, load?: number): void;
  dispose(): void;
}
// export function createAudio(): Audio

/** Flat [x, z, x, z, ...] samples of where each place sound comes from. */
export interface AmbPlaces {
  water: number[]; // lake and lagoon shores
  brook: number[]; // open stream centre lines
  euclid: number[]; // Euclid Avenue centre line (traffic, HealthLine buses)
  fair: [number, number]; // the activities fair
}

// ---------------------------------------------------------------------------------------------
// HUD (ui agent). game.ts pushes HudState at ~10 Hz; per-frame labels go through Labels (DOM refs).
// ---------------------------------------------------------------------------------------------

export interface MapDot {
  id: string;
  x: number;
  z: number;
  yaw?: number;
  name: string;
  kind: "me" | "player" | "quest" | "bike" | "scooter"; // bike / scooter: a rack or dock with a vehicle in it
}

export interface HudState {
  zone: string; // "Case Quad"
  online: number;
  status: Net["status"];
  prompt: { key: string; label: string } | null;
  quest: (Quest & { dist: number | null; bearing: number | null }) | null; // bearing relative to camera, radians
  progress: Progress;
  chat: ChatLine[]; // last ~50
  dots: MapDot[];
  me: { x: number; z: number; yaw: number; camYaw: number };
  mic: { on: boolean; level: number };
  talking: string[]; // names currently speaking
  clock: string; // "3:42 PM"
  weather: Weather;
  temp: number; // °F, flavor
  stamina: number;
  held: Held;
  device: InputState["device"];
  people?: { name: string; me?: boolean }[]; // who is in my shard, for the people list
  swim?: { on: boolean; wade: boolean; climb: boolean; dive?: boolean } | null; // in the water (or at a board's end): the hint bar shows swim controls
  act?: ActivityHud; // bike / Spartan Dash / tag / nearby chat; drawn by src/ui/activities.tsx
}

// ---------------------------------------------------------------------------------------------
// Activities HUD (bike, Spartan Dash, tag, nearby chat). Pushed with HudState at 10 Hz.
// ---------------------------------------------------------------------------------------------

export interface DashCheck {
  name: string;
  done: boolean;
  split: number | null; // seconds from the start when reached
}

export interface ActivityHud {
  /** Driving a car (life-cars.ts): speed in m/s, + forward. */
  car?: { speed: number } | null;
  bike: {
    riding: boolean;
    parkedNear: boolean;
    speed: number; // m/s
    kind?: Vehicle; // what is ridden
    /** Nearest stocked rack / dock within ~45 m while on foot (bearing: radians, 0 = straight ahead on screen). */
    near?: { kind: "bike" | "scooter"; name: string; dist: number; free: number; other: number; bearing: number } | null; // other: the other kind parked beside it
  };
  chatMode: "campus" | "near";
  // Spartan Dash. null = not running and not near the start pad.
  dash: {
    phase: "start" | "count" | "run" | "done";
    count: number; // 3, 2, 1 during "count"
    t: number; // seconds since go (run / done)
    next: number; // index of the next checkpoint
    dist: number | null; // meters to the next checkpoint (or the start pad in "start")
    bearing: number | null; // radians relative to the camera
    checks: DashCheck[];
    best: number | null; // personal best (seconds) for the current mode
    bike: boolean; // this run counts on the bike board
    mode?: DashMode; // the board this run counts on
    giveUp: number; // 0..1 while H is held
    result: { t: number; best: boolean; prev: number | null } | null; // in "done"
  } | null;
  // Tag. null = nothing going on.
  tag: {
    phase: "invite-out" | "invite-in" | "play" | "over";
    other: string; // who invited me / who I invited
    it: string; // name of who is it ("You" for me)
    itMe: boolean;
    left: number; // seconds left (invite timeout in the invite phases)
    frozen: number; // seconds before "it" may tag (start / tag-back)
    players: { name: string; it: boolean; me: boolean }[];
    result: string | null; // "Alex was it at the end"
    won: boolean | null;
  } | null;
  // Key chips for what can be done right now ("Hold E  Ride", "T Tag Alex"). act: what a tap on it does (touch).
  chips: { key: string; label: string; act?: "ride" | "off" | "bell" | "tag" | "hold" }[];
  ride?: { open: boolean; pick: "bike" | "skate" }; // the hold-E "call a ride" pick
  hold?: number; // 0..1 hold-to-give-up / hold-to-leave-tag progress
}

// Commands from the activities UI (buttons) into the game.
export type ActivityCmd =
  | { t: "bike" }
  | { t: "board" }
  | { t: "rideMenu" } // touch: open / close the bike-or-skateboard pick
  | { t: "tagAccept" }
  | { t: "tagDecline" }
  | { t: "dashStart" }
  | { t: "dashQuit" }
  | { t: "giveUp"; down: boolean };

// Name tags and speech bubbles above heads. Updated every frame by game.ts, written straight to DOM.
export interface Labels {
  // key: player id or npc id. Pass null bubble for none. Call for every visible label each frame, then commit().
  set(key: string, world: THREE.Vector3, name: string, opts?: { bubble?: string | null; talking?: boolean; npc?: boolean; level?: number }): void;
  commit(camera: THREE.Camera, w: number, h: number): void; // hides labels not set this frame
  dispose(): void;
}
// export function createLabels(host: HTMLElement): Labels

// ---------------------------------------------------------------------------------------------
// Game (integration). page.tsx only talks to this.
// ---------------------------------------------------------------------------------------------

export interface GameOptions {
  name: string;
  look: AvatarLook;
  quality: Quality;
  testWorld?: string; // dev test scripts only: keeps a test away from real players
  offline?: boolean;
}

export interface Game {
  onHud: ((h: HudState) => void) | null;
  onChatFocus: (() => void) | null; // player pressed Enter: UI opens the chat box
  onMenu: (() => void) | null; // player pressed Esc
  onMap: (() => void) | null; // player pressed M
  sendChat(text: string): void;
  setTyping(on: boolean): void; // disables input while chat box open
  setLook(look: AvatarLook, name: string): void;
  setMic(on: boolean): Promise<boolean>;
  setPaused(on: boolean): void;
  setQuality(q: Quality): void;
  setVolume(v: number): void;
  emote(e: EmoteId): void;
  travel(zoneId: string): void; // fast travel from the big map
  goTo?(id: "quest" | string): void; // travel to the current target, a tour stop (life-tour.ts) or a player
  guide?(stop: string | null): void; // point the beam and HUD at a tour stop until I get there; null: back to the quest
  show?(): void; // turn the camera toward the current target
  touch: Pick<Input, "setTouchStick" | "setTouchButton">;
  act?(cmd: ActivityCmd): void; // activities UI buttons: tag Accept / Not now, start or quit the dash, bike
  dispose(): void;
}
// export async function startGame(host: HTMLElement, opts: GameOptions): Promise<Game>
// host contains a full-screen <canvas> that startGame creates, plus a labels layer.

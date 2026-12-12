// Window and door glass. One shader patch on the building materials (no extra meshes, draw calls or blending): where
// the facade's spec map says "glass" the fragment traces the view ray into a made-up room behind the wall (walls,
// floor, ceiling lights, furniture, people) and lays the sky's reflection over it. Rooms line up with the painted bays
// and storeys, differ by building type, and are lit by the hour at night. Same patch for:
//   facades       glass = R channel of the facade's spec map (any new facade kind gets it for free)
//   k.g.window    the window atlas on hand-built landmarks (glass = the cell minus its frame and bars)
//   k.g.dark      a BLUISH dark colour (b > r) is clear lobby glass; brown / grey / black stays a solid dark panel
//   doorGlass()   the same clear glass for moving door leaves
import * as THREE from "three";
import { ROOM_COLS, ROOM_ROWS, CELL_M, CELL_FURN_H, roomSheet } from "./buildings-glass-tex";
import type { Geo } from "./buildings-geo";
import type { Building, World } from "./contracts";
import { ENV } from "./render-env";
import { noteBuilding } from "./glass-openings";

// ------------------------------------------------------------------------------------------------
// Dials
// ------------------------------------------------------------------------------------------------

export const GLASS = {
  /** Brightness of a lit room at night, as a share of the facade materials' own emissive level (the lighting agent's). */
  night: 0.6,
  /** Brightness of rooms whose lights are on by day. */
  day: 0.2,
  /** How much daylight reaches a room, as a share of the sky light outside. */
  sky: 0.16,
};

let door: THREE.MeshStandardMaterial | null = null;

const U = {
  uRooms: { value: null as THREE.Texture | null },
  uGlassK: { value: 1 }, // 0 = plain glass (quality low)
  uLit: { value: new Float32Array(8) }, // share of rooms with the lights on, by room row
  uLamp: { value: new THREE.Vector3() }, // night, day lamp levels; day sky share
  uNight: { value: 0 },
};

// Share of lit rooms by hour for each row of the sheet: [hour, share] knots, straight lines between.
const LIT: [number, number][][] = [
  [[0, 0.08], [6, 0.06], [8, 0.6], [17, 0.7], [19, 0.35], [22, 0.12], [24, 0.08]], // office
  [[0, 0.05], [7, 0.1], [8.5, 0.75], [17, 0.75], [21, 0.35], [22.5, 0.1], [24, 0.05]], // class
  [[0, 0.42], [2, 0.25], [4, 0.1], [6.5, 0.15], [8, 0.25], [16, 0.22], [18, 0.5], [21, 0.62], [23.5, 0.5], [24, 0.42]], // dorm
  [[0, 0.22], [6, 0.18], [8.5, 0.75], [18, 0.75], [21, 0.4], [24, 0.22]], // lab
  [[0, 0.55], [2, 0.3], [6, 0.3], [8, 0.9], [23, 0.92], [24, 0.55]], // library
  [[0, 0.7], [5, 0.6], [7, 0.95], [22, 0.95], [24, 0.7]], // lobby
  [[0, 0.06], [5.5, 0.1], [6.5, 0.95], [22.5, 0.95], [23.5, 0.1], [24, 0.06]], // gym
  [[0, 0.3], [6, 0.2], [8, 0.95], [21.5, 0.95], [23, 0.4], [24, 0.3]], // shop, dining
];

/** Call every frame (cheap): hour of day sets which rooms have lights on. Quality low keeps plain painted glass. */
export function glassTick(night: number) {
  const hours = ENV.hours;
  U.uGlassK.value = ENV.low ? 0 : 1;
  if (door) door.emissiveIntensity = THREE.MathUtils.smoothstep(night, 0.15, 0.85) * 0.5;
  for (let i = 0; i < 8; i++) {
    const k = LIT[i];
    let v = k[0][1];
    for (let j = 1; j < k.length; j++)
      if (hours <= k[j][0]) {
        const a = k[j - 1], b = k[j];
        v = a[1] + ((b[1] - a[1]) * (hours - a[0])) / (b[0] - a[0]);
        break;
      }
    U.uLit.value[i] = v;
  }
  // moonlight hardly gets into a room: an unlit room at night is dark behind its glass, darker than the wall outside
  // (with the full night fill the printed facades' rooms read pale slate-blue)
  U.uNight.value = THREE.MathUtils.smoothstep(night, 0.2, 0.9);
  U.uLamp.value.set(GLASS.night, GLASS.day * (1 - THREE.MathUtils.smoothstep(night, 0.1, 0.8)), GLASS.sky * (1 - 0.85 * THREE.MathUtils.smoothstep(night, 0.2, 0.9)));
}

// ------------------------------------------------------------------------------------------------
// Rooms per building
// ------------------------------------------------------------------------------------------------

// Order matters: the first pattern that matches a building's name wins. 0 = no rooms (stained glass, garages).
const NAMED: [RegExp, number][] = [
  [/garage|parking|chapel|church|congregational|cemetery|chilled water|dugout|shed|skywalk|service building|tabernacle/i, 0],
  [/kelvin smith|medical library|artists archive/i, 5],
  [/tinkham|hovorka|severance|museum|botanical|moca|thwing|linsalata|strosacker|hillel|visitor|medley|hope lodge/i, 6],
  [/veale|natatorium|gymnasium|athletic|one to one|wyant/i, 7],
  [/commons|uptown|apartments|bakery|pizza|restaurant|caf|coffee|albatros|the den|medley|smoke shop|ristorante|trattoria|mama santa|triangle|centric|library lofts|the artisan$|pnc/i, 8],
  [/hospital|medical center|clinic|rainbow|seidman/i, 4], // lit round the clock
  [/morley|millis|degrace|clapp|robbins|goff wood|biomedical|research|kent hale|white building|bingham|glennan|olin|smith building|rockefeller|susi|nord hall|think\[box\]|pathology|sears tower|dental|nursing|sprung/i, 4],
  [/house|residence hall|towers?$|fiji|sigma|delta|phi |theta|chi |greek|condominium|villa|manor|arms|lofts|commodore|dwellings|the monroe|ascent|ohio/i, 3],
  [/hall|building|school|center/i, 2],
];

/** Room family of a building: 1 office 2 class 3 dorm/home 4 lab 5 library 6 lobby 7 gym 8 shops below, homes above; 0 none. */
export function roomFamily(b: Building): number {
  if (b.kind === "church" || b.kind === "garage" || b.landmark === "amasa") return 0;
  if (b.landmark === "ksl") return 5;
  if (b.landmark === "tink" || b.landmark === "severance") return 6;
  if (b.kind === "dorm" && !/commons/i.test(b.name ?? "")) return 3;
  if (b.name) for (const [re, f] of NAMED) if (re.test(b.name)) return f;
  if (b.kind === "house") return 3;
  return 1;
}

/** Collects which building each wall vertex belongs to; Geo.room is set by begin(), read by Geo.vert. */
export class RoomBook {
  private fam: number[] = [0];
  private floor: number[] = [0];
  private ids = new Map<string, number>();
  constructor(private geo: typeof Geo) {
    geo.room = 0;
  }
  begin(b: Building, w: World) {
    const i = this.fam.length;
    const f = roomFamily(b);
    let lo = Infinity;
    for (const p of b.poly) lo = Math.min(lo, w.heightAt(p[0], p[1]));
    let h = 7;
    for (let k = 0; k < b.id.length; k++) h = (h * 31 + b.id.charCodeAt(k)) >>> 0;
    this.fam.push(f ? f + (13 + (h % 101)) / 128 : 0);
    this.floor.push(isFinite(lo) ? lo + 0.15 : 0);
    this.ids.set(b.id, i);
    noteBuilding(i, b.id);
    this.geo.room = i;
  }
  end() {
    this.geo.room = 0;
  }
  private sills: { x: number; z: number; y: number }[][] = [];
  /** Ground floor level = the sill of the building's main door; glass right at another door takes that one's sill. */
  doors(list: { bid?: string; x: number; z: number; y: number; main?: boolean }[]) {
    const seen = new Set<number>();
    for (const d of list) {
      const i = d.bid ? this.ids.get(d.bid) : undefined;
      if (i === undefined) continue;
      (this.sills[i] ??= []).push(d);
      if (seen.has(i) && !d.main) continue;
      seen.add(i);
      this.floor[i] = d.y;
    }
  }
  /** [family + seed, ground floor y] for a vertex's room id. */
  at = (id: number, x: number, z: number): [number, number] => {
    let y = this.floor[id] ?? 0, best = 5;
    for (const d of this.sills[id] ?? []) {
      const q = (d.x - x) ** 2 + (d.z - z) ** 2;
      if (q < best) (best = q), (y = d.y);
    }
    return [this.fam[id] ?? 0, y];
  };
}

// ------------------------------------------------------------------------------------------------
// Shader
// ------------------------------------------------------------------------------------------------

const VERT_HEAD = `attribute vec2 aRoom;\nvarying vec2 vRoom;`;

const PARS = /* glsl */ `
uniform sampler2D uRooms;
uniform float uGlassK;
uniform float uLit[8];
uniform vec3 uLamp;
uniform float uNight;
varying vec2 vRoom;

float gHash( vec3 p ) {
  p = fract( p * vec3( 0.1031, 0.1030, 0.0973 ) );
  p += dot( p, p.yzx + 33.33 );
  return fract( ( p.x + p.y ) * p.z );
}
float gNoise( float x ) {
  float i = floor( x ), f = fract( x );
  return mix( gHash( vec3( i, 1.0, 2.0 ) ), gHash( vec3( i + 1.0, 1.0, 2.0 ) ), f * f * ( 3.0 - 2.0 * f ) );
}
vec3 gSkyLight() {
  #if NUM_HEMI_LIGHTS > 0
    return hemisphereLights[ 0 ].skyColor;
  #else
    return vec3( 1.0 );
  #endif
}
float gSeed( float r ) { return floor( fract( r ) * 128.0 + 0.5 ); }
vec4 gSheet( float col, float row, vec2 uv, float lod ) {
  vec2 m = 0.5 * exp2( lod ) / vec2( 256.0, 192.0 );
  uv = clamp( uv, m, 1.0 - m );
  return textureLod( uRooms, vec2( ( col + uv.x ) / ${ROOM_COLS}.0, ( ${ROOM_ROWS.length - 1}.0 - row + uv.y ) / ${ROOM_ROWS.length}.0 ), lod );
}
// which row of the sheet a room shows, from the building's family, the storey and a hash
float gRow( float fam, float fl, float h ) {
  if ( fam < 1.5 ) return h < 0.3 ? 1.0 : 0.0;
  if ( fam < 2.5 ) return h < 0.4 ? 0.0 : h > 0.86 ? 3.0 : 1.0;
  if ( fam < 3.5 ) return abs( fl ) < 0.5 && h < 0.25 ? 5.0 : 2.0;
  if ( fam < 4.5 ) return h < 0.22 ? 0.0 : h > 0.85 ? 1.0 : 3.0;
  if ( fam < 5.5 ) return h < 0.15 && fl > 0.5 ? 0.0 : 4.0;
  if ( fam < 6.5 ) return fl > 0.5 && h < 0.35 ? 0.0 : 5.0;
  if ( fam < 7.5 ) return fl > 1.5 ? 0.0 : 6.0;
  return fl > 0.5 ? 2.0 : 7.0;
}
float gDepth( float row ) {
  return row < 0.5 ? 4.6 : row < 1.5 ? 7.5 : row < 2.5 ? 3.8 : row < 3.5 ? 7.0 : row < 4.5 ? 10.0 : row < 5.5 ? 8.0 : row < 6.5 ? 14.0 : 7.5;
}
vec3 gFloorCol( float row ) {
  return row < 0.5 ? vec3( 0.13, 0.12, 0.11 ) : row < 1.5 ? vec3( 0.22, 0.2, 0.17 ) : row < 2.5 ? vec3( 0.2, 0.13, 0.08 ) : row < 3.5 ? vec3( 0.27, 0.27, 0.25 )
    : row < 4.5 ? vec3( 0.14, 0.1, 0.09 ) : row < 5.5 ? vec3( 0.26, 0.23, 0.19 ) : row < 6.5 ? vec3( 0.36, 0.22, 0.11 ) : vec3( 0.2, 0.15, 0.11 );
}
// Lamps of one room: 0 when off, else a colour around 1. Dorms and libraries warm, labs and gyms cool.
vec3 gLamp( float row, vec3 id, float level ) {
  if ( gHash( id + vec3( 11.0, 5.0, 3.0 ) ) >= uLit[ int( row ) ] ) return vec3( 0.0 );
  float h = gHash( id + vec3( 2.0, 23.0, 7.0 ) );
  vec3 warm = vec3( 1.0, 0.67, 0.36 ), neutral = vec3( 1.0, 0.86, 0.66 ), cool = vec3( 0.86, 0.95, 1.0 );
  vec3 c = row < 1.5 ? mix( neutral, cool, h * 0.6 ) : row < 2.5 ? mix( warm, neutral, h * h ) : row < 3.5 ? mix( neutral, cool, 0.4 + h * 0.6 )
    : row < 5.5 ? mix( warm, neutral, 0.35 + 0.4 * h ) : row < 6.5 ? mix( neutral, cool, 0.5 ) : mix( warm, neutral, h * 0.6 );
  if ( row > 3.5 ) level *= 1.35; // halls and shops are the bright rooms
  return c * level * ( 0.55 + 0.45 * gHash( id + vec3( 9.0, 1.0, 31.0 ) ) );
}
float gSplit( float a, vec3 id, out float u ) { // along-the-wall metres -> which picture (0 / 1), and u across it
  float k = a / ${CELL_M.toFixed(1)}, i = floor( k ), h = gHash( id + vec3( i, 3.0, 17.0 ) );
  u = k - i;
  if ( fract( h * 7.0 ) > 0.5 ) u = 1.0 - u;
  return step( 0.5, h );
}
// What a pane shows. p: spot on the pane (x from the room's left wall, y from its floor), d: view ray (x along the
// wall, y up, z into the room), box: width (<= 0: one big hall, no side walls), height, depth. All in metres.
vec3 gRoom( vec2 p, vec3 d, vec3 box, float row, vec3 id, float mpp, vec3 sky, vec3 lamp, float detail ) {
  bool hall = box.x <= 0.0;
  vec4 h = vec4( gHash( id ), gHash( id + 7.0 ), gHash( id + 13.0 ), gHash( id + 29.0 ) );
  d.z = max( d.z, 0.02 );
  p.y = clamp( p.y, 0.02, box.y - 0.02 );
  vec3 inv = 1.0 / max( abs( d ), vec3( 1e-4 ) );
  float tx = hall ? 1e4 : ( d.x > 0.0 ? box.x - p.x : p.x ) * inv.x;
  float ty = ( d.y > 0.0 ? box.y - p.y : p.y ) * inv.y;
  float tz = box.z * inv.z;
  float t = max( min( min( tx, ty ), tz ), 0.0 );
  vec3 q = vec3( p, 0.0 ) + d * t;
  // a pixel's footprint on the surface hit: it grows with the distance and, seen edge-on, by 1 / cos of the angle
  // (a side wall or the floor at a steep angle), else the sheet is sampled too sharp and speckles
  float cosHit = ( ty <= min( tx, tz ) ? abs( d.y ) : tx < tz ? abs( d.x ) : d.z ) / length( d );
  float px = max( mpp + t * 0.0012, ( mpp * d.z / length( d ) + t * 0.0012 ) / max( cosHit, 0.06 ) );
  float lod = clamp( log2( max( px * 53.0, 1.0 ) ), 0.0, 5.0 );
  vec3 day = sky * ( 0.22 + 0.78 * exp( -0.38 * q.z ) );
  vec3 c;
  if ( ty <= min( tx, tz ) ) {
    if ( d.y > 0.0 ) {
      vec2 g = abs( fract( vec2( q.x + h.x * 2.4, q.z + 0.9 ) / vec2( 2.4, 2.7 ) ) - 0.5 );
      float w = clamp( px * 0.5, 0.015, 0.2 );
      float pn = ( 1.0 - smoothstep( 0.25 - w, 0.25 + w, g.x ) ) * ( 1.0 - smoothstep( 0.07 - w, 0.07 + w, g.y ) );
      c = vec3( 0.46, 0.45, 0.42 ) * ( day * 0.8 + lamp * 0.75 ) + lamp * pn * 1.6 + day * pn * 0.25;
    } else {
      float k = 1.0 + 0.16 * step( 0.5, fract( floor( q.x / 0.9 + h.x * 7.0 ) * 0.5 + floor( q.z / 0.9 ) * 0.5 ) ) * ( 1.0 - smoothstep( 0.1, 0.4, px ) );
      // the strip by the window catches daylight, lamps shine a little in the polish
      c = gFloorCol( row ) * k * ( day * 1.5 + lamp * 0.9 );
    }
  } else {
    float u, side = tx < tz ? 1.0 : 0.0;
    float a = ( side > 0.5 ? q.z * 0.9 + ( d.x > 0.0 ? 2.1 : 5.3 ) : q.x ) + floor( h.x * 8.0 ) * 1.2;
    float col = gSplit( a, id + side * 5.0, u );
    vec3 paint = mix( vec3( 1.0 ), h.z < 0.35 ? vec3( 1.04, 0.95, 0.84 ) : h.z < 0.6 ? vec3( 0.88, 0.97, 1.04 ) : vec3( 1.0 ), 0.7 );
    // ceiling lamps: brightest high on the wall, dim along the floor
    c = gSheet( col, row, vec2( u, q.y / box.y ), lod ).rgb * paint * ( day + lamp * ( 0.62 + 0.5 * q.y / box.y ) ) * ( 1.0 - 0.2 * side );
    c *= 1.0 - 0.3 * step( 0.485, abs( u - 0.5 ) ) * ( 1.0 - side ); // a pilaster between pictures
  }
  if ( detail > 0.0 ) {
    // furniture and people: a cut-out partway in (two in a hall, for depth)
    for ( int i = hall ? 0 : 1; i < 2; i++ ) {
      float zf = hall ? ( i == 0 ? box.z * 0.68 : box.z * 0.3 ) : box.z * mix( 0.3, 0.55, h.w );
      float tf = zf * inv.z;
      vec2 f = p + d.xy * tf;
      if ( tf >= t || f.y > ${CELL_FURN_H.toFixed(1)} ) continue;
      float u, col = 2.0 + gSplit( f.x + floor( h.w * 8.0 ) * 1.2 + float( i ) * 7.3, id + 2.0 + float( i ), u );
      vec4 s = gSheet( col, row, vec2( u, f.y / ${CELL_FURN_H.toFixed(1)} ), clamp( log2( max( ( mpp + tf * 0.0012 * length( d ) / d.z ) * 53.0, 1.0 ) ), 0.0, 4.0 ) );
      c = mix( c, c * ( 1.0 - s.a ) + s.rgb * 1.2 * ( sky * ( 0.22 + 0.78 * exp( -0.38 * zf ) ) + lamp * 0.85 ), detail );
    }
    if ( hall ) { // columns
      float zc = min( 2.2, box.z * 0.25 ), tc = zc * inv.z;
      float xc = abs( mod( p.x + d.x * tc + h.z * 7.2, 7.2 ) - 3.6 );
      if ( tc < t ) c = mix( c, vec3( 0.5, 0.48, 0.45 ) * ( 1.0 - xc * 1.6 ) * ( sky * 0.7 + lamp * 0.8 ), detail * ( 1.0 - smoothstep( 0.2, 0.22 + mpp, xc ) ) );
    }
  }
  return c;
}
// a room too far off to make out
vec3 gFlat( vec3 sky, vec3 lamp ) { return vec3( 0.46, 0.43, 0.38 ) * ( sky * 0.4 + lamp * 0.85 ); }
// share of the view that is still the inside rather than the reflection
float gClear( vec3 ray, vec3 n ) {
  float c = 1.0 - clamp( -dot( ray, n ), 0.0, 1.0 );
  float c2 = c * c;
  return 0.94 * ( 1.0 - c2 * c2 * c );
}
// Windows mirror the trees and buildings across the way, not an endless sky: darken the sky map below a ragged skyline.
float gSkyline( vec3 ray, vec3 n, vec3 wp, float ground ) {
  vec3 r = reflect( ray, n );
  float el = r.y / max( length( r.xz ), 0.05 );
  float az = atan( r.z, r.x );
  float far = dot( wp.xz, vec2( 0.021, 0.034 ) );
  float top = ( 8.0 + 7.0 * gNoise( az * 5.0 + far ) + 2.5 * gNoise( az * 27.0 + far * 5.0 ) - clamp( wp.y - ground, 0.0, 40.0 ) ) / 34.0;
  return mix( 0.3, 1.0, smoothstep( -0.05, 0.05, el - top ) );
}
float gMask = 0.0, gNear = 0.0, gMpp = 0.0;
vec3 gRay = vec3( 0.0, 0.0, -1.0 ), gN = vec3( 0.0 );
void gView() {
  vec3 a = dFdx( vWp ), b = dFdy( vWp ), v = vWp - cameraPosition;
  float dist = length( v );
  gRay = v / dist;
  gN = normalize( cross( a, b ) );
  gMpp = max( length( a ), length( b ) );
  gNear = ( 1.0 - smoothstep( 60.0, 90.0, dist ) ) * ( 1.0 - smoothstep( 0.14, 0.4, gMpp ) );
}
`;

// Every kind ends here: gMask glass seen at gRay, `inside` behind it.
const REFLECT = /* glsl */ `
  // at night the sky map is lifted for the ground's sake; in glass it read as pale blue panes over dark rooms
  if ( gMask > 0.0 ) radiance *= mix( 1.0, 2.2 * gSkyline( gRay, gN, vWp, GROUND ) * ( 1.0 - 0.6 * uNight ), gMask );
`;

// ---- facades (the spec map has already been read: facGlass, facUv, facN, facT, facM from buildings-kit) ----
const FACADE_ROUGH = /* glsl */ `
  gView();
  bool gOn = uGlassK > 0.5 && vRoom.x > 0.5 && abs( facN.y ) < 0.4;
  gMask = facGlass;
  diffuseColor.rgb *= 1.0 - ( gOn ? mix( 0.8, 0.95, gNear ) : 0.55 ) * facGlass;
`;
const FACADE_EMIT = /* glsl */ `
  {
    vec3 lampU = totalEmissiveRadiance;
    totalEmissiveRadiance *= textureGrad( emissiveMap, facUv, dFdx( vMapUv ), dFdy( vMapUv ) ).rgb * ( 1.0 - facMask );
    if ( gOn ) totalEmissiveRadiance *= 0.0; // the painted lit windows give way to real rooms
    if ( gOn && facGlass > 0.004 ) {
      float fam = floor( vRoom.x ), seed = gSeed( vRoom.x );
      vec2 rp = vec2( vRawU, vRawV ) + ( facUv - vMapUv ) / vec2( uRepX, uRepY );
      float fl = floor( rp.y / uFloorH );
      float cw = uPane.x * uPane.y * ( uPane.z < 0.5 && gHash( vec3( seed, fl, 5.0 ) ) > 0.6 ? 2.0 : 1.0 );
      float ci = floor( rp.x / cw );
      bool open = uPane.z > 0.5 && ( fl < 0.5 || ( fam > 5.5 && fam < 6.5 ) ); // glass-walled ground floors and lobbies: one hall
      vec3 id = vec3( open ? 0.0 : ci, fl, seed );
      float row = open && fam > 5.5 && fam < 6.5 ? 5.0 : gRow( fam, fl, gHash( id + vec3( 3.0, 1.0, 2.0 ) ) );
      // halls of residence, offices and class buildings put their lobbies and lounges behind the glass walls
      if ( uPane.z > 0.5 && fam < 3.5 && ( open || ( fam > 2.5 && gHash( id + vec3( 8.0, 2.0, 6.0 ) ) < 0.5 ) ) ) row = 5.0;
      bool hall = open || row > 3.5;
      if ( hall ) id.x = 0.0;
      vec3 lamp = gLamp( row, id, lampU.r * uLamp.x + uLamp.y );
      vec3 sky = gSkyLight() * uLamp.z;
      vec3 c = gFlat( sky, lamp );
      if ( gNear > 0.0 ) {
        // the exact face normal, not the screen-derivative one: seen at a steep angle the ray runs nearly along the
        // wall, and a thousandth of noise in d.z moves the room's far wall by metres (speckle)
        vec3 nW = inverseTransformDirection( normalize( vNormal ), viewMatrix ), tW = normalize( facT - nW * dot( facT, nW ) );
        vec3 d = vec3( dot( gRay, tW ) / facM.x, gRay.y / facM.y, -dot( gRay, nW ) );
        vec2 p = vec2( hall ? rp.x : rp.x - ci * cw, rp.y - fl * uFloorH );
        vec3 rc = gRoom( p, d, vec3( hall ? -1.0 : cw, uFloorH - 0.15, gDepth( row ) ), row, id, gMpp, sky, lamp, smoothstep( 0.35, 0.6, gNear ) );
        // blinds and shades, one per bay, drawn to different heights
        if ( row < 3.5 && uPane.z < 0.5 ) {
          float hb = gHash( vec3( floor( rp.x / uPane.x ), fl + 40.0, seed ) );
          float dropTo = hb < 0.5 ? 0.0 : hb < 0.93 ? ( hb - 0.5 ) * 1.5 : 1.0;
          float by = mix( uFloorH * 0.88, uFloorH * 0.2, dropTo ) - p.y;
          if ( dropTo > 0.0 && by < 0.0 ) {
            float slat = row < 1.9 ? 1.0 - 0.22 * step( 0.5, fract( p.y * 13.0 ) ) * ( 1.0 - smoothstep( 0.012, 0.04, gMpp ) ) : 1.0;
            rc = vec3( 0.5, 0.48, 0.43 ) * slat * ( sky * 1.8 + lamp * 0.45 ) * ( by > -0.05 ? 0.7 : 1.0 );
          }
        }
        c = mix( c, rc, gNear );
      }
      vec3 glow = vec3( 0.7, 0.85, 1.0 ) * gSkyLight() * 0.02 * lampU.r * smoothstep( -0.05, 0.35, gRay.y ); // night sky in the panes (more read as pale blue glass)
      totalEmissiveRadiance = mix( totalEmissiveRadiance, c * uPaneTint * gClear( gRay, facN ) + glow, facGlass );
    }
  }
`;

// ---- k.g.dark and door leaves: clear glass onto a lobby, laid out in world metres so split panes share one room ----
const DARK_ROUGH = /* glsl */ `
  float roughnessFactor = roughness;
  gView();
  if ( uGlassK > 0.5 && vRoom.x > 0.5 && vColor.b > vColor.r * 1.04 && abs( gN.y ) < 0.4 ) {
    gMask = 1.0;
    roughnessFactor = 0.09;
    diffuseColor.rgb *= 0.12;
  }
`;
const DARK_EMIT = /* glsl */ `
  if ( gMask > 0.0 ) {
    float fam = floor( vRoom.x ), seed = gSeed( vRoom.x );
    gN = inverseTransformDirection( normalize( vNormal ), viewMatrix ); // exact: the far-off origin magnifies any noise
    vec3 T = normalize( cross( vec3( 0.0, 1.0, 0.0 ), gN ) );
    float y = vWp.y - vRoom.y, fl = clamp( floor( ( y + 0.05 ) / 4.2 ), 0.0, 30.0 );
    float row = fl < 0.5 ? ( fam > 4.5 && fam < 5.5 ? 4.0 : fam > 6.5 && fam < 7.5 ? 6.0 : fam > 7.5 ? 7.0 : 5.0 ) : gRow( fam, fl, gHash( vec3( floor( dot( vWp, T ) / 7.0 ), fl, seed ) ) );
    vec3 id = vec3( 0.0, fl, seed );
    vec3 lamp = gLamp( row, id, totalEmissiveRadiance.r * 1.6 * uLamp.x + uLamp.y );
    vec3 sky = gSkyLight() * uLamp.z;
    vec3 c = gFlat( sky, lamp );
    if ( gNear > 0.0 ) {
      vec3 d = vec3( dot( gRay, T ), gRay.y, -dot( gRay, gN ) );
      vec2 p = vec2( dot( vWp, T ) + seed, y - fl * 4.2 );
      c = mix( c, gRoom( p, d, vec3( -1.0, 4.2, max( gDepth( row ), 7.0 ) ), row, id, gMpp, sky * 1.6, lamp, smoothstep( 0.35, 0.6, gNear ) ), gNear );
    }
    totalEmissiveRadiance = c * gClear( gRay, gN ) * vec3( 0.9, 0.95, 0.94 );
  }
`;

// ---- the window atlas (landmarks): each quad is one window, its uv one cell of the 4 x 4 sheet ----
const WIN_ROUGH = /* glsl */ `
  float roughnessFactor = roughness;
  gView();
  vec2 gq = vMapUv * 4.0, gf = fract( gq );
  if ( uGlassK > 0.5 && vRoom.x > 0.5 && abs( gN.y ) < 0.4 ) {
    vec2 w = max( fwidth( gq ), vec2( 0.004 ) );
    vec2 e = min( gf, 1.0 - gf ); // frame 6/128, middle bar 4/128, cross bar at 0.55 up
    gMask = smoothstep( 0.047 - w.x, 0.047 + w.x, e.x ) * smoothstep( 0.047 - w.y, 0.047 + w.y, e.y );
    gMask *= smoothstep( 0.016 - w.x, 0.016 + w.x, abs( gf.x - 0.5 ) ) * smoothstep( 0.016 - w.y, 0.016 + w.y, abs( gf.y - 0.534 ) );
    roughnessFactor = mix( 0.6, 0.1, gMask );
    diffuseColor.rgb *= 1.0 - mix( 0.8, 0.95, gNear ) * gMask;
  }
`;
const WIN_EMIT = /* glsl */ `
  {
    vec3 lampU = totalEmissiveRadiance;
    totalEmissiveRadiance *= texture2D( emissiveMap, vMapUv ).rgb;
    if ( gMask > 0.004 ) {
      float fam = floor( vRoom.x ), seed = gSeed( vRoom.x );
      vec2 ux = dFdx( gq ), uy = dFdy( gq );
      float ud = ux.x * uy.y - ux.y * uy.x;
      vec3 a = dFdx( vWp ), b = dFdy( vWp );
      vec3 Pu = ( a * uy.y - b * ux.y ) / ud;
      float mu = length( Pu ), mv = length( b * ux.x - a * uy.x ) / abs( ud );
      vec3 T = Pu / mu;
      vec2 win = gf * vec2( mu, mv ); // metres from the window's lower corner
      vec3 id = vec3( floor( gq ), seed );
      float row = gRow( fam, mv > 3.0 ? 0.0 : 1.0, gHash( id + vec3( 3.0, 1.0, 2.0 ) ) );
      vec3 lamp = gLamp( row, id, lampU.r * uLamp.x + uLamp.y );
      vec3 sky = gSkyLight() * uLamp.z;
      vec3 c = gFlat( sky, lamp );
      if ( gNear > 0.0 ) {
        vec3 nW = inverseTransformDirection( normalize( vNormal ), viewMatrix ); // exact, as for facades
        vec3 d = vec3( dot( gRay, normalize( T - nW * dot( T, nW ) ) ), gRay.y, -dot( gRay, nW ) );
        float sill = mv > 2.6 ? 0.15 : 0.9;
        c = mix( c, gRoom( win + vec2( 1.1, sill ), d, vec3( mu + 2.2, max( mv + sill + 0.5, 3.0 ), gDepth( row ) ), row, id, gMpp, sky, lamp, smoothstep( 0.35, 0.6, gNear ) ), gNear );
      }
      totalEmissiveRadiance = mix( totalEmissiveRadiance, c * gClear( gRay, gN ) * vec3( 0.88, 0.92, 0.9 ), gMask );
    }
  }
`;

type Shader = { vertexShader: string; fragmentShader: string; uniforms: Record<string, THREE.IUniform> };
export type GlassMode = "facade" | "dark" | "window" | "door";

function head(sh: Shader, door: boolean) {
  Object.assign(sh.uniforms, U);
  U.uRooms.value ??= roomSheet();
  sh.vertexShader = sh.vertexShader
    .replace("#include <common>", "#include <common>\n" + (door ? "varying vec2 vRoom;" : VERT_HEAD))
    // a door leaf carries no room id: it opens onto a lobby whose floor is where the leaf's own origin stands
    .replace("#include <begin_vertex>", "#include <begin_vertex>\nvRoom = " + (door ? "vec2( 6.5, modelMatrix[ 3 ].y );" : "aRoom;"));
  sh.fragmentShader = sh.fragmentShader.replace("#include <clipping_planes_pars_fragment>", "#include <clipping_planes_pars_fragment>\n" + PARS);
}
const swap = (sh: Shader, at: string, code: string, keep = false) => {
  if (!sh.fragmentShader.includes(at)) console.warn("glass: no hook", at);
  sh.fragmentShader = sh.fragmentShader.replace(at, (keep ? at + "\n" : "") + code);
};

/** Facade materials: call at the end of the kit's own onBeforeCompile. */
export function glassFacade(sh: Shader, kind: string, bayW: number) {
  head(sh, false);
  const curtain = kind === "glass";
  const ribbon = kind === "buff" || kind === "modern" || kind === "precast" || kind === "ribbed";
  sh.uniforms.uPane = { value: new THREE.Vector3(bayW, curtain ? 3 : ribbon ? 2 : 1, curtain ? 1 : 0) };
  const tint: Record<string, number> = { gothic: 0x6f726a, glass: 0xc4d4d4, modern: 0xbfd0d0, precast: 0xb0bcbc, punched: 0xb0bcbc };
  sh.uniforms.uPaneTint = { value: new THREE.Color(tint[kind] ?? 0xdfe6e2) };
  swap(sh, "#include <clipping_planes_pars_fragment>", "uniform vec3 uPane;\nuniform vec3 uPaneTint;", true);
  swap(sh, "/*glass-rough*/", FACADE_ROUGH);
  swap(sh, "/*glass-emit*/", FACADE_EMIT);
  swap(sh, "#include <lights_fragment_maps>", REFLECT.replace("GROUND", "( vGround > -1e4 && vGround < 9e3 ? vGround : vWp.y - vRawV )"), true);
}

/** Wraps a plain material (k.g.dark, k.g.window, door leaves): run after any other onBeforeCompile is in place. */
export function glassPanel(m: THREE.MeshStandardMaterial, mode: "dark" | "window" | "door") {
  const prev = m.onBeforeCompile;
  m.onBeforeCompile = (sh, r) => {
    prev?.call(m, sh, r);
    head(sh, mode === "door");
    swap(sh, "#include <roughnessmap_fragment>", mode === "window" ? WIN_ROUGH : DARK_ROUGH);
    swap(sh, "#include <emissivemap_fragment>", mode === "window" ? WIN_EMIT : DARK_EMIT);
    swap(sh, "#include <lights_fragment_maps>", REFLECT.replace("GROUND", "vRoom.y"), true);
  };
  m.customProgramCacheKey = () => "cwru-glass-" + mode;
}

/**
 * Clear glass for moving door leaves (opaque, so no sorting): shows the lobby behind and the sky in front, from any
 * angle, shut or open. Put the leaf's Object3D origin at floor level. Needs a vertex colour with b > r, e.g. #26313a,
 * or a geometry without colours. Shared: don't dispose it.
 */
export function doorGlass(): THREE.MeshStandardMaterial {
  if (door) return door;
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.2, metalness: 0, emissive: 0xffd9a0, emissiveIntensity: 0 });
  m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nvarying vec3 vWp;")
      .replace("#include <begin_vertex>", "#include <begin_vertex>\nvWp = ( modelMatrix * vec4( position, 1.0 ) ).xyz;");
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vWp;");
  };
  glassPanel(m, "door");
  door = m;
  return m;
}

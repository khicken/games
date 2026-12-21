import * as THREE from "three";
import type { CameraRig, InputState, World } from "./contracts";

// Third-person orbit camera. Mouse / stick / touch look; gentle auto-recenter behind the player while moving and
// not looking; wheel zoom 2.5-12 m; pulls in when a wall is between camera and player (world.raycast), eases back
// out; never dips below the ground; trauma-based shake; a touch of FOV widening at run speed.
// `target` passed to update() is the player's FEET position; the rig looks at a point above it.

export interface CameraRigX extends CameraRig {
  readonly distance: number;
  /** Snap yaw/pitch (e.g. after a teleport): no smoothing this frame. */
  snap(yaw: number, pitch?: number): void;
  /** Swing quickly (~0.3 s) round to look along yaw from behind, e.g. on getting onto a bike: riding steers relative
   *  to the camera, so a camera left facing the rider turns W into "brake and back up". Manual look cancels it. */
  swing(yaw: number): void;
  /** Look-at height above the feet (default 1.45; lower it while crawling). */
  setFocusHeight(h: number): void;
  /** Driving: stay at least this far back (0 = off) and swing behind the car sooner. */
  setMinDistance(d: number): void;
}

const MIN_D = 2.5;
const MAX_D = 12;
const PITCH_MIN = -0.45; // camera below the head, looking up
const PITCH_MAX = 1.2;
const RECENTER_DELAY = 1.4; // s after the last manual look
const RECENTER_RATE = 0.9; // rad/s max auto-turn at full alignment
const BASE_FOV = 60;

const _dir = new THREE.Vector3();
const _focus = new THREE.Vector3();
const _want = new THREE.Vector3();
const _shake = new THREE.Vector3();

export function createCameraRig(camera: THREE.PerspectiveCamera, world: World): CameraRigX {
  let yaw = 0;
  let pitch = 0.32;
  let dist = 5.5, distGoal = 5.5, minDist = 0;
  let colDist = 5.5; // distance after collision
  let sinceLook = 99;
  let trauma = 0;
  let shakeT = 0;
  let focusH = 1.45, focusHGoal = 1.45;
  const focus = new THREE.Vector3();
  const lastTarget = new THREE.Vector3();
  let first = true;
  let speedEst = 0;
  let swingTo: number | null = null;

  const angDiff = (a: number, b: number) => {
    let d = a - b;
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return d;
  };

  const rig: CameraRigX = {
    get yaw() {
      return yaw;
    },
    get pitch() {
      return pitch;
    },
    get distance() {
      return colDist;
    },
    snap(y, p) {
      yaw = y;
      if (p !== undefined) pitch = p;
      first = true;
      swingTo = null;
    },
    swing(y) {
      swingTo = y;
    },
    setFocusHeight(h) {
      focusHGoal = h;
    },
    setMinDistance(d) {
      minDist = d;
    },
    shake(amount) {
      trauma = Math.min(1, trauma + Math.max(0, amount));
    },
    update(dtIn, target, input: InputState, playerYaw, moving) {
      const dt = Math.min(Math.max(dtIn, 0), 1 / 20);

      // manual look
      const manual = Math.abs(input.lookX) + Math.abs(input.lookY) > 1e-5;
      yaw -= input.lookX;
      pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, pitch + input.lookY));
      if (manual) {
        sinceLook = 0;
        swingTo = null;
      } else sinceLook += dt;
      if (swingTo !== null) {
        const d = angDiff(swingTo, yaw);
        yaw += d * (1 - Math.exp(-dt * 14));
        if (Math.abs(d) < 0.01) swingTo = null;
      }

      // zoom
      if (input.zoom) distGoal = Math.max(MIN_D, Math.min(MAX_D, distGoal * Math.exp(input.zoom * 0.12)));

      // speed estimate from target motion (for FOV and recenter strength)
      if (!first && dt > 0) {
        const v = Math.hypot(target.x - lastTarget.x, target.z - lastTarget.z) / dt;
        speedEst += (Math.min(v, 12) - speedEst) * (1 - Math.exp(-dt * 6));
      }
      lastTarget.copy(target);

      // gentle auto-recenter behind the player while moving, never while the player runs at the camera
      const delay = minDist > 0 ? 0.5 : RECENTER_DELAY;
      if (moving && sinceLook > delay) {
        const d = angDiff(playerYaw, yaw);
        const ad = Math.abs(d);
        if (ad < 2.2) {
          // aligned motion recenters fastest; a pure strafe (|d| ~ 90 deg) only slowly; 0 beyond 126 deg
          const align = Math.max(0, Math.cos(d * 0.71));
          const ramp = Math.min(1, (sinceLook - delay) / 0.8);
          const rate = RECENTER_RATE * (minDist > 0 ? 2.4 : 1) * align * ramp * Math.min(1, speedEst / 1.8);
          const stepA = Math.sign(d) * Math.min(ad, rate * dt * Math.min(1, ad * 2));
          yaw += stepA;
          // ease pitch back toward a comfortable angle
          pitch += (0.3 - pitch) * (1 - Math.exp(-dt * 0.6 * ramp));
        }
      }
      if (yaw > Math.PI) yaw -= Math.PI * 2;
      if (yaw < -Math.PI) yaw += Math.PI * 2;

      // focus point: follow fast horizontally, smooth vertically (hides step-ups and jump bob)
      focusH += (focusHGoal - focusH) * (1 - Math.exp(-dt * 6));
      if (first) {
        focus.set(target.x, target.y + focusH, target.z);
      } else {
        const kh = 1 - Math.exp(-dt * 22);
        const kv = 1 - Math.exp(-dt * 9);
        focus.x += (target.x - focus.x) * kh;
        focus.z += (target.z - focus.z) * kh;
        focus.y += (target.y + focusH - focus.y) * kv;
      }

      // distance: zoom eases; collision pulls in fast and lets out slowly
      dist += (Math.max(distGoal, minDist) - dist) * (1 - Math.exp(-dt * 10));
      const cp = Math.cos(pitch);
      _dir.set(Math.sin(yaw) * cp, Math.sin(pitch), Math.cos(yaw) * cp); // focus -> camera
      // low pitch looking up: shorten so the camera does not dig into the ground
      const pitchK = pitch < 0 ? 1 + pitch * 0.9 : 1;
      let want = dist * pitchK;
      const hit = world.raycast(focus, _dir, want + 0.3, true);
      if (hit >= 0) want = Math.max(0.6, Math.min(want, hit - 0.3));
      if (want < colDist || first) colDist = want;
      else colDist += (want - colDist) * (1 - Math.exp(-dt * 3));

      _want.copy(focus).addScaledVector(_dir, colDist);
      const g = world.heightAt(_want.x, _want.z) + 0.25;
      if (_want.y < g) _want.y = g;

      // shake: trauma squared, smooth noise
      trauma = Math.max(0, trauma - dt * 1.6);
      shakeT += dt;
      const s = trauma * trauma;
      _shake.set(
        Math.sin(shakeT * 37.1) + Math.sin(shakeT * 23.7) * 0.5,
        Math.sin(shakeT * 41.3 + 1) + Math.sin(shakeT * 19.1) * 0.5,
        Math.sin(shakeT * 29.9 + 2) * 0.5,
      ).multiplyScalar(0.12 * s);

      camera.position.copy(_want).add(_shake);
      _focus.copy(focus).addScaledVector(_shake, 0.4);
      camera.lookAt(_focus);
      if (s > 0) camera.rotateZ(Math.sin(shakeT * 31.7) * 0.03 * s);

      const fov = BASE_FOV + Math.max(0, Math.min(1, (speedEst - 2.2) / 2.8)) * 6;
      if (Math.abs(camera.fov - fov) > 0.01) {
        camera.fov += (fov - camera.fov) * (1 - Math.exp(-dt * 4));
        camera.updateProjectionMatrix();
      }
      first = false;
    },
    dispose() {
      /* no listeners or GPU resources */
    },
  };
  return rig;
}

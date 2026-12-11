// Which of several surfaces lying on each other is drawn on top: the ground is pushed away from the camera in the depth
// buffer, and each layer on it a little less. (The other way round, with the layers pulled towards the camera, pavement
// seen from low down covers the bottom few centimeters of every wheel and shoe standing on it.)

import type * as THREE from "three";

/** Ground 0, pavement 1 to 5, leaves and stains 7. Nothing that lies on the ground may go above this. */
const TOP = 7;

export function groundLayer(mat: THREE.Material, layer: number) {
  mat.polygonOffset = true;
  mat.polygonOffsetFactor = TOP - layer;
  mat.polygonOffsetUnits = (TOP - layer) * 2;
}

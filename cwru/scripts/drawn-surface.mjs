// The ground as it is really drawn, for tests run in the page: window.drawn(x, z, size, res) renders the terrain, the
// pavement, the stairs and the rack pads from straight above into a float target and returns (px, pz) => height (NaN
// where nothing is drawn). Not world.heightAt(): that is what the game believes, and what a test has to check.
// Needs window.__cwru.THREE (dev builds). Use: await page.evaluate(DRAWN).
export const DRAWN = `(() => {
  const c = window.__cwru, T = c.THREE, R = c.render.renderer, root = c.render.scene;
  const mat = new T.ShaderMaterial({ side: T.DoubleSide,
    vertexShader: "varying float h; void main() { vec4 w = modelMatrix * vec4(position, 1.0); h = w.y; gl_Position = projectionMatrix * viewMatrix * w; }",
    fragmentShader: "varying float h; void main() { gl_FragColor = vec4(h, 1.0, 0.0, 1.0); }" });
  const cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 500);
  cam.up.set(0, 0, -1);
  const groups = {};
  c.world.group.children.forEach((g) => (groups[g.name] = g));
  const under = (o, g) => { for (; o; o = o.parent) if (o === g) return true; return false; };
  const ground = (o) => (under(o, groups.ground) && o.name !== "far-field") || (under(o, groups.paths) && o.name !== "street-symbols") || o.name === "stairs-body" || o.name === "rack-pads";
  let rt = null;
  window.drawn = (x, z, size, res, pick = ground) => {
    if (!rt || rt.width !== res) { rt?.dispose(); rt = new T.WebGLRenderTarget(res, res, { type: T.FloatType, minFilter: T.NearestFilter, magFilter: T.NearestFilter }); }
    cam.left = cam.bottom = -size / 2;
    cam.right = cam.top = size / 2;
    cam.updateProjectionMatrix();
    cam.position.set(x, 250, z);
    cam.lookAt(x, 0, z);
    cam.updateMatrixWorld();
    const hid = [];
    root.traverse((o) => { if ((o.isMesh || o.isPoints || o.isSprite || o.isLine) && o.visible && !pick(o)) { o.visible = false; hid.push(o); } });
    const keep = [root.overrideMaterial, root.background, R.getRenderTarget(), R.shadowMap.autoUpdate, R.getClearAlpha()], cc = new T.Color();
    R.getClearColor(cc);
    root.overrideMaterial = mat; root.background = null; R.setClearColor(0, 0); R.shadowMap.autoUpdate = false;
    R.setRenderTarget(rt); R.clear(); R.render(root, cam);
    const buf = new Float32Array(res * res * 4);
    R.readRenderTargetPixels(rt, 0, 0, res, res, buf);
    R.setRenderTarget(keep[2]); R.setClearColor(cc, keep[4]);
    root.overrideMaterial = keep[0]; root.background = keep[1]; R.shadowMap.autoUpdate = keep[3];
    for (const o of hid) o.visible = true;
    return (px, pz) => {
      const i = Math.floor(((px - x + size / 2) / size) * res), j = Math.floor(((z + size / 2 - pz) / size) * res);
      if (i < 0 || j < 0 || i >= res || j >= res) return NaN;
      const k = (j * res + i) * 4;
      return buf[k + 1] > 0.5 ? buf[k] : NaN;
    };
  };
  // How high a wheel's rim is above what is drawn at its closest (negative = it is in the ground), NaN with nothing
  // drawn under it. (x, y, z) = its lowest point, (fx, fz) = the way it rolls, r = its radius.
  window.wheelGap = (at, x, y, z, fx, fz, r) => {
    let g = NaN;
    for (let k = -8; k <= 8; k++) {
      const u = (k / 10) * r, h = at(x + fx * u, z + fz * u);
      if (Number.isNaN(h)) continue;
      const d = y + r - Math.sqrt(r * r - u * u) - h;
      if (!(d >= g)) g = d;
    }
    return g;
  };
})()`;

import {
  Scene,
  OrthographicCamera,
  Mesh,
  MeshLambertMaterial,
  AmbientLight,
  DirectionalLight,
  Group,
  CylinderGeometry,
  IcosahedronGeometry,
  DoubleSide,
} from "three";
import { SVGRenderer } from "three/addons/renderers/SVGRenderer.js";

// Only retain the most recent geometry. No names, account IDs or counts.
let cached;
const landscapes = {
  spring: [0x8da56a, "#cee4dc", "#faf3d6"],
  summer: [0xa3b862, "#addceb", "#fff2c1"],
  autumn: [0xbe915b, "#f1d2b5", "#fff1d8"],
  winter: [0x819d8e, "#c4d6e6", "#f8f8ef"],
};
// Render true 3D geometry once per scene. No WebGL context or animation loop.
export function drawGarden(slot, plants, night, theme = {}, season = "spring") {
  const list = plants.slice(0, 15);
  const key = JSON.stringify([
    list.map(({ type, level, dry }) => [type, level, dry]),
    night,
    season,
    theme.leaves,
    theme.roses,
    theme.crown,
    theme.bloom,
  ]);
  if (cached?.key === key) {
    slot.replaceWith(cached.sky.cloneNode(true));
    return;
  }
  const [ground, top, horizon] = landscapes[season] || landscapes.spring;
  const scene = new Scene(),
    camera = new OrthographicCamera(-7, 7, 3.3, -3.3, 0.1, 80);
  camera.position.set(5, 8, 17);
  camera.lookAt(0, 1, 0);
  const renderer = new SVGRenderer();
  renderer.setSize(980, 462);
  const sky = renderer.domElement;
  sky.setAttribute("role", "img");
  sky.setAttribute("aria-label", "حديقة غِراس ثلاثية الأبعاد");
  const light = new DirectionalLight(0xfff2d7, 1.05);
  light.position.set(-5, 10, 4);
  scene.add(light, new AmbientLight(night ? 0x929dd6 : 0xfffbee, 0.64));
  const pebble = new IcosahedronGeometry(1, 0),
    stem = new CylinderGeometry(0.68, 1, 1, 8);
  function shape(parent, geo, color, x, y, z, w, h, d, angle = 0) {
    const mesh = new Mesh(
      geo,
      new MeshLambertMaterial({ color, side: DoubleSide, flatShading: true }),
    );
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.rotation.z = angle;
    parent.add(mesh);
    return mesh;
  }
  shape(scene, stem, 0x82604b, 0, -0.68, 0, 6.05, 1, 4.8);
  shape(scene, pebble, ground, 0, -0.29, 0, 6.25, 0.55, 4.35);
  for (let i = 0; i < 36; i++) {
    const a = (2 * Math.PI * i) / 36;
    shape(
      scene,
      pebble,
      i % 2 ? 0xd6c69b : 0xf0dfbe,
      5.05 * Math.cos(a),
      -0.12,
      3.23 * Math.sin(a),
      0.36,
      0.2,
      0.26,
    );
  }

  list.forEach(({ type, level, dry }, i) => {
    const g = new Group();
    const row = Math.floor(i / 5),
      cols = Math.min(5, list.length - row * 5);
    g.position.set(
      (i - (cols - 1) / 2 - row * 5) * 1.72,
      0.16,
      row * 1.7 - Math.floor((list.length - 1) / 5) * 0.85,
    );
    scene.add(g);
    shape(g, pebble, 0x788052, 0, 0, 0, 0.65, 0.09, 0.47);
    const h = 0.43 + level * 0.49,
      leaf = dry ? 0xaca16d : theme.leaves || "#547940";
    shape(g, stem, 0x846342, 0, h / 2, 0, 0.105, h, 0.105);
    const palm = type === "palm",
      rose = type === "flower";
    if (level >= 1) {
      for (const side of [-1, 1])
        shape(
          g,
          pebble,
          leaf,
          side * 0.18,
          h * 0.56,
          0,
          0.28,
          0.09,
          0.13,
          side * 0.48,
        );
    }
    if (type === "tree" && level > 0 && theme.crown === "مخروطي") {
      for (let j = 0; j <= level; j++)
        shape(
          g,
          pebble,
          leaf,
          0,
          h * 0.64 + j * 0.31,
          0,
          0.66 - 0.1 * j,
          0.5,
          0.64 - 0.1 * j,
        );
      return;
    }
    const petals = rose && theme.bloom === "مزدوجة" ? 10 : palm ? 7 : 5;
    for (let j = 0; j < petals; j++) {
      const a = (j * 2 * Math.PI) / petals,
        r = level === 0 ? 0.17 : palm ? 0.46 : rose ? 0.19 : 0.32;
      const m = shape(
        g,
        pebble,
        rose && level > 1 && !dry ? theme.roses || "#db826d" : leaf,
        r * Math.cos(a),
        h + (j % 2) * r * 0.43,
        r * Math.sin(a),
        r * 1.45,
        palm ? 0.12 : r * 1.38,
        r * 0.92,
        palm ? -0.28 : 0.33,
      );
      m.rotation.order = "YXZ";
      m.rotation.y = -a;
    }
    if (palm && level === 3)
      for (const side of [-1, 1])
        shape(
          g,
          pebble,
          0xc78941,
          side * 0.17,
          h - 0.19,
          0.14,
          0.12,
          0.21,
          0.11,
          side * 0.18,
        );
    if (level === 3)
      shape(g, pebble, 0xe9bc54, 0, h + 0.28, 0.16, 0.16, 0.16, 0.16);
  });
  renderer.render(scene, camera);
  sky.style.background = night
    ? "linear-gradient(#20374d,#77748c)"
    : `linear-gradient(${top},${horizon})`;
  sky.removeAttribute("height");
  sky.removeAttribute("width");
  cached = { key, sky: sky.cloneNode(true) };
  slot.replaceWith(sky);
}

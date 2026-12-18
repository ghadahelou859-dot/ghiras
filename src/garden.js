import {
  Scene,
  OrthographicCamera,
  PerspectiveCamera,
  Mesh,
  MeshLambertMaterial,
  AmbientLight,
  DirectionalLight,
  Group,
  CylinderGeometry,
  IcosahedronGeometry,
  DoubleSide,
  SphereGeometry,
  TorusGeometry,
  ConeGeometry,
  RingGeometry,
  WebGLRenderer, Color, Fog, CanvasTexture, RepeatWrapping, BoxGeometry, PCFSoftShadowMap, SRGBColorSpace,
} from "three";
import { SVGRenderer } from "three/addons/renderers/SVGRenderer.js";

// Only retain the most recent geometry. No names, account IDs or counts.
let cached, webgl,webglUnavailable=false;
const textures={};
function groundTexture(kind){
 if(textures[kind])return textures[kind];
 const c=document.createElement("canvas");c.width=c.height=256;const ctx=c.getContext("2d");let seed=12345;const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
 ctx.fillStyle=kind==="stone"?"#d1c2a8":"#7e9563";ctx.fillRect(0,0,256,256);
 for(let i=0;i<15000;i++){const v=rand();ctx.fillStyle=kind==="stone"?(v>.5?"#f0e5cd":"#988c78"):(v>.5?"#b4c38b":"#4d6949");ctx.globalAlpha=.18+rand()*.17;ctx.fillRect(rand()*256,rand()*256,1+rand()*4,1+rand()*3);}ctx.globalAlpha=1;
 const t=new CanvasTexture(c);t.colorSpace=SRGBColorSpace;t.wrapS=t.wrapT=RepeatWrapping;t.repeat.set(kind==="stone"?2:6,kind==="stone"?2:6);return textures[kind]=t;
}
const landscapes = {
  spring: [0x90ae80, "#dceaf0", "#f6f3eb"],
  summer: [0xa3b862, "#c4e0e9", "#fff2c1"],
  autumn: [0xbe915b, "#f1d2b5", "#fff1d8"],
  winter: [0x819d8e, "#c4d6e6", "#f8f8ef"],
};
// Render true 3D geometry once per scene. No WebGL context or animation loop.
export function drawGarden(
  slot,
  plants,
  night,
  theme = {},
  season = "spring",
  view = {},
) {
  const angle = ((view.angle || 0) * Math.PI) / 180;
  const zoom = Math.max(0.8, Math.min(1.5, view.zoom || 1));
  const list = plants.slice(0, 15);
  const key = JSON.stringify([
    list.map(({ type, level, dry, species, color, health }) => [
      type,
      level,
      dry,
      species,
      color,
      health,
    ]),
    night,
    season,
    theme.leaves,
    theme.roses,
    theme.crown,
    theme.bloom,
    theme.icon,
    angle,
    zoom,
    view.walk,
    view.x,
    view.z,
    view.yaw,
    view.decor,
    view.focus,
    view.care,
  ]);
  let live=!!view.interactive;
  if(live&&!webgl&&!webglUnavailable){try{webgl=new WebGLRenderer({antialias:true,alpha:false,powerPreference:"low-power"});webgl.setPixelRatio(Math.min(devicePixelRatio||1,1.5));webgl.shadowMap.enabled=true;webgl.shadowMap.type=PCFSoftShadowMap;}catch{live=false;webglUnavailable=true;}}
  if(live&&!webgl)live=false;
  if (!live && cached?.key === key) {
    slot.replaceWith(cached.sky.cloneNode(true));
    return;
  }
  const [ground, top, horizon] = landscapes[season] || landscapes.spring;
  const scene = new Scene(),
    camera = view.walk
      ? new PerspectiveCamera(64, 980 / 462, 0.12, 80)
      : new OrthographicCamera(-7, 7, 3.3, -3.3, 0.1, 80);
  camera.position.set(
    18 * Math.sin(angle + 0.28),
    8.8,
    18 * Math.cos(angle + 0.28),
  );
  camera.zoom = zoom;
  camera.updateProjectionMatrix();
  camera.lookAt(0, 0.8, 0);
  if (view.walk) {
    const x = view.x || 0,
      z = view.z ?? 3.4,
      yaw = ((view.yaw || 0) * Math.PI) / 180;
    camera.position.set(x, 1.35, z);
    camera.lookAt(x + Math.sin(yaw) * 3, 0.85, z - Math.cos(yaw) * 3);
  }
  const renderer = live?webgl:new SVGRenderer();
  if(live){scene.background=new Color(night?"#24384c":top);scene.fog=new Fog(night?"#24384c":top,14,45);}
  renderer.setSize(live?Math.min(980,Math.max(360,slot.parentElement?.clientWidth||700)):980,live?Math.round(Math.min(980,Math.max(360,slot.parentElement?.clientWidth||700))*462/980):462);
  const sky = renderer.domElement;
  sky.setAttribute("role", "img");
  sky.setAttribute("aria-label", "حديقة غِراس ثلاثية الأبعاد");
  const light = new DirectionalLight(0xfff2d7, night ? 0.65 : 1.05);
  light.position.set(-5, 10, 4);
  if(live){light.castShadow=true;light.shadow.mapSize.set(1024,1024);Object.assign(light.shadow.camera,{left:-8,right:8,top:7,bottom:-7,near:.5,far:25});light.shadow.normalBias=.025;}
  scene.add(light, new AmbientLight(night ? 0x929dd6 : 0xfffbee, 0.64));
  const pebble = new IcosahedronGeometry(1, 0),
    crown = new IcosahedronGeometry(1, 1),
    sphere = new SphereGeometry(1, 10, 8),
    stem = new CylinderGeometry(0.68, 1, 1, 8);
  function shape(parent, geo, color, x, y, z, w, h, d, angle = 0) {
    const mesh = new Mesh(
      geo,
      new MeshLambertMaterial({ color, side: DoubleSide, flatShading: !live }),
    );
    mesh.position.set(x, y, z);
    mesh.scale.set(w, h, d);
    mesh.rotation.z = angle;
    if(live){mesh.castShadow=true;mesh.receiveShadow=true;}
    parent.add(mesh);
    return mesh;
  }
  shape(
    scene,
    new CylinderGeometry(1, 0.88, 1, 48),
    0xc4aa86,
    0,
    -0.66,
    0,
    6.1,
    0.75,
    4.45,
  );
  const groundMesh=shape(
    scene,
    new CylinderGeometry(1, 1, 1, 48),
    ground,
    0,
    -0.19,
    0,
    6.14,
    0.22,
    4.5,
  );
  if(live){groundMesh.material.map=groundTexture("grass");groundMesh.material.color.setHex(0xcfd5b6);groundMesh.castShadow=false;}
  const path = new Mesh(
    new TorusGeometry(1, 0.055, 5, 48),
    new MeshLambertMaterial({ color: 0xe6d6ae }),
  );
  path.rotation.x = -Math.PI / 2;
  path.scale.set(5.4, 3.75, 1);
  path.position.y = -0.035;
  scene.add(path);
  if(view.care){
    // Pale, irregular limestone paving; shared geometry bounds draw calls.
    const stoneGeo=new BoxGeometry(1,1,1,1,1,1);
    for(let i=0;i<48;i++){
      const t=i*2*Math.PI/48,mesh=shape(scene,stoneGeo,[0xe7d8bd,0xd7c5aa,0xf1e3cb][i%3],5.2*Math.cos(t),.006,3.55*Math.sin(t),.41,.055,.34);
      mesh.rotation.y=-t+Math.PI/2;mesh.castShadow=false;
      if(live)mesh.material.map=groundTexture("stone");
    }
    if(live)for(let i=0;i<9;i++){const z=3.55-i*.69;const stone=shape(scene,stoneGeo,i%2?0xe6d8c1:0xd9c9b0,0,.025,z,.56,.055,.63);stone.castShadow=false;stone.material.map=groundTexture("stone");}
  }
  // Small decorative pool, independent of achievement counts.
  if (view.decor?.pond !== false) {
    shape(scene, sphere, 0xc8b696, -4.56, 0.02, 0.1, 0.81, 0.12, 0.82);
    shape(scene, sphere, 0x80b7c1, -4.56, 0.1, 0.1, 0.68, 0.05, 0.68);
    const rim = new Mesh(
      new TorusGeometry(0.69, 0.055, 6, 24),
      new MeshLambertMaterial({ color: 0xf5e6cd }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.set(-4.56, 0.13, 0.1);
    scene.add(rim);
    // Ripples and subtle landscaping are independent of recorded dhikr.
    for (const radius of [0.27, 0.47]) {
      const ripple = new Mesh(
        new RingGeometry(radius, radius + 0.022, 24),
        new MeshLambertMaterial({ color: 0xd9ebe7, side: DoubleSide }),
      );
      ripple.rotation.x = -Math.PI / 2;
      ripple.position.set(-4.56, 0.151, 0.1);
      scene.add(ripple);
    }
  }
  if (view.care && view.decor?.bench !== false) {
    const bench = new Group();
    bench.position.set(4.25, 0, 1.1);
    scene.add(bench);
    for (const z of [-0.27, 0.27])
      shape(bench, stem, 0x725e49, 0, 0.2, z, 0.09, 0.4, 0.08);
    for (let j = 0; j < 4; j++)
      shape(
        bench,
        sphere,
        0xb99b75,
        0,
        0.45,
        -0.35 + j * 0.23,
        0.63,
        0.065,
        0.12,
      );
  }
  if (view.care && view.decor?.wildlife !== false) {
    for (let i = 0; i < 3; i++) {
      const x = 2.4 * Math.sin(i * 2.15),
        z = 1.7 * Math.cos(i * 2.15);
      const bird = new Group();
      bird.position.set(x, 2.2 + i * 0.24, z);
      scene.add(bird);
      shape(bird, sphere, 0xeae4d5, 0, 0, 0, 0.13, 0.08, 0.16);
      for (const sign of [-1, 1])
        shape(
          bird,
          pebble,
          0xf8f4e7,
          sign * 0.16,
          0.05,
          0,
          0.2,
          0.035,
          0.1,
          sign * 0.45,
        );
    }
    for (let i = 0; i < 4; i++) {
      const fly = new Group();
      fly.position.set(-2.9 + i * 1.8, 0.7 + (i % 2) * 0.2, 2.1);
      scene.add(fly);
      for (const sign of [-1, 1])
        shape(
          fly,
          sphere,
          [0xd8a36a, 0xa18cb4, 0xe4b2b1, 0xe8ca79][i],
          sign * 0.07,
          0.015,
          0,
          0.085,
          0.025,
          0.1,
          sign * 0.3,
        );
      shape(fly, sphere, 0x574c39, 0, 0, 0, 0.025, 0.03, 0.1);
    }
  }
  for (let i = 0; i < 14; i++) {
    const a = (2 * Math.PI * i) / 14;
    const x = 4.85 * Math.cos(a),
      z = 3.2 * Math.sin(a);
    if (x < -3.8 && Math.abs(z) < 1.0) continue;
    const mat = i % 3 === 0 ? 0xe7cf9d : 0x738e66;
    shape(scene, crown, mat, x, 0.12, z, 0.19, 0.17, 0.17);
    if (i % 3 === 0)
      shape(
        scene,
        sphere,
        theme.roses || "#db826d",
        x,
        0.28,
        z,
        0.085,
        0.075,
        0.085,
      );
  }
  // Pebble stepping stones connect the path and the planting beds.
  for (let i = 0; i < 5; i++)
    shape(
      scene,
      pebble,
      0xd8c8aa,
      0.2 * Math.sin(i),
      -0.035,
      3.25 - i * 0.33,
      0.38,
      0.065,
      0.2,
    );

  if (theme.icon === "🌙") {
    for (const side of [-1, 1]) {
      const x = side * 4.65,
        z = 2;
      shape(scene, stem, 0x765b38, x, 0.43, z, 0.075, 0.84, 0.075);
      shape(scene, sphere, 0xffca67, x, 0.97, z, 0.2, 0.25, 0.2);
      shape(
        scene,
        new ConeGeometry(1, 1, 6),
        0xa88142,
        x,
        1.21,
        z,
        0.25,
        0.25,
        0.25,
      );
    }
  }
  for (let i = 0; i < 36; i++) {
    const a = (2 * Math.PI * i) / 36;
    shape(
      scene,
      pebble,
      i % 2 ? 0xd6c69b : 0xf0dfbe,
      5.79 * Math.cos(a),
      -0.12,
      4.08 * Math.sin(a),
      0.36,
      0.2,
      0.26,
    );
  }

  list.forEach(({ type, level, dry, species, color, health }, i) => {
    const g = new Group();
    const row = Math.floor(i / 5),
      cols = Math.min(5, list.length - row * 5);
    g.position.set(
      (i - (cols - 1) / 2 - row * 5) * 1.72,
      0.16,
      row * 1.7 - Math.floor((list.length - 1) / 5) * 0.85,
    );
    scene.add(g);
    shape(
      g,
      sphere,
      dry ? 0x9a8f62 : 0x719269,
      0.13,
      -0.035,
      0.1,
      0.65,
      0.025,
      0.42,
    );
    shape(g, pebble, dry ? 0x9f9670 : 0x788052, 0, 0, 0, 0.51, 0.075, 0.39);
    const h = 0.31 + level * (type === "palm" ? 0.52 : 0.42),
      leaf = dry
        ? health < 40
          ? 0x8d7853
          : 0xaca16d
        : species==="cherry"? "#d29eac":species==="goldPalm"?"#c1ab62":theme.leaves || "#6c936b";
    if (view.focus === i) {
      const ring = new Mesh(
        new RingGeometry(0.65, 0.69, 32),
        new MeshLambertMaterial({ color: 0xe6bd79, side: DoubleSide }),
      );
      ring.rotation.x = -Math.PI / 2;
      ring.position.y = 0.12;
      g.add(ring);
    }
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
    if (level === 0) {
      for (const side of [-1, 1])
        shape(
          g,
          crown,
          leaf,
          side * 0.13,
          h,
          0,
          0.24,
          0.095,
          0.12,
          side * 0.48,
        );
      return;
    }
    const petals = rose && theme.bloom === "مزدوجة" ? 10 : palm ? 9 : 5;
    for (let j = 0; j < petals; j++) {
      const a = (j * 2 * Math.PI) / petals,
        r = level === 0 ? 0.17 : palm ? 0.46 : rose ? 0.19 : 0.32;
      const m = shape(
        g,
        palm ? crown : sphere,
        rose && level > 1 && !dry ? color || theme.roses || "#db826d" : leaf,
        r * Math.cos(a),
        h + (j % 2) * r * 0.43,
        r * Math.sin(a),
        r * (palm ? 2.05 : 1.45),
        palm ? 0.085 : r * 1.16,
        r * (palm ? 0.5 : 0.92),
        palm ? -0.28 : 0.33,
      );
      m.rotation.order = "YXZ";
      m.rotation.y = -a;
    }
    if (palm && level >= 3)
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
    if (rose && level >= 2)
      shape(g, sphere, 0xe3b866, 0, h + 0.085, 0, 0.13, 0.12, 0.13);
    if (species === "orange" && level >= 3 && !dry) {
      for (let j = 0; j < 5; j++) {
        const a = j * 1.256;
        shape(
          g,
          sphere,
          0xe9a34b,
          0.43 * Math.cos(a),
          h + 0.05,
          0.43 * Math.sin(a),
          0.09,
          0.09,
          0.09,
        );
      }
    }
    if (species === "olive" && level >= 3 && !dry) {
      for (let j = 0; j < 6; j++) {
        const a = j * 1.047;
        shape(
          g,
          sphere,
          0x536743,
          0.4 * Math.cos(a),
          h + 0.12,
          0.4 * Math.sin(a),
          0.06,
          0.085,
          0.06,
        );
      }
    }
    if (type === "tree" && level >= 2)
      shape(
        g,
        crown,
        dry ? 0xb4a46c : 0x92ae73,
        0,
        h + 0.26,
        0,
        0.44,
        0.42,
        0.44,
      );
  });
  renderer.render(scene, camera);
  sky.style.background = night
    ? "linear-gradient(#20374d,#77748c)"
    : `linear-gradient(${top},${horizon})`;
  if(!live){sky.removeAttribute("height");sky.removeAttribute("width");cached={key,sky:sky.cloneNode(true)};}
  if(slot!==sky)slot.replaceWith(sky);
  if(live){const geom=new Set(),mats=new Set();scene.traverse(o=>{if(o.geometry)geom.add(o.geometry);if(o.material)mats.add(o.material);});geom.forEach(g=>g.dispose());mats.forEach(m=>m.dispose());}

}

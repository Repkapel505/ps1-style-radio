// Соседи радио: летают вокруг него сами по себе, поэтому подходят любому корпусу.
import * as THREE from './vendor/three.module.js';

// Плоская фигурка по точкам: сердечко, звезда
export function cutout(points, depth) {
  const shape = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false }).center();
}
export const star = (r) => Array.from({ length: 10 }, (_, i) => {
  const far = i % 2 ? r * 0.45 : r;
  return [Math.sin(i * Math.PI / 5) * far, Math.cos(i * Math.PI / 5) * far];
});

// Стеклянный купол: радиус, высота, во сколько раз он сплюснут вглубь (иначе подставка ляжет на текст), где середина и где дно
export const GLOBE = { r: 1.84, high: 2.4, deep: 0.75, y: -0.3, floor: -0.86 };

export function createPals(mat, scene) {
  const root = new THREE.Group();
  scene.add(root);
  const group = (id) => {
    const g = new THREE.Group();
    g.userData = { part: 'toy', toy: id };
    g.visible = false;
    root.add(g);
    return g;
  };
  const add = (geometry, material, x, y, z, parent) => {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  };

  const ufo = group('ufo');
  add(new THREE.CylinderGeometry(0.13, 0.32, 0.1, 9), mat.metal, 0, 0.05, 0, ufo);
  add(new THREE.CylinderGeometry(0.32, 0.15, 0.09, 9), mat.black, 0, -0.045, 0, ufo);
  add(new THREE.IcosahedronGeometry(0.14, 1), mat.tip, 0, 0.13, 0, ufo);
  for (let i = 0; i < 6; i++) add(new THREE.BoxGeometry(0.06, 0.05, 0.06), mat.yellow, Math.cos(i * Math.PI / 3) * 0.3, 0, Math.sin(i * Math.PI / 3) * 0.3, ufo);

  // Звёзды кружат над радио, когда его потрясли, или всегда, если надеты
  const stars = group('stars');
  const shape = cutout(star(0.15), 0.06);
  const ring = Array.from({ length: 5 }, () => add(shape, mat.yellow, 0, 0, 0, stars));

  const ghost = group('ghost');
  add(new THREE.IcosahedronGeometry(0.2, 1), mat.ghost, 0, 0.14, 0, ghost);
  add(new THREE.CylinderGeometry(0.2, 0.25, 0.3, 8), mat.ghost, 0, 0, 0, ghost);
  for (let i = 0; i < 4; i++) add(new THREE.ConeGeometry(0.09, 0.16, 4).rotateX(Math.PI), mat.ghost, Math.cos(i * Math.PI / 2 + 0.8) * 0.15, -0.2, Math.sin(i * Math.PI / 2 + 0.8) * 0.15, ghost);
  for (const [x, y, h] of [[-0.075, 0.15, 0.1], [0.075, 0.15, 0.1], [0, 0.01, 0.06]]) add(new THREE.BoxGeometry(0.06, h, 0.05), mat.black, x, y, 0.2, ghost);

  // Новогодние: стоят внизу по бокам и вместе с радио не крутятся
  const stand = (id, x, y, z) => {
    const g = group(id);
    g.position.set(x, y, z);
    g.userData.y = y;
    return g;
  };
  const snowman = stand('snowman', -1.42, -0.9, 0.75);
  snowman.rotation.y = 0.3;
  add(new THREE.IcosahedronGeometry(0.23, 1), mat.snow, 0, 0.18, 0, snowman);
  add(new THREE.IcosahedronGeometry(0.17, 1), mat.snow, 0, 0.47, 0, snowman);
  for (const y of [0.42, 0.52]) add(new THREE.BoxGeometry(0.05, 0.05, 0.05), mat.vinyl, 0, y, 0.16, snowman);
  for (const side of [-1, 1]) add(new THREE.BoxGeometry(0.24, 0.035, 0.035), mat.tapeBrown, side * 0.25, 0.53, 0, snowman).rotation.z = side * 0.5;
  const skull = new THREE.Group();
  skull.position.y = 0.7;
  snowman.add(skull);
  add(new THREE.IcosahedronGeometry(0.135, 1), mat.snow, 0, 0, 0, skull);
  add(new THREE.ConeGeometry(0.04, 0.2, 5).rotateX(Math.PI / 2), mat.orange, 0, -0.01, 0.2, skull);
  for (const side of [-1, 1]) add(new THREE.BoxGeometry(0.045, 0.045, 0.04), mat.vinyl, side * 0.06, 0.05, 0.12, skull);
  add(new THREE.CylinderGeometry(0.08, 0.13, 0.15, 7), mat.red, 0, 0.17, 0, skull);

  const mandarin = stand('mandarin', 1.48, -0.9, 0.75);
  add(new THREE.IcosahedronGeometry(0.17, 1).scale(1, 0.82, 1), mat.orange, 0, 0.13, 0, mandarin);
  add(new THREE.IcosahedronGeometry(0.08, 0).scale(1.3, 0.35, 0.7), mat.leaf, 0.07, 0.28, 0, mandarin).rotation.z = 0.4;

  // Снежный шар. Стекло мышь пропускает, поэтому он живёт отдельно от соседей, по которым кликают
  const globe = new THREE.Group();
  globe.visible = false;
  scene.add(globe);
  const dome = new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI * 0.575).scale(GLOBE.r, GLOBE.high, GLOBE.r * GLOBE.deep);
  add(dome, mat.glass, 0, GLOBE.y, 0, globe).renderOrder = 9;
  // Блик: пара светлых полосок по стеклу слева и точка справа
  const shine = (from, to, side, wide) => {
    const steps = 5;
    for (let i = 0; i < steps; i++) {
      const [a, b] = [i, i + 1].map((k) => from + (to - from) * k / steps).map((angle) => [Math.sin(angle) * side * GLOBE.r * 0.9, GLOBE.y + Math.cos(angle) * GLOBE.high * 0.9]);
      add(new THREE.BoxGeometry(Math.hypot(b[0] - a[0], b[1] - a[1]) + 0.02, wide, 0.02), mat.shine, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, 0.75, globe).rotation.z = Math.atan2(b[1] - a[1], b[0] - a[0]);
    }
  };
  shine(0.75, 1.35, -1, 0.06);
  shine(0.5, 0.62, -1, 0.06);
  shine(1.15, 1.3, 1, 0.05);
  const edge = GLOBE.r * Math.sin(Math.PI * 0.575);
  add(new THREE.CylinderGeometry(edge + 0.04, edge + 0.08, 0.1, 16).scale(1, 1, GLOBE.deep), mat.tapeBrown, 0, GLOBE.floor - 0.06, 0, globe);
  add(new THREE.CylinderGeometry(edge - 0.02, edge - 0.02, 0.04, 16).scale(1, 1, GLOBE.deep), mat.snow, 0, GLOBE.floor, 0, globe);

  let pop = 0; // снеговик потерял голову: 1 в начале, 0 голова на месте
  return {
    root,
    // Сильный бас сбивает снеговику голову, она возвращается сама
    scare() { if (pop === 0) pop = 1; },
    holiday(dt, time, worn) {
      snowman.visible = worn.has('snowman');
      mandarin.visible = worn.has('mandarin');
      globe.visible = worn.has('globe');
      pop = Math.max(0, pop - dt / 1.1);
      skull.position.y = 0.7 + Math.sin(pop * Math.PI) * 0.4;
      skull.rotation.set(0, Math.sin(time * 0.9) * 0.3, pop * Math.PI * 2);
    },
    // dizzy: радио потрясли, звёзды видны и без предмета
    move(time, worn, dizzy) {
      ufo.visible = worn.has('ufo');
      ufo.position.set(Math.cos(time * 0.7) * 1.45, 1.15 + Math.sin(time * 1.3) * 0.15, Math.sin(time * 0.7) * 1.1);
      ufo.rotation.set(0, time * 1.5, Math.sin(time * 1.1) * 0.2);
      stars.visible = dizzy || worn.has('stars');
      stars.position.y = 1.12; // выше нельзя: там шапка окна, и мышь до звёзд не достанет
      ring.forEach((mesh, i) => {
        const angle = time * (dizzy ? 4 : 1.2) + i * Math.PI * 0.4;
        mesh.position.set(Math.cos(angle) * 1.1, Math.sin(angle * 2) * 0.06, Math.sin(angle) * 0.8);
        mesh.rotation.y = angle;
      });
      // Призрак прячется за радио и выглядывает то слева, то справа
      ghost.visible = worn.has('ghost');
      ghost.position.set(Math.sin(time * 0.35) * 1.5, 0.75 + Math.sin(time * 1.2) * 0.1, -0.95);
      ghost.rotation.z = -Math.sin(time * 0.35) * 0.25;
    },
  };
}

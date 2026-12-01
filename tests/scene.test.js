import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { PCScene } from '../src/scene.js';
import { buildDetailedPC } from '../src/scene-model.js';
import { initialProducts, defaultBuild } from '../src/catalog.js';

// Geometry checks run without WebGL; they do not replace a browser visual review.
const canvasDocument = { createElement: () => ({ getContext: () => ({ fillRect() {}, beginPath() {}, arc() {}, fill() {} }) }) };
function createView() {
  const view = Object.create(PCScene.prototype);
  Object.assign(view, {
    model: new THREE.Group(), fans: [], leds: [], inspectionPanels: [], openSide: true,
    renderer: { capabilities: { getMaxAnisotropy: () => 1 } },
    label() {},
  });
  return view;
}
const defaults = () => Object.fromEntries(Object.entries(defaultBuild).map(([category, id]) => [category, initialProducts.find(item => item.id === id)]));
function withCanvas(run) {
  const previous = globalThis.document;
  globalThis.document = canvasDocument;
  try { return run(); } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
}
function dispose(view) {
  view.model.traverse(object => {
    object.geometry?.dispose();
    if (object.material) { object.material.alphaMap?.dispose(); object.material.dispose(); }
  });
}

test('Каждая из 136 деталей строится без повреждённой геометрии', () => withCanvas(() => {
  for (const product of initialProducts) {
    const view = createView();
    buildDetailedPC(view, { ...defaults(), [product.category]: product });
    assert.equal(view.model.children.length, 8);
    view.model.traverse(object => {
      const positions = object.geometry?.attributes.position.array;
      if (positions) assert.ok(positions.every(Number.isFinite), product.id);
      if (object.isInstancedMesh) assert.ok(object.instanceMatrix.array.every(Number.isFinite), product.id);
    });
    assert.ok(new THREE.Box3().setFromObject(view.model).max.length() < 10);
    dispose(view);
  }
}));

test('Габариты видеокарты учитывают номинальную длину и выступ крепёжной планки', () => withCanvas(() => {
  for (const gpu of initialProducts.filter(item => item.category === 'gpu')) {
    const view = createView();
    buildDetailedPC(view, { gpu });
    const card = view.model.children[0];
    const length = new THREE.Box3().setFromObject(card).getSize(new THREE.Vector3()).x;
    assert.equal(card.userData.nominalDimensions[0], gpu.specs.length);
    assert.ok(length >= gpu.specs.length / 100 - .01 && length < gpu.specs.length / 100 + .15, `${gpu.id}: ${length}`);
    dispose(view);
  }
}));

test('Провода заканчиваются на разъёмах выбранных компонентов', () => withCanvas(() => {
  const view = createView();
  buildDetailedPC(view, defaults());
  for (const name of ['ATX 24 pin', 'EPS CPU 8 pin', 'GPU power 1', 'CPU fan']) {
    const route = view.cableRoutes.find(item => item.name === name);
    assert.ok(route, name);
    assert.deepEqual(route.points[0], route.from);
    assert.deepEqual(route.points.at(-1), route.to);
    assert.ok(Object.values(view.modelPorts).some(port => port.every((n, i) => n === route.to[i])));
  }
  dispose(view);
}));

test('Осмотр прячет кожух БП, а боковая стенка сохраняет выбранное состояние', () => withCanvas(() => {
  const view = createView();
  buildDetailedPC(view, defaults());
  view.setSide(false);
  assert.equal(view.glass.visible, true);
  view.setInspection(true);
  assert.equal(view.glass.visible, false);
  assert.ok(view.inspectionPanels.every(panel => !panel.visible));
  view.setInspection(false);
  assert.equal(view.glass.visible, true);
  assert.ok(view.inspectionPanels.every(panel => panel.visible));
  dispose(view);
}));

test('Пустая сборка остаётся корректной сценой', () => withCanvas(() => {
  const view = createView();
  buildDetailedPC(view, {});
  assert.equal(view.model.children.length, 0);
}));

test('Режим «только кабели» скрывает детали и возвращает их обратно', () => withCanvas(() => {
  const view = createView();
  const caseGroup = new THREE.Group(); caseGroup.userData.category = 'case'; view.model.add(caseGroup);
  const gpu = new THREE.Group(); gpu.userData.category = 'gpu'; view.model.add(gpu);
  const shell = new THREE.Group(); caseGroup.add(shell);
  const cables = new THREE.Group(); caseGroup.add(cables);
  view.cableGroup = cables; view.cableMode = false;
  assert.equal(view.toggleCables(), true);
  assert.equal(gpu.visible, false);
  assert.equal(shell.visible, false);
  assert.equal(cables.visible, true);
  assert.equal(view.toggleCables(), false);
  assert.equal(gpu.visible, true);
  assert.equal(shell.visible, true);
}));

test('Кулеры строятся по своим архетипам: башня, двухбашенный, низкий профиль, СЖО', () => withCanvas(() => {
  const cases = [
    ['clr-exegate-ex293439rus', 'tower'],
    ['clr-deepcool-ak620', 'tower'],
    ['cooler-id-is-40-xt', 'low'],
    ['cooler-deepcool-le360-v2', 'aio'],
  ];
  for (const [id, kind] of cases) {
    const view = createView();
    const cooler = initialProducts.find(item => item.id === id);
    assert.ok(cooler, id);
    buildDetailedPC(view, { ...defaults(), cooler });
    const group = view.model.children.find(item => item.userData.category === 'cooler');
    assert.equal(group.userData.kind, kind, id);
    const size = new THREE.Box3().setFromObject(group).getSize(new THREE.Vector3());
    assert.ok(size.length() < 10, `${id}: ${size.length()}`);
    assert.ok(size.z > 0, `${id} имеет высоту`);
    dispose(view);
  }
}));

test('Пошаговая сборка идёт от корпуса к накопителю и не запускается дважды', () => withCanvas(() => {
  const view = createView();
  for (const category of ['case', 'motherboard', 'cpu', 'ram', 'cooler', 'gpu', 'psu', 'storage']) {
    const group = new THREE.Group(); group.userData.category = category; view.model.add(group);
  }
  view.stepChip = { classList: { add() {}, remove() {} }, innerHTML: '', textContent: '' };
  assert.equal(view.startAssembly(), true);
  assert.deepEqual(view.assembly.list, ['case', 'motherboard', 'cpu', 'ram', 'cooler', 'gpu', 'psu', 'storage']);
  assert.equal(view.model.children[0].userData.assembly.z, 0, 'корпус стоит на месте');
  assert.ok(view.model.children[1].userData.assembly.z > 0, 'плата подлетает');
  assert.equal(view.startAssembly(), false, 'второй запуск игнорируется');
  for (let frame = 0; frame < 600 && view.assembly; frame++) view.tickAssembly(0.016);
  assert.equal(view.assembly, null);
  assert.ok(view.model.children.every(group => group.scale.x === 1));
}));

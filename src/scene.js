import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { buildDetailedPC } from './scene-model.js';
import { categories } from './catalog.js';

const material = (color, metalness = 0.35, roughness = 0.45) => new THREE.MeshStandardMaterial({ color, metalness, roughness });
const escapeText = value => String(value ?? '').replace(/[&<>"']/g, character => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]));
const categoryName = id => categories.find(category => category.id === id)?.name || id;
const money = value => new Intl.NumberFormat('ru-RU').format(Number(value) || 0);
const ASSEMBLY_ORDER = ['case', 'motherboard', 'cpu', 'ram', 'cooler', 'gpu', 'psu', 'storage'];

export class PCScene {
  constructor(container, onSelect) {
    this.container = container;
    this.onSelect = onSelect;
    this.powered = false;
    this.rgbColor = '#69f2b2';
    this.rgbMode = 'static';
    this.openSide = true;
    this.fans = [];
    this.leds = [];
    this.textureCache = new Map();
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#161c1d');
    this.scene.fog = new THREE.Fog('#161c1d', 17, 33);
    this.camera = new THREE.PerspectiveCamera(36, 1, 0.1, 60);
    this.camera.position.set(6.1, 3.15, 8.6);
    this.renderer = new THREE.WebGLRenderer({ antialias: true, alpha: false });
    // Уровень качества: слабые ноутбуки получают меньше пикселей, теней и свечения.
    const params = new URLSearchParams(location.search);
    const forced = params.get('quality');
    this.quality = (forced === 'low' || forced === 'high') ? forced
      : ((navigator.hardwareConcurrency || 8) <= 4 || (navigator.deviceMemory || 8) <= 4) ? 'low' : 'high';
    const maxRatio = this.quality === 'low' ? 1.25 : (navigator.hardwareConcurrency || 8) <= 4 ? 1.5 : 2;
    this.maxPixelRatio = maxRatio;
    this.renderer.setPixelRatio(Math.min(Math.max(window.devicePixelRatio || 1, 1), maxRatio));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    // Тени пересчитываются только при изменении модели, а не каждый кадр.
    this.renderer.shadowMap.autoUpdate = false;
    this.renderer.shadowMap.needsUpdate = true;
    this.shadowFrames = 8;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.9;
    this.renderer.info.autoReset = false;
    const studio = this.quality === 'low' ? new RoomEnvironment() : this.createStudioEnvironment();
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.environment = pmrem.fromScene(studio, 0.02);
    this.scene.environment = this.environment.texture;
    this.scene.environmentIntensity = this.quality === 'low' ? 0.4 : 0.62;
    studio.dispose?.(); pmrem.dispose();
    container.appendChild(this.renderer.domElement);
    // Screen-space overlays: part captions for the exploded view, the assembly step chip and compatibility warning.
    this.labelsLayer = document.createElement('div');
    this.labelsLayer.className = 'scene-labels';
    this.labelsLayer.setAttribute('aria-hidden', 'true');
    container.appendChild(this.labelsLayer);
    this.stepChip = document.createElement('div');
    this.stepChip.className = 'scene-step';
    this.stepChip.setAttribute('role', 'status');
    container.appendChild(this.stepChip);
    this.warningChip = document.createElement('div');
    this.warningChip.className = 'scene-warning';
    container.appendChild(this.warningChip);
    this.statsEl = null;
    if (new URLSearchParams(location.search).get('stats') === '1') {
      this.statsEl = document.createElement('div');
      this.statsEl.className = 'scene-stats';
      container.appendChild(this.statsEl);
    }
    this.partsRef = null;
    this.labelNodes = [];
    this.assembly = null;
    this.cableMode = false;
    this.cableRestore = null;
    this.onScreen = true;
    this.tabVisible = !document.hidden;
    this.lowQuality = false;
    this.frameTimes = [];
    this.renderer.domElement.setAttribute('aria-label', 'Трёхмерная модель сборки ПК. Перетаскивайте для вращения, прокручивайте для приближения.');
    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.target.set(0, -0.15, 0);
    this.controls.enableDamping = true;
    this.controls.minDistance = 3;
    this.controls.maxPolarAngle = Math.PI * 0.94;
    this.controls.maxDistance = 16;
    this.controls.enablePan = true;
    // Exploded view needs more room: the camera dollies out smoothly instead of clipping parts.
    this.distanceFactor = 1;
    this.distanceTarget = 1;
    this.controls.addEventListener('start', () => { this.distanceFactor = 1; this.distanceTarget = 1; });
    this.exploded = false;
    this.inspectionPanels = [];
    this.scene.add(new THREE.HemisphereLight(0xe4edf3, 0x27383b, 0.9));
    const key = new THREE.DirectionalLight(0xffffff, 2.4);
    key.position.set(3, 7, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(this.quality === 'low' ? 1024 : 2048, this.quality === 'low' ? 1024 : 2048);
    key.shadow.camera.left = -5; key.shadow.camera.right = 5;
    key.shadow.camera.top = 6; key.shadow.camera.bottom = -5;
    key.shadow.normalBias = 0.005;
    key.shadow.bias = -0.00015;
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xb8cedf, 1.4);
    rim.position.set(-5, 3, -4);
    this.scene.add(rim);
    const frontFill = new THREE.DirectionalLight(0xdfece6, 1.5);
    frontFill.position.set(-2, 1, 7);
    this.scene.add(frontFill);
    // Мягкая подсветка внутрь корпуса: детали не тонут в тени под крышей.
    this.innerLight = new THREE.PointLight(0xdff3ea, 1.1, 5.5, 2);
    this.innerLight.position.set(0.1, 1.3, 0.5);
    this.scene.add(this.innerLight);
    this.rgbLight = new THREE.PointLight(this.rgbColor, 0, 6, 2);
    this.rgbLight.position.set(0.3, 0.4, 1);
    this.scene.add(this.rgbLight);
    // Свечение светодиодов: bloom поверх сцены, только когда ПК включён.
    this.composer = null;
    try {
      this.composer = new EffectComposer(this.renderer);
      this.composer.addPass(new RenderPass(this.scene, this.camera));
      this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), 0.25, 0.75, 0.82);
      this.composer.addPass(this.bloom);
      this.composer.setPixelRatio(this.renderer.getPixelRatio());
    } catch { this.composer = null; this.bloom = null; }
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), material('#161c1d', 0.15, 0.8));
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.11;
    floor.receiveShadow = true;
    this.scene.add(floor);
    this.model = new THREE.Group();
    this.scene.add(this.model);
    this.raycaster = new THREE.Raycaster();
    this.pointer = new THREE.Vector2();
    this.down = null;
    this.onPointerDown = event => { this.down = [event.clientX, event.clientY]; };
    this.onPointerUp = event => {
      if (!this.down || Math.hypot(event.clientX - this.down[0], event.clientY - this.down[1]) > 5) return;
      const bounds = this.renderer.domElement.getBoundingClientRect();
      this.pointer.set((event.clientX - bounds.left) / bounds.width * 2 - 1, -(event.clientY - bounds.top) / bounds.height * 2 + 1);
      this.raycaster.setFromCamera(this.pointer, this.camera);
      const hit = this.raycaster.intersectObjects(this.model.children, true).find(item => {
        let object = item.object;
        while (object) { if (object.userData.category) return true; object = object.parent; }
        return false;
      });
      if (!hit) return;
      let object = hit.object;
      while (object && !object.userData.category) object = object.parent;
      if (object) this.onSelect(object.userData.category);
    };
    this.renderer.domElement.addEventListener('pointerdown', this.onPointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.onPointerUp);
    this.observer = new ResizeObserver(() => this.resize());
    this.observer.observe(container);
    // Pause rendering while the scene is scrolled away or the tab is hidden.
    this.screenObserver = typeof IntersectionObserver === 'function'
      ? new IntersectionObserver(entries => { this.onScreen = entries.some(entry => entry.isIntersecting); }, { threshold: 0.02 })
      : null;
    this.screenObserver?.observe(container);
    document.addEventListener('visibilitychange', () => { this.tabVisible = !document.hidden; });
    this.clock = new THREE.Clock();
    this.time = 0;
    this.renderer.setAnimationLoop(() => this.animate());
  }

  box(parent, size, position, mat) {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(...size), mat);
    mesh.position.set(...position);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    parent.add(mesh);
    return mesh;
  }

  cylinder(parent, radius, depth, position, mat, segments = 32) {
    const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, depth, segments), mat);
    mesh.rotation.x = Math.PI / 2;
    mesh.position.set(...position);
    mesh.castShadow = true;
    parent.add(mesh);
    return mesh;
  }

  led() {
    const led = material('#d8e9e0', 0.15, 0.3);
    this.leds.push(led);
    return led;
  }

  fan(parent, position, size, rgb, color = '#292d32', rotationY = 0) {
    const group = new THREE.Group();
    group.position.set(...position);
    group.rotation.y = rotationY;
    parent.add(group);
    const frame = material(color);
    for (const x of [-1, 1]) this.box(group, [size * 0.09, size, 0.1], [x * size * 0.46, 0, 0], frame);
    for (const y of [-1, 1]) this.box(group, [size, size * 0.09, 0.1], [0, y * size * 0.46, 0], frame);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(size * 0.39, size * 0.023, 12, 80), rgb ? this.led() : frame);
    ring.position.z = 0.035;
    group.add(ring);
    const rotor = new THREE.Group();
    group.add(rotor);
    const bladeMat = material(rgb ? '#d5dbe0' : '#30363c', 0.15, 0.58);
    const shape = new THREE.Shape();
    shape.moveTo(size * 0.09, -size * 0.035);
    shape.bezierCurveTo(size * 0.23, -size * 0.11, size * 0.39, -size * 0.04, size * 0.4, size * 0.1);
    shape.bezierCurveTo(size * 0.31, size * 0.16, size * 0.21, size * 0.08, size * 0.09, size * 0.035);
    shape.closePath();
    const bladeGeometry = new THREE.ExtrudeGeometry(shape, { depth: 0.018, bevelEnabled: true, bevelThickness: 0.006, bevelSize: 0.006, bevelSegments: 2, steps: 1, curveSegments: 12 });
    for (let index = 0; index < 9; index++) {
      const blade = new THREE.Mesh(bladeGeometry, bladeMat);
      blade.rotation.z = index / 9 * Math.PI * 2;
      blade.position.z = 0.015;
      rotor.add(blade);
    }
    for (const x of [-1, 1]) for (const y of [-1, 1]) {
      this.cylinder(group, size * 0.025, 0.018, [x * size * 0.435, y * size * 0.435, 0.064], material('#9da4ac'), 12);
    }
    this.cylinder(group, size * 0.11, 0.1, [0, 0, 0.04], frame);
    this.fans.push(rotor);
    return group;
  }

  label(parent, text, width, height, position, color = '#b4bcc0') {
    const canvas = document.createElement('canvas');
    canvas.width = 1024; canvas.height = 256;
    const context = canvas.getContext('2d');
    context.fillStyle = color;
    context.font = `600 ${Math.min(116, 1550 / Math.max(text.length, 1))}px Arial`;
    context.textAlign = 'center'; context.textBaseline = 'middle';
    context.fillText(text, 512, 128);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
    const label = new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false }));
    label.position.set(...position);
    parent.add(label);
    return label;
  }

  textureFor(path, crop) {
    if (!this.textureCache) return null;
    const key = `${path}:${crop || ''}`;
    if (!this.textureCache.has(key)) {
      const texture = new THREE.TextureLoader().load(`${import.meta.env.BASE_URL}${path}`);
      texture.colorSpace = THREE.SRGBColorSpace;
      texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      texture.userData.cached = true;
      if (crop) { texture.offset.set(crop[0], crop[1]); texture.repeat.set(crop[2] - crop[0], crop[3] - crop[1]); }
      this.textureCache.set(key, texture);
    }
    return this.textureCache.get(key);
  }

  component(category) {
    const group = new THREE.Group();
    group.userData.category = category;
    this.model.add(group);
    return group;
  }

  // Студия с софтбоксами: даёт длинные блики на металле и отражения в стекле.
  createStudioEnvironment() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color('#101619');
    const panel = (width, height, depth, position, color, power) => {
      const mesh = new THREE.Mesh(
        new THREE.BoxGeometry(width, height, depth),
        new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(power), side: THREE.DoubleSide }),
      );
      mesh.position.set(...position);
      mesh.lookAt(0, 0, 0);
      scene.add(mesh);
    };
    panel(7, 4.5, 0.4, [-6.5, 3, 5], '#ffffff', 3.2);
    panel(3.5, 5.5, 0.4, [7, 3.5, -4], '#cfe3ff', 2.1);
    panel(9, 1.2, 6, [0, 7, 0], '#ffffff', 1.4);
    panel(12, 3, 0.4, [0, 1.5, -9], '#8fa5b3', 0.7);
    panel(12, 3, 0.4, [0, -0.5, 9], '#9fb2bd', 0.5);
    return scene;
  }

  // Процедурные карты неровностей: шлифованный металл и микрогеометрия пластика.
  detailTextures() {
    if (this._detail) return this._detail;
    const size = 256;
    const make = draw => {
      const canvas = document.createElement('canvas');
      canvas.width = canvas.height = size;
      draw(canvas.getContext('2d'));
      const texture = new THREE.CanvasTexture(canvas);
      texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
      texture.repeat.set(3, 3);
      return texture;
    };
    const rough = make(context => {
      const image = context.createImageData(size, size);
      for (let i = 0; i < image.data.length; i += 4) {
        const value = 120 + Math.random() * 60;
        image.data[i] = image.data[i + 1] = image.data[i + 2] = value;
        image.data[i + 3] = 255;
      }
      context.putImageData(image, 0, 0);
      context.globalAlpha = 0.3;
      context.strokeStyle = '#ffffff';
      for (let y = 0; y < size; y += 2) {
        context.beginPath(); context.moveTo(0, y + Math.random()); context.lineTo(size, y + Math.random()); context.stroke();
      }
    });
    const normal = make(context => {
      const image = context.createImageData(size, size);
      const height = (x, y) => 0.5 + 0.5 * Math.sin(x * 0.7 + Math.cos(y * 0.9));
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const dx = height(x + 1, y) - height(x - 1, y);
        const dy = height(x, y + 1) - height(x, y - 1);
        const index = (y * size + x) * 4;
        image.data[index] = 128 + dx * 90;
        image.data[index + 1] = 128 + dy * 90;
        image.data[index + 2] = 255;
        image.data[index + 3] = 255;
      }
      context.putImageData(image, 0, 0);
    });
    this._detail = { rough, normal };
    return this._detail;
  }

  applyDetailMaps() {
    if (this.quality === 'low') return;
    const { rough, normal } = this.detailTextures();
    this.model.traverse(object => {
      if (!object.isMesh) return;
      const material = object.material;
      if (!material || Array.isArray(material) || !material.isMeshStandardMaterial) return;
      if (material.map || material.alphaMap || material.transparent) return;
      if (material.roughnessMap || material.normalMap) return;
      if (material.metalness > 0.55) {
        material.roughnessMap = rough;
        material.roughness = Math.min(material.roughness, 0.42);
      } else if (material.metalness < 0.2) {
        material.normalMap = normal;
        material.normalScale = new THREE.Vector2(0.18, 0.18);
      } else return;
      material.needsUpdate = true;
    });
  }

  // Мелкие детали не отбрасывают тени: это вдвое сокращает проход теней без видимой разницы.
  pruneShadowCasters() {
    const sphere = new THREE.Sphere();
    this.model.traverse(object => {
      if (!object.isMesh || !object.castShadow) return;
      const material = Array.isArray(object.material) ? object.material[0] : object.material;
      if (material?.map || material?.alphaMap || material?.transparent) { object.castShadow = false; return; }
      if (!object.geometry.boundingSphere) object.geometry.computeBoundingSphere();
      sphere.copy(object.geometry.boundingSphere).applyMatrix4(object.matrixWorld);
      if (sphere.radius < 0.05) object.castShadow = false;
    });
  }

  update(parts) {
    const changed = new Set(Object.keys(parts).filter(category => this.previousParts?.[category] !== parts[category]?.id));
    this.previousParts = Object.fromEntries(Object.entries(parts).map(([category, item]) => [category, item?.id]));
    this.partsRef = parts;
    this.model.traverse(object => {
      object.geometry?.dispose();
      if (object.material) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        materials.forEach(mat => { if (!mat.map?.userData.cached) mat.map?.dispose(); mat.alphaMap?.dispose(); mat.dispose(); });
      }
    });
    this.model.clear();
    this.fans = []; this.leds = []; this.glass = null; this.glassMaterial = null; this.cableGroup = null;
    this.inspectionPanels = [];
    if (this.assembly) this.finishAssembly(false);
    buildDetailedPC(this, parts);
    this.pruneShadowCasters();
    this.applyDetailMaps();
    this.applyInspection();
    this.prepareLabels();
    this.markCompatibility(parts);
    this.installations = [];
    if (!window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      this.model.children.forEach(group => {
        if (changed.has(group.userData.category) && group.userData.category !== 'case') {
          group.position.z = 0.65;
          group.scale.setScalar(0.86);
          this.installations.push({ group, progress: 0 });
        }
      });
    }
    this.setPower(this.powered);
    this.shadowFrames = Math.max(this.shadowFrames || 0, 24);
  }

  // Captions live in the DOM, so they stay crisp and never collide with the 3D geometry.
  prepareLabels() {
    if (!this.labelsLayer) return;
    const parts = this.partsRef || {};
    const order = id => { const index = ASSEMBLY_ORDER.indexOf(id); return index < 0 ? 99 : index; };
    const present = this.model.children.map(group => group.userData.category).filter(Boolean).sort((a, b) => order(a) - order(b));
    this.labelsLayer.innerHTML = `<svg class="scene-leaders" aria-hidden="true"></svg>${present.map(category => {
      const item = parts[category];
      if (!item) return '';
      return `<div class="scene-label" data-category="${category}"><span class="scene-label-cat">${escapeText(categoryName(category))}</span><span class="scene-label-name">${escapeText(item.name)}</span><span class="scene-label-price">${money(item.price)} ₽</span></div>`;
    }).join('')}`;
    this.leaderSvg = this.labelsLayer.querySelector('.scene-leaders');
    this.labelNodes = [...this.labelsLayer.querySelectorAll('.scene-label')];
    this.labelNodes.forEach(node => {
      node.leader = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      node.leader.setAttribute('class', 'scene-leader');
      this.leaderSvg.appendChild(node.leader);
    });
    // Anchor points are computed once: groups only translate, so the offset is enough.
    this.model.children.forEach(group => {
      const category = group.userData.category;
      if (!category || !group.children.length) return;
      const box = new THREE.Box3().setFromObject(group);
      if (box.isEmpty()) return;
      group.userData.anchor = box.getCenter(new THREE.Vector3());
    });
  }

  updateLabels() {
    if (!this.labelNodes?.length || !this.labelsLayer) return;
    const visible = this.exploded && !this.cableMode;
    const width = this.container.clientWidth, height = this.container.clientHeight;
    if (width < 560) { this.labelNodes.forEach(node => this.hideLabel(node)); return; }
    const centerX = width / 2, centerY = height / 2;
    const point = new THREE.Vector3();
    const entries = [];
    this.labelNodes.forEach(node => {
      const group = this.model.children.find(item => item.userData.category === node.dataset.category);
      const anchor = group?.userData.anchor;
      if (!visible || !group || !anchor || !group.visible) { this.hideLabel(node); return; }
      point.copy(anchor).add(group.position).project(this.camera);
      if (point.z > 1) { this.hideLabel(node); return; }
      entries.push({ node, x: (point.x * 0.5 + 0.5) * width, y: (-point.y * 0.5 + 0.5) * height });
    });
    if (!entries.length) return;
    // Two annotation columns keep the model itself unobstructed; leaders connect each caption to its part.
    const columns = { left: [], right: [] };
    entries.forEach(entry => { (entry.x < centerX ? columns.left : columns.right).push(entry); });
    const top = 58, bottom = Math.max(height - 84, 140);
    const layout = (list, x) => {
      list.sort((a, b) => a.y - b.y);
      const step = Math.min(84, (bottom - top) / Math.max(list.length, 1));
      const start = top + (bottom - top - step * list.length) / 2 + step / 2;
      list.forEach((entry, index) => { entry.lx = x; entry.ly = start + step * index; });
    };
    layout(columns.left, Math.min(118, width * 0.24));
    layout(columns.right, Math.max(width - Math.min(300, width * 0.42), width * 0.58));
    entries.forEach(({ node, x, y, lx, ly }) => {
      node.style.transform = `translate(-50%, -50%) translate(${lx.toFixed(1)}px, ${ly.toFixed(1)}px)`;
      node.classList.remove('is-hidden');
      node.leader.setAttribute('d', `M${x.toFixed(1)} ${y.toFixed(1)} L${lx.toFixed(1)} ${ly.toFixed(1)}`);
      node.leader.classList.remove('is-hidden');
    });
  }

  hideLabel(node) {
    node.classList.add('is-hidden');
    node.leader?.classList.add('is-hidden');
  }

  // Board that does not fit the chassis form factor is outlined in red, not just reported in the list.
  markCompatibility(parts) {
    if (!this.warningChip) return;
    const warnings = [];
    const forms = parts.case?.specs?.forms;
    const form = parts.motherboard?.specs?.form;
    if (Array.isArray(forms) && form && !forms.includes(form)) warnings.push(`Плата ${form} не встанет в корпус (${forms.join(' / ')})`);
    const board = this.model.children.find(group => group.userData.category === 'motherboard');
    if (warnings.length && board) {
      const outline = new THREE.Box3Helper(new THREE.Box3().setFromObject(board), new THREE.Color('#ff5b52'));
      outline.userData.keep = true;
      outline.material.depthTest = false; outline.material.transparent = true; outline.material.opacity = 0.95;
      board.add(outline);
      this.warningChip.textContent = warnings[0];
      this.warningChip.classList.add('visible');
    } else {
      this.warningChip.textContent = '';
      this.warningChip.classList.remove('visible');
    }
  }

  startAssembly() {
    const list = ASSEMBLY_ORDER.filter(category => this.model.children.some(group => group.userData.category === category));
    if (this.assembly || !list.length) return false;
    this.exploded = false; this.applyInspection();
    this.installations = [];
    this.model.children.forEach(group => {
      const ready = group.userData.category === list[0];
      group.userData.assembly = ready ? { z: 0, scale: 1 } : { z: 0.9, scale: 0.82 };
    });
    this.assembly = { list, index: 0, phase: 'move', progress: 0, timer: 0 };
    this.stepChip.classList.add('visible');
    this.announceStep();
    return true;
  }

  announceStep() {
    if (!this.assembly || !this.stepChip) return;
    const { list, index } = this.assembly;
    this.stepChip.innerHTML = `<span class="scene-step-count">Шаг ${index + 1} / ${list.length}</span><span class="scene-step-name">${escapeText(categoryName(list[index]))}</span>`;
  }

  tickAssembly(delta) {
    const state = this.assembly;
    if (!state) return;
    this.shadowFrames = Math.max(this.shadowFrames || 0, 2);
    if (state.phase === 'pause') {
      state.timer += delta;
      if (state.timer > 0.22) { state.phase = 'move'; state.progress = 0; state.index += 1; state.timer = 0; this.announceStep(); }
      return;
    }
    state.progress = Math.min(1, state.progress + delta / 0.62);
    const remaining = Math.pow(1 - state.progress, 3);
    const group = this.model.children.find(item => item.userData.category === state.list[state.index]);
    if (group) group.userData.assembly = { z: remaining * 0.95, scale: 1 - remaining * 0.18 };
    if (state.progress < 1) return;
    if (group) group.userData.assembly = { z: 0, scale: 1 };
    if (state.index >= state.list.length - 1) { this.finishAssembly(true); return; }
    state.phase = 'pause'; state.timer = 0;
  }

  finishAssembly(complete) {
    this.model.children.forEach(group => { delete group.userData.assembly; group.scale.setScalar(1); });
    this.assembly = null;
    this.stepChip?.classList.remove('visible');
    if (complete) this.stepChip && (this.stepChip.textContent = '');
  }

  // Cable-only view: everything else is hidden so the routing is readable.
  toggleCables() {
    if (!this.cableGroup) return this.cableMode;
    this.cableMode = !this.cableMode;
    if (this.cableMode) {
      this.cableRestore = new Map();
      this.model.children.forEach(group => {
        this.cableRestore.set(group, group.visible);
        group.visible = group.userData.category === 'case';
      });
      const parent = this.cableGroup.parent;
      parent.children.forEach(child => {
        if (child === this.cableGroup) return;
        this.cableRestore.set(child, child.visible);
        child.visible = false;
      });
      this.cableGroup.visible = true;
    } else if (this.cableRestore) {
      this.cableRestore.forEach((visible, object) => { object.visible = visible; });
      this.cableRestore = null;
    }
    return this.cableMode;
  }

  applyInspection() {
    this.inspectionPanels.forEach(panel => { panel.visible = !this.exploded; });
    if (this.glass) this.glass.visible = !this.openSide && !this.exploded;
  }
  setInspection(enabled) { this.exploded = enabled; this.applyInspection(); this.distanceTarget = enabled ? 1.34 : 1; this.shadowFrames = 48; }
  setPower(powered) { this.powered = powered; }
  setRGB(color, mode) { this.rgbColor = color; this.rgbMode = mode; }
  setSide(open) { this.openSide = open; this.applyInspection(); this.shadowFrames = 12; }
  resetCamera() { this.camera.position.set(6.1, 3.15, 8.6); this.controls.target.set(0, -0.15, 0); this.controls.update(); }
  resize() {
    const { width, height } = this.container.getBoundingClientRect();
    if (!width || !height) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.composer?.setSize(width, height);
  }
  animate() {
    const delta = Math.min(this.clock.getDelta(), 0.05);
    if (!this.onScreen || !this.tabVisible) return;
    this.renderer.info.reset();
    if (this.shadowFrames > 0) { this.renderer.shadowMap.needsUpdate = true; this.shadowFrames -= 1; }
    this.time += delta;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (this.assembly) this.tickAssembly(delta);
    this.installations?.forEach(installation => {
      installation.progress = Math.min(1, installation.progress + delta * 2.5);
      const remaining = Math.pow(1 - installation.progress, 3);
      installation.group.userData.installOffset = remaining * 0.65;
      installation.group.scale.setScalar(1 - remaining * 0.14);
    });
    const offsets = { cooler: [0, 0.35, 1.65], cpu: [0, 0, 0.72], ram: [0.35, 0.12, 0.7], gpu: [0, -0.24, 1.3], storage: [0, -0.1, 0.8], psu: [-0.2, -0.2, 0.65] };
    this.model.children.forEach(group => {
      const target = this.exploded ? (offsets[group.userData.category] || [0, 0, 0]) : [0, 0, 0];
      const amount = reduced ? 1 : 1 - Math.exp(-delta * 8);
      const offset = group.userData.inspectionOffset || (group.userData.inspectionOffset = new THREE.Vector3());
      offset.lerp(new THREE.Vector3(...target), amount);
      group.position.copy(offset);
      group.position.z += group.userData.installOffset || 0;
      const assembly = group.userData.assembly;
      if (assembly) { group.position.z += assembly.z; group.scale.setScalar(assembly.scale); }
    });
    this.updateLabels();
    if (Math.abs(this.distanceTarget - this.distanceFactor) > 0.002) {
      const ratio = this.distanceTarget / this.distanceFactor;
      const applied = Math.pow(ratio, 1 - Math.exp(-delta * 7));
      const offset = this.camera.position.clone().sub(this.controls.target);
      this.camera.position.copy(this.controls.target).add(offset.multiplyScalar(applied));
      this.distanceFactor *= applied;
      if (Math.abs(this.distanceTarget - this.distanceFactor) <= 0.002) this.distanceFactor = this.distanceTarget;
    }
    if (this.powered && !reduced) this.fans.forEach(fan => { fan.rotation.z += delta * 13 * (fan.userData.rotationDirection || -1); });
    const color = new THREE.Color(this.rgbColor);
    if (this.rgbMode === 'rgb' || this.rgbMode === 'rainbow') color.setHSL(reduced ? 0.35 : (this.time * 0.08) % 1, 0.95, 0.5);
    const intensity = this.powered ? (this.rgbMode === 'breathe' && !reduced ? 0.2 + (Math.sin(this.time * 2) + 1) * 0.6 : 1.25) : 0;
    this.leds.forEach((led, index) => {
      const ledColor = color.clone();
      if (this.rgbMode === 'rainbow') ledColor.offsetHSL(index / Math.max(this.leds.length, 1), 0, 0);
      led.emissive.copy(ledColor);
      led.emissiveIntensity = intensity;
      led.color.set(this.powered ? ledColor : '#bdc6c8');
      if (this.powered) led.color.multiplyScalar(0.1);
      led.toneMapped = !this.powered;
    });
    this.rgbLight.color.copy(color);
    this.rgbLight.intensity = this.leds.length ? intensity * 1.6 : 0;
    // The side glass picks up the lighting colour instead of staying inert.
    if (this.glassMaterial) {
      this.glassMaterial.emissive.copy(color);
      this.glassMaterial.emissiveIntensity = this.powered ? intensity * 0.05 : 0;
      this.glassMaterial.envMapIntensity = this.powered ? 1.15 : 0.7;
    }
    this.controls.update();
    if (this.bloom) this.bloom.strength = this.powered ? 0.85 : 0.22;
    if (this.composer) this.composer.render(); else this.renderer.render(this.scene, this.camera);
    this.trackFrameRate(delta);
  }

  // Один раз в полсекунды: FPS, число вызовов отрисовки и треугольников.
  trackFrameRate(delta) {
    if (delta > 0) this.frameTimes.push(delta);
    if (this.frameTimes.length >= 30) {
      const average = this.frameTimes.reduce((sum, value) => sum + value, 0) / this.frameTimes.length;
      this.frameTimes.length = 0;
      this.fps = Math.round(1 / Math.max(average, 0.001));
      const info = this.renderer.info.render;
      this.container.dataset.fps = this.fps;
      this.container.dataset.calls = info.calls;
      this.container.dataset.triangles = info.triangles;
      if (this.statsEl) this.statsEl.textContent = `${this.fps} fps · ${info.calls} draw calls · ${(info.triangles / 1000).toFixed(0)}k tris · ${this.quality}`;
      if (!this.lowQuality && average > 0.032 && !this.frameAdapted) {
        this.frameAdapted = true;
        this.lowQuality = true;
        this.renderer.setPixelRatio(1);
        this.composer?.setPixelRatio(1);
      }
    }
  }
}

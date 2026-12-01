import { expansionProfiles } from './expansion-profiles.js';
// Dimensions below are millimetres, mapped by airflow direction rather than
// the manufacturers' inconsistent L/W labels. Fin-depth is estimated from
// dimension drawings/photos where a separate heatsink depth is not published.
const tower = (height, fanDiameter, fanCount, heatpipes, extra = {}) => ({
  kind: 'tower', height, fanDiameter, fanCount, heatpipes,
  widthY: fanDiameter >= 140 ? 140 : fanDiameter >= 120 ? 120 : fanDiameter >= 92 ? 95 : 88,
  finDepth: fanDiameter >= 120 ? 60 : fanDiameter >= 92 ? 50 : 44,
  depthX: fanDiameter >= 120 ? 92 : 78, depth: 80,
  fins: Math.max(28, Math.round((height - 45) / 2.1)),
  cap: false, offsetX: -4, blades: fanDiameter >= 120 ? 9 : 11,
  style: 'generic', ...extra,
});

export const coolerProfiles = {
  'cooler-ag400': { ...tower(150, 120, 1, 4), fins: 50, finDepth: 57, style: 'matrix', offsetX: -4 },
  'cooler-ag400-white': { ...tower(150, 120, 1, 4), fins: 50, finDepth: 57, style: 'matrix-white', offsetX: -4 },
  'cooler-ak400': { ...tower(155, 120, 1, 4), fins: 54, finDepth: 45, style: 'ak', cap: true, offsetX: -7 },
  'cooler-id-se214xt': { ...tower(150, 120, 1, 4), fins: 45, finDepth: 47, style: 'id-basic', offsetX: -5 },
  'cooler-id-se224xts': { ...tower(151, 120, 1, 4), fins: 55, finDepth: 50, style: 'id-xts', offsetX: -5 },
  'cooler-deepcool-ag200': { ...tower(133, 92, 1, 2), fins: 40, finDepth: 52, widthY: 94, style: 'matrix-small', offsetX: -2 },
  'cooler-deepcool-ak500': { ...tower(158, 120, 1, 5), fins: 56, finDepth: 90, style: 'ak500', cap: true, offsetX: -19 },

  // Размеры вентиляторов и высоты — из карточек магазина (01.12.2026).
  'clr-pccooler-r400': { ...tower(133, 92, 1, 4), style: 'matrix-small', offsetX: -2 },
  'clr-deepcool-ag300': { ...tower(129, 92, 1, 2), style: 'matrix-small', offsetX: -2 },
  'clr-exegate-ex293439rus': { ...tower(145, 60, 1, 4), finDepth: 46, widthY: 90, fins: 46, offsetX: 0, blades: 7, depthX: 70, style: 'server' },
  'clr-deepcool-ak400': { ...tower(155, 120, 1, 4), style: 'ak', cap: true, offsetX: -7 },
  'clr-deepcool-ag400-g2': { ...tower(152, 120, 1, 4), style: 'matrix', offsetX: -4 },
  'clr-id-cooling-se-224-xts': { ...tower(151, 120, 1, 4), style: 'id-xts', offsetX: -5 },
  'clr-bloody-ac-12': { ...tower(154, 120, 1, 4), style: 'bloody', offsetX: -5 },
  'cooler-bloody-ac-12': { ...tower(154, 120, 1, 4), style: 'bloody', offsetX: -5 },
  'cooler-deepcool-ag400-120': { ...tower(150, 120, 1, 4), style: 'matrix', offsetX: -4 },
  'cooler-deepcool-ag300-g2-92': { ...tower(125, 92, 1, 2), style: 'matrix-small', offsetX: -2 },
  'cooler-id-se-214-xt': { ...tower(150, 120, 1, 4), style: 'id-basic', offsetX: -5 },

  // Двухбашенные: два радиатора со смещением и вентилятор между ними.
  'clr-deepcool-ak620': { ...tower(160, 120, 2, 6), style: 'ak', cap: true, dual: true, offsetX: -6 },
  'clr-deepcool-ak620-g2': { ...tower(159, 120, 2, 6), style: 'ak', cap: true, dual: true, offsetX: -6 },
  'clr-deepcool-ag620-g2': { ...tower(159, 120, 2, 6), style: 'matrix', dual: true, offsetX: -6 },
  'clr-deepcool-assassin-iv': { ...tower(164, 140, 3, 7), style: 'assassin', cap: true, dual: true, offsetX: -8 },
  'cooler-id-frozn-a620-pro-se': { ...tower(157, 120, 2, 6), style: 'id-xts', dual: true, offsetX: -6 },

  // Другие архетипы: низкий профиль и СЖО строятся отдельными функциями.
  'cooler-id-is-40-xt': { kind: 'low', height: 47, fanDiameter: 92, fanCount: 1, heatpipes: 4, widthY: 100, finDepth: 95, fins: 18, blades: 9, style: 'id-basic' },
  'cooler-deepcool-le360-v2': { kind: 'aio', radiator: 360, fanDiameter: 120, fanCount: 3, height: 60, heatpipes: 0, widthY: 120, finDepth: 27, style: 'aio' },

  ...expansionProfiles.cooler,
};

export function buildCooler(ctx, part) {
  if (!part) return null;
  const known = coolerProfiles[part.id];
  const p = known || tower(Number(part.specs.height) || 150, 120, 1, Number(part.specs.heatpipes) || 4);
  const group = ctx.component('cooler');
  group.userData.profile = part.id;
  group.userData.kind = p.kind || 'tower';
  group.userData.nominalDimensions = { height: p.height, width: p.widthY || p.width, depth: p.depthX || p.depth };
  if (p.kind === 'aio') return buildAIO(ctx, part, p, group);
  if (p.kind === 'low') return buildLowProfile(ctx, part, p, group);
  return buildTower(ctx, part, p, group);
}

// Контактная плита на крышке процессора и пружинные винты в креплении сокета.
function buildBase(ctx, group, part, cx, cy, contact, nickel) {
  const cpu = ctx.layout.board.cpu;
  ctx.box(group, [36, 40, 3], [cpu.x, cy, contact + 1.5], nickel, 0.7);
  ctx.box(group, [47, 10, 4], [cpu.x, cy, contact + 6], nickel, 0.8);
  const sockets = part.specs?.sockets || [];
  const narrowIlm = sockets.includes('LGA3647') || sockets.includes('LGA2066');
  const span = narrowIlm ? 43 : 30;
  for (const side of [-1, 1]) {
    ctx.box(group, [narrowIlm ? 56 : 52, 8, 3], [cpu.x, cy + side * span, contact - 3], nickel, 1.5);
    for (const x of [-23, 23]) {
      const sx = cpu.x + x, sy = cy + side * span;
      ctx.cylinder(group, 3.4, 4, [sx, sy, contact + 2], nickel, 'z', 20);
      const spring = Array.from({ length: 65 }, (_, i) => {
        const a = i / 64 * Math.PI * 12;
        return [sx + Math.cos(a) * 2.9, sy + Math.sin(a) * 2.9, contact + 4 + i / 64 * 8];
      });
      ctx.tube(group, spring, 0.43, nickel);
      ctx.screw(group, [sx, sy, contact + 13], 'z', 2.7);
    }
  }
}

function finStack(ctx, group, p, cx, cy, from, to, alloy) {
  const spacing = (to - from) / Math.max(p.fins - 1, 1);
  const positions = Array.from({ length: p.fins }, (_, i) => [cx, cy, from + i * spacing]);
  ctx.boxes(group, [p.finDepth, p.widthY, 0.38], positions, alloy);
  // Гребёнка по краям: у AK узкая насечка, у матричных моделей — широкие зубцы.
  const teeth = p.style === 'ak' || p.style === 'ak500' ? 12 : 8;
  for (const side of [-1, 1]) {
    const edge = [];
    for (let i = 0; i < p.fins; i++) for (let n = 0; n < teeth; n++) {
      edge.push([cx + side * (p.finDepth / 2 + (i % 2 ? 0.7 : 0.1)), cy - p.widthY / 2 + 7 + n * ((p.widthY - 14) / (teeth - 1)), from + i * spacing]);
    }
    ctx.boxes(group, [1.2, p.widthY / (teeth + 2), 0.38], edge, alloy);
  }
}

function buildHeatpipes(ctx, group, p, cx, cy, contact, pipeMat, tipMat) {
  for (let i = 0; i < p.heatpipes; i++) {
    const px = (i / Math.max(1, p.heatpipes - 1) - 0.5) * Math.min(36, p.finDepth * 0.67);
    const legY = Math.min(37, p.widthY * 0.29);
    const top = contact + p.height - 2;
    ctx.tube(group, [
      [cx + px, cy - legY, top], [cx + px, cy - legY, contact + 37],
      [cx + px * 0.6, cy - 13, contact + 7], [cx + px * 0.6, cy + 13, contact + 7],
      [cx + px, cy + legY, contact + 37], [cx + px, cy + legY, top],
    ], 2.9, pipeMat);
    if (!p.cap) for (const side of [-1, 1]) {
      ctx.cylinder(group, p.style.startsWith('id') ? 4.1 : 3.3, p.style.startsWith('id') ? 4 : 2, [cx + px, cy + side * legY, top], tipMat, 'z', 20);
    }
  }
}

function buildTower(ctx, part, p, group) {
  const cpu = ctx.layout.board.cpu;
  const cx = cpu.x + (p.offsetX || 0), cy = cpu.y, contact = cpu.z;
  const white = /white|wh\b|бел/i.test(part.id + ' ' + part.name);
  const alloy = ctx.mat(white ? '#e4e6e8' : '#acb1b7', white ? 0.23 : 0.78, 0.36);
  const topAlloy = ctx.mat(white ? '#f0f0ee' : '#b8bec4', white ? 0.2 : 0.82, 0.3);
  const nickel = ctx.mat(white ? '#e4e7e9' : '#a7a9ad', 0.85, 0.28);
  const copper = ctx.mat('#b27b50', 0.82, 0.28);
  const black = ctx.mat('#202428', 0.12, 0.66);
  const frameColor = white ? '#e8e9e6' : '#22272c';
  buildBase(ctx, group, part, cx, cy, contact, nickel);

  const finStart = contact + (p.fanDiameter <= 92 ? 31 : 34);
  const finEnd = contact + p.height - (p.cap ? 5 : 6);
  const dual = Boolean(p.dual);
  const shift = dual ? p.finDepth * 0.58 : 0;
  const stacks = dual ? [-1, 1] : [0];
  for (const side of stacks) finStack(ctx, group, { ...p, finDepth: dual ? p.finDepth * 0.82 : p.finDepth }, cx + side * shift, cy, finStart, finEnd, alloy);
  buildHeatpipes(ctx, group, { ...p, finDepth: dual ? p.finDepth * 0.8 : p.finDepth }, cx, cy, contact, white ? topAlloy : (p.style === 'matrix-small' ? copper : nickel), p.style.startsWith('id') ? black : nickel);

  if (p.cap) {
    for (const side of stacks) {
      ctx.box(group, [p.finDepth + 2.5, p.widthY + 2, 2.3], [cx + side * shift, cy, contact + p.height - 1.15], black, 1.6);
      ctx.label(group, part.brand.toUpperCase(), Math.min(40, p.finDepth * 0.8), 6.2, [cx + side * shift, cy, contact + p.height + 0.25], '#a5b0b4');
    }
  } else if (p.style.startsWith('matrix')) {
    for (const side of stacks) {
      const tiles = [];
      for (let x = 0; x < 5; x++) for (let y = 0; y < 7; y++) if ((x + y) % 2 === 0) tiles.push([cx + side * shift - p.finDepth * 0.4 + x * p.finDepth * 0.2, cy - p.widthY * 0.4 + y * p.widthY * 0.8 / 6, finEnd + 0.3]);
      ctx.boxes(group, [p.finDepth * 0.17, p.widthY * 0.105, 0.35], tiles, topAlloy);
    }
  }

  const fanZ = contact + p.height - p.fanDiameter / 2 - 5;
  const frontStackX = cx + shift;
  const fanX = frontStackX + p.finDepth / 2 + p.fanDiameter * 0.22 + 4;
  const fanDepth = p.fanDiameter >= 120 ? 25 : 20;
  const label = part.brand === 'DeepCool' ? 'DC' : part.brand === 'EXEGATE' ? 'ExeGate' : part.brand === 'BLOODY' ? 'BLOODY' : 'ID';
  ctx.fan(group, [fanX, cy, fanZ], p.fanDiameter, { depth: fanDepth, rgb: Boolean(part.appearance.rgb), color: frameColor, axis: 'x', blades: p.blades, label });
  if (p.fanCount > 1) {
    const secondX = dual ? cx + shift - p.finDepth / 2 - p.fanDiameter * 0.22 - 4 : cx - p.finDepth / 2 - 12.5;
    ctx.fan(group, [secondX, cy, fanZ], p.fanDiameter, { depth: fanDepth, rgb: Boolean(part.appearance.rgb), color: frameColor, axis: 'x', blades: p.blades, label });
  }
  if (p.fanCount > 2) {
    ctx.fan(group, [cx - shift - p.finDepth / 2 - 12.5, cy, fanZ], p.fanDiameter, { depth: fanDepth, rgb: Boolean(part.appearance.rgb), color: frameColor, axis: 'x', blades: p.blades, label });
  }

  // Проволочные клипсы цепляют торец радиатора и проходят через отверстия рамки.
  for (const dir of [-1, 1]) {
    const sy = cy + dir * (p.widthY / 2 + 1.2);
    ctx.tube(group, [[fanX + 10, sy, fanZ - p.fanDiameter * 0.28], [fanX + 8, sy + dir * 2, fanZ - p.fanDiameter * 0.32], [cx + p.finDepth / 2 - 5, sy + dir * 2, fanZ - p.fanDiameter * 0.2], [cx - p.finDepth / 2 + 5, sy, fanZ - p.fanDiameter * 0.12], [cx - p.finDepth / 2 + 5, sy, fanZ + p.fanDiameter * 0.12], [fanX + 8, sy + dir * 2, fanZ + p.fanDiameter * 0.32], [fanX + 10, sy, fanZ + p.fanDiameter * 0.28]], 0.65, nickel);
  }
  const lead = [fanX - 8, cy - p.fanDiameter / 2 + 5, fanZ - p.fanDiameter * 0.31];
  ctx.ports.cpuFanPlug = lead;
  if (part.appearance.rgb) ctx.ports.coolerARGB = [lead[0], lead[1] - 2.5, lead[2] + 2.5];
  return group;
}

// Низкопрофильный кулер: горизонтальный радиатор и вентилятор, дующий вниз.
function buildLowProfile(ctx, part, p, group) {
  const cpu = ctx.layout.board.cpu;
  const cy = cpu.y, contact = cpu.z;
  const alloy = ctx.mat('#b3b8bd', 0.74, 0.34), nickel = ctx.mat('#a7a9ad', 0.85, 0.28);
  const black = ctx.mat('#22272c', 0.10, 0.60);
  buildBase(ctx, group, part, cpu.x, cy, contact, nickel);
  const lift = 16, fanHeight = 13;
  const spacing = (p.height - lift - fanHeight - 5) / Math.max(p.fins - 1, 1);
  const positions = Array.from({ length: p.fins }, (_, i) => [cpu.x, cy, contact + lift + i * spacing]);
  ctx.boxes(group, [p.finDepth, p.widthY, 0.4], positions, alloy);
  for (const side of [-1, 1]) {
    ctx.tube(group, [
      [cpu.x + side * 22, cy - 16, contact + lift + 3], [cpu.x + side * 22, cy - 16, contact + 7],
      [cpu.x + side * 9, cy, contact + 4],
      [cpu.x + side * 22, cy + 16, contact + 7], [cpu.x + side * 22, cy + 16, contact + lift + 3],
    ], 2.6, nickel);
  }
  ctx.fan(group, [cpu.x, cy, contact + p.height - fanHeight / 2 - 2], p.fanDiameter, { depth: fanHeight, rgb: Boolean(part.appearance.rgb), color: '#22272c', axis: 'z', blades: p.blades, label: 'ID' });
  ctx.ports.cpuFanPlug = [cpu.x - 8, cy - p.fanDiameter / 2 + 6, contact + p.height - 6];
  if (part.appearance.rgb) ctx.ports.coolerARGB = [cpu.x + 6, cy - p.fanDiameter / 2 + 2, contact + p.height - 8];
  return group;
}

// СЖО: радиатор 360 мм у передней стенки, помпа на процессоре, два шланга.
function buildAIO(ctx, part, p, group) {
  const cpu = ctx.layout.board.cpu, chassis = ctx.layout.case;
  const nickel = ctx.mat('#a9adb1', 0.86, 0.26);
  const black = ctx.mat('#1c2125', 0.1, 0.62), graphite = ctx.mat('#2b3136', 0.3, 0.5);
  const tubeMat = ctx.mat('#14181b', 0.05, 0.72);
  const rgb = Boolean(part.appearance.rgb);
  const pumpLED = ctx.led();
  const radiatorHeight = Math.min(p.radiator, chassis.top - chassis.shellBase - 30);
  const thickness = 27, radiatorWidth = 120;
  const rx = chassis.front - 46, rz = chassis.shellBase + radiatorHeight / 2;
  ctx.box(group, [thickness, radiatorWidth, radiatorHeight], [rx, 0, rz], graphite, 1.2);
  const fins = [];
  for (let i = 0; i < 24; i++) fins.push([rx, 0, rz - radiatorHeight / 2 + 14 + i * (radiatorHeight - 28) / 23]);
  ctx.boxes(group, [thickness - 8, radiatorWidth - 10, 1.6], fins, nickel);
  for (const y of [-radiatorWidth / 2 + 8, radiatorWidth / 2 - 8]) ctx.box(group, [thickness + 4, 8, radiatorHeight - 12], [rx, y, rz], black, 1.4);
  // Помпа: основание, кольцо подсветки, крышка с логотипом.
  ctx.cylinder(group, 34, 15, [cpu.x, cpu.y, cpu.z + 7.5], graphite, 'z', 48);
  ctx.torus(group, 33, 2.2, [cpu.x, cpu.y, cpu.z + 15.5], pumpLED);
  ctx.cylinder(group, 27, 11, [cpu.x, cpu.y, cpu.z + 21.5], black, 'z', 48);
  ctx.label(group, part.brand.toUpperCase(), 30, 7, [cpu.x, cpu.y, cpu.z + 27.4], rgb ? '#9be9c4' : '#b9c2c6');
  // Патрубки на радиаторе и два шланга к помпе.
  const portZ = rz - radiatorHeight / 2 + 40;
  ctx.cylinder(group, 7, 18, [rx - thickness / 2 - 7, -26, portZ], black, 'x', 24);
  ctx.cylinder(group, 7, 18, [rx - thickness / 2 - 7, 26, portZ], black, 'x', 24);
  ctx.tube(group, [[rx - thickness / 2 - 7, -26, portZ], [rx - 34, -34, portZ + 30], [cpu.x + 34, cpu.y - 26, cpu.z + 42], [cpu.x + 13, cpu.y - 21, cpu.z + 17]], 6.4, tubeMat);
  ctx.tube(group, [[rx - thickness / 2 - 7, 26, portZ], [rx - 30, 26, portZ + 22], [cpu.x + 40, cpu.y + 25, cpu.z + 46], [cpu.x + 15, cpu.y + 20, cpu.z + 17]], 6.4, tubeMat);
  // Три вентилятора перед радиатором: поток идёт от фронта внутрь корпуса.
  const fanZ = rz - radiatorHeight / 2 + 60;
  for (let i = 0; i < p.fanCount; i++) {
    ctx.fan(group, [rx + thickness / 2 + 14, 0, fanZ + i * 120], p.fanDiameter, { depth: 25, rgb, color: '#22272c', axis: 'x', blades: 9, label: 'DC' });
  }
  ctx.ports.cpuFanPlug = [cpu.x - 10, cpu.y - 26, cpu.z + 16];
  if (rgb) ctx.ports.coolerARGB = [cpu.x - 14, cpu.y - 28, cpu.z + 16];
  return group;
}

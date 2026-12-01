export function selectedProducts(build, products) {
  return Object.fromEntries(Object.entries(build).map(([category, id]) => [
    category, products.find(product => product.id === id && product.category === category && product.active !== false) || null,
  ]));
}

export function totalPrice(parts) {
  return Object.values(parts).reduce((total, item) => total + (Number(item?.price) || 0), 0);
}

export function estimatedPower(parts) {
  return Object.values(parts).reduce((sum, item) => sum + (Number(item?.specs?.tdp) || 0), 45);
}

// Доли бюджета по категориям: так подбор не отдаёт всю сумму одной детали.
const BUDGET_SHARES = [
  ['gpu', 0.42], ['cpu', 0.2], ['motherboard', 0.12], ['ram', 0.1],
  ['storage', 0.1], ['psu', 0.1], ['case', 0.1], ['cooler', 0.07],
];

// Для части категорий цена — плохой показатель качества: память и накопители выбираем по объёму.
const BY_PRICE = (a, b) => (Number(b.price) || 0) - (Number(a.price) || 0);
const CHEAPER = (a, b) => (Number(a.price) || 0) - (Number(b.price) || 0);
const storageRank = item => (item.specs.interface === 'M.2 NVMe' ? 2 : (item.specs.rpm ? 0 : 1));
const BETTER = {
  ram: (a, b) => (b.specs.capacity || 0) - (a.specs.capacity || 0) || CHEAPER(a, b),
  storage: (a, b) => storageRank(b) - storageRank(a) || (b.specs.capacity || 0) - (a.specs.capacity || 0) || (b.specs.read || 0) - (a.specs.read || 0) || CHEAPER(a, b),
  psu: (a, b) => (b.specs.watts || 0) - (a.specs.watts || 0) || CHEAPER(a, b),
  cooler: (a, b) => (b.specs.cooling_watts || 0) - (a.specs.cooling_watts || 0) || CHEAPER(a, b),
};

export function pickByBudget(products, budget) {
  const order = ['case', 'motherboard', 'cpu', 'cooler', 'ram', 'gpu', 'psu', 'storage'];
  const pool = products.filter(item => item.active !== false);
  const chosen = {};
  const priceOf = id => Number(pool.find(item => item.id === id)?.price) || 0;
  const trial = (category, id) => checkCompatibility(selectedProducts({ ...chosen, [category]: id }, products));

  // Самая дешёвая совместимая основа.
  for (const category of order) {
    const options = pool.filter(item => item.category === category).sort((a, b) => a.price - b.price);
    const pick = options.find(item => trial(category, item.id).length === 0);
    if (!pick) return null;
    chosen[category] = pick.id;
  }
  let spent = order.reduce((sum, category) => sum + priceOf(chosen[category]), 0);
  if (spent > budget) return null;

  // Каждая категория получает свою долю бюджета и берёт лучшее, что в неё влезает.
  for (const [category, share] of BUDGET_SHARES) {
    const current = priceOf(chosen[category]);
    const cap = Math.min(budget * share, budget - (spent - current));
    const best = pool
      .filter(item => item.category === category && (Number(item.price) || 0) <= cap)
      .sort(BETTER[category] || BY_PRICE)
      .find(item => item.id === chosen[category] || trial(category, item.id).length === 0);
    if (best && best.id !== chosen[category]) {
      spent += best.price - current;
      chosen[category] = best.id;
    }
  }

  // Остаток бюджета делим по категориям: видеокарта не должна съесть всё.
  const LIMITS = { gpu: 0.5, cpu: 0.22, ram: 0.12, storage: 0.12, cooler: 0.08, case: 0.12, psu: 0.12 };
  const spendLeftover = () => {
    for (const category of ['gpu', 'cpu', 'ram', 'storage', 'cooler', 'case', 'psu']) {
      const spare = budget - spent;
      if (spare <= 0) return;
      const current = priceOf(chosen[category]);
      const limit = budget * (LIMITS[category] || 1);
      const best = pool
        .filter(item => item.category === category && (Number(item.price) || 0) <= limit && (Number(item.price) || 0) - current <= spare)
        .sort(BETTER[category] || BY_PRICE)
        .find(item => item.id === chosen[category] || trial(category, item.id).length === 0);
      if (best && best.id !== chosen[category]) {
        spent += best.price - current;
        chosen[category] = best.id;
      }
    }
  };
  // Смена платформы целиком: процессор, плата и память меняются только вместе.
  const platformCost = priceOf(chosen.motherboard) + priceOf(chosen.cpu) + priceOf(chosen.ram);
  const platformScore = (board, cpu, ram) => (cpu.specs.cores || 4) * 30 + (ram.specs.capacity || 8) * 5 + (Number(board.price) || 0) / 2000;
  let bestBundle = null;
  let bestScore = platformScore(
    { price: platformCost },
    { specs: { cores: pool.find(item => item.id === chosen.cpu)?.specs?.cores || 4 } },
    { specs: { capacity: pool.find(item => item.id === chosen.ram)?.specs?.capacity || 8 } },
  );
  for (const board of pool.filter(item => item.category === 'motherboard')) {
    for (const cpu of pool.filter(item => item.category === 'cpu' && item.specs.socket === board.specs.socket)) {
      for (const ram of pool.filter(item => item.category === 'ram' && item.specs.memory === board.specs.memory)) {
        const cost = (Number(board.price) || 0) + (Number(cpu.price) || 0) + (Number(ram.price) || 0);
        const reserve = Math.max(0, budget * 0.45 - priceOf(chosen.gpu));
        if (cost > budget - (spent - platformCost) - reserve) continue;
        const score = platformScore(board, cpu, ram);
        if (score <= bestScore) continue;
        if (checkCompatibility(selectedProducts({ ...chosen, motherboard: board.id, cpu: cpu.id, ram: ram.id }, products)).length) continue;
        bestBundle = { board, cpu, ram, cost };
        bestScore = score;
      }
    }
  }
  if (bestBundle) {
    chosen.motherboard = bestBundle.board.id;
    chosen.cpu = bestBundle.cpu.id;
    chosen.ram = bestBundle.ram.id;
    spent += bestBundle.cost - platformCost;
  }
  spendLeftover();
  spendLeftover();
  return chosen;
}

export function checkCompatibility(parts) {
  const { cpu, motherboard, ram, gpu, psu, cooler, storage } = parts;
  const chassis = parts.case;
  const issues = [];
  if (cpu && motherboard && cpu.specs.socket !== motherboard.specs.socket) issues.push('Сокеты процессора и материнской платы различаются.');
  if (ram && motherboard && ram.specs.memory !== motherboard.specs.memory) issues.push('Тип памяти не подходит материнской плате.');
  if (ram && motherboard && ram.specs.sticks > motherboard.specs.ram_slots) issues.push('На плате недостаточно слотов для модулей памяти.');
  if (chassis && motherboard && !chassis.specs.forms.includes(motherboard.specs.form)) issues.push('Формат материнской платы не подходит корпусу.');
  if (chassis && gpu && Number.isFinite(gpu.specs.length) && gpu.specs.length > chassis.specs.max_gpu) issues.push('Видеокарта длиннее допустимого для корпуса.');
  if (cpu && cooler && !cooler.specs.sockets.includes(cpu.specs.socket)) issues.push('Крепление кулера не подходит сокету процессора.');
  if (chassis && cooler && cooler.specs.height > chassis.specs.max_cooler) issues.push('Кулер выше допустимого для корпуса.');
  if (cpu && cooler && cpu.specs.tdp > cooler.specs.cooling_watts) issues.push('Расчётной мощности охлаждения недостаточно для процессора.');
  if (chassis && psu && chassis.specs.psu_form !== psu.specs.form) issues.push('Формат блока питания не подходит корпусу.');
  if (chassis && psu && chassis.specs.max_psu && Number.isFinite(psu.specs.length) && psu.specs.length > chassis.specs.max_psu) issues.push('Блок питания длиннее, чем допускает корпус.');
  if (psu && psu.specs.watts < Math.ceil(estimatedPower(parts) * 1.3)) issues.push('Рекомендуется более мощный блок питания с запасом 30%.');
  if (storage && motherboard) {
    if (storage.specs.interface === 'M.2 NVMe' && !(motherboard.specs.m2_slots > 0)) issues.push('У платы нет слота M.2 для этого накопителя.');
    if (storage.specs.interface === 'SATA' && !(motherboard.specs.sata_ports > 0)) issues.push('У платы нет портов SATA для этого накопителя.');
  }
  // Процессор без встроенной графики (суффикс F/KF) требует дискретной видеокарты.
  if (cpu && !gpu && /\b\d{4,5}(F|KF)\b/i.test(cpu.name)) issues.push('У процессора нет встроенной графики — нужна видеокарта.');
  // Видеокарта занимает несколько слотов расширения: считаем по толщине.
  if (chassis && gpu) {
    const slots = chassis.specs.slots ?? (chassis.specs.forms?.includes('ATX') ? 7 : 4);
    const thickness = Number(gpu.specs.thickness) || (gpu.specs.tdp >= 250 ? 55 : 45);
    if (Math.ceil(thickness / 20.32) > slots) issues.push('Видеокарта толще, чем позволяют слоты корпуса.');
  }
  // 16-pin питание требует блока питания с соответствующим кабелем и запасом.
  if (gpu && psu && gpu.specs.tdp >= 300 && psu.specs.watts < 750) issues.push('Для 16-pin питания видеокарты нужен блок питания от 750 Вт с кабелем 12V-2x6.');
  // Процессор может поддерживать один тип памяти (например, только DDR4), а плата — другой.
  if (cpu && motherboard && cpu.specs.memory && motherboard.specs.memory) {
    const supported = String(cpu.specs.memory).split('/').map(item => item.trim());
    if (!supported.includes(motherboard.specs.memory)) issues.push('Память материнской платы не поддерживается процессором.');
  }
  return issues;
}

import test from 'node:test';
import assert from 'node:assert/strict';
import { initialProducts, defaultBuild } from '../src/catalog.js';
import { selectedProducts, totalPrice, checkCompatibility, pickByBudget } from '../src/build.js';

test('Начальная конфигурация содержит восемь совместимых деталей', () => {
  const parts = selectedProducts(defaultBuild, initialProducts);
  assert.equal(Object.values(parts).filter(Boolean).length, 8);
  assert.deepEqual(checkCompatibility(parts), []);
  assert.equal(totalPrice(parts), 104420);
});

test('Замена процессора обнаруживает несовместимый сокет', () => {
  const parts = selectedProducts({ ...defaultBuild, cpu: 'cpu-i5-12400f' }, initialProducts);
  assert.ok(checkCompatibility(parts).some(issue => issue.includes('Сокеты')));
});

test('Фильтр замечает поколение памяти', () => {
  const parts = selectedProducts({ ...defaultBuild, ram: 'ram-kingston-ddr4' }, initialProducts);
  assert.ok(checkCompatibility(parts).some(issue => issue.includes('Тип памяти')));
});

test('Скрытые, удалённые и подставленные в чужую категорию товары исключаются', () => {
  const products = initialProducts.map(item => item.id === defaultBuild.gpu ? { ...item, active: false } : item);
  const parts = selectedProducts({ ...defaultBuild, cpu: defaultBuild.ram, storage: 'missing' }, products);
  assert.equal(parts.cpu, null);
  assert.equal(parts.gpu, null);
  assert.equal(parts.storage, null);
  assert.ok(Number.isFinite(totalPrice(parts)));
});

test('Превышение габаритов и мощности обнаруживается одновременно', () => {
  const parts = selectedProducts(defaultBuild, initialProducts);
  const modified = { ...parts, gpu: { ...parts.gpu, specs: { ...parts.gpu.specs, length: 500, tdp: 700 } } };
  const issues = checkCompatibility(modified);
  assert.ok(issues.some(issue => issue.includes('длиннее')));
  assert.ok(issues.some(issue => issue.includes('более мощный')));
});

test('Длина блока питания проверяется по ограничению корпуса', () => {
  const parts = selectedProducts(defaultBuild, initialProducts);
  const chassis = { ...parts.case, specs: { ...parts.case.specs, max_psu: 140 } };
  const psu = { ...parts.psu, specs: { ...parts.psu.specs, length: 180 } };
  assert.ok(checkCompatibility({ ...parts, case: chassis, psu }).some(issue => issue.includes('длиннее, чем допускает корпус')));
  const fits = { ...psu, specs: { ...psu.specs, length: 140 } };
  assert.ok(!checkCompatibility({ ...parts, case: chassis, psu: fits }).some(issue => issue.includes('длиннее, чем допускает')));
});

test('Накопитель проверяется на наличие нужного разъёма у платы', () => {
  const parts = selectedProducts(defaultBuild, initialProducts);
  const sata = { ...parts.storage, specs: { ...parts.storage.specs, interface: 'SATA' } };
  const board = { ...parts.motherboard, specs: { ...parts.motherboard.specs, sata_ports: 0 } };
  assert.ok(checkCompatibility({ ...parts, storage: sata, motherboard: board }).some(issue => issue.includes('портов SATA')));
  const nvme = { ...parts.storage, specs: { ...parts.storage.specs, interface: 'M.2 NVMe' } };
  const noM2 = { ...parts.motherboard, specs: { ...parts.motherboard.specs, m2_slots: 0 } };
  assert.ok(checkCompatibility({ ...parts, storage: nvme, motherboard: noM2 }).some(issue => issue.includes('слота M.2')));
});

test('Тип памяти сверяется и с процессором, а не только с платой', () => {
  const parts = selectedProducts(defaultBuild, initialProducts);
  const cpu = { ...parts.cpu, specs: { ...parts.cpu.specs, memory: 'DDR5' } };
  const board = { ...parts.motherboard, specs: { ...parts.motherboard.specs, memory: 'DDR4' } };
  const ram = { ...parts.ram, specs: { ...parts.ram.specs, memory: 'DDR4' } };
  assert.ok(checkCompatibility({ ...parts, cpu, motherboard: board, ram }).some(issue => issue.includes('не поддерживается процессором')));
});

test('Процессор без графики требует видеокарты', () => {
  const parts = selectedProducts(defaultBuild, initialProducts);
  const cpu = { ...parts.cpu, name: 'Intel Core i5-12400F', specs: { ...parts.cpu.specs, socket: 'LGA1700' } };
  const board = { ...parts.motherboard, specs: { ...parts.motherboard.specs, socket: 'LGA1700' } };
  assert.ok(checkCompatibility({ ...parts, cpu, motherboard: board, gpu: null }).some(issue => issue.includes('встроенной графики')));
  assert.ok(!checkCompatibility({ ...parts, cpu, motherboard: board }).some(issue => issue.includes('встроенной графики')));
});

test('16-pin видеокарта требует запаса по мощности блока питания', () => {
  const parts = selectedProducts(defaultBuild, initialProducts);
  const gpu = { ...parts.gpu, specs: { ...parts.gpu.specs, tdp: 320 } };
  const weak = { ...parts.psu, specs: { ...parts.psu.specs, watts: 650, tdp: 650 } };
  assert.ok(checkCompatibility({ ...parts, gpu, psu: weak }).some(issue => issue.includes('16-pin')));
  const strong = { ...parts.psu, specs: { ...parts.psu.specs, watts: 850, tdp: 850 } };
  assert.ok(!checkCompatibility({ ...parts, gpu, psu: strong }).some(issue => issue.includes('16-pin')));
});

test('Толщина видеокарты сверяется со слотами корпуса', () => {
  const parts = selectedProducts(defaultBuild, initialProducts);
  const chassis = { ...parts.case, specs: { ...parts.case.specs, slots: 4 } };
  const thick = { ...parts.gpu, specs: { ...parts.gpu.specs, thickness: 90 } };
  assert.ok(checkCompatibility({ ...parts, case: chassis, gpu: thick }).some(issue => issue.includes('слоты корпуса')));
  const thin = { ...parts.gpu, specs: { ...parts.gpu.specs, thickness: 40 } };
  assert.ok(!checkCompatibility({ ...parts, case: chassis, gpu: thin }).some(issue => issue.includes('слоты корпуса')));
});

test('Подбор по бюджету укладывается в сумму и остаётся совместимым', () => {
  for (const budget of [80000, 150000, 250000]) {
    const build = pickByBudget(initialProducts, budget);
    assert.ok(build, `на ${budget} ₽ должно находиться решение`);
    const parts = selectedProducts(build, initialProducts);
    assert.equal(Object.values(parts).filter(Boolean).length, 8);
    assert.deepEqual(checkCompatibility(parts), []);
    assert.ok(totalPrice(parts) <= budget, `${totalPrice(parts)} > ${budget}`);
  }
  assert.equal(pickByBudget(initialProducts, 5000), null);
});

test('Новые ATX-корпуса принимают ATX-платы из того же каталога', () => {
  const atxCase = initialProducts.find(item => item.id === 'case-zalman-t8');
  const atxBoard = initialProducts.find(item => item.id === 'mb-msi-mag-b550-tomahawk');
  assert.ok(atxCase && atxBoard);
  assert.ok(atxCase.specs.forms.includes(atxBoard.specs.form));
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { categories, initialProducts } from '../src/catalog.js';
import { additionalProducts } from '../src/catalog-expansion.js';
import { catalogExpansion80 } from '../src/catalog-expansion-80.js';
import { catalogExpansion2 } from '../src/catalog-expansion-2.js';
import { productImages } from '../src/product-images.js';

test('Каталог собран из четырёх наборов без дублей идентификаторов', () => {
  assert.equal(additionalProducts.length, 32);
  assert.equal(catalogExpansion80.length, 76);
  assert.equal(catalogExpansion2.length, 48);
  assert.equal(initialProducts.length, 180);
  assert.equal(new Set(initialProducts.map(item => item.id)).size, 180);
  for (const category of categories) {
    assert.ok(initialProducts.filter(item => item.category === category.id).length >= 17, category.id);
    assert.equal(additionalProducts.filter(item => item.category === category.id).length, 4, category.id);
  }
});

test('Расширение 80 содержит по десять товаров, кроме плат со снятыми с продажи моделями', async () => {
  assert.equal(catalogExpansion80.length,76);
  for(const category of categories) {
    const expected = category.id === 'motherboard' ? 6 : 10;
    assert.equal(catalogExpansion80.filter(p=>p.category===category.id).length,expected,category.id);
  }
  for(const item of catalogExpansion80) {
    assert.ok(item.name && item.brand && item.description && item.specs && item.appearance,item.id);
    assert.ok(item.price>=0);
    if(item.category==='case')assert.ok(Array.isArray(item.specs.forms) && item.specs.max_gpu>0 && item.specs.max_cooler>0,item.id);
    if(item.category==='cooler')assert.ok(Array.isArray(item.specs.sockets) && item.specs.height>0,item.id);
    const photo=productImages[item.id]; assert.ok(photo?.checked_at,item.id);
    assert.equal(photo.source,item.source_url,item.id);
    const content=await readFile(new URL(`../public/${photo.path}`,import.meta.url));
    assert.equal(content.toString('ascii',0,4),'RIFF',item.id);
    assert.equal(content.toString('ascii',8,12),'WEBP',item.id);
    assert.ok(content.length>1000,item.id);
  }
});

test('У всех новых товаров есть реальные файлы фотографий с источником Ситилинка', async () => {
  for (const item of [...additionalProducts, ...catalogExpansion2]) {
    const photo = productImages[item.id];
    assert.ok(photo, item.id);
    assert.equal(photo.source, item.source_url);
    assert.equal(new URL(photo.source).hostname, 'www.citilink.ru');
    assert.equal(new URL(photo.image_url).hostname, 'cdn.citilink.ru');
    assert.ok(photo.checked_at);
    const content = await readFile(new URL(`../public/${photo.path}`, import.meta.url));
    assert.equal(content.toString('ascii', 0, 4), 'RIFF', item.id);
    assert.equal(content.toString('ascii', 8, 12), 'WEBP', item.id);
    assert.ok(content.length > 1000, item.id);
  }
});

test('Новый импорт 48 товаров пришёл из карточек Ситилинка с полными характеристиками', () => {
  const ids = new Set(initialProducts.map(item => item.id));
  for (const item of catalogExpansion2) {
    assert.ok(ids.has(item.id), item.id);
    assert.equal(new URL(item.source_url).hostname, 'www.citilink.ru', item.id);
    assert.ok(item.price > 0 && item.price < 2000000, item.id);
    assert.ok(item.description.length > 30, item.id);
    const spec = item.specs;
    if (item.category === 'gpu') assert.ok(spec.vram > 0 && spec.tdp > 0 && spec.length >= 200, item.id);
    if (item.category === 'case') assert.ok(Array.isArray(spec.forms) && spec.forms.includes('ATX') && spec.max_gpu > 0, item.id);
    if (item.category === 'ram') assert.ok(spec.capacity > 0 && spec.sticks > 0 && /DDR[45]/.test(spec.memory), item.id);
    if (item.category === 'cooler') assert.ok(spec.sockets.length >= 2 && spec.height > 0 && spec.cooling_watts > 0, item.id);
    if (item.category === 'storage') assert.ok(spec.capacity > 0 && ['M.2 NVMe', 'SATA'].includes(spec.interface), item.id);
    if (item.category === 'psu') assert.ok(spec.watts >= 450 && spec.form === 'ATX', item.id);
    if (item.category === 'motherboard') assert.ok(spec.socket && spec.memory && spec.form && spec.ram_slots > 0, item.id);
  }
});

test('В каталоге появились ATX-корпуса и видеокарты начиная с RTX 2060', () => {
  const cases = initialProducts.filter(item => item.category === 'case');
  assert.ok(cases.filter(item => item.specs.forms.includes('ATX')).length >= 12);
  const gpus = initialProducts.filter(item => item.category === 'gpu').map(item => item.name.toUpperCase());
  for (const model of ['RTX 2060', 'RTX 3070', 'RTX 5060', 'RTX 5070', 'RTX 5080', 'RX 9070']) {
    assert.ok(gpus.some(name => name.includes(model)), model);
  }
});

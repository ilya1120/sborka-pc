import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { categories, initialProducts } from '../src/catalog.js';
import { additionalProducts } from '../src/catalog-expansion.js';
import { catalogExpansion80 } from '../src/catalog-expansion-80.js';
import { productImages } from '../src/product-images.js';

test('Предыдущее расширение сохранено, новый каталог содержит по 17 товаров в категории', () => {
  assert.equal(additionalProducts.length, 32);
  assert.equal(initialProducts.length, 136);
  assert.equal(new Set(initialProducts.map(item => item.id)).size, 136);
  for (const category of categories) {
    assert.equal(additionalProducts.filter(item => item.category === category.id).length, 4, category.id);
    assert.equal(initialProducts.filter(item => item.category === category.id).length, 17, category.id);
  }
});

test('Новое расширение добавляет ровно по 10 совместимых со схемой товаров с фотографиями', async () => {
  assert.equal(catalogExpansion80.length,80);
  for(const category of categories) assert.equal(catalogExpansion80.filter(p=>p.category===category.id).length,10,category.id);
  for(const item of catalogExpansion80) {
    assert.ok(item.name && item.brand && item.description && item.specs && item.appearance,item.id);
    assert.equal(item.price_source,'demo'); assert.ok(item.price>=0);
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
  for (const item of additionalProducts) {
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
    assert.equal(item.price_source, 'demo');
  }
});

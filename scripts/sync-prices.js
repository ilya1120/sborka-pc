// Сверяет цены каталога с карточками магазинов и складывает результат в src/prices.json.
// Запуск: node scripts/sync-prices.js [--limit N] [--only id1,id2]
import { readFile, writeFile } from 'node:fs/promises';
import { initialProducts } from '../src/catalog.js';

const USER_AGENT = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36';
const PRICES_FILE = new URL('../src/prices.json', import.meta.url);
const args = process.argv.slice(2);
const limitIndex = args.indexOf('--limit');
const limit = limitIndex >= 0 ? Number(args[limitIndex + 1]) : Infinity;
const onlyIndex = args.indexOf('--only');
const only = onlyIndex >= 0 ? new Set(args[onlyIndex + 1].split(',')) : null;

export function parseCitilinkProduct(html) {
  const block = html.match(/<script id="__NEXT_DATA__" type="application\/json">([\s\S]*?)<\/script>/);
  if (!block) throw new Error('нет __NEXT_DATA__');
  const base = JSON.parse(block[1])?.props?.initialState?.productPage?.productHeader?.payload?.productBase;
  if (!base) throw new Error('нет данных товара');
  const price = Number(base?.price?.current);
  if (!Number.isFinite(price) || price <= 0) throw new Error('цена не найдена');
  const image = base.images?.[0]?.sources?.find(source => source.size === 'XL')?.url
    || base.images?.[0]?.sources?.at(-1)?.url || null;
  const props = Object.fromEntries((base.properties || []).map(item => [item.name, item.value]));
  return { price, name: base.name, image, props };
}

async function fetchCitilink(url) {
  const response = await fetch(url, {
    headers: { 'user-agent': USER_AGENT, 'accept-language': 'ru-RU,ru;q=0.9', accept: 'text/html,application/xhtml+xml' },
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  return parseCitilinkProduct(await response.text());
}

async function fetchDns() {
  // DNS закрывает каталог от не-браузерных запросов: сервер отвечает 403 на любой IP датацентра.
  throw new Error('DNS закрыт для автоматических запросов (403)');
}

async function checkProduct(product) {
  const url = product.source_url;
  if (!/^https:\/\//.test(url || '')) throw new Error('нет прямой ссылки');
  if (/dns-shop\.ru/.test(url)) return fetchDns(url);
  if (/citilink\.ru/.test(url)) return fetchCitilink(url);
  throw new Error('магазин не поддержан');
}

async function readExisting() {
  try { return JSON.parse(await readFile(PRICES_FILE, 'utf8')); } catch { return { prices: {} }; }
}

async function main() {
  const existing = await readExisting();
  const prices = { ...(existing.prices || {}) };
  const targets = initialProducts.filter(product => !only || only.has(product.id)).slice(0, limit);
  const failures = [];
  let updated = 0, unchanged = 0;

  const queue = [...targets];
  const workers = Array.from({ length: 3 }, async () => {
    while (queue.length) {
      const product = queue.shift();
      try {
        const result = await checkProduct(product);
        const previous = prices[product.id];
        prices[product.id] = {
          price: result.price,
          source: 'Citilink',
          url: product.source_url,
          checkedAt: new Date().toISOString(),
        };
        if (previous?.price === result.price) unchanged += 1; else updated += 1;
      } catch (error) {
        failures.push(`${product.id}: ${error.message}`);
        if (prices[product.id]) prices[product.id] = { ...prices[product.id], lastError: error.message };
      }
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  });
  await Promise.all(workers);

  const payload = { updatedAt: new Date().toISOString(), source: 'Citilink', prices };
  await writeFile(PRICES_FILE, `${JSON.stringify(payload, null, 1)}\n`, 'utf8');
  console.log(`Обновлено: ${updated}, без изменений: ${unchanged}, ошибок: ${failures.length}`);
  failures.slice(0, 20).forEach(line => console.log('  !', line));
  if (failures.length) console.log('Повторите запуск: неудачные позиции сохранили прошлые значения.');
}

if (import.meta.url === `file://${process.argv[1]?.replace(/\\/g, '/')}` || process.argv[1]?.endsWith('sync-prices.js')) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}

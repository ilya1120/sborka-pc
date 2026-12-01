# Импорт 48 товаров из Ситилинка

Цены и характеристики сняты с карточек Ситилинка 01.12.2026. Фотографии скачаны из тех же карточек,
приведены к WebP 640 px и лежат в `public/products`.

Миграция для базы: `database/migrations/006-import-citilink.sql` (создаёт позиции, разрешает источник `Citilink`, удаляет четыре снятые с продажи платы).

## Как получены данные

- Название, цена, описание, фотографии и таблица свойств — из серверных данных карточек Ситилинка (`__NEXT_DATA__`), а не из ручного ввода.
- Характеристики переведены в схему сайта: `vram/tdp/length/fans`, `forms/max_gpu/max_cooler/max_psu`, `socket/memory/ram_slots/m2_slots/sata_ports`, `watts/certificate`, `capacity/interface/read`, `sockets/height/cooling_watts`.
- Длина видеокарты и глубина блока питания в карточках магазина не публикуются, поэтому длина платы оценивается по TDP (200 + 0,3 × Вт, округление до 5 мм), а глубина БП не задаётся — проверка по корпусу для неё пропускается. Это прямо отмечено, чтобы значения не выдавались за заводские.

## Что важно про ДНС

DNS закрывает каталог от автоматических запросов: сервер отвечает `403 Forbidden` на любой запрос
с этого адреса — и из curl, и из браузера (`IP: 185.105.171.10`). Поэтому сверка идёт по Ситилинку, а
скрипт `scripts/sync-prices.js` оставляет DNS-ветку заглушкой: если доступ появится, её достаточно раскомментировать.

## Видеокарты (+10)

| Товар | Цена, ₽ | Источник |
|---|---|---|
| NINJA GeForce RTX 2060 | 35840 | https://www.citilink.ru/product/videokarta-ninja-pci-e-geforce-rtx-2060-nv-rtx2060-6gb-192bit-gddr6-13-2011757/ |
| NINJA GeForce RTX 3070 | 65170 | https://www.citilink.ru/product/videokarta-ninja-pci-e-4-0-geforce-rtx-3070-nv-rtx3070-8gb-256bit-gddr-2011760/ |
| ASUS Radeon RX 7600 DUAL | 57090 | https://www.citilink.ru/product/videokarta-asus-pci-e-dual-rx7600-o8g-evo-amd-rx7600-8gb-128bit-gddr6-2082684/ |
| GIGABYTE GeForce RTX 5060 WINDFORCE | 70730 | https://www.citilink.ru/product/videokarta-gigabyte-pci-e-5-0-gv-n5060wf2max-ocv2-8gd-nv-rtx5060-8gb-1-2190960/ |
| ASUS GeForce RTX 5060 PRIME | 73670 | https://www.citilink.ru/product/videokarta-asus-pci-e-4-0-prime-rtx5060-o8g-nv-rtx5060-8gb-128bit-gddr-2111264/ |
| MSI GeForce RTX 5070 VENTUS 2X | 145600 | https://www.citilink.ru/product/videokarta-msi-pci-e-rtx-5070-12g-ventus-2x-oc-nv-rtx5070-12gb-192bit-2086897/ |
| Palit GeForce RTX 5070 Ti GAMINGPRO | 203810 | https://www.citilink.ru/product/videokarta-palit-pci-e-5-0-rtx5070ti-gamingpro-s-nv-rtx5070ti-16gb-256-2103749/ |
| Palit GeForce RTX 5080 GAMINGPRO | 262070 | https://www.citilink.ru/product/videokarta-palit-pci-e-5-0-pa-rtx5080-gamingpro-oc-nv-rtx5080-16gb-256-2113895/ |
| GIGABYTE Radeon RX 9070 GAMING OC | 140610 | https://www.citilink.ru/product/videokarta-gigabyte-pci-e-4-0-gv-r9070-gaming-oc-16gd-1-0-amd-rx9070xt-2078560/ |
| Sapphire Radeon RX 9060 XT PULSE | 68500 | https://www.citilink.ru/product/videokarta-sapphire-pci-e-5-0-11350-04-20g-pulse-amd-radeon-rx-9060-xt-2125571/ |

## Корпуса (+6)

| Товар | Цена, ₽ | Источник |
|---|---|---|
| Zalman T8 | 2900 | https://www.citilink.ru/product/korpus-atx-zalman-zm-t8-midi-tower-bez-bp-chernyi-1640380/ |
| Formula Crystal Z3 Plus | 6300 | https://www.citilink.ru/product/korpus-formula-crystal-z3-plus-chernyi-bez-bp-atx-8x120mm-3x140mm-2xus-2192516/ |
| DeepCool CG580 4F V2 | 6400 | https://www.citilink.ru/product/korpus-deepcool-cg580-4f-v2-chernyi-bez-bp-atx-6x120mm-3x140mm-2xusb3-2126664/ |
| DeepCool CC560 ARGB V2 | 5690 | https://www.citilink.ru/product/korpus-atx-deepcool-cc560-v2-midi-tower-bez-bp-chernyi-r-cc560-bkgaa4-1988708/ |
| MONTECH Air 1000 Lite | 5000 | https://www.citilink.ru/product/korpus-montech-air-1000-lite-chernyi-bez-bp-atx-1x120mm-3x140mm-2xusb3-2054450/ |
| Formula Crystal Z8G Floe | 6460 | https://www.citilink.ru/product/korpus-formula-crystal-z8g-floe-chernyi-bez-bp-atx-8x120mm-6x140mm-2xu-2192501/ |

## Оперативная память (+7)

| Товар | Цена, ₽ | Источник |
|---|---|---|
| Kingston Fury Beast 16 ГБ DDR4 | 22990 | https://www.citilink.ru/product/operativnaya-pamyat-kingston-fury-beast-black-kf432c16bb-16-ddr4-1x-16-1790357/ |
| Patriot Signature 16 ГБ DDR4 | 12990 | https://www.citilink.ru/product/operativnaya-pamyat-patriot-signature-psd416g32002-ddr4-1x-16gb-3200mg-1509242/ |
| NETAC Basic 16 ГБ DDR4 | 12990 | https://www.citilink.ru/product/operativnaya-pamyat-netac-basic-ntbsd4p32sp-16-ddr4-1x-16gb-3200mgc-di-1740121/ |
| A-Data 8 ГБ DDR4 3200 | 6990 | https://www.citilink.ru/product/operativnaya-pamyat-a-data-ad4u32008g22-sgn-ddr4-1x-8gb-3200mgc-dimm-r-1738816/ |
| Kingston ValueRAM 16 ГБ DDR5 | 31990 | https://www.citilink.ru/product/operativnaya-pamyat-kingston-valueram-kvr56s46bs8-16-ddr5-1x-16gb-5600-2001532/ |
| Patriot Signature Premium 16 ГБ DDR5 | 26990 | https://www.citilink.ru/product/pamyat-ddr5-16gb-5600mhz-patriot-psp516g560081h1-signature-premium-rtl-2016772/ |
| AMD Radeon R5 16 ГБ DDR5 | 23990 | https://www.citilink.ru/product/pamyat-ddr5-16gb-5600mhz-amd-r5516g5600u1s-u-radeon-r5-rtl-pc5-44800-c-2189238/ |

## Охлаждение (+7)

| Товар | Цена, ₽ | Источник |
|---|---|---|
| DeepCool AG400 | 1400 | https://www.citilink.ru/product/ustroistvo-ohlazhdeniya-kuler-deepcool-ag400-soc-am5-am4-1151-1200-170-2002910/ |
| DeepCool AG300 G2 | 1300 | https://www.citilink.ru/product/ustroistvo-ohlazhdeniya-kuler-deepcool-ag300-g2-soc-am5-am4-1200-1700-2156836/ |
| ID-COOLING SE-214-XT | 1450 | https://www.citilink.ru/product/ustroistvo-ohlazhdeniya-kuler-id-cooling-se-214-xt-basic-120mm-ret-2006260/ |
| ID-COOLING Frozn A620 Pro SE | 2750 | https://www.citilink.ru/product/ustroistvo-ohlazhdeniya-kuler-id-cooling-frozn-a620-pro-se-soc-am5-am4-2030091/ |
| DeepCool LE360 V2 (СЖО) | 5950 | https://www.citilink.ru/product/sistema-vodyanogo-ohlazhdeniya-deepcool-le360-v2-argb-soc-am5-am4-1200-2097025/ |
| BLOODY AC-12 | 1890 | https://www.citilink.ru/product/ustroistvo-ohlazhdeniya-kuler-bloody-ac-12-soc-am5-am4-1200-1700-1851-2110470/ |
| ID-COOLING IS-40-XT | 1550 | https://www.citilink.ru/product/ustroistvo-ohlazhdeniya-kuler-id-cooling-is-40-xt-soc-am5-am4-1151-120-2020651/ |

## Накопители (+6)

| Товар | Цена, ₽ | Источник |
|---|---|---|
| Kingston NV3 1 ТБ M.2 | 15990 | https://www.citilink.ru/product/nakopitel-ssd-kingston-pcie-4-0-x4-1tb-snv3s-1000g-nv3-m-2-2280-2054925/ |
| Kingston A400 960 ГБ | 13990 | https://www.citilink.ru/product/ssd-nakopitel-kingston-a400-sa400s37-960g-960gb-2-5-sata-iii-sata-1210536/ |
| Samsung 990 Pro 1 ТБ | 26990 | https://www.citilink.ru/product/ssd-nakopitel-samsung-990-pro-mz-v9p1t0bw-1tb-m-2-2280-pcie-4-0-x4-nvm-1896626/ |
| Kingston NV3 500 ГБ M.2 | 10990 | https://www.citilink.ru/product/nakopitel-ssd-kingston-pcie-4-0-x4-500gb-snv3s-500g-nv3-m-2-2280-2054923/ |
| A-Data Legend 710 512 ГБ M.2 | 9990 | https://www.citilink.ru/product/ssd-nakopitel-a-data-legend-710-aleg-710-512gcs-512gb-m-2-2280-pcie-3-1906372/ |
| WD Green SN3000 1 ТБ | 16990 | https://www.citilink.ru/product/nakopitel-ssd-wd-pcie-3-0-x4-1tb-wds100t4g0e-sn3000-green-m-2-2280-2101469/ |

## Блоки питания (+6)

| Товар | Цена, ₽ | Источник |
|---|---|---|
| DeepCool PF750 750 Вт | 4550 | https://www.citilink.ru/product/blok-pitaniya-deepcool-atx-750w-pf750-80-white-20-4pin-apfc-120mm-fan-2092458/ |
| DeepCool PF500 500 Вт | 3300 | https://www.citilink.ru/product/blok-pitaniya-deepcool-atx-500w-pf500-v2-80-plus-white-20-4pin-apfc-12-2053094/ |
| DeepCool GamerStorm PK650D V2 650 Вт | 5950 | https://www.citilink.ru/product/blok-pitaniya-deepcool-atx-650w-gamerstorm-pk650d-v2-80-gold-20-4pin-a-2211452/ |
| MSI MAG A850GL PCIE5 850 Вт | 9850 | https://www.citilink.ru/product/blok-pitaniya-msi-atx-850w-mag-a850gl-pcie5-80-gold-20-4pin-apfc-120mm-2019370/ |
| BLOODY BD-PS750B 750 Вт | 4490 | https://www.citilink.ru/product/blok-pitaniya-bloody-atx-750w-bd-ps750b-80-bronze-20-4pin-apfc-120mm-f-2043710/ |
| DeepCool GamerStorm PQ650G Gen.5 650 Вт | 6900 | https://www.citilink.ru/product/blok-pitaniya-deepcool-atx-650w-gamerstorm-pq650g-gen-5-80-gold-20-4pi-2126687/ |

## Материнские платы (+6)

| Товар | Цена, ₽ | Источник |
|---|---|---|
| ASUS PRIME B760M-K D4 | 9320 | https://www.citilink.ru/product/materinskaya-plata-asus-prime-b760m-k-d4-lga-1700-intel-b760-matx-ret-1897344/ |
| GIGABYTE B760 GAMING X DDR4 | 12220 | https://www.citilink.ru/product/materinskaya-plata-gigabyte-b760-gaming-x-d4-gen5-soc-1700-intel-b760-2121241/ |
| MSI MAG B550 TOMAHAWK WIFI | 17200 | https://www.citilink.ru/product/materinskaya-plata-msi-mag-b550-tomahawk-wifi-soc-am4-amd-b550-4xddr4-2203808/ |
| GIGABYTE B850 GAMING X WIFI6E | 18280 | https://www.citilink.ru/product/materinskaya-plata-gigabyte-b850-gaming-x-wifi6e-socketam5-amd-b850-4x-2066408/ |
| ASUS PRIME B550M-K WIFI | 14000 | https://www.citilink.ru/product/materinskaya-plata-asus-prime-b550m-k-wifi-soc-am4-amd-b550-2xddr4-mat-2221704/ |
| MSI PRO B760M-A WIFI DDR4 | 12610 | https://www.citilink.ru/product/materinskaya-plata-msi-pro-b760m-a-wifi-ddr4-lga-1700-intel-b760-matx-1907537/ |

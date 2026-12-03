// İçecek illüstrasyonları: emoji yerine her cihazda aynı görünen, uygulamayla uyumlu SVG çizimler.
// İçecek adından otomatik seçilir; yönetici fotoğraf (imageUrl) yüklerse fotoğraf öncelikli olur.
import { h } from './util.js';

let seq = 0;
const OUT = '#8da6a2';      // cam / seramik kontur
const SAUCER = '#f4f8f7';
const SHADOW = '#e3ebe9';
const BRAND = '#0f766e';

const steam = (dx = 0, dy = 0, op = 0.9) =>
  `<g transform="translate(${dx} ${dy})" fill="none" stroke="#b7c7c4" stroke-width="2" stroke-linecap="round" opacity="${op}">` +
  '<path d="M25 10c-2.4-2.6 2.4-4.4 0-7.5"/><path d="M32 10c-2.4-2.6 2.4-4.4 0-7.5"/><path d="M39 10c-2.4-2.6 2.4-4.4 0-7.5"/></g>';

const saucer = (rx = 19, cy = 50) =>
  `<ellipse cx="32" cy="${cy + 1.6}" rx="${rx}" ry="4" fill="${SHADOW}"/>` +
  `<ellipse cx="32" cy="${cy}" rx="${rx}" ry="3.7" fill="${SAUCER}" stroke="#cdd9d6" stroke-width="1.2"/>`;

const handle = (d) =>
  `<path d="${d}" fill="none" stroke="${OUT}" stroke-width="5.6" stroke-linecap="round"/>` +
  `<path d="${d}" fill="none" stroke="#fff" stroke-width="3" stroke-linecap="round"/>`;

// İnce belli çay bardağı (açık / normal / demli, elma, sultan çayı)
const GLASS = 'M19 13H45C45 21 41 25 40 29C39.3 32.5 42 38 43 45Q43 47 41 47H23Q21 47 21 45C22 38 24.7 32.5 24 29C23 25 19 21 19 13Z';
function teaGlass(liquid, extra = '') {
  const id = 'dg' + (++seq);
  return steam() + saucer() +
    `<defs><clipPath id="${id}"><path d="${GLASS}"/></clipPath></defs>` +
    `<path d="${GLASS}" fill="#fff" fill-opacity=".7"/>` +
    `<g clip-path="url(#${id})"><rect x="15" y="19" width="34" height="30" fill="${liquid}"/><rect x="15" y="19" width="34" height="3" fill="#fff" fill-opacity=".28"/></g>` +
    `<path d="${GLASS}" fill="none" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/>` +
    '<path d="M23.5 16c.4 5 3 8.2 4 12" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".75"/>' +
    extra;
}

const APPLE = '<g transform="translate(46 40)"><path d="M0 4C-4 4-6 8-4 12C-2 16 0 15 1 15C2 15 4 16 6 12C8 8 6 4 2 4C1 4 .5 5 0 4Z" fill="#d93b3b"/>' +
  '<path d="M1 4C1 1 2 0 4-1" stroke="#6b4a2b" stroke-width="1.5" stroke-linecap="round" fill="none"/><path d="M2.5 1.5C5-1 8 0 8 0C8 0 6 3.5 2.5 1.5Z" fill="#5fa35b"/></g>';
const FLOWER = '<g transform="translate(47 43)" fill="#e85d8a"><circle cx="3.6" cy="0" r="3.2"/><circle cx="1.1" cy="3.4" r="3.2"/><circle cx="-2.9" cy="2.1" r="3.2"/><circle cx="-2.9" cy="-2.1" r="3.2"/><circle cx="1.1" cy="-3.4" r="3.2"/><circle r="2.1" fill="#f6c443"/></g>';

// Türk kahvesi fincanı
function turkishCoffee() {
  return steam(0, 14) + saucer(21, 51) + handle('M46.5 30c7-1.5 9.5 9 .5 11.5') +
    `<path d="M17 27h30c0 11-6 20-15 20S17 38 17 27Z" fill="#fff" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<path d="M18.2 35h27.6" stroke="${BRAND}" stroke-width="2.4" stroke-linecap="round"/>` +
    `<ellipse cx="32" cy="27" rx="15" ry="3.6" fill="#4a2c1d" stroke="${OUT}" stroke-width="1.4"/><ellipse cx="32" cy="27.4" rx="11.5" ry="2.3" fill="#8b5a3a"/>`;
}

// Kupa (Nescafe, sütlü Nescafe, filtre kahve)
function mug(liquid) {
  return steam(-3, 10) + `<ellipse cx="29" cy="53" rx="17" ry="3" fill="${SHADOW}"/>` + handle('M41 29h3.5a6 6 0 0 1 0 12H41') +
    `<path d="M17 24h24v22a5 5 0 0 1-5 5H22a5 5 0 0 1-5-5Z" fill="#fff" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<rect x="18" y="35" width="22" height="5" fill="${BRAND}" opacity=".9"/>` +
    `<ellipse cx="29" cy="24" rx="12" ry="3.2" fill="${liquid}" stroke="${OUT}" stroke-width="1.4"/>`;
}

// Geniş fincan (bitki çayı, yeşil çay, sıcak su)
function cup(liquid, leaf, strongSteam) {
  const lf = leaf
    ? `<g transform="translate(5 36)"><path d="M0 8C0 2 5-1 11-1C11 5 7 9 0 8Z" fill="${leaf}"/><path d="M1 7L9 1" stroke="#fff" stroke-opacity=".55" stroke-width="1.2" stroke-linecap="round"/></g>`
    : '';
  return steam(0, 13, strongSteam ? 1 : 0.85) + saucer(21, 51) + handle('M49.5 29c7-1.5 9.5 9 .5 11.5') +
    `<path d="M14 26h36c0 11-7 20-18 20S14 37 14 26Z" fill="#fff" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<ellipse cx="32" cy="26" rx="18" ry="4" fill="${liquid}" stroke="${OUT}" stroke-width="1.4"/>` + lf;
}

// Su şişesi (pet): mavi kapak, çentikli gövde, damla işaretli etiket
const WATER_BODY = 'M28 11.5H36C36 15 42 17 42 23V50Q42 54 38 54H26Q22 54 22 50V23C22 17 28 15 28 11.5Z';
function waterBottle() {
  const id = 'dg' + (++seq);
  return `<ellipse cx="32" cy="55" rx="12.5" ry="2.4" fill="${SHADOW}"/>` +
    `<defs><clipPath id="${id}"><path d="${WATER_BODY}"/></clipPath></defs>` +
    `<path d="${WATER_BODY}" fill="#fff" fill-opacity=".7"/>` +
    `<g clip-path="url(#${id})"><rect x="20" y="14" width="24" height="42" fill="#a9dcf3"/><rect x="20" y="14" width="24" height="2.4" fill="#fff" fill-opacity=".35"/>` +
    '<rect x="20" y="30" width="24" height="11" fill="#fff"/><rect x="20" y="30" width="24" height="1.7" fill="#4fb3e8"/><rect x="20" y="39.3" width="24" height="1.7" fill="#4fb3e8"/>' +
    '<path d="M32 32.4c0 0-2.7 2.9-2.7 4.5a2.7 2.7 0 0 0 5.4 0c0-1.6-2.7-4.5-2.7-4.5Z" fill="#4fb3e8"/>' +
    '<path d="M21 46.2q11 2.2 22 0M21 49.4q11 2.2 22 0" fill="none" stroke="#fff" stroke-opacity=".7" stroke-width="1.3"/></g>' +
    `<path d="${WATER_BODY}" fill="none" stroke="#6fa3bd" stroke-width="1.6" stroke-linejoin="round"/>` +
    '<path d="M25.6 25v4M25.6 41.8v3" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".85"/>' +
    '<rect x="26" y="9.3" width="12" height="2.4" rx="1.1" fill="#d8edf7" stroke="#6fa3bd" stroke-width="1"/>' +
    '<rect x="27.4" y="4" width="9.2" height="5.6" rx="1.6" fill="#2f8fc4" stroke="#24739f" stroke-width="1"/>' +
    '<path d="M29.6 5.2v3.2M32 5.2v3.2M34.4 5.2v3.2" stroke="#fff" stroke-opacity=".4" stroke-width="1" stroke-linecap="round"/>';
}

// Cam şişe (soda / maden suyu): taç kapak, etiket, kabarcıklar
const BOTTLE_BODY = 'M28.5 8H35.5V18C35.5 22 42 24 42 31V50Q42 54 38 54H26Q22 54 22 50V31C22 24 28.5 22 28.5 18Z';
function bottle(liquid = '#9ed9a8', fizzy = true, extra = '', cap = BRAND) {
  const id = 'dg' + (++seq);
  return `<ellipse cx="32" cy="55" rx="13" ry="2.4" fill="${SHADOW}"/>` +
    `<defs><clipPath id="${id}"><path d="${BOTTLE_BODY}"/></clipPath></defs>` +
    `<path d="${BOTTLE_BODY}" fill="#fff" fill-opacity=".7"/>` +
    `<g clip-path="url(#${id})"><rect x="20" y="19" width="24" height="36" fill="${liquid}"/><rect x="20" y="19" width="24" height="2.4" fill="#fff" fill-opacity=".35"/>` +
    '<rect x="20" y="35" width="24" height="11" fill="#fff"/>' +
    `<path d="M24.5 39.5q3-3.2 6 0t6 0t6 0" fill="none" stroke="${BRAND}" stroke-width="1.7" stroke-linecap="round"/>` +
    '<path d="M26 43.4h12" stroke="#b8cfcb" stroke-width="1.5" stroke-linecap="round"/></g>' +
    (fizzy ? '<g fill="#fff" fill-opacity=".85"><circle cx="31" cy="25.5" r="1.1"/><circle cx="35" cy="28.5" r="1.3"/><circle cx="27.6" cy="31" r="1"/><circle cx="32.4" cy="21.4" r=".9"/><circle cx="37.5" cy="32" r=".9"/></g>' : '') +
    `<path d="${BOTTLE_BODY}" fill="none" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/>` +
    '<path d="M30.2 10.5v6.5M26.8 31c0-3 1.6-5 2.6-7" fill="none" stroke="#fff" stroke-width="1.7" stroke-linecap="round" opacity=".8"/>' +
    `<rect x="27" y="4" width="10" height="4.6" rx="1.4" fill="${cap}" stroke="${cap}" stroke-width="1"/>` +
    '<path d="M29 4.8v3M32 4.8v3M35 4.8v3" stroke="#fff" stroke-opacity=".45" stroke-width="1" stroke-linecap="round"/>' + extra;
}

// Soğuk içecek bardağı: buzlu, dumansız; isteğe bağlı pipet ve süs
const TUMBLER = 'M19 13H45L41.5 51Q41.2 54 38 54H26Q22.8 54 22.5 51Z';
function coldGlass(liquid, { straw = true, ice = true, extra = '' } = {}) {
  const id = 'dg' + (++seq);
  const cubes = ice
    ? '<g fill="#fff" fill-opacity=".45" stroke="#fff" stroke-width="1"><rect x="24" y="22" width="9" height="9" rx="2" transform="rotate(-12 28.5 26.5)"/><rect x="31" y="31" width="8.5" height="8.5" rx="2" transform="rotate(16 35 35)"/></g>'
    : '';
  return `<ellipse cx="32" cy="55" rx="13" ry="2.4" fill="${SHADOW}"/>` +
    (straw ? `<path d="M33 40L40 5H47" fill="none" stroke="${BRAND}" stroke-width="2.8" stroke-linecap="round" stroke-linejoin="round"/>` : '') +
    `<defs><clipPath id="${id}"><path d="${TUMBLER}"/></clipPath></defs>` +
    `<path d="${TUMBLER}" fill="#fff" fill-opacity=".45"/>` +
    `<g clip-path="url(#${id})"><rect x="17" y="19" width="30" height="37" fill="${liquid}" fill-opacity=".92"/><rect x="17" y="19" width="30" height="2.6" fill="#fff" fill-opacity=".35"/>${cubes}</g>` +
    `<path d="${TUMBLER}" fill="none" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/>` +
    '<path d="M24 18l2.4 30" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".75"/>' +
    extra;
}

const slice = (rind, flesh) =>
  `<g transform="translate(19 15)"><circle r="7.5" fill="${rind}"/><circle r="5.6" fill="${flesh}"/>` +
  '<path d="M0-5.6V5.6M-5.6 0H5.6M-4-4L4 4M4-4L-4 4" stroke="#fff" stroke-opacity=".8" stroke-width=".9"/></g>';

// Kutu ayran: folyo kapaklı beyaz bardak, mavi etiket
function ayranCup() {
  return `<ellipse cx="32" cy="55" rx="13" ry="2.4" fill="${SHADOW}"/>` +
    `<path d="M18 15H46L42 51Q41.7 54 38.5 54H25.5Q22.3 54 22 51Z" fill="#fff" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/>` +
    '<path d="M19.4 27.5H44.6L42.9 43H21.1Z" fill="#2f8fc4"/>' +
    '<path d="M22.5 36.5q3.2-3.4 6.4 0t6.4 0t6.4 0" fill="none" stroke="#fff" stroke-width="2" stroke-linecap="round"/>' +
    '<rect x="15.5" y="11" width="33" height="5" rx="2" fill="#dfe7ea" stroke="#9fb0b5" stroke-width="1.2"/>' +
    '<path d="M44 11l5-4.5 2.5 3-4 3" fill="#dfe7ea" stroke="#9fb0b5" stroke-width="1.2" stroke-linejoin="round"/>';
}

// Şişe süsleri: şalgamda acı biber, vişne suyunda vişne
const PEPPER = '<g transform="translate(46 36)"><path d="M2 2C9 3 10 12 2 18C4 12 -2 9 -2 5C-2 2 0 1 2 2Z" fill="#e0332b"/><path d="M0 2C0-1 2-3 5-3" fill="none" stroke="#3f8f45" stroke-width="2" stroke-linecap="round"/></g>';
const CHERRY = '<g transform="translate(47 40)"><path d="M-2 7C-1 0 3-4 8-6M7 8C6 2 7-3 8-6" fill="none" stroke="#4f8f3f" stroke-width="1.5" stroke-linecap="round"/><circle cx="-2" cy="10" r="4.6" fill="#c4122f"/><circle cx="7.5" cy="11" r="4.6" fill="#e0243f"/><circle cx="-3.5" cy="8.5" r="1.2" fill="#fff" fill-opacity=".6"/></g>';

// Milkshake: uzun bardak, krema, pipet ve kiraz
function milkshake(color) {
  return `<ellipse cx="32" cy="55" rx="12" ry="2.4" fill="${SHADOW}"/>` +
    '<path d="M35 24L42 4H48" fill="none" stroke="#e0485a" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>' +
    `<path d="M20 24H44L39.5 47H24.5Z" fill="${color}" stroke="${OUT}" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<path d="M30 47h4v6h-4Z" fill="#fff" stroke="${OUT}" stroke-width="1.4"/><path d="M23 54h18" stroke="${OUT}" stroke-width="2.4" stroke-linecap="round"/>` +
    '<path d="M19 24C17 19 22 16 25 18C25 12 33 10 35 15C39 12 45 16 43 19C47 19 47 24 45 24Z" fill="#fffaf0" stroke="#d9cdb8" stroke-width="1.2" stroke-linejoin="round"/>' +
    '<circle cx="27" cy="12.5" r="3.4" fill="#d6283f"/>' +
    '<path d="M24.5 28l3 15" stroke="#fff" stroke-width="1.8" stroke-linecap="round" opacity=".7"/>';
}

// Soğuk içecek adları; eşleşmezse null döner.
function pickCold(n, cat) {
  const cold = /soğuk|soguk|buzlu|(^|\s)[iı]ced?(\s|$)/;
  if (/m[iı]lk\s*-?\s*(shake|şeyk)/.test(n)) {
    return milkshake(/çikolata|kakao|oreo/.test(n) ? '#9a6446' : /çilek/.test(n) ? '#f49ab0' : /muz/.test(n) ? '#f6df7c' : /karamel|kahve/.test(n) ? '#d3a066' : /vanilya/.test(n) ? '#f7e9c1' : '#f6b8c8');
  }
  // Churchill (soda + limon): bardakta berrak soda, üstünde limon dilimi
  if (/(ch?|ç)[uüö]r(ch?|ç)[iı]l/.test(n)) return coldGlass('#e4f4d2', { extra: slice('#e8c928', '#f8ee9a') });
  if (/ayran/.test(n)) return ayranCup();
  if (/şalgam|salgam/.test(n)) return bottle('#4a1248', false, PEPPER, '#6d2a6b');
  if (/limonata/.test(n)) return coldGlass('#f2e27a', { extra: slice('#e8c928', '#f8ee9a') });
  if (/(^|\s)(coca[ -]?)?(kola|cola)(\s|$)|pepsi/.test(n)) return coldGlass('#4a2014');
  if (/gazoz|sprite/.test(n)) return coldGlass('#d9f1ee');
  if (/fanta/.test(n)) return coldGlass('#f59a23', { extra: slice('#ee8410', '#fbb94a') });
  if ((cold.test(n) && /çay|cay/.test(n)) || /[iı]ce ?tea/.test(n)) return coldGlass('#c9772c', { extra: slice('#e8c928', '#f8ee9a') });
  if (cold.test(n) && /kahve|latte|americano|mocha|nescafe|neskafe/.test(n)) return coldGlass(/latte|süt|mocha/.test(n) ? '#c69a6d' : '#6b4226');
  if (/portakal(\s.*)?suyu/.test(n)) return coldGlass('#f7a21b', { extra: slice('#ee8410', '#fbb94a') });
  // Vişne ve elma suyu şişede; "vişneli soda", "vişne çayı" gibi adlar buraya düşmez
  const juice = /suyu/.test(n) || (/soğuk|soguk/.test(cat) && !/soda|maden|mineral|çay|cay/.test(n));
  if (/vişne|visne/.test(n) && juice) return bottle('#d7263d', false, CHERRY, '#b51f33');
  if (/elma(\s.*)?suyu/.test(n)) return bottle('#e6b84a', false);
  if (/şeftali|seftali|kayısı|kayisi/.test(n) && juice) return coldGlass('#f4a24c');
  if (/meyve suyu|(nar|ananas|karışık|domates|havuç)\s+suyu/.test(n)) {
    const c = /nar|domates/.test(n) ? '#b8252f' : /ananas/.test(n) ? '#f5d447' : '#f28c38';
    return coldGlass(c);
  }
  if (/soğuk|soguk/.test(cat) && !/soda|maden|mineral|(^|\s)su(yu)?$/.test(n)) return coldGlass('#8fd0e8');
  return null;
}

const TEA = { light: '#f1bf63', normal: '#d9822b', strong: '#a0431a' };

function pick(d) {
  const n = String(d.name || '').toLocaleLowerCase('tr');
  const cat = String(d.category || '').toLocaleLowerCase('tr');
  const coldArt = pickCold(n, cat);
  if (coldArt) return coldArt;
  if (/soda|maden|mineral/.test(n)) return bottle(/limon/.test(n) ? '#d6ea7a' : '#9ed9a8');
  if (/elma/.test(n)) return teaGlass('#e6a93c', APPLE);
  if (/sultan/.test(n)) return teaGlass('#b52a35', FLOWER);
  if (/türk kahvesi|turk kahvesi/.test(n)) return turkishCoffee();
  if (/nescafe|neskafe/.test(n)) return mug(/süt/.test(n) ? '#d1a679' : '#6b4226');
  if (/filtre/.test(n)) return mug('#5b3a29');
  if (/yeşil|yesil/.test(n)) return cup('#b7d36a', '#4f9a4a');
  if (/bitki|ihlamur|adaçay|adacay|papatya|kuşburnu|nane|zencefil|kekik|rezene/.test(n)) return cup('#d9b84a', '#5fa35b');
  if (/sıcak su/.test(n)) return cup('#d6edf6', '', true);
  if (/(^|\s)su(yu)?$/.test(n)) return waterBottle();
  if (/demli/.test(n)) return teaGlass(TEA.strong);
  if (/açık|acik/.test(n)) return teaGlass(TEA.light);
  if (/çay|cay/.test(n)) return teaGlass(TEA.normal);
  if (/kahve/.test(n)) return mug('#6b4226');
  if (cat === 'çay') return teaGlass(TEA.normal);
  if (cat === 'kahve') return mug('#6b4226');
  return null;
}

// Fotoğraf varsa onu, yoksa içecek çizimini, o da yoksa emojiyi gösteren kare kutu.
export function drinkArt(d, px = 80) {
  const box = { width: px + 'px', height: px + 'px', borderRadius: Math.round(px * 0.28) + 'px' };
  if (d.imageUrl) return h('img', { class: 'art art-img', src: d.imageUrl, alt: d.name || '', loading: 'lazy', style: box });
  const svg = pick(d);
  const el = h('span', { class: 'art', role: 'img', 'aria-label': d.name || 'İçecek', style: box });
  if (svg) {
    const s = Math.round(px * 0.86);
    el.innerHTML = `<svg viewBox="4 1 56 56" width="${s}" height="${s}" aria-hidden="true">${svg}</svg>`;
  } else {
    el.style.fontSize = Math.round(px * 0.55) + 'px';
    el.textContent = d.icon || '☕';
  }
  return el;
}

// Cihazda saklanan kimlik ve sepet.
const ID_KEY = 'cay.identity';
const CART_KEY = 'cay.cart2';

export function getIdentity() {
  try { return JSON.parse(localStorage.getItem(ID_KEY)); } catch { return null; }
}
export function setIdentity(identity) {
  localStorage.setItem(ID_KEY, JSON.stringify(identity));
  // Kişi değiştiyse önceki kişinin sepeti yeni kişiye geçmesin
  if (lines.length && cartOwner !== ownerKey(identity)) { lines = []; save(); }
}
export function clearIdentity() { localStorage.removeItem(ID_KEY); lines = []; save(); }

// Sepet bu cihazda 2 saat saklanır (sekme/uygulama kapansa da kaybolmaz). Her değişiklikte süre yenilenir.
const CART_TTL = 2 * 60 * 60 * 1000;
const ownerKey = (id) => (id ? `${id.type}:${id.userId || id.name || ''}` : '');
let cartOwner = '';
let lines = [];
try {
  const raw = JSON.parse(localStorage.getItem(CART_KEY) || 'null');
  if (raw && Array.isArray(raw.lines) && Date.now() - raw.t < CART_TTL && raw.owner === ownerKey(getIdentity())) {
    lines = raw.lines;
    cartOwner = raw.owner;
  }
} catch { lines = []; }
function save() {
  cartOwner = ownerKey(getIdentity());
  try {
    if (lines.length) localStorage.setItem(CART_KEY, JSON.stringify({ t: Date.now(), owner: cartOwner, lines }));
    else localStorage.removeItem(CART_KEY);
  } catch { /* yoksay */ }
}

export const MAX_QTY = 20;
export const lineKey = (drinkId, option) => `${drinkId}|${option || ''}`;

export const cart = {
  all: () => lines,
  count: () => lines.reduce((a, l) => a + l.qty, 0),
  qtyOf: (drinkId) => lines.filter((l) => l.drinkId === drinkId).reduce((a, l) => a + l.qty, 0),
  add(drink, option = '', qty = 1) {
    const key = lineKey(drink.id, option);
    const l = lines.find((x) => x.key === key);
    if (l) l.qty = Math.min(MAX_QTY, l.qty + qty);
    else lines.push({
      key, drinkId: drink.id, name: drink.name, icon: drink.icon || '',
      option: option || '', optionLabel: drink.optionLabel || '', qty: Math.min(MAX_QTY, qty)
    });
    save();
  },
  setQty(key, qty) {
    const l = lines.find((x) => x.key === key);
    if (!l) return;
    if (qty <= 0) lines = lines.filter((x) => x.key !== key);
    else l.qty = Math.min(MAX_QTY, qty);
    save();
  },
  clear() { lines = []; save(); }
};

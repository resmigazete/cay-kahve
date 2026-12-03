// Yönetim paneli: siparişler, menü, kişiler, QR kodlar, raporlar, ayarlar.
import {
  auth, db, session, ADMIN_EMAIL, createStaffAccount, staffEmail, normalizeUsername, updatePassword,
  collection, doc, getDocs, setDoc, addDoc, updateDoc, deleteDoc, onSnapshot, query, where,
  serverTimestamp, writeBatch, signInWithEmailAndPassword, signOut, deleteField, getDoc
} from './firebase.js';
import {
  h, toast, modal, copyText, downloadBlob, loadScript, dayKey, addDays, fmtTime, fmtDay, fmtDayShort,
  minutesBetween, durText, toDate, beep, bell, redBell, soundOn, setSound, unlockAudio, resizeImage, avatar
} from './util.js';
import { drinkArt } from './drink-art.js';
import {
  STATUS, FLOW, OPEN_STATUSES, dataOf, sortUsers, sortDrinks, categoryRank, DEFAULT_DRINKS, setOrderStatus, answerCall, prettyPhone, normalizePhone
} from './data.js';
import { computeStats, itemsText, orderDrinkCount } from './stats.js';
import { drawQr } from './qr.js';
import { pushSupport, pushPermission, hasToken, enablePush, refreshPush, releasePush } from './push.js';

const errToast = (e) => { console.error(e); toast('Hata: ' + (e.code || e.message), 'err', 5000); };
const baseUrl = () => location.href.split('#')[0];
// Görevli profil görseli: cinsiyete göre avatar (belirtilmemişse nötr)
// Görevli varlığı: ekran açıkken 60 sn'de bir kalp atışı yazılır; 150 sn içinde ise "açık" sayılır.
const PRESENCE_FRESH_MS = 150000;
const presenceOpen = (p) => !!p && p.visible === true && Date.now() - (toDate(p.lastSeen)?.getTime() ?? 0) < PRESENCE_FRESH_MS;
const presenceText = (p) => {
  if (!p) return 'Henüz açmadı';
  if (presenceOpen(p)) return '🟢 Açık';
  const d = toDate(p.lastSeen);
  if (!d) return '⚪ Son görülme: …';
  const today = d.toDateString() === new Date().toDateString();
  return '⚪ Son görülme: ' + (today ? fmtTime(d) : d.toLocaleDateString('tr-TR', { day: 'numeric', month: 'short' }) + ' ' + fmtTime(d));
};
async function dropPresence() {
  try { if (session.user) await deleteDoc(doc(db, 'presence', session.user.uid)); } catch { /* yoksay */ }
}
const staffIcon = (g) => (g === 'female' ? '👩‍🍳' : g === 'male' ? '👨‍🍳' : '🧑‍🍳');

export function adminView(main, [tab], ctx) {
  ctx.setTitle('Yönetim', '#/');
  ctx.wide(true);
  if (!session.isAdmin && !session.isStaff) return loginView(main);
  return panel(main, tab || 'orders');
}

// ============================================================
//  GİRİŞ
// ============================================================
function loginView(main) {
  const notAdmin = session.user && !session.user.isAnonymous;
  // ADMIN_EMAIL doluysa yönetici yalnızca şifre yazar; görevliler "Görevli girişi" ile e-posta alanını açar.
  let ownEmail = !ADMIN_EMAIL;
  const email = h('input', { class: 'input', type: 'text', autocomplete: 'username', autocapitalize: 'none', placeholder: 'Kullanıcı adı', value: ADMIN_EMAIL });
  const pass = h('input', { class: 'input', type: 'password', autocomplete: 'current-password', placeholder: 'Şifre', required: true });
  const msg = h('div');
  const btn = h('button', { class: 'btn big', type: 'submit' }, 'Giriş yap');

  const emailField = h('label', { class: 'field' }, 'Kullanıcı adı', email);
  if (!ownEmail) emailField.style.display = 'none';
  const staffLink = ADMIN_EMAIL ? h('button', { class: 'btn sm ghost', type: 'button', onclick: () => {
    ownEmail = true; email.value = ''; emailField.style.display = ''; staffLink.style.display = 'none'; email.focus();
  } }, 'Görevli girişi') : null;

  const form = h('form', {
    class: 'stack', style: { maxWidth: '420px', margin: '20px auto' },
    onsubmit: async (e) => {
      e.preventDefault();
      unlockAudio();
      btn.disabled = true; btn.textContent = 'Giriş yapılıyor…';
      msg.replaceChildren();
      try {
        // Görevli kullanıcı adı yazar; '@' içeriyorsa (yönetici e-postası) olduğu gibi kullanılır.
        const id = (ownEmail ? email.value : ADMIN_EMAIL).trim();
        await signInWithEmailAndPassword(auth, id.includes('@') ? id : staffEmail(id), pass.value);
        // başarılı: oturum dinleyicisi paneli açar (yönetici değilse aşağıdaki uyarı görünür)
        setTimeout(() => {
          if (!session.isAdmin && !session.isStaff) {
            msg.replaceChildren(h('div', { class: 'alert err' }, 'Bu hesap yönetici ya da aktif görevli olarak tanımlı değil.'));
            btn.disabled = false; btn.textContent = 'Giriş yap';
          }
        }, 2500);
      } catch (err) {
        console.error(err);
        const bad = ['auth/invalid-credential', 'auth/wrong-password', 'auth/user-not-found', 'auth/invalid-email'].includes(err.code);
        msg.replaceChildren(h('div', { class: 'alert err' }, bad ? 'Kullanıcı adı veya şifre hatalı.' :
          err.code === 'auth/too-many-requests' ? 'Çok fazla deneme yapıldı. Biraz bekleyip tekrar deneyin.' :
          'Giriş yapılamadı: ' + (err.code || err.message)));
        btn.disabled = false; btn.textContent = 'Giriş yap';
      }
    }
  },
    h('div', { style: { textAlign: 'center', fontSize: '3rem' } }, '🔐'),
    h('h2', { style: { textAlign: 'center' } }, 'Yönetici / görevli girişi'),
    notAdmin ? h('div', { class: 'alert warn' }, 'Mevcut hesap yönetici ya da görevli değil. Farklı bir hesapla giriş yapın.') : null,
    emailField,
    h('label', { class: 'field' }, 'Şifre', pass),
    msg, btn, staffLink);
  main.append(form);
}

// ============================================================
//  PANEL
// ============================================================
const TABS = [
  ['orders', '🧾 Siparişler'], ['menu', '☕ Menü'], ['users', '👥 Kişiler'],
  ['calls', '🛎️ Çağrılar'], ['alerts', '🔔 Haber Ver'], ['qr', '🔳 QR Kodlar'], ['reports', '📊 Raporlar'], ['staff', '🧑‍🍳 Görevliler'], ['settings', '⚙️ Ayarlar']
];
// Görevli yalnızca Siparişler sekmesini görür (asıl engel firestore.rules'taki isStaff kuralıdır).
const STAFF_TABS = TABS.filter(([k]) => k === 'orders');

function panel(main, startTab) {
  const tabs = session.isAdmin ? TABS : STAFF_TABS;
  let current = tabs.some(([k]) => k === startTab) ? startTab : 'orders';
  let tabCleanup = null;
  let today = dayKey();
  let todayOrders = [];
  let unsubToday = null;
  let firstSnap = true;
  const subs = new Set();

  const tabsBar = h('div', { class: 'tabs' });
  const banner = h('button', { class: 'new-banner hidden', type: 'button', onclick: () => { switchTab('orders'); window.scrollTo(0, 0); } });
  const body = h('div');
  const callBox = h('div', { class: 'call-box' });
  const pushBox = h('div');
  const presBox = h('div', { class: 'presence' });
  main.append(h('div', { class: 'sticky-head' }, callBox, banner, pushBox, session.isAdmin ? presBox : null, tabsBar), body);

  // ---- Görevli varlığı ----
  let presence = [];
  const renderPresence = () => {
    const open = presence.filter(presenceOpen).map((p) => p.name).sort((a, b) => String(a).localeCompare(String(b), 'tr'));
    presBox.textContent = open.length ? `🧑‍🍳 Uygulamayı açık tutan görevli: ${open.join(', ')}` : '🧑‍🍳 Şu an uygulaması açık görevli yok';
    presBox.classList.toggle('none', !open.length);
  };
  const beat = () => {
    if (!session.isStaff || !session.user) return;
    setDoc(doc(db, 'presence', session.user.uid), {
      name: session.staffName || 'Görevli', visible: document.visibilityState === 'visible', lastSeen: serverTimestamp()
    }).catch(() => {});
  };
  const unsubPresence = session.isAdmin
    ? onSnapshot(collection(db, 'presence'), (snap) => { presence = snap.docs.map(dataOf); renderPresence(); }, () => {})
    : () => {};
  const presTimer = setInterval(() => { if (session.isStaff) beat(); else if (session.isAdmin) renderPresence(); }, session.isAdmin ? 30000 : 60000);

  // ---- Arka plan bildirimi (ekran kapalıyken de sipariş/çağrı uyarısı) ----
  function renderPush() {
    const sup = pushSupport();
    if (sup === 'not-configured' || sup === 'unsupported') { pushBox.replaceChildren(); return; }
    if (sup === 'need-install') {
      pushBox.replaceChildren(h('div', { class: 'alert warn' }, '📲 iPhone\'da ekran kapalıyken bildirim için: Safari\'de Paylaş → "Ana Ekrana Ekle", sonra uygulamayı ana ekrandan açıp giriş yapın.'));
      return;
    }
    if (pushPermission() === 'granted' && hasToken()) { pushBox.replaceChildren(); return; }
    if (pushPermission() === 'denied') {
      pushBox.replaceChildren(h('div', { class: 'alert warn' }, '🔕 Bildirim izni engelli. Tarayıcı/telefon ayarlarından bu site için bildirime izin verin, sonra sayfayı yenileyin.'));
      return;
    }
    const btn = h('button', { class: 'btn sm', type: 'button', onclick: async () => {
      btn.disabled = true;
      try { await enablePush(); toast('Bildirimler açıldı: ekran kapalıyken de uyarılacaksınız', 'ok', 4000); } catch (e) {
        if (e.code !== 'push/denied') errToast(e);
      }
      renderPush();
    } }, 'Bildirimleri aç');
    pushBox.replaceChildren(h('div', { class: 'alert warn', style: { display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' } },
      h('span', { style: { flex: '1 1 220px' } }, '📲 Telefon ekranı kapalıyken de yeni sipariş bildirimi almak için bildirimleri açın.'), btn));
  }
  renderPush();
  refreshPush().then(renderPush).catch((e) => console.warn('Bildirim jetonu yenilenemedi', e));

  // ---- Personel çağrıları (müşteri "Personel çağır" dediğinde zil + kısa mesaj) ----
  const CALL_STALE = 3 * 60 * 60 * 1000; // 3 saatten eski cevapsız çağrılar ne çalar ne gösterilir
  let openCalls = [];
  let firstCalls = true;
  let unsubCalls = null;

  function renderCalls() {
    callBox.replaceChildren(...openCalls.map((c) => h('div', { class: 'call-row' },
      h('div', { class: 'call-txt' },
        h('b', {}, h('span', { class: 'bell' }, redBell(26)), ` ${c.name}${c.qrName ? ' · ' + c.qrName : ''}`),
        c.message ? h('div', { class: 'call-msg' }, c.message) : null,
        h('small', {}, `${fmtTime(c.createdAt)} · ${durText(minutesBetween(c.createdAt, new Date()))} önce`)),
      h('button', { class: 'btn sm', type: 'button', onclick: async (e) => {
        e.currentTarget.disabled = true;
        try { await answerCall(c.id, session.isAdmin ? 'Yönetici' : session.staffName, c.logId); } catch (err) { errToast(err); e.currentTarget.disabled = false; }
      } }, '✓ İlgilendim'))));
  }

  function startCalls() {
    unsubCalls = onSnapshot(query(collection(db, 'calls'), where('status', '==', 'open')), (snap) => {
      const now = Date.now();
      openCalls = snap.docs.map(dataOf)
        .filter((c) => now - (toDate(c.createdAt)?.getTime() ?? now) < CALL_STALE)
        .sort((a, b) => (toDate(a.createdAt)?.getTime() ?? 0) - (toDate(b.createdAt)?.getTime() ?? 0));
      let ring = firstCalls && openCalls.length > 0;
      if (!firstCalls) {
        for (const ch of snap.docChanges()) {
          if ((ch.type === 'added' || ch.type === 'modified') && !ch.doc.metadata.hasPendingWrites) {
            const c = dataOf(ch.doc);
            toast(h('span', {}, redBell(22, true), ` Personel çağrısı: ${c.name}${c.message ? ' — ' + c.message : ''}`), 'new', 8000);
            ring = true;
          }
        }
      }
      firstCalls = false;
      if (ring && soundOn()) bell();
      renderCalls();
    }, errToast);
  }

  const P = {
    today: () => today,
    getToday: () => todayOrders,
    watchToday(cb) { subs.add(cb); return () => subs.delete(cb); }
  };

  function newCount() { return todayOrders.filter((o) => o.status === 'new').length; }

  function renderBanner() {
    const n = newCount();
    banner.classList.toggle('hidden', n === 0);
    banner.textContent = n === 1 ? '🔔 1 yeni sipariş bekliyor' : `🔔 ${n} yeni sipariş bekliyor`;
  }

  function renderTabs() {
    const n = newCount();
    renderBanner();
    tabsBar.replaceChildren(...tabs.map(([k, label]) => h('button', {
      class: 'tab' + (k === 'alerts' ? ' tab-red' : '') + (k === current ? ' on' : ''),
      onclick: () => switchTab(k)
    }, label, k === 'orders' && n > 0 ? h('span', { class: 'cnt' }, n) : null)),
      ...(session.isAdmin ? [] : [
        h('span', { class: 'muted', style: { alignSelf: 'center', padding: '0 10px', whiteSpace: 'nowrap' } },
          `${staffIcon(session.staffGender)} ${session.staffName}`),
        h('button', { class: 'tab', onclick: async () => {
          const np = prompt('Yeni şifreniz (en az 6 karakter):');
          if (np == null) return;
          if (np.length < 6) { toast('Şifre en az 6 karakter olmalı', 'err'); return; }
          try { await updatePassword(auth.currentUser, np); toast('Şifre değiştirildi', 'ok'); } catch (e) {
            if (e.code === 'auth/requires-recent-login') toast('Çıkış yapıp tekrar girin, sonra yeniden deneyin', 'err', 5000);
            else errToast(e);
          }
        } }, '🔑 Şifremi değiştir'),
        h('button', { class: 'tab', onclick: async () => {
          try { await dropPresence(); await releasePush(); await signOut(auth); } catch (e) { errToast(e); }
        } }, '🚪 Çıkış')]));
  }

  function switchTab(k) {
    current = k;
    history.replaceState(null, '', '#/admin/' + k);
    renderTabs();
    mountTab();
  }

  function mountTab() {
    if (tabCleanup) { try { tabCleanup(); } catch (e) { console.error(e); } tabCleanup = null; }
    body.replaceChildren();
    const fn = { orders: ordersTab, menu: menuTab, users: usersTab, qr: qrTab, reports: reportsTab, staff: staffTab, settings: settingsTab, calls: callsTab, alerts: alertsTab }[current];
    tabCleanup = fn(body, P) || null;
  }

  // Bugünün siparişlerini her zaman dinle (yeni sipariş sesi için)
  function startToday() {
    if (unsubToday) unsubToday();
    firstSnap = true;
    unsubToday = onSnapshot(query(collection(db, 'orders'), where('dayKey', '==', today)), (snap) => {
      todayOrders = snap.docs.map(dataOf);
      if (!firstSnap) {
        for (const ch of snap.docChanges()) {
          if (ch.type === 'added' && !ch.doc.metadata.hasPendingWrites) {
            const o = dataOf(ch.doc);
            if (o.status === 'new') {
              toast(`🔔 Yeni sipariş #${o.number} — ${o.name}`, 'new', 6000);
              if (soundOn()) beep();
            }
          }
        }
      }
      firstSnap = false;
      renderTabs();
      subs.forEach((f) => f(todayOrders));
    }, errToast);
  }

  // Gece yarısı geçişi
  const dayTimer = setInterval(() => {
    const k = dayKey();
    if (k !== today) { today = k; todayOrders = []; startToday(); subs.forEach((f) => f([])); }
  }, 60000);

  // Tekrarlayan alarm: "Yeni" durumda bekleyen sipariş varken her 30 saniyede bir ses çalar.
  // Sekme başlığı: bekleyen yeni sipariş varken "🔔 (2) Yeni sipariş" ile asıl başlık arasında gidip gelir.
  const baseTitle = document.title;
  let flip = false;
  const titleTimer = setInterval(() => {
    const n = newCount();
    const calls = openCalls.length;
    if (calls > 0 || n > 0) {
      flip = !flip;
      const alert = calls > 0 ? `🛎️ Personel çağrısı${calls > 1 ? ` (${calls})` : ''}` : `🔔 (${n}) Yeni sipariş`;
      document.title = flip ? alert : baseTitle;
    } else { document.title = baseTitle; }
  }, 1000);

  const alarmTimer = setInterval(() => { if (soundOn() && newCount() > 0) beep(); }, 30000);
  // Cevaplanmayan personel çağrısı varken zil her 20 saniyede bir tekrar çalar.
  const callTimer = setInterval(() => { renderCalls(); if (soundOn() && openCalls.length > 0) bell(); }, 20000);

  // Panel açıkken ekran kararmasın (sipariş kaçmasın). Destek yoksa sessizce atlanır.
  let wake = null;
  const lockScreen = async () => {
    try {
      if ('wakeLock' in navigator && document.visibilityState === 'visible' && !wake) {
        wake = await navigator.wakeLock.request('screen');
        wake.addEventListener('release', () => { wake = null; });
      }
    } catch { /* yoksay */ }
  };
  const onVisible = () => { beat(); if (document.visibilityState === 'visible') lockScreen(); };
  document.addEventListener('visibilitychange', onVisible);
  lockScreen();

  beat();
  startToday();
  startCalls();
  renderTabs();
  mountTab();

  return () => {
    clearInterval(dayTimer);
    clearInterval(alarmTimer);
    clearInterval(callTimer);
    if (unsubCalls) unsubCalls();
    clearInterval(titleTimer);
    clearInterval(presTimer);
    unsubPresence();
    document.title = baseTitle;
    document.removeEventListener('visibilitychange', onVisible);
    if (wake) { wake.release().catch(() => {}); wake = null; }
    if (unsubToday) unsubToday();
    if (tabCleanup) tabCleanup();
  };
}

// ============================================================
//  SİPARİŞLER
// ============================================================
function ordersTab(box, P) {
  let date = P.today();
  let filter = 'active';
  let orders = P.getToday();
  let unsub = null;
  let fresh = new Set();
  let seen = new Set(orders.map((o) => o.id));
  let photos = {}; // userId -> fotoğraf (kişiler koleksiyonundan canlı)

  const dateInput = h('input', { class: 'input', type: 'date', value: date, max: P.today(),
    onchange: () => { date = dateInput.value || P.today(); subscribe(); } });
  const soundBtn = h('button', { class: 'btn sm ghost', onclick: () => {
    unlockAudio(); setSound(!soundOn()); paintSound();
    if (soundOn()) beep();
  } });
  const paintSound = () => { soundBtn.textContent = soundOn() ? '🔔 Ses açık' : '🔕 Ses kapalı'; };
  paintSound();
  const dayNote = h('div', { class: 'daynote' });
  const paintDay = () => {
    const isToday = date === P.today();
    dayNote.className = 'daynote' + (isToday ? '' : ' past');
    dayNote.textContent = isToday ? `Bugün · ${fmtDay(date)}` : `⚠ Geçmiş gün: ${fmtDay(date)}`;
  };
  const filters = h('div', { class: 'chips' });
  const summary = h('div');
  const list = h('div', { class: 'board' });

  box.append(
    h('div', { class: 'toolbar' },
      h('button', { class: 'btn sm ghost', onclick: () => { date = P.today(); dateInput.value = date; subscribe(); } }, 'Bugün'),
      dateInput, soundBtn,
      session.isAdmin ? h('button', { class: 'btn sm ghost', style: { color: 'var(--err)' }, onclick: clearDay }, '🗑 Günü temizle') : null),
    dayNote, filters, summary, list);
  paintDay();

  // Deneme kayıtları için: seçili günün tüm siparişlerini siler (yalnızca yönetici).
  async function clearDay() {
    const n = orders.length;
    if (!n) { toast('Bu günde silinecek sipariş yok', 'ok'); return; }
    if (!confirm(`${fmtDay(date)} gününün ${n} siparişi KALICI olarak silinecek.\nBu işlem geri alınamaz. Devam edilsin mi?`)) return;
    const typed = prompt('Onaylamak için SİL yazın:');
    if (!typed || typed.trim().toLocaleUpperCase('tr') !== 'SİL') { toast('Vazgeçildi'); return; }
    try {
      for (let i = 0; i < orders.length; i += 400) {
        const batch = writeBatch(db);
        orders.slice(i, i + 400).forEach((o) => batch.delete(doc(db, 'orders', o.id)));
        await batch.commit();
      }
      // Sipariş numarası yeniden 1'den başlasın
      try { await deleteDoc(doc(db, 'counters', date)); } catch (e) { console.warn(e); }
      toast(`${n} sipariş silindi`, 'ok');
    } catch (e) { errToast(e); }
  }

  const FILTERS = [['active', 'Aktif'], ['new', 'Yeni'], ['preparing', 'Hazırlanıyor'], ['ready', 'Hazır'], ['delivered', 'Teslim'], ['cancelled', 'İptal'], ['all', 'Tümü']];

  function matches(o) {
    if (filter === 'all') return true;
    if (filter === 'active') return OPEN_STATUSES.includes(o.status);
    return o.status === filter;
  }

  function render() {
    filters.replaceChildren(...FILTERS.map(([k, label]) => {
      const n = orders.filter((o) => (k === 'all' ? true : k === 'active' ? OPEN_STATUSES.includes(o.status) : o.status === k)).length;
      return h('button', { class: 'chip' + (k === filter ? ' on' : ''), onclick: () => { filter = k; render(); } }, label, h('span', { class: 'n' }, n));
    }));
    const shown = orders.filter(matches).sort((a, b) => {
      const na = a.status === 'new' ? 0 : 1, nb = b.status === 'new' ? 0 : 1;
      if (na !== nb) return na - nb; // yeni siparişler her zaman en üstte
      const ta = a.createdAt?.toMillis?.() ?? 0, tb = b.createdAt?.toMillis?.() ?? 0;
      return filter === 'active' || na === 0 ? ta - tb : tb - ta;
    });
    list.replaceChildren(...(shown.length ? shown.map(orderCard) : [h('div', { class: 'empty' }, 'Bu görünümde sipariş yok.')]));
    renderSummary();
  }

  // Hazırlanacak (yeni + hazırlanıyor) siparişlerin içecek bazında toplamı: ocakta tek seferde hazırlamak için.
  function renderSummary() {
    const m = new Map();
    let total = 0;
    for (const o of orders) {
      if (o.status !== 'new' && o.status !== 'preparing') continue;
      for (const it of o.items || []) {
        const q = Number(it.qty) || 0;
        const r = m.get(it.name) || { qty: 0, opts: new Map() };
        r.qty += q; total += q;
        if (it.option) r.opts.set(it.option, (r.opts.get(it.option) || 0) + q);
        m.set(it.name, r);
      }
    }
    if (!m.size) { summary.replaceChildren(); return; }
    const rows = [...m.entries()].sort((a, b) => b[1].qty - a[1].qty);
    summary.replaceChildren(h('div', { class: 'sum-card' },
      h('div', { class: 'sum-title' }, `🧮 Hazırlanacak toplam: ${total} içecek`),
      h('div', { class: 'sum-list' }, rows.map(([name, r]) => h('div', { class: 'sum-item' },
        h('b', {}, `${r.qty} × ${name}`),
        r.opts.size ? h('span', { class: 'sum-opts' }, [...r.opts].map(([k, v]) => `${k} ×${v}`).join(' · ')) : null)))));
  }

  function orderCard(o) {
    const idx = FLOW.indexOf(o.status);
    const next = idx >= 0 ? FLOW[idx + 1] : null;
    const prep = minutesBetween(o.createdAt, o.times?.ready);
    const waiting = OPEN_STATUSES.includes(o.status) ? minutesBetween(o.createdAt, new Date()) : null;
    const go = (st) => async () => {
      try { await setOrderStatus(o.id, st); } catch (e) { errToast(e); }
    };
    const late = (o.status === 'new' || o.status === 'preparing') && waiting != null && waiting >= 10;
    return h('article', { class: `order s-${o.status}` + (fresh.has(o.id) ? ' fresh' : '') + (late ? ' late' : '') + (o.status === 'new' ? ' alert-new' : '') },
      h('div', { class: 'order-top' },
        o.status === 'new' ? h('span', { class: 'new-badge' }, 'YENİ') : null,
        avatar(o.name, o.customerType === 'user' ? photos[o.userId] : '', 40),
        h('span', { class: 'order-no' }, '#' + o.number),
        h('strong', {}, o.name),
        h('span', { class: 'tag ' + (o.customerType === 'guest' ? 'guest' : 'user') },
          o.customerType === 'guest' ? 'Misafir' + (o.qrName ? ` · ${o.qrName}` : '') : 'Sabit'),
        h('span', { class: 'order-time' }, fmtTime(o.createdAt))),
      h('ul', { class: 'items' }, (o.items || []).map((i) => h('li', {}, h('b', {}, `${i.qty} ×`), ' ', i.name,
        i.option ? h('span', { class: 'opt-txt' }, ` (${i.option})`) : null))),
      o.note ? h('div', { class: 'note' }, '📝 ' + o.note) : null,
      h('div', { class: 'meta' },
        h('span', { class: `status s-${o.status}` }, STATUS[o.status].label),
        late ? h('span', { class: 'late-tag' }, '⚠ Gecikti') : null,
        waiting != null ? h('span', {
          class: 'wait' + ((o.status === 'new' || o.status === 'preparing')
            ? (waiting >= 10 ? ' wait-late' : waiting >= 5 ? ' wait-warn' : ' wait-ok') : '')
        }, `⏱ ${durText(waiting)} önce`) : null,
        prep != null && o.status !== 'cancelled' ? h('span', {}, `Hazırlık süresi: ${durText(prep)}`) : null),
      h('div', { class: 'actions' },
        next ? h('button', { class: 'btn next' + (next === 'ready' || next === 'delivered' ? ' ok' : ''), onclick: go(next) },
          next === 'preparing' ? '▶ Hazırlamaya başla' : next === 'ready' ? '✔ Hazır' : '📦 Teslim edildi') : null,
        ...Object.keys(STATUS).filter((s) => s !== o.status && s !== next).map((s) => h('button', {
          class: 'mini' + (s === 'cancelled' ? ' danger' : ''),
          onclick: s === 'cancelled'
            ? () => { if (confirm(`#${o.number} numaralı siparişi iptal etmek istiyor musunuz?`)) go('cancelled')(); }
            : go(s)
        }, STATUS[s].short)),
        session.isAdmin ? h('button', {
          class: 'mini danger', title: 'Kalıcı olarak sil',
          onclick: async () => {
            if (!confirm(`#${o.number} numaralı sipariş (${o.name}) KALICI olarak silinsin mi?\nBu işlem geri alınamaz.`)) return;
            try { await deleteDoc(doc(db, 'orders', o.id)); toast('Sipariş silindi', 'ok'); } catch (e) { errToast(e); }
          }
        }, '🗑 Sil') : null));
  }

  function setOrders(list) {
    // Yeni gelenleri kısa süre vurgula
    fresh = new Set(list.filter((o) => !seen.has(o.id) && seen.size > 0).map((o) => o.id));
    list.forEach((o) => seen.add(o.id));
    orders = list;
    render();
    if (fresh.size) setTimeout(() => { fresh = new Set(); }, 4000);
  }

  function subscribe() {
    paintDay();
    if (unsub) { unsub(); unsub = null; }
    seen = new Set();
    if (date === P.today()) {
      orders = P.getToday(); seen = new Set(orders.map((o) => o.id)); render();
      unsub = P.watchToday(setOrders);
    } else {
      orders = []; render();
      unsub = onSnapshot(query(collection(db, 'orders'), where('dayKey', '==', date)), (snap) => {
        orders = snap.docs.map(dataOf); render();
      }, errToast);
    }
  }

  subscribe();
  const unsubUsers = onSnapshot(collection(db, 'users'), (snap) => {
    const next = {};
    snap.docs.forEach((d) => { next[d.id] = d.data().photo || ''; });
    // Yalnızca fotoğraf gerçekten değiştiyse yeniden çiz (büyük görseller her seferinde çözülmesin)
    const sig = (m) => Object.keys(m).sort().map((k) => `${k}:${m[k].length}:${m[k].slice(-24)}`).join('|');
    const changed = sig(next) !== sig(photos);
    photos = next;
    if (changed) render();
  }, () => {});
  // Geçen süreleri güncel tut: yalnızca açık (bekleyen) sipariş varken yeniden çiz
  const tick = setInterval(() => { if (orders.some((o) => OPEN_STATUSES.includes(o.status))) render(); }, 30000);
  return () => { clearInterval(tick); if (unsub) unsub(); unsubUsers(); };
}

// ============================================================
//  MENÜ
// ============================================================
function menuTab(box) {
  const list = h('div');
  let drinks = [];
  let waitingBy = {}; // içecekId -> bekleyen kişi sayısı
  const head = h('div', { class: 'toolbar' },
    h('button', { class: 'btn', onclick: () => drinkForm(null, drinks) }, '+ Yeni içecek'));
  box.append(head, list);

  function render() {
    if (!drinks.length) {
      list.replaceChildren(h('div', { class: 'card stack' },
        h('p', { style: { margin: 0 } }, 'Menü boş. Başlangıç menüsünü (çay, kahve ve diğer içecekler) tek dokunuşla yükleyebilirsiniz.'),
        h('button', { class: 'btn', onclick: seed }, '⬇ Başlangıç menüsünü yükle')));
      return;
    }
    const cats = [...new Set(drinks.map((d) => d.category || 'Diğer'))].sort((a, b) => categoryRank(a) - categoryRank(b) || a.localeCompare(b, 'tr'));
    list.replaceChildren(...cats.flatMap((c) => [
      h('div', { class: 'group-title' }, c),
      h('div', { class: 'list' }, sortDrinks(drinks.filter((d) => (d.category || 'Diğer') === c)).map(row))
    ]));
  }

  function row(d) {
    const out = d.outOfStock === true;
    const waiting = waitingBy[d.id] || 0;
    return h('div', { class: 'item-row' + (d.active === false ? ' off' : '') },
      h('div', { class: 'ico' }, drinkArt(d, 44)),
      h('div', { class: 'txt' }, h('b', {}, d.name, out ? h('span', { class: 'stock-badge' }, 'Stokta yok') : null),
        h('span', { class: 'muted small' }, (d.optionChoices?.length ? `${d.optionLabel || 'Seçenek'}: ${d.optionChoices.join(', ')}` : 'Seçenek yok')),
        waiting ? h('span', { class: 'muted small' }, `🔔 ${waiting} kişi haber bekliyor`) : null),
      h('button', {
        class: 'btn sm' + (out ? '' : ' ghost'), type: 'button', title: out ? 'Tekrar stokta' : 'Stokta yok olarak işaretle',
        onclick: async () => {
          try {
            await updateDoc(doc(db, 'drinks', d.id), { outOfStock: !out });
            if (out && waiting) toast(`Stokta olarak işaretlendi. ${waiting} kişi haber bekliyor: "Haber Ver" sekmesinden bildirin.`, 'ok', 6000);
          } catch (err) { errToast(err); }
        }
      }, out ? '✓ Geldi' : 'Stok yok'),
      h('label', { class: 'switch', title: 'Aktif / Pasif' },
        h('input', { type: 'checkbox', checked: d.active !== false, onchange: async (e) => {
          try { await updateDoc(doc(db, 'drinks', d.id), { active: e.target.checked }); } catch (err) { errToast(err); }
        } }), h('span', { class: 'slider' })),
      h('button', { class: 'icon-btn', 'aria-label': 'Düzenle', onclick: () => drinkForm(d, drinks) }, '✏️'),
      h('button', { class: 'icon-btn', 'aria-label': 'Sil', onclick: async () => {
        if (!confirm(`"${d.name}" menüden silinsin mi?\n(Geçici olarak kaldırmak için sağdaki anahtarla pasife alabilirsiniz.)`)) return;
        try { await deleteDoc(doc(db, 'drinks', d.id)); toast('Silindi', 'ok'); } catch (err) { errToast(err); }
      } }, '🗑'));
  }

  async function seed() {
    try {
      const batch = writeBatch(db);
      DEFAULT_DRINKS.forEach((d, i) => {
        batch.set(doc(collection(db, 'drinks')), {
          name: d.name, category: d.category, icon: d.icon || '', imageUrl: '', description: '',
          optionLabel: d.optionLabel || '', optionChoices: d.optionChoices || [], active: true, order: i + 1
        });
      });
      await batch.commit();
      toast('Başlangıç menüsü yüklendi', 'ok');
    } catch (e) { errToast(e); }
  }

  const unsub = onSnapshot(collection(db, 'drinks'), (snap) => { drinks = snap.docs.map(dataOf); render(); }, errToast);
  const unsubWait = onSnapshot(query(collection(db, 'stockAlerts'), where('status', '==', 'waiting')), (snap) => {
    waitingBy = {};
    snap.docs.forEach((x) => { const k = x.data().drinkId; waitingBy[k] = (waitingBy[k] || 0) + 1; });
    render();
  }, () => {});
  return () => { unsub(); unsubWait(); };
}

function drinkForm(d, all) {
  const isNew = !d;
  d = d || { active: true, category: 'Çay', icon: '☕', optionLabel: '', optionChoices: [] };
  const f = {
    name: h('input', { class: 'input', value: d.name || '', placeholder: 'Örn: Latte', required: true }),
    category: h('input', { class: 'input', value: d.category || '', list: 'cats', placeholder: 'Çay, Kahve, Diğer…' }),
    icon: h('input', { class: 'input', value: d.icon || '', placeholder: 'Emoji, örn: ☕', maxlength: '4' }),
    imageUrl: h('input', { class: 'input', value: d.imageUrl && !d.imageUrl.startsWith('data:') ? d.imageUrl : '', placeholder: 'https://… (isteğe bağlı)' }),
    description: h('input', { class: 'input', value: d.description || '', placeholder: 'İsteğe bağlı açıklama' }),
    optionLabel: h('input', { class: 'input', value: d.optionLabel || '', placeholder: 'Örn: Şeker' }),
    optionChoices: h('input', { class: 'input', value: (d.optionChoices || []).join(', '), placeholder: 'Virgülle ayırın: Şekersiz, 1 şeker, 2 şeker' }),
    order: h('input', { class: 'input', type: 'number', value: d.order ?? (all.length + 1) }),
    active: h('input', { type: 'checkbox', checked: d.active !== false }),
    outOfStock: h('input', { type: 'checkbox', checked: d.outOfStock === true })
  };
  const cats = h('datalist', { id: 'cats' }, ['Çay', 'Kahve', 'Diğer', ...new Set(all.map((x) => x.category).filter(Boolean))].map((c) => h('option', { value: c })));
  // Yüklenen fotoğraf (küçültülmüş JPEG) imageUrl alanına veri adresi olarak yazılır.
  let photo = d.imageUrl && d.imageUrl.startsWith('data:') ? d.imageUrl : '';
  const preview = h('span', { style: { display: 'inline-flex' } });
  const renderPreview = () => preview.replaceChildren(drinkArt({
    name: f.name.value || d.name, category: f.category.value || d.category, icon: f.icon.value, imageUrl: photo || f.imageUrl.value.trim()
  }, 72));
  const photoInput = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
  photoInput.addEventListener('change', async () => {
    const file = photoInput.files && photoInput.files[0];
    if (!file) return;
    try { photo = await resizeImage(file, 280, 0.85); renderPreview(); } catch (err) { errToast(err); }
    photoInput.value = '';
  });
  const photoBtn = h('button', { class: 'btn sm ghost', type: 'button', onclick: () => photoInput.click() }, '📷 Fotoğraf yükle');
  const clearBtn = h('button', { class: 'btn sm ghost', type: 'button', onclick: () => { photo = ''; f.imageUrl.value = ''; renderPreview(); } }, 'Çizime dön');
  f.name.addEventListener('input', renderPreview);
  f.category.addEventListener('input', renderPreview);
  f.imageUrl.addEventListener('input', renderPreview);
  renderPreview();

  const save = h('button', { class: 'btn big', type: 'submit' }, 'Kaydet');
  const form = h('form', {
    class: 'stack',
    onsubmit: async (e) => {
      e.preventDefault();
      const name = f.name.value.trim();
      if (!name) { toast('İçecek adı gerekli', 'err'); return; }
      const data = {
        name, category: f.category.value.trim() || 'Diğer', icon: f.icon.value.trim(), imageUrl: photo || f.imageUrl.value.trim(),
        description: f.description.value.trim(), optionLabel: f.optionLabel.value.trim(),
        optionChoices: f.optionChoices.value.split(',').map((s) => s.trim()).filter(Boolean),
        order: Number(f.order.value) || 0, active: f.active.checked, outOfStock: f.outOfStock.checked
      };
      if (data.optionChoices.length && !data.optionLabel) data.optionLabel = 'Seçenek';
      save.disabled = true;
      try {
        if (isNew) await addDoc(collection(db, 'drinks'), data); else await updateDoc(doc(db, 'drinks', d.id), data);
        close(); toast('Kaydedildi', 'ok');
      } catch (err) { save.disabled = false; errToast(err); }
    }
  },
    h('label', { class: 'field' }, 'İçecek adı', f.name),
    h('label', { class: 'field' }, 'Kategori', f.category, cats),
    h('div', { class: 'row' },
      h('label', { class: 'field grow' }, 'İkon (emoji)', f.icon),
      h('label', { class: 'field', style: { width: '110px' } }, 'Sıra', f.order)),
    h('div', { class: 'field' }, h('span', {}, 'Görünüm'),
      h('div', { class: 'row', style: { alignItems: 'center', gap: '12px', flexWrap: 'wrap' } }, preview, photoBtn, photoInput, clearBtn),
      h('span', { class: 'muted small' }, 'Fotoğraf yüklemezseniz içecek adına uygun hazır çizim otomatik gösterilir.')),
    h('label', { class: 'field' }, 'Ya da görsel adresi (isteğe bağlı)', f.imageUrl),
    h('label', { class: 'field' }, 'Açıklama', f.description),
    h('label', { class: 'field' }, 'Seçenek başlığı (örn: Şeker)', f.optionLabel),
    h('label', { class: 'field' }, 'Seçenekler', f.optionChoices),
    h('label', { class: 'row' }, h('span', { class: 'switch' }, f.active, h('span', { class: 'slider' })), h('b', {}, 'Aktif (siparişe açık)')),
    h('label', { class: 'row' }, h('span', { class: 'switch' }, f.outOfStock, h('span', { class: 'slider' })), h('b', {}, 'Stokta yok ("Gelince haber ver" gösterilir)')),
    save);
  const close = modal(isNew ? 'Yeni içecek' : 'İçeceği düzenle', form);
}

// ============================================================
//  HABER VER (stokta olmayan içecek için bırakılan telefonlar)
// ============================================================
function waLink(phone, text) {
  let n = normalizePhone(phone);
  if (n.startsWith('00')) n = n.slice(2);
  else if (n.startsWith('0')) n = '90' + n.slice(1);
  else if (n.length === 10) n = '90' + n;
  return 'https://wa.me/' + n + (text ? '?text=' + encodeURIComponent(text) : '');
}
const waText = (a) => `Merhaba ${a.name}, istediğiniz ${a.drinkName || 'içecek'} tekrar stokta. Çay ocağından sipariş verebilirsiniz ☕`;

function alertsTab(box) {
  let alerts = [];
  let drinks = [];
  const list = h('div', { class: 'stack' });
  box.append(h('p', { class: 'muted small', style: { margin: '0 0 8px' } },
    'Stokta olmayan içecek için "Gelince haber ver"e basan kişilerin telefonları. İçecek gelince "WhatsApp ile haber ver"e basın: hazır mesajla WhatsApp açılır, göndermeniz yeter.'), list);

  const date = (a) => toDate(a.createdAt)?.getTime() ?? Date.now();
  function render() {
    const waiting = alerts.filter((a) => a.status === 'waiting').sort((a, b) => date(a) - date(b));
    const done = alerts.filter((a) => a.status === 'notified').sort((a, b) => date(b) - date(a)).slice(0, 20);
    if (!waiting.length && !done.length) { list.replaceChildren(h('div', { class: 'empty' }, 'Haber bekleyen kimse yok.')); return; }
    const byDrink = new Map();
    waiting.forEach((a) => { if (!byDrink.has(a.drinkId)) byDrink.set(a.drinkId, []); byDrink.get(a.drinkId).push(a); });
    const nodes = [];
    byDrink.forEach((rows, drinkId) => {
      const d = drinks.find((x) => x.id === drinkId);
      const out = d ? d.outOfStock === true : false;
      nodes.push(h('div', { class: 'group-title' }, rows[0].drinkName || d?.name || 'İçecek', ` · ${rows.length} kişi`,
        out ? h('span', { class: 'stock-badge' }, 'Hâlâ stokta yok') : h('span', { class: 'stock-badge', style: { color: '#14532d', background: '#e6f6ec' } }, 'Stokta ✓')));
      nodes.push(h('div', { class: 'stack' }, rows.map((a) => alertRow(a))));
    });
    if (done.length) {
      nodes.push(h('div', { class: 'group-title' }, 'Haber verilenler (son 20)'));
      nodes.push(h('div', { class: 'stack' }, done.map((a) => alertRow(a))));
    }
    list.replaceChildren(...nodes);
  }
  function alertRow(a) {
    const isDone = a.status === 'notified';
    return h('div', { class: 'alert-row' + (isDone ? ' done' : '') },
      h('div', { class: 'txt' }, h('b', {}, a.name),
        h('div', {}, h('a', { href: 'tel:+' + (normalizePhone(a.phone).startsWith('0') ? '90' + normalizePhone(a.phone).slice(1) : normalizePhone(a.phone)) }, '📞 ' + prettyPhone(a.phone))),
        h('span', { class: 'muted small' }, `${isDone ? a.drinkName + ' · ' : ''}${fmtDayShort(dayKey(toDate(a.createdAt) || new Date()))} ${fmtTime(a.createdAt)}`)),
      h('a', {
        class: 'btn sm ghost', href: waLink(a.phone, waText(a)), target: '_blank', rel: 'noopener',
        onclick: () => {
          // WhatsApp açılınca kayıt "haber verildi" olur (tekrar yazılmasın)
          if (!isDone) updateDoc(doc(db, 'stockAlerts', a.id), { status: 'notified', notifiedAt: serverTimestamp() }).catch(errToast);
        }
      }, isDone ? 'Tekrar yaz' : '💬 WhatsApp ile haber ver'),
      isDone ? null : h('button', { class: 'btn sm ok', type: 'button', onclick: async () => {
        try { await updateDoc(doc(db, 'stockAlerts', a.id), { status: 'notified', notifiedAt: serverTimestamp() }); } catch (e) { errToast(e); }
      } }, '✓ Haber verildi'),
      h('button', { class: 'icon-btn', 'aria-label': 'Sil', onclick: async () => {
        if (!confirm(`${a.name} kaydı silinsin mi?`)) return;
        try { await deleteDoc(doc(db, 'stockAlerts', a.id)); } catch (e) { errToast(e); }
      } }, '🗑'));
  }
  const u1 = onSnapshot(collection(db, 'stockAlerts'), (snap) => { alerts = snap.docs.map(dataOf); render(); }, errToast);
  const u2 = onSnapshot(collection(db, 'drinks'), (snap) => { drinks = snap.docs.map(dataOf); render(); }, () => {});
  render();
  return () => { u1(); u2(); };
}

// ============================================================
//  ÇAĞRILAR (personel çağrı geçmişi)
// ============================================================
const CALL_LABEL = { open: 'Açık', done: 'İlgilenildi', cancelled: 'İptal' };
const CALL_STALE_MIN = 5; // bu süreyi aşan açık çağrı "cevapsız" sayılır

function callsTab(box, P) {
  let date = P.today();
  let rows = [];
  const dateInput = h('input', { class: 'input', type: 'date', value: date, max: P.today(),
    onchange: () => { date = dateInput.value || P.today(); subscribe(); } });
  const summary = h('div', { class: 'muted', style: { margin: '8px 0' } });
  const list = h('div', { class: 'list' });
  let unsub = null;

  const stateOf = (c) => {
    if (c.status === 'open') return minutesBetween(c.createdAt, new Date()) >= CALL_STALE_MIN ? 'stale' : 'open';
    return c.status;
  };

  function render() {
    const sorted = [...rows].sort((a, b) => (toDate(b.createdAt)?.getTime() ?? Date.now()) - (toDate(a.createdAt)?.getTime() ?? Date.now()));
    const count = (k) => sorted.filter((c) => stateOf(c) === k || (k === 'open' && stateOf(c) === 'stale')).length;
    summary.textContent = sorted.length
      ? `Toplam ${sorted.length} çağrı · ${count('done')} ilgilenildi · ${count('cancelled')} iptal · ${count('open')} açık`
      : '';
    list.replaceChildren(...(sorted.length ? sorted.map((c) => {
      const st = stateOf(c);
      const wait = c.status === 'done' ? minutesBetween(c.createdAt, c.handledAt) : null;
      const detail = [
        c.qrName ? '📍 ' + c.qrName : null,
        c.message || null,
        c.status === 'done' ? `${c.handledBy || 'Görevli'} ilgilendi${wait != null ? ' · ' + durText(wait) + ' içinde' : ''}` : null,
        st === 'stale' ? `${durText(minutesBetween(c.createdAt, new Date()))} bekliyor, cevapsız` : null
      ].filter(Boolean).join(' · ');
      return h('div', { class: 'item-row call-log' + (st === 'stale' ? ' stale' : '') },
        h('div', { class: 'call-time' }, fmtTime(c.createdAt)),
        h('div', { class: 'txt' }, h('b', {}, c.name), h('span', { class: 'muted small' }, detail)),
        h('span', { class: `call-state s-${st}` }, st === 'stale' ? 'Cevapsız' : CALL_LABEL[c.status] || c.status));
    }) : [h('div', { class: 'empty' }, 'Bu tarihte çağrı yok.')]));
  }

  function subscribe() {
    if (unsub) unsub();
    unsub = onSnapshot(query(collection(db, 'callLog'), where('dayKey', '==', date)), (snap) => {
      rows = snap.docs.map(dataOf); render();
    }, errToast);
  }

  box.append(
    h('p', { class: 'muted' }, 'Personel çağrıları gün gün kaydedilir. Bu özelliğin açıldığı andan önceki çağrılar listelenmez.'),
    h('div', { class: 'toolbar' },
      h('button', { class: 'btn sm ghost', onclick: () => { date = P.today(); dateInput.value = date; subscribe(); } }, 'Bugün'),
      dateInput),
    summary, list);
  subscribe();
  const tick = setInterval(render, 30000); // açık çağrıların bekleme süresi güncellensin
  return () => { if (unsub) unsub(); clearInterval(tick); };
}

// ============================================================
//  KİŞİLER
// ============================================================
function usersTab(box) {
  const nameInput = h('input', { class: 'input', placeholder: 'Yeni kişi adı', maxlength: '40' });
  const list = h('div', { class: 'list' });
  let current = []; // ekrandaki sırayla kişiler
  let newPhoto = '';
  const newPhotoInput = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
  const newPhotoBtn = h('button', { class: 'btn ghost', type: 'button', onclick: () => newPhotoInput.click() }, '📷 Fotoğraf');
  newPhotoInput.addEventListener('change', async () => {
    const f = newPhotoInput.files && newPhotoInput.files[0];
    if (!f) return;
    try { newPhoto = await resizeImage(f); newPhotoBtn.textContent = '✅ Fotoğraf seçildi'; } catch (e) { newPhoto = ''; errToast(e); }
    newPhotoInput.value = '';
  });
  const add = async () => {
    const name = nameInput.value.trim();
    if (!name) return;
    try {
      const data = { name, createdAt: serverTimestamp() };
      if (newPhoto) data.photo = newPhoto;
      // Elle sıralama yapıldıysa yeni kişi listenin sonuna eklenir
      if (current.some((u) => u.order != null)) data.order = Math.max(...current.map((u) => u.order ?? 0)) + 1;
      await addDoc(collection(db, 'users'), data);
      nameInput.value = ''; newPhoto = ''; newPhotoBtn.textContent = '📷 Fotoğraf';
      toast('Kişi eklendi', 'ok');
    } catch (e) { errToast(e); }
  };
  nameInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') add(); });

  // Mevcut kişinin fotoğrafını seç / değiştir
  const pickPhoto = (u) => {
    const input = h('input', { type: 'file', accept: 'image/*', style: { display: 'none' } });
    input.addEventListener('change', async () => {
      const f = input.files && input.files[0];
      if (!f) return;
      try {
        const photo = await resizeImage(f);
        await updateDoc(doc(db, 'users', u.id), { photo });
        toast('Fotoğraf kaydedildi', 'ok');
      } catch (e) { errToast(e); }
    });
    input.click();
  };

  // Kişiyi bir yukarı (-1) veya aşağı (+1) taşır; tüm sıra numaraları tek seferde kaydedilir
  const move = async (id, step) => {
    const next = [...current];
    const i = next.findIndex((u) => u.id === id);
    const j = i + step;
    if (i < 0 || j < 0 || j >= next.length) return;
    [next[i], next[j]] = [next[j], next[i]];
    try {
      const batch = writeBatch(db);
      next.forEach((u, k) => { if (u.order !== k + 1) batch.update(doc(db, 'users', u.id), { order: k + 1 }); });
      await batch.commit();
    } catch (e) { errToast(e); }
  };

  box.append(
    h('p', { class: 'muted' }, 'Sırayı ▲ ▼ düğmeleriyle değiştirin; ad seçme ekranında da aynı sıra görünür.'),
    h('p', { class: 'muted' }, 'Sabit kullanıcılar uygulamada kendi adlarını seçerek veya kişisel bağlantılarıyla sipariş verir. Fotoğraf eklemek için kişinin simgesine dokunun.'),
    h('div', { class: 'toolbar' }, nameInput, newPhotoBtn, newPhotoInput, h('button', { class: 'btn', onclick: add }, '+ Ekle')),
    list);

  return onSnapshot(collection(db, 'users'), (snap) => {
    const users = sortUsers(snap.docs.map(dataOf));
    current = users;
    list.replaceChildren(...(users.length ? users.map((u, i) => h('div', { class: 'item-row user-row' },
      h('div', { class: 'move-btns' },
        h('button', { class: 'move-btn', type: 'button', disabled: i === 0, title: 'Yukarı taşı', 'aria-label': `${u.name} yukarı taşı`, onclick: () => move(u.id, -1) }, '▲'),
        h('button', { class: 'move-btn', type: 'button', disabled: i === users.length - 1, title: 'Aşağı taşı', 'aria-label': `${u.name} aşağı taşı`, onclick: () => move(u.id, 1) }, '▼')),
      h('div', { class: 'ico' },
        h('button', { class: 'avatar-btn', type: 'button', title: 'Fotoğraf ekle / değiştir', 'aria-label': 'Fotoğraf ekle veya değiştir', onclick: () => pickPhoto(u) }, avatar(u.name, u.photo, 40))),
      h('div', { class: 'txt' }, h('b', {}, u.name), h('span', { class: 'linkbox' }, `${baseUrl()}#/u/${u.id}`)),
      h('div', { class: 'user-actions' },
      u.photo ? h('button', { class: 'icon-btn', 'aria-label': 'Fotoğrafı kaldır', title: 'Fotoğrafı kaldır', onclick: async () => {
        try { await updateDoc(doc(db, 'users', u.id), { photo: deleteField() }); toast('Fotoğraf kaldırıldı', 'ok'); } catch (e) { errToast(e); }
      } }, '🖼️✖') : null,
      h('button', { class: 'btn sm ghost', onclick: () => copyText(`${baseUrl()}#/u/${u.id}`) }, '🔗 Bağlantı'),
      h('button', { class: 'icon-btn', 'aria-label': 'Adı düzenle', onclick: () => renameUser(u) }, '✏️'),
      h('button', { class: 'icon-btn', 'aria-label': 'Sil', onclick: async () => {
        if (!confirm(`"${u.name}" silinsin mi? Geçmiş siparişleri raporlarda kalır.`)) return;
        try { await deleteDoc(doc(db, 'users', u.id)); toast('Silindi', 'ok'); } catch (e) { errToast(e); }
      } }, '🗑')))) : [h('div', { class: 'empty' }, 'Henüz kişi yok. Yukarıdan ekleyin (4-5 kişi).')]));
  }, errToast);
}

function renameUser(u) {
  const input = h('input', { class: 'input', value: u.name, maxlength: '40' });
  const form = h('form', {
    class: 'stack',
    onsubmit: async (e) => {
      e.preventDefault();
      const name = input.value.trim();
      if (!name) return;
      try { await updateDoc(doc(db, 'users', u.id), { name }); close(); toast('Güncellendi', 'ok'); } catch (err) { errToast(err); }
    }
  }, input, h('button', { class: 'btn big', type: 'submit' }, 'Kaydet'));
  const close = modal('Kişi adını düzenle', form);
  setTimeout(() => input.select(), 50);
}

// ============================================================
//  GÖREVLİLER (yalnızca yönetici)
// ============================================================
function staffTab(box) {
  const nameInput = h('input', { class: 'input', placeholder: 'Görevli adı', maxlength: '40' });
  const userInput = h('input', { class: 'input', placeholder: 'Kullanıcı adı (örn: mehmet)', maxlength: '30', autocomplete: 'off', autocapitalize: 'none' });
  const passInput = h('input', { class: 'input', type: 'text', placeholder: 'Geçici şifre (en az 6 karakter)', autocomplete: 'off' });
  const genderSel = h('select', { class: 'input' }, h('option', { value: 'male' }, '👨‍🍳 Erkek'), h('option', { value: 'female' }, '👩‍🍳 Kadın'));
  const addBtn = h('button', { class: 'btn', type: 'submit' }, '+ Görevli ekle');
  const list = h('div', { class: 'list' });

  const add = async (e) => {
    e.preventDefault();
    const name = nameInput.value.trim();
    const username = normalizeUsername(userInput.value);
    const pass = passInput.value;
    if (!name || !username) { toast('Ad ve kullanıcı adı gerekli', 'err'); return; }
    if (!/^[a-z0-9._-]{3,30}$/.test(username)) {
      toast('Kullanıcı adı 3-30 karakter olmalı; harf, rakam, nokta, tire ve alt çizgi kullanılabilir', 'err', 5000); return;
    }
    if (pass.length < 6) { toast('Şifre en az 6 karakter olmalı', 'err'); return; }
    addBtn.disabled = true;
    try {
      const uid = await createStaffAccount(staffEmail(username), pass);
      if ((await getDoc(doc(db, 'staff', uid))).exists()) {
        toast('Bu kullanıcı adı zaten görevli listesinde.', 'err', 5000);
      } else {
        await setDoc(doc(db, 'staff', uid), { name, username, gender: genderSel.value, active: true, createdAt: serverTimestamp() });
        nameInput.value = ''; userInput.value = ''; passInput.value = '';
        toast('Görevli eklendi', 'ok');
      }
    } catch (err) {
      if (err.code === 'staff/old-account-password') toast('"' + username + '" adıyla daha önce açılmış bir hesap var ve şifresi girdiğinizden farklı. Eski şifreyi yazın ya da farklı bir ad seçin (örn: ' + username + '2).', 'err', 8000);
      else if (err.code === 'auth/email-already-in-use') toast('Bu kullanıcı adı daha önce kullanılmış. Farklı bir ad seçin (örn: ' + username + '2).', 'err', 6000);
      else errToast(err);
    }
    addBtn.disabled = false;
  };

  box.append(
    h('p', { class: 'muted' }, 'Görevliler kullanıcı adı ve şifreyle girer; yalnızca Siparişler sekmesini görür ve sipariş durumunu değiştirir. Şifreyi kendileri panelden değiştirebilir. Pasife alınan görevli yetkisiz kalır.'),
    h('form', { class: 'stack', style: { maxWidth: '520px' }, onsubmit: add }, nameInput, userInput, h('label', { class: 'field' }, 'Profil görseli', genderSel), passInput, addBtn),
    list);

  let staffRows = [];
  let pres = {};
  const unsubPres = onSnapshot(collection(db, 'presence'), (snap) => {
    pres = Object.fromEntries(snap.docs.map((d) => [d.id, dataOf(d)]));
    renderStaff();
  }, () => {});
  const presTick = setInterval(() => renderStaff(), 30000);
  const unsubStaff = onSnapshot(collection(db, 'staff'), (snap) => {
    staffRows = snap.docs.map(dataOf).sort((a, b) => String(a.name).localeCompare(String(b.name), 'tr'));
    renderStaff();
  }, errToast);
  function renderStaff() {
    const rows = staffRows;
    list.replaceChildren(...(rows.length ? rows.map((s) => h('div', { class: 'item-row' + (s.active === false ? ' off' : '') },
      h('div', {
        class: 'ico', title: 'Profil görselini değiştir', style: { cursor: 'pointer' },
        onclick: async () => {
          try { await updateDoc(doc(db, 'staff', s.id), { gender: s.gender === 'female' ? 'male' : 'female' }); } catch (err) { errToast(err); }
        }
      }, staffIcon(s.gender)),
      h('div', { class: 'txt' }, h('b', {}, s.name), h('span', { class: 'muted small' }, s.username || s.email || ''),
        h('span', { class: 'small presence-state' + (presenceOpen(pres[s.id]) ? ' on' : '') }, presenceText(pres[s.id]))),
      h('label', { class: 'switch', title: 'Aktif / Pasif' },
        h('input', { type: 'checkbox', checked: s.active !== false, onchange: async (e) => {
          try { await updateDoc(doc(db, 'staff', s.id), { active: e.target.checked }); } catch (err) { errToast(err); e.target.checked = !e.target.checked; }
        } }), h('span', { class: 'slider' })),
      h('button', { class: 'icon-btn', 'aria-label': 'Sil', onclick: async () => {
        if (!confirm(`"${s.name}" görevli listesinden silinsin mi? Hesabın hiçbir yetkisi kalmaz.\n\nNot: Kullanıcı adı rezerve kalır. Aynı adı sonradan yeniden eklemek için hesabın şifresini girmeniz gerekir.`)) return;
        try { await deleteDoc(doc(db, 'staff', s.id)); toast('Silindi', 'ok'); } catch (err) { errToast(err); }
      } }, '🗑'))) : [h('div', { class: 'empty' }, 'Henüz görevli yok. Yukarıdan ekleyin.')]));
  }
  return () => { unsubPres(); unsubStaff(); clearInterval(presTick); };
}

// ============================================================
//  QR KODLAR
// ============================================================
function fitText(g, text, x, y, maxW, size, weight) {
  let s = size;
  do { g.font = `${weight} ${s}px system-ui, -apple-system, "Segoe UI", Arial, sans-serif`; s -= 2; } while (g.measureText(text).width > maxW && s > 12);
  g.fillText(text, x, y);
}

async function qrCanvas(url, label) {
  const W = 800, H = 980;
  const qr = drawQr(document.createElement('canvas'), url, 680, 'M');
  const c = document.createElement('canvas');
  c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#fff'; g.fillRect(0, 0, W, H);
  g.drawImage(qr, (W - qr.width) / 2, 50);
  g.fillStyle = '#111'; g.textAlign = 'center'; g.textBaseline = 'middle';
  fitText(g, 'İçecek Siparişi Vermek İçin Okutunuz', W / 2, 50 + qr.height + 70, 740, 46, 'bold');
  if (label) { g.fillStyle = '#555'; fitText(g, label, W / 2, 50 + qr.height + 140, 740, 34, 'normal'); }
  return c;
}

function qrTab(box) {
  const nameInput = h('input', { class: 'input', placeholder: 'Alan / oda adı (örn: Toplantı Odası)', maxlength: '40' });
  const grid = h('div', { class: 'qr-grid' });
  const create = async () => {
    const name = nameInput.value.trim();
    if (!name) { toast('Bir ad yazın (örn: Toplantı Odası)', 'err'); return; }
    try { await addDoc(collection(db, 'qrcodes'), { name, active: true, createdAt: serverTimestamp() }); nameInput.value = ''; toast('QR kod oluşturuldu', 'ok'); } catch (e) { errToast(e); }
  };
  box.append(
    h('p', { class: 'muted' }, 'Misafirler bu kodu okutarak doğrudan sipariş ekranına ulaşır. QR kod yönetim paneline erişim sağlamaz. Her oda/alan için ayrı kod oluşturabilirsiniz; siparişlerde hangi kodun kullanıldığı görünür.'),
    h('div', { class: 'toolbar' }, nameInput, h('button', { class: 'btn', onclick: create }, '+ QR kod oluştur')),
    grid);

  return onSnapshot(collection(db, 'qrcodes'), (snap) => {
    const qrs = snap.docs.map(dataOf).sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0));
    grid.replaceChildren(...(qrs.length ? qrs.map(qrCard) : [h('div', { class: 'empty' }, 'Henüz QR kod yok. Yukarıdan oluşturun (örn: "Genel").')]));
  }, errToast);
}

function qrCard(q) {
  const url = `${baseUrl()}#/g/${q.id}`;
  const holder = h('div', {}, '…');
  qrCanvas(url, q.name).then((c) => { c.style.opacity = q.active === false ? '.4' : '1'; holder.replaceChildren(c); })
    .catch((e) => holder.replaceChildren(h('div', { class: 'alert err' }, e.message)));

  const getCanvas = () => qrCanvas(url, q.name);
  const safe = (q.name || 'qr').replace(/[^\p{L}\p{N}]+/gu, '-');
  return h('div', { class: 'card qr-card' },
    h('b', {}, q.name),
    holder,
    h('div', { class: 'linkbox' }, url),
    h('div', { class: 'row', style: { justifyContent: 'center' } },
      h('button', { class: 'btn sm', onclick: async () => {
        try { const c = await getCanvas(); c.toBlob((b) => downloadBlob(b, `qr-${safe}.png`), 'image/png'); } catch (e) { errToast(e); }
      } }, '⬇ PNG indir'),
      h('button', { class: 'btn sm alt', onclick: async () => {
        try {
          const c = await getCanvas();
          const w = window.open('', '_blank');
          if (!w) { toast('Açılır pencere engellendi. PNG indirip yazdırabilirsiniz.', 'err', 5000); return; }
          w.document.write(`<!doctype html><title>${q.name}</title><style>@page{margin:12mm}body{margin:0;text-align:center}img{max-width:100%;max-height:96vh}</style><img src="${c.toDataURL('image/png')}" onload="setTimeout(function(){window.print()},200)">`);
          w.document.close();
        } catch (e) { errToast(e); }
      } }, '🖨 Yazdır'),
      h('button', { class: 'btn sm ghost', onclick: () => copyText(url) }, '🔗 Kopyala')),
    h('div', { class: 'row', style: { justifyContent: 'center' } },
      h('label', { class: 'row' }, h('span', { class: 'switch' },
        h('input', { type: 'checkbox', checked: q.active !== false, onchange: async (e) => {
          try { await updateDoc(doc(db, 'qrcodes', q.id), { active: e.target.checked }); } catch (err) { errToast(err); }
        } }), h('span', { class: 'slider' })), h('span', { class: 'small' }, 'Aktif')),
      h('button', { class: 'mini danger', onclick: async () => {
        if (!confirm(`"${q.name}" QR kodu silinsin mi? Basılı kodlar çalışmaz.`)) return;
        try { await deleteDoc(doc(db, 'qrcodes', q.id)); } catch (e) { errToast(e); }
      } }, 'Sil')));
}

// ============================================================
//  RAPORLAR
// ============================================================
function reportsTab(box, P) {
  let from = addDays(P.today(), -6);
  let to = P.today();
  let orders = [];
  let stats = null;

  const fromEl = h('input', { class: 'input', type: 'date', value: from });
  const toEl = h('input', { class: 'input', type: 'date', value: to });
  const out = h('div');
  const exportBtn = h('button', { class: 'btn sm', disabled: true, onclick: () => exportExcel(orders, stats, from, to) }, '⬇ Excel\'e aktar');
  const preset = (label, f, t) => h('button', { class: 'btn sm ghost', onclick: () => { fromEl.value = f(); toEl.value = t(); load(); } }, label);

  box.append(
    h('div', { class: 'toolbar' },
      preset('Bugün', () => P.today(), () => P.today()),
      preset('Son 7 gün', () => addDays(P.today(), -6), () => P.today()),
      preset('Son 30 gün', () => addDays(P.today(), -29), () => P.today()),
      fromEl, h('span', {}, '–'), toEl,
      h('button', { class: 'btn sm', onclick: () => load() }, 'Göster'), exportBtn),
    out);

  async function load() {
    from = fromEl.value || from; to = toEl.value || to;
    if (from > to) [from, to] = [to, from];
    out.replaceChildren(h('div', { class: 'spinner' }, 'Hesaplanıyor…'));
    try {
      const snap = await getDocs(query(collection(db, 'orders'), where('dayKey', '>=', from), where('dayKey', '<=', to)));
      orders = snap.docs.map(dataOf);
      stats = computeStats(orders);
      exportBtn.disabled = false;
      render();
    } catch (e) { errToast(e); out.replaceChildren(h('div', { class: 'alert err' }, 'Rapor yüklenemedi.')); }
  }

  function bars(rows, key, labelKey, unit) {
    const max = Math.max(1, ...rows.map((r) => r[key]));
    return rows.length
      ? rows.map((r) => h('div', { class: 'bar-row' }, h('span', {}, r[labelKey]), h('b', {}, `${r[key]}${unit || ''}`),
          h('div', { class: 'bar' }, h('i', { style: { width: `${(r[key] / max) * 100}%` } }))))
      : [h('div', { class: 'muted' }, 'Veri yok')];
  }

  function render() {
    const s = stats;
    const kpi = (v, l) => h('div', { class: 'kpi' }, h('b', {}, v), h('span', {}, l));
    out.replaceChildren(
      h('div', { class: 'muted' }, `${fmtDayShort(from)} – ${fmtDayShort(to)} arası (iptal edilenler hariç)`),
      h('div', { class: 'kpis' },
        kpi(s.totalOrders, 'Toplam sipariş'), kpi(s.totalDrinks, 'Toplam içecek'),
        kpi(s.guests.orders, 'Misafir siparişi'), kpi(s.cancelled, 'İptal edilen'),
        kpi(s.avgPrepMin == null ? '—' : durText(s.avgPrepMin), 'Ort. hazırlık süresi')),
      h('div', { class: 'reports' },
        h('div', { class: 'card' }, h('h3', {}, '🏆 En çok tercih edilen içecekler'), ...bars(s.byDrink.slice(0, 5), 'qty', 'name', ' adet')),
        h('div', { class: 'card' }, h('h3', {}, '☕ İçecek türüne göre'), ...bars(s.byDrink, 'qty', 'name', ' adet')),
        h('div', { class: 'card' }, h('h3', {}, '👤 Kişi bazında sipariş'), ...bars(s.byPerson, 'orders', 'name', ' sipariş')),
        h('div', { class: 'card' }, h('h3', {}, '📅 Haftalık dağılım'), ...bars(s.weekday, 'orders', 'name', ' sipariş')),
        h('div', { class: 'card' }, h('h3', {}, '🗓 Günlük toplam sipariş'),
          s.byDay.length ? h('table', { class: 't' },
            h('tr', {}, h('th', {}, 'Gün'), h('th', {}, 'Sipariş'), h('th', {}, 'İçecek')),
            ...s.byDay.map((d) => h('tr', {}, h('td', {}, fmtDayShort(d.day)), h('td', {}, d.orders), h('td', {}, d.drinks)))) : h('div', { class: 'muted' }, 'Veri yok')),
        h('div', { class: 'card' }, h('h3', {}, '🧾 Sipariş geçmişi'),
          orders.length ? h('table', { class: 't' },
            h('tr', {}, h('th', {}, 'Gün / Saat'), h('th', {}, 'Kişi'), h('th', {}, 'Durum')),
            ...[...orders].sort((a, b) => (b.createdAt?.toMillis?.() ?? 0) - (a.createdAt?.toMillis?.() ?? 0)).slice(0, 100).map((o) =>
              h('tr', {}, h('td', {}, `${fmtDayShort(o.dayKey)} ${fmtTime(o.createdAt)}`), h('td', {}, `#${o.number} ${o.name}`), h('td', {}, STATUS[o.status].short)))) : h('div', { class: 'muted' }, 'Veri yok'),
          orders.length > 100 ? h('div', { class: 'muted small' }, 'İlk 100 sipariş gösteriliyor; tamamı Excel\'de.') : null)));
  }

  load();
}

async function exportExcel(orders, stats, from, to) {
  const detail = [...orders].sort((a, b) => (a.createdAt?.toMillis?.() ?? 0) - (b.createdAt?.toMillis?.() ?? 0)).map((o) => ({
    'Tarih': o.dayKey, 'Saat': fmtTime(o.createdAt), 'Sipariş No': o.number, 'Kişi': o.name,
    'Tür': o.customerType === 'guest' ? 'Misafir' : 'Sabit kullanıcı', 'QR / Alan': o.qrName || '',
    'İçecekler': itemsText(o), 'Toplam adet': orderDrinkCount(o), 'Not': o.note || '', 'Durum': STATUS[o.status].label,
    'Hazırlık süresi (dk)': minutesBetween(o.createdAt, o.times?.ready) ?? ''
  }));
  const sheets = {
    'Siparişler': detail,
    'Kişi bazında': stats.byPerson.map((p) => ({ 'Kişi': p.name, 'Sipariş': p.orders, 'İçecek adedi': p.drinks })),
    'İçecekler': stats.byDrink.map((d) => ({ 'İçecek': d.name, 'Adet': d.qty })),
    'Günlük': stats.byDay.map((d) => ({ 'Gün': d.day, 'Sipariş': d.orders, 'İçecek adedi': d.drinks })),
    'Haftalık dağılım': stats.weekday.map((w) => ({ 'Gün': w.name, 'Sipariş': w.orders, 'İçecek adedi': w.drinks }))
  };
  const fname = `siparis-raporu_${from}_${to}`;
  try {
    if (!window.XLSX) await loadScript('https://cdn.jsdelivr.net/npm/xlsx@0.18.5/dist/xlsx.full.min.js');
    const wb = window.XLSX.utils.book_new();
    for (const [name, rows] of Object.entries(sheets)) {
      window.XLSX.utils.book_append_sheet(wb, window.XLSX.utils.json_to_sheet(rows.length ? rows : [{ 'Veri': 'yok' }]), name);
    }
    window.XLSX.writeFile(wb, `${fname}.xlsx`);
  } catch (e) {
    // Yedek: Excel'in açabildiği CSV (UTF-8 BOM, noktalı virgül)
    console.warn(e);
    const cols = Object.keys(detail[0] || { Veri: '' });
    const esc = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;
    const csv = '﻿' + [cols.map(esc).join(';'), ...detail.map((r) => cols.map((c) => esc(r[c])).join(';'))].join('\r\n');
    downloadBlob(new Blob([csv], { type: 'text/csv;charset=utf-8' }), `${fname}.csv`);
    toast('Excel kütüphanesi yüklenemedi; CSV olarak indirildi.', '', 4500);
  }
}

// ============================================================
//  AYARLAR
// ============================================================
function settingsTab(box, P) {
  let settings = {};
  const openSwitch = h('input', { type: 'checkbox', onchange: async (e) => {
    try { await setDoc(doc(db, 'settings', 'app'), { orderingOpen: e.target.checked }, { merge: true }); } catch (err) { errToast(err); e.target.checked = !e.target.checked; }
  } });
  const soundSwitch = h('input', { type: 'checkbox', checked: soundOn(), onchange: (e) => {
    unlockAudio(); setSound(e.target.checked); if (e.target.checked) beep();
  } });

  const waInput = h('input', { class: 'input', type: 'tel', inputmode: 'tel', placeholder: '905321234567' });
  const waSave = async () => {
    const v = waInput.value.replace(/\D/g, '');
    try { await setDoc(doc(db, 'settings', 'app'), { whatsapp: v }, { merge: true }); toast(v ? 'WhatsApp numarası kaydedildi' : 'WhatsApp düğmesi kapatıldı', 'ok'); } catch (e) { errToast(e); }
  };

  const rowSwitch = (input, title, sub) => h('div', { class: 'item-row' },
    h('div', { class: 'txt' }, h('b', {}, title), h('span', { class: 'muted small' }, sub)),
    h('label', { class: 'switch' }, input, h('span', { class: 'slider' })));

  box.append(h('div', { class: 'stack', style: { maxWidth: '640px' } },
    rowSwitch(openSwitch, 'Sipariş alımı açık', 'Kapalıyken kimse sipariş veremez (ör. mesai dışı).'),
    rowSwitch(soundSwitch, 'Yeni sipariş sesli uyarısı', 'Bu cihazda geçerlidir. Sayfayı yeniledikten sonra sesin çalması için ekrana bir kez dokunun.'),
    h('div', { class: 'card stack' },
      h('b', {}, '💬 Çay ocağı WhatsApp numarası'),
      h('p', { class: 'muted small', style: { margin: 0 } }, 'Ülke koduyla, boşluksuz yazın (ör. 905321234567). Sipariş sonrası müşteriye "WhatsApp ile haber ver" düğmesi çıkar; mesajı müşteri gönderir. Boş bırakırsanız düğme görünmez.'),
      waInput, h('button', { class: 'btn alt', onclick: waSave }, 'Kaydet')),
    h('div', { class: 'card stack' },
      h('b', {}, '🌙 Gün sonu'),
      h('p', { class: 'muted small', style: { margin: 0 } }, 'Siparişler gün bazında otomatik arşivlenir ve Siparişler / Raporlar sekmesinden tarihe göre incelenir. İsterseniz bugünden kalan açık (yeni, hazırlanıyor, hazır) siparişleri tek seferde "Teslim edildi" yapabilirsiniz.'),
      h('button', { class: 'btn alt', onclick: async () => {
        const open = P.getToday().filter((o) => OPEN_STATUSES.includes(o.status));
        if (!open.length) { toast('Açık sipariş yok', 'ok'); return; }
        if (!confirm(`${open.length} açık sipariş "Teslim edildi" olarak kapatılsın mı?`)) return;
        try {
          const batch = writeBatch(db);
          open.forEach((o) => batch.update(doc(db, 'orders', o.id), { status: 'delivered', 'times.delivered': serverTimestamp() }));
          await batch.commit();
          toast('Gün sonu tamamlandı', 'ok');
        } catch (e) { errToast(e); }
      } }, 'Açık siparişleri kapat')),
    h('div', { class: 'card stack' },
      h('b', {}, '👤 Oturum'),
      h('div', { class: 'muted small' }, session.user && session.user.email ? session.user.email : ''),
      h('button', { class: 'btn danger', onclick: async () => { try { await releasePush(); await signOut(auth); } catch (e) { errToast(e); } } }, 'Çıkış yap'))));

  return onSnapshot(doc(db, 'settings', 'app'), (s) => {
    settings = s.data() || {};
    openSwitch.checked = settings.orderingOpen !== false;
    if (document.activeElement !== waInput) waInput.value = settings.whatsapp || '';
  }, errToast);
}

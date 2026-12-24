/* منع تحميل الموقع داخل iframe (clickjacking) */
try { if (top !== self) { document.documentElement.remove(); throw 0; } } catch (e) { if (top !== self) throw e; }

/* ===== iPhone فقط ===== */
const IPHONE = /iPhone/.test(navigator.userAgent);
if (!IPHONE) { document.getElementById('block').classList.add('on'); document.getElementById('splash').remove(); }

/* ===== إعدادات ===== */
const API_BASE = location.hostname.endsWith('github.io') ? 'https://desktop-c5n5hss.tailcb0913.ts.net/' : '';   // GitHub Pages: الدومين الثابت. غير كده: نفس الدومين
const REFRESH_MS = 20000;
const FP = '<svg class="logo" viewBox="0 0 24 24" fill="none" stroke="#1A237E" stroke-width="1.6" stroke-linecap="round"><path d="M12 11v3a6 6 0 0 1-1 3M8 14a4 4 0 0 1 8 0M5 12a7 7 0 0 1 14 0v2M3 9a10 10 0 0 1 18 0M16 21a9 9 0 0 0 1-4M8 20a12 12 0 0 0 1-5"/></svg>';
const $ = s => document.querySelector(s);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const store = {
  get: k => { try { return localStorage.getItem(k) } catch { return null } },
  set: (k, v) => { try { localStorage.setItem(k, v) } catch {} },
  del: k => { try { localStorage.removeItem(k) } catch {} }
};

/* ===== هوية الجهاز (بتتبعت مع كل طلب، والسيرفر هو اللي بيربط الحساب بيها) ===== */
function makeDeviceId() {
  let id = store.get('device_id') || (document.cookie.match(/(?:^|; )did=([a-f0-9]{32})/) || [])[1];
  if (!id) { const a = new Uint8Array(16); crypto.getRandomValues(a); id = [...a].map(b => b.toString(16).padStart(2, '0')).join(''); }
  store.set('device_id', id);
  document.cookie = 'did=' + id + ';max-age=63072000;path='+location.pathname.replace(/[^/]*$/,'')+';SameSite=Strict;Secure';
  return id;
}
const DID = makeDeviceId();
const S = { token: store.get('token'), name: store.get('name') };

async function api(path, method = 'GET', body) {
  const h = { 'Content-Type': 'application/json', 'x-device-id': DID };
  if (S.token) h.Authorization = 'Bearer ' + S.token;
  try {
    const r = await fetch(API_BASE + path, { method, headers: h, body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(8000) });
    let d = {}; try { d = await r.json() } catch {}
    return { status: r.status, ok: r.ok, data: d, error: d.error };
  } catch { return { status: 0, ok: false, data: {}, error: 'network' } }
}
const gps = c => ({ lat: c.latitude, lng: c.longitude, accuracy: c.accuracy, mocked: false });

/* ===== بوابة الـ GPS الإجبارية ===== */
const G_ICON = '<svg width="46" height="46" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 21s7-6.2 7-11a7 7 0 0 0-14 0c0 4.8 7 11 7 11z"/><circle cx="12" cy="10" r="2.5"/></svg>';
let gateRetry = null;
const GATE = {
  checking: ['بنحدد موقعك...', 'مستنيين إشارة الـ GPS. لو المتصفح طلب إذن الموقع اضغط "السماح".', null],
  no_permission: ['صلاحية الموقع مطلوبة', 'لازم تسمح للموقع باستخدام موقعك عشان نتأكد إنك جوه الجامعة. لو اتمنعت: اضغط على أيقونة القفل 🔒 جنب العنوان ← الأذونات ← الموقع ← السماح، وبعدين ارجع هنا.', 'إعادة المحاولة'],
  unavailable: ['الـ GPS مش متاح', 'مش قادر أحدد موقعك. اتأكد إن خدمة الموقع (GPS) شغالة في الموبايل، واخرج لمكان مفتوح وحاول تاني.', 'إعادة المحاولة'],
  unsupported: ['المتصفح غير مدعوم', 'تحديد الموقع محتاج اتصال آمن (HTTPS) ومتصفح حديث. افتح الموقع من الرابط الرسمي (https) بمتصفح محدّث.', 'إعادة المحاولة']
};
function showGate(code) {
  const [t, p, b] = GATE[code] || GATE.unavailable;
  $('#gIcon').innerHTML = G_ICON; $('#gTitle').textContent = t; $('#gText').textContent = p;
  $('#gate').classList.add('on'); $('#gate').classList.toggle('pulse', !b);
  const btn = $('#gBtn'); btn.style.display = b ? '' : 'none'; btn.textContent = b || '';
}
const hideGate = () => $('#gate').classList.remove('on');
function getFix() {
  return new Promise((res, rej) => {
    if (!navigator.geolocation || !isSecureContext) return rej({ code: 'unsupported' });
    navigator.geolocation.getCurrentPosition(p => res(p.coords),
      e => rej({ code: e.code === 1 ? 'no_permission' : 'unavailable' }),
      { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
  });
}
/* بيفضل يعرض البوابة لحد ما الموقع يشتغل فعلاً، وبيرجّع إحداثيات جديدة */
async function ensureGps() {
  for (;;) {
    showGate('checking');
    try { const c = await getFix(); hideGate(); return c; }
    catch (e) { showGate(e.code); await new Promise(r => gateRetry = r); }
  }
}
$('#gBtn').onclick = () => gateRetry && gateRetry();
document.addEventListener('visibilitychange', () => { if (!document.hidden && gateRetry && $('#gate').classList.contains('on')) gateRetry(); });
navigator.permissions?.query({ name: 'geolocation' }).then(p => p.onchange = () => gateRetry && gateRetry()).catch(() => {});

/* ===== نوافذ التأكيد والنتيجة ===== */
const TYPES = { success: ['✓', '#2E7D32'], error: ['✕', '#c62828'], warning: ['!', '#EF6C00'], ask: ['?', '#3949AB'] };
function dlg({ type, title, text, ok = 'حسناً', cancel, color }) {
  return new Promise(res => {
    const [ic, col] = TYPES[type];
    const i = $('#dI'); i.textContent = ic; i.style.color = col; i.style.borderColor = col;
    $('#dT2').textContent = title; $('#dP').textContent = text;
    const row = $('#dR'); row.innerHTML = '';
    const done = v => { $('#dlg').classList.remove('on'); res(v) };
    if (cancel) { const c = document.createElement('button'); c.className = 'cancel'; c.textContent = cancel; c.onclick = () => done(false); row.append(c); }
    const o = document.createElement('button'); o.textContent = ok; o.style.background = color || col; o.onclick = () => done(true); row.append(o);
    $('#dlg').classList.add('on');
  });
}

/* ===== التنقل ===== */
function go(id) { document.querySelectorAll('.view').forEach(v => v.classList.remove('on')); $('#' + id).classList.add('on'); }

/* ===== تسجيل الدخول ===== */
const LOGIN_ERR = {
  bad_credentials: 'اسم المستخدم أو كلمة المرور غلط',
  device_mismatch: 'الحساب ده مربوط بجهاز تاني. كلّم الإدارة لفك الربط.',
  device_already_bound: 'الجهاز ده مربوط بحساب دكتور تاني. كل جهاز لدكتور واحد بس.',
  gps_required: 'مش قادر أحدد موقعك. أول تسجيل دخول لازم يتم جوه الجامعة والـ GPS شغال.',
  outside_campus: 'أول تسجيل دخول (ربط الجهاز) لازم يتم وإنت جوه الجامعة.',
  mock_location: 'تم اكتشاف موقع وهمي. أوقف أي أداة بتغيّر الموقع وحاول تاني.',
  poor_accuracy: 'إشارة الـ GPS ضعيفة. اخرج لمكان مفتوح وحاول تاني.',
  network: 'مفيش اتصال بالسيرفر. اتأكد من الإنترنت.'
};
async function doLogin() {
  const u = $('#u').value.trim(), p = $('#p').value; if (!u || !p) return;
  const b = $('#lBtn'); b.disabled = true; b.innerHTML = '<span class="sp"></span>'; $('#lErr').textContent = '';
  const c = await ensureGps();                         // الموقع الأول، وبعدين الدخول
  const r = await api('/api/login', 'POST', { username: u, password: p, device_id: DID, ...gps(c) });
  b.disabled = false; b.textContent = 'Sign in';
  if (r.ok) { S.token = r.data.token; S.name = r.data.name; store.set('token', S.token); store.set('name', S.name); return openHome(); }
  const extra = r.error === 'outside_campus' && r.data.distance_m != null ? ` إنت بعيد ${r.data.distance_m} م.` : '';
  $('#lErr').textContent = (LOGIN_ERR[r.error] || `حصل خطأ (${r.status})`) + extra;
}
$('#lBtn').onclick = doLogin;
$('#p').addEventListener('keydown', e => e.key === 'Enter' && doLogin());

/* ===== الرئيسية ===== */
let H = { inRange: false, issue: null, dist: null, serverOk: true, in: null, out: null, busy: false, timer: null, day: null };
const fmt = iso => iso ? new Date(iso).toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }) : '--:--';
const todayKey = () => new Date().toISOString().slice(0, 10);

function render() {
  $('#hi').textContent = 'أهلاً ' + (S.name || '');
  $('#tIn').textContent = fmt(H.in); $('#tOut').textContent = fmt(H.out);
  $('#bIn').disabled = !(H.inRange && !H.busy && !H.in);
  $('#bOut').disabled = !(H.inRange && !H.busy && H.in && !H.out);
  let cls = '', txt;
  if (!H.serverOk) txt = 'تعذر الاتصال بالسيرفر';
  else if (H.issue === 'mock_location') { cls = 'bad'; txt = 'تم اكتشاف موقع وهمي' }
  else if (H.issue === 'poor_accuracy') { cls = 'mid'; txt = 'إشارة الـ GPS ضعيفة - اخرج لمكان مفتوح' }
  else if (H.inRange) { cls = 'ok'; txt = 'داخل نطاق الجامعة' + (H.dist != null ? ` (${H.dist} م)` : '') }
  else txt = 'خارج نطاق الجامعة' + (H.dist != null ? ` - بعيد ${H.dist} م` : '');
  $('#chip').className = 'chip ' + cls; $('#chip span').textContent = txt;
}
function kicked(msg) { clearInterval(H.timer); S.token = S.name = null; store.del('token'); store.del('name'); go('login'); $('#lErr').textContent = msg || ''; }

async function refresh() {
  if (H.busy || H.refreshing) return; H.refreshing = true;
  try {
    if (H.day !== todayKey()) { H.day = todayKey(); H.in = H.out = null; }
    const t = await api('/api/me/today');
    if (t.status === 0) { H.serverOk = false; H.inRange = false; return render(); }
    if (t.status === 401 || t.error === 'device_mismatch') return kicked(LOGIN_ERR.device_mismatch);
    H.serverOk = true;
    if (t.ok) { H.in = t.data.check_in || null; H.out = t.data.check_out || null; $('#dM').textContent = t.data.days_month ?? 0; $('#dT').textContent = t.data.days_total ?? 0; }
    const c = await ensureGps();                        // لو الـ GPS اتقفل البوابة بتغطي الشاشة
    const l = await api('/api/location/check', 'POST', gps(c));
    if (l.status === 401 || l.error === 'device_mismatch') return kicked(LOGIN_ERR.device_mismatch);
    H.inRange = l.data.inside === true; H.dist = l.data.distance_m ?? null;
    H.issue = (!l.error || l.error === 'outside_campus') ? null : l.error;
  } finally { H.refreshing = false; render(); }
}
async function act(isIn) {
  const ok = await dlg({ type: 'ask', title: 'Are you sure?', text: isIn ? 'هل تريد تسجيل الحضور (Check In) الآن؟' : 'هل تريد تسجيل الانصراف (Check Out) الآن؟', ok: isIn ? 'Yes, check in!' : 'Yes, check out!', cancel: 'إلغاء', color: isIn ? '#2E7D32' : '#EF6C00' });
  if (!ok) return;
  H.busy = true; render();
  const c = await ensureGps();
  const r = await api(isIn ? '/api/check-in' : '/api/check-out', 'POST', gps(c));
  H.busy = false;
  if (r.status === 401 || r.error === 'device_mismatch') return kicked(LOGIN_ERR.device_mismatch);
  await refresh();
  if (r.status === 201) return dlg({ type: 'success', title: 'Done!', text: (isIn ? 'تم تسجيل الحضور الساعة ' : 'تم تسجيل الانصراف الساعة ') + fmt(isIn ? r.data.check_in : r.data.check_out) });
  const T = {
    outside_campus: `أنت خارج نطاق الجامعة (بعيد ${r.data.distance_m} م).`, mock_location: 'تم اكتشاف موقع وهمي.',
    poor_accuracy: `إشارة الـ GPS ضعيفة (دقة ${r.data.accuracy} م).`, no_check_in: 'سجّل الحضور (Check In) الأول.',
    already_registered: 'حضورك متسجل بالفعل النهارده.', already_checked_out: 'الانصراف متسجل بالفعل النهارده.', network: 'تعذر الاتصال بالسيرفر.'
  };
  dlg({ type: r.status === 409 ? 'warning' : 'error', title: r.status === 409 ? 'Already done' : 'Oops!', text: T[r.error] || `حصل خطأ (${r.status})` });
}
function openHome() { go('home'); H.day = null; H.in = H.out = null; refresh(); clearInterval(H.timer); H.timer = setInterval(refresh, REFRESH_MS); }
$('#bIn').onclick = () => act(true); $('#bOut').onclick = () => act(false);
$('#out').onclick = () => kicked('');
document.addEventListener('visibilitychange', () => { if (!document.hidden && $('#home').classList.contains('on')) refresh(); });

/* ===== PWA: تسجيل الـ Service Worker + زرار التثبيت ===== */
if (IPHONE && 'serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
let installEv = null;
addEventListener('beforeinstallprompt', e => { e.preventDefault(); installEv = e; $('#inst').style.display = 'inline-block'; });
addEventListener('appinstalled', () => { installEv = null; $('#inst').style.display = 'none'; });
$('#inst').onclick = async () => { if (!installEv) return; installEv.prompt(); await installEv.userChoice; installEv = null; $('#inst').style.display = 'none'; };

/* ===== التشغيل: Splash ← GPS ← Login/Home ===== */
(async () => {
  if (!IPHONE) return;
  await sleep(2600); $('#splash').classList.add('off');
  await ensureGps();
  S.token ? openHome() : go('login');
})();

/* بديل اللوجو لو الصورة مش موجودة */
document.querySelectorAll('img.logo').forEach(i => { const f = () => i.replaceWith(Object.assign(document.createElement('div'), { innerHTML: FP }).firstChild); if (i.complete && !i.naturalWidth) f(); else i.addEventListener('error', f, { once: true }); });

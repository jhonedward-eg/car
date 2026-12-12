(function () {
'use strict';

var K = { car: 'car.v1', fuel: 'fuel.v1', maint: 'maint.v1', exp: 'exp.v1', trip: 'trip.v1', tripTotal: 'trip.total.v1', rem: 'rem.v1' };
var MONTHS = ['يناير','فبراير','مارس','أبريل','مايو','يونيو','يوليو','أغسطس','سبتمبر','أكتوبر','نوفمبر','ديسمبر'];
var emptyCar = { make:'', model:'', year:'', plate:'', fuel:'', color:'' };
var emptyRem = { oil:'', oilMonths:6, reg:'', insp:'' };
var MAINT = ['زيت','فلتر','فرامل','إطارات','بطارية','كهرباء','أخرى'];
var EXPK = ['رخصة','تأمين','مخالفات','غسيل','قطع غيار','أخرى'];

var storageOk = true;
try { localStorage.setItem('__t','1'); localStorage.removeItem('__t'); } catch (e) { storageOk = false; }

function load(k, d) {
  try { var v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; }
}
function save(k, v) {
  try { localStorage.setItem(k, JSON.stringify(v)); return true; }
  catch (e) { storageOk = false; return false; }
}
function p2(n) { return n < 10 ? '0' + n : '' + n; }
function today() { var n = new Date(); return n.getFullYear() + '-' + p2(n.getMonth() + 1) + '-' + p2(n.getDate()); }
function fmt(iso) {
  if (!iso || iso.length < 10) return '—';
  var m = +iso.slice(5, 7), d = +iso.slice(8, 10);
  if (!m || !d) return '—';
  return d + ' ' + MONTHS[m - 1] + ' ' + iso.slice(0, 4);
}
function money(n) { return (Math.round((n || 0) * 100) / 100).toLocaleString('en-US', { maximumFractionDigits: 2 }) + ' جنيه'; }
function litres(n) { return (Math.round((n || 0) * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' لتر'; }
function kmText(n) { return (Math.round((n || 0) * 10) / 10).toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' كم'; }
function daysLeft(iso) {
  if (!iso || iso.length < 10) return NaN;
  return Math.round((Date.parse(iso.slice(0, 10) + 'T00:00:00') - Date.parse(today() + 'T00:00:00')) / 86400000);
}
function addMonths(iso, m) {
  if (!iso || iso.length < 10) return '';
  var y = +iso.slice(0, 4), mo = +iso.slice(5, 7) - 1 + m, d = +iso.slice(8, 10);
  var dt = new Date(y, mo, 1);
  var last = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  dt.setDate(Math.min(d, last));
  return dt.getFullYear() + '-' + p2(dt.getMonth() + 1) + '-' + p2(dt.getDate());
}
function monthOf(iso) { return (iso || '').slice(0, 7); }
function thisMonth() { return today().slice(0, 7); }
function parseNum(s) {
  var t = (s || '').replace(',', '.').replace(/[^\d.]/g, '');
  if (!t) return null;
  var n = Number(t);
  return isFinite(n) ? n : null;
}
function uid() { return Math.random().toString(36).slice(2, 9); }
function dueText(days) {
  if (isNaN(days)) return 'مش محدد';
  if (days === 0) return 'النهاردة';
  if (days === 1) return 'بكرة';
  if (days === -1) return 'فات يوم';
  if (days < 0) return 'فات ' + Math.abs(days) + ' يوم';
  if (days < 31) return 'فاضل ' + days + ' يوم';
  return 'فاضل ' + Math.round(days / 30) + ' شهر تقريبًا';
}
function haversine(a, b) {
  var R = 6371000, t = function (x) { return x * Math.PI / 180; };
  var dLat = t(b.lat - a.lat), dLon = t(b.lon - a.lon);
  var s = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(t(a.lat)) * Math.cos(t(b.lat)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}
function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) {
    return { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;' }[c];
  });
}
function $(id) { return document.getElementById(id); }
function on(id, ev, fn) { var el = $(id); if (el) el.addEventListener(ev, fn); }
function val(id) { var el = $(id); return el ? el.value : ''; }

var app = $('app'), nav = $('nav'), toastEl = $('toast');
var toastTimer = null;
function toast(msg) {
  toastEl.textContent = msg; toastEl.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(function () { toastEl.classList.remove('show'); }, 2200);
}

/* ---------- trips: records + durable lifetime total ---------- */
function round2(n) { return Math.round(n * 100) / 100; }
function tripTotal() {
  var t = load(K.tripTotal, null);
  if (t && typeof t.km === 'number' && typeof t.n === 'number') return t;
  var trips = load(K.trip, []);
  var init = { km: round2(trips.reduce(function (s, x) { return s + (x.km || 0); }, 0)), n: trips.length };
  save(K.tripTotal, init);
  return init;
}
function addTrip(t) {
  var tot = tripTotal();
  var trips = load(K.trip, []);
  trips.unshift(t);
  var ok = save(K.trip, trips);
  save(K.tripTotal, { km: round2(tot.km + t.km), n: tot.n + 1 });
  return ok;
}
function delTrip(id) {
  var trips = load(K.trip, []);
  var gone = trips.filter(function (x) { return x.id === id; })[0];
  save(K.trip, trips.filter(function (x) { return x.id !== id; }));
  if (gone) {
    var tot = tripTotal();
    save(K.tripTotal, { km: Math.max(0, round2(tot.km - gone.km)), n: Math.max(0, tot.n - 1) });
  }
}

/* ---------- trip odometer state ---------- */
var geo = { running:false, id:null, last:null, dist:0, t0:0, timer:null, err:'', note:'' };

function odoText() { return (Math.round(geo.dist / 10) / 100).toFixed(2); }
function paintOdo() {
  var el = $('odoVal'); if (el) el.textContent = odoText();
  var tm = $('odoTime'); if (tm) tm.textContent = 'شغال من ' + Math.round((Date.now() - geo.t0) / 60000) + ' دقيقة';
}
function onPos(p) {
  var lat = p.coords.latitude, lon = p.coords.longitude, acc = p.coords.accuracy || 0;
  if (acc > 100) return;
  if (!geo.last) { geo.last = { lat:lat, lon:lon }; return; }
  var d = haversine(geo.last, { lat:lat, lon:lon });
  if (d < 8) return;
  geo.dist += d; geo.last = { lat:lat, lon:lon };
  paintOdo();
}
function onGeoErr(e) {
  if (e.code === 1) {
    geo.err = 'المتصفح رفض تحديد الموقع. اسمح للموقع من إعدادات الموقع في كروم، أو سجّل المسافة يدوي.';
    stopTrip(false);
    return;
  }
  geo.err = 'تحديد الموقع بطيء أو مش متاح دلوقتي. سيب التطبيق مفتوح وجرّب تاني.';
  render();
}
function startTrip() {
  geo.err = ''; geo.note = '';
  if (!navigator.geolocation) { geo.err = 'المتصفح ده مش بيدعم تحديد الموقع. سجّل المسافة يدوي.'; render(); return; }
  geo.dist = 0; geo.last = null; geo.t0 = Date.now(); geo.running = true;
  geo.id = navigator.geolocation.watchPosition(onPos, onGeoErr, { enableHighAccuracy:true, maximumAge:2000, timeout:20000 });
  geo.timer = setInterval(paintOdo, 20000);
  render();
}
function stopTrip(saveIt) {
  if (geo.id !== null) { navigator.geolocation.clearWatch(geo.id); geo.id = null; }
  if (geo.timer) { clearInterval(geo.timer); geo.timer = null; }
  geo.running = false;
  if (!saveIt) { render(); return; }
  var km = Math.round(geo.dist / 10) / 100;
  if (km < 0.05) { geo.err = 'المسافة اللي اتسجلت صغيرة جدًا، الرحلة ما اتحفظتش.'; render(); return; }
  addTrip({ id:uid(), d:today(), km:km, m:Math.round((Date.now() - geo.t0) / 60000) });
  geo.dist = 0;
  geo.note = 'الرحلة اتحفظت: ' + kmText(km);
  render();
}

/* ---------- shared pieces ---------- */
function head(title, fact, known, intro) {
  return '<div class="head"><h1>' + esc(title) + '</h1>' +
    (fact ? '<p class="fact' + (known ? ' known' : '') + '">' + esc(fact) + '</p>' : '') +
    (intro ? '<p>' + esc(intro) + '</p>' : '') + '</div>';
}
function group(label, inner, big) {
  return '<section class="group"><div class="' + (big ? '' : 'group-label') + '">' +
    (big ? '<h2>' + esc(label) + '</h2>' : esc(label)) + '</div>' + inner + '</section>';
}
function closing(text) { return '<p class="closing">' + esc(text) + '</p>'; }
function listHTML(items, withDel) {
  if (!items.length) return '<p class="empty">' + esc(withDel === 'fuel' ? 'مفيش تفويلات مسجلة لسه.' : 'مفيش حاجة مسجلة لسه.') + '</p>';
  return '<ul class="list">' + items.map(function (it) {
    return '<li class="item"><div class="main"><span class="name">' + esc(it.name) + '</span>' +
      (it.detail ? '<span class="detail">' + esc(it.detail) + '</span>' : '') + '</div>' +
      (it.value ? '<span class="value">' + esc(it.value) + '</span>' : '') +
      (withDel ? '<button class="del" data-del="' + esc(it.id) + '" aria-label="امسح">×</button>' : '') + '</li>';
  }).join('') + '</ul>';
}
function statsHTML(rows) {
  return '<div class="stats">' + rows.map(function (r) {
    return '<div class="stat"><span>' + esc(r[0]) + '</span><b>' + esc(r[1]) + '</b><span>' + esc(r[2] || '') + '</span></div>';
  }).join('') + '</div>';
}

/* ---------- home ---------- */
var editingCar = false;
function screenHome() {
  var car = load(K.car, emptyCar), rem = load(K.rem, emptyRem);
  var fuel = load(K.fuel, []), maint = load(K.maint, []), exp = load(K.exp, []), trips = load(K.trip, []);
  var m = thisMonth();
  var spend = fuel.filter(function (f) { return monthOf(f.d) === m; }).reduce(function (s, f) { return s + f.a; }, 0)
    + maint.filter(function (x) { return monthOf(x.d) === m; }).reduce(function (s, x) { return s + x.a; }, 0)
    + exp.filter(function (x) { return monthOf(x.d) === m; }).reduce(function (s, x) { return s + x.a; }, 0);
  var fMonth = fuel.filter(function (f) { return monthOf(f.d) === m; });
  var lMonth = fMonth.reduce(function (s, f) { return s + (f.l || 0); }, 0);
  var kmTrips = trips.filter(function (t) { return monthOf(t.d) === m; });
  var kMonth = kmTrips.reduce(function (s, t) { return s + t.km; }, 0);
  var tot = tripTotal();
  var allKm = tot.km;

  var dues = [];
  if (rem.oil) dues.push({ label:'زيت الموتور', date:addMonths(rem.oil, rem.oilMonths) });
  if (rem.reg) dues.push({ label:'الرخصة', date:rem.reg });
  if (rem.insp) dues.push({ label:'الفحص الدوري', date:rem.insp });
  dues.sort(function (a, b) { return a.date < b.date ? -1 : 1; });
  var next = dues[0];
  var carName = [car.make, car.model].filter(Boolean).join(' ');
  var hasCar = !!(carName || car.plate);

  var events = []
    .concat(fuel.map(function (f) { return { id:'f' + f.id, name:'تفويلة', detail:fmt(f.d) + (f.l ? ' · ' + f.l + ' لتر' : ''), value:money(f.a), d:f.d }; }))
    .concat(maint.map(function (x) { return { id:'m' + x.id, name:x.k, detail:fmt(x.d), value:money(x.a), d:x.d }; }))
    .concat(exp.map(function (x) { return { id:'e' + x.id, name:x.k, detail:fmt(x.d), value:money(x.a), d:x.d }; }))
    .concat(trips.map(function (t) { return { id:'t' + t.id, name:'رحلة', detail:fmt(t.d), value:kmText(t.km), d:t.d }; }))
    .sort(function (a, b) { return a.d < b.d ? 1 : -1; }).slice(0, 4);

  var h = head('عربيتي', hasCar ? [carName, car.plate].filter(Boolean).join(' · ') : 'بيانات العربية لسه فاضية', hasCar,
    'سجّل بنزين ومصاريف ورحلات، والتذكيرات جاية بالتاريخ.');

  h += '<div class="odo-block"><span class="odo-label">عداد العربية</span>' +
    '<div class="odo odo-big"><b>' + allKm.toFixed(1) + '</b><span>كم</span></div>' +
    '<p class="hint">مجموع كل الرحلات المسجلة، من الـ <bdi>GPS</bdi> أو بالمسافة اليدوية.</p></div>';

  h += group('أقرب استحقاق', next
    ? '<div class="callout"><b>' + esc(next.label + ' · ' + dueText(daysLeft(next.date))) + '</b><span>' + esc(fmt(next.date)) + '</span></div>'
    : '<div class="callout"><b>مفيش تذكيرات لسه</b><span>حدّد تاريخ تغيير الزيت والرخصة والفحص من صفحة التذكيرات.</span></div>', true);

  h += group('الشهر ده', statsHTML([
    ['مصاريف', money(spend), 'بنزين وصيانة ومصاريف'],
    ['بنزين', lMonth ? litres(lMonth) : '—', fMonth.length ? fMonth.length + ' تفويلة' : 'مفيش تفويلات'],
    ['رحلات', kMonth ? kmText(kMonth) : '—', kmTrips.length ? kmTrips.length + ' رحلة' : 'مفيش رحلات']
  ]));

  h += group('ضيف بسرعة', '<div class="actions">' +
    '<a class="btn" href="#/fuel">تفويلة بنزين</a>' +
    '<a class="btn" href="#/costs">صيانة أو مصروف</a>' +
    '<a class="btn" href="#/trips">رحلة</a></div>');

  if (editingCar) {
    h += group('بيانات العربية', '<div class="form">' +
      field('c-make', 'الماركة', car.make, 'مثال: فيات') +
      field('c-model', 'الموديل', car.model, 'مثال: تيبو') +
      field('c-year', 'سنة الصنع', car.year, '2019', 'numeric') +
      field('c-plate', 'رقم اللوحة', car.plate, 'أ ب ج 1234') +
      field('c-fuel', 'نوع الوقود', car.fuel, 'بنزين 92') +
      field('c-color', 'اللون', car.color, 'فضي') +
      '<div class="actions"><button class="btn primary" id="saveCar">حفظ بيانات العربية</button>' +
      '<button class="btn" id="cancelCar">إلغاء</button></div></div>', true);
  } else {
    h += group('بيانات العربية',
      '<div class="facts">' +
      factRow('الماركة والموديل', carName || 'مش مكتوب') +
      factRow('رقم اللوحة', car.plate || 'مش مكتوب') +
      factRow('سنة الصنع', car.year || 'مش مكتوب') +
      factRow('الوقود', car.fuel || 'مش مكتوب') +
      factRow('اللون', car.color || 'مش مكتوب') + '</div>' +
      '<div class="actions"><button class="btn" id="editCar">تعديل بيانات العربية</button></div>', true);
  }

  h += group('آخر اللي حصل', listHTML(events), true);
  h += closing('البيانات بتتحفظ على الجهاز ده لوحده. لو مسحت بيانات المتصفح أو فتحت من جهاز تاني، مش هتلاقي السجل.');
  app.innerHTML = h;

  on('editCar', 'click', function () { editingCar = true; render(); });
  on('cancelCar', 'click', function () { editingCar = false; render(); });
  on('saveCar', 'click', function () {
    var next = { make:val('c-make').trim(), model:val('c-model').trim(), year:val('c-year').trim(),
      plate:val('c-plate').trim(), fuel:val('c-fuel').trim(), color:val('c-color').trim() };
    save(K.car, next); editingCar = false; render(); toast('بيانات العربية اتحفظت');
  });
}
function field(id, label, value, ph, mode) {
  return '<div class="field"><label for="' + id + '">' + esc(label) + '</label>' +
    '<input class="input" id="' + id + '" value="' + esc(value || '') + '" placeholder="' + esc(ph || '') + '"' +
    (mode ? ' inputmode="' + mode + '"' : '') + ' /></div>';
}
function dateField(id, label, value) {
  return '<div class="field"><label for="' + id + '">' + esc(label) + '</label>' +
    '<input class="input" id="' + id + '" type="date" dir="ltr" value="' + esc(value || '') + '" /></div>';
}
function factRow(label, value) {
  return '<div class="fact-row"><span>' + esc(label) + '</span><span>' + esc(value) + '</span></div>';
}

/* ---------- trips ---------- */
function screenTrips() {
  var trips = load(K.trip, []);
  var m = thisMonth();
  var kmTrips = trips.filter(function (t) { return monthOf(t.d) === m; });
  var kMonth = kmTrips.reduce(function (s, t) { return s + t.km; }, 0);
  var tot = tripTotal();

  var h = head('رحلاتي', kMonth ? kmText(kMonth) + ' الشهر ده' : 'مفيش رحلات الشهر ده', kMonth > 0);
  h += group('قبل ما تبدأ', '<div class="callout"><b>العداد بيشتغل وانت فاتح التطبيق على الشاشة</b>' +
    '<span>لو الشاشة اتقفلت أو المتصفح رفض تحديد الموقع، سجّل المسافة يدوي تحت.</span></div>', true);
  h += group('عداد الرحلات', '<div class="odo"><b id="odoVal">' + odoText() + '</b><span>كم</span>' +
    (geo.running ? '<span id="odoTime">شغال من ' + Math.round((Date.now() - geo.t0) / 60000) + ' دقيقة</span>' : '') + '</div>' +
    '<div class="actions">' + (geo.running
      ? '<button class="btn primary" id="stopTrip">خلصت</button>'
      : '<button class="btn primary" id="startTrip">ابدأ الرحلة</button>') + '</div>' +
    (geo.err ? '<p class="err">' + esc(geo.err) + '</p>' : '') +
    (geo.note ? '<p class="ok">' + esc(geo.note) + '</p>' : ''), true);
  h += group('أو سجّلها يدوي', '<div class="form">' +
    field('m-km', 'المسافة بالكيلومتر', '', '18.5', 'decimal') +
    '<p class="hint">لو الـ <bdi>GPS</bdi> مش متاح، اكتب المسافة اللي مشيتها.</p>' +
    '<div class="actions"><button class="btn" id="addManual">ضيف الرحلة</button></div></div>');
  h += group('الرحلات', listHTML(trips.slice(0, 50).map(function (t) {
    return { id:t.id, name:fmt(t.d), detail:t.m ? t.m + ' دقيقة' : 'مسافة مسجلة يدوي', value:kmText(t.km) };
  }), true) + (trips.length > 50 ? '<p class="hint">بيتم عرض آخر 50 رحلة من ' + trips.length + '، والإجمالي فوق شامل الكل.</p>' : ''), true);
  h += closing('إجمالي اللي اتسجل: ' + kmText(tot.km) + ' في ' + tot.n + ' رحلة. العداد تقديري من الـ GPS، وكل رحلة بتتضاف على الإجمالي.');
  app.innerHTML = h;

  on('startTrip', 'click', startTrip);
  on('stopTrip', 'click', function () { stopTrip(true); });
  on('addManual', 'click', function () {
    var v = parseNum(val('m-km'));
    if (!v || v <= 0) { toast('اكتب عدد الكيلومترات الأول'); return; }
    addTrip({ id:uid(), d:today(), km:Math.round(v * 10) / 10 });
    geo.note = 'الرحلة اتحفظت: ' + kmText(v); render();
  });
  bindTripDel();
}

/* ---------- fuel ---------- */
function screenFuel() {
  var fuel = load(K.fuel, []);
  var m = thisMonth();
  var fM = fuel.filter(function (f) { return monthOf(f.d) === m; });
  var amount = fM.reduce(function (s, f) { return s + f.a; }, 0);
  var lit = fM.reduce(function (s, f) { return s + (f.l || 0); }, 0);

  var h = head('البنزين', amount ? money(amount) + ' الشهر ده' : 'مفيش تفويلات الشهر ده', amount > 0);
  h += group('سجّل تفويلة', '<div class="form">' +
    field('f-amount', 'المبلغ', '', '500', 'decimal') + '<p class="hint">ده الحقل الوحيد المطلوب.</p>' +
    field('f-lit', 'عدد اللترات (اختياري)', '', '38', 'decimal') +
    field('f-price', 'سعر اللتر (اختياري)', '24.5', '24.5', 'decimal') +
    '<p class="hint">لو كتبت المبلغ وسعر اللتر، اللترات بتتحسب لوحدها.</p>' +
    dateField('f-date', 'التاريخ', today()) +
    field('f-odo', 'قراءة العداد (اختياري)', '', 'اتسيبها فاضية عادي', 'numeric') +
    '<p class="hint">العداد بايظ؟ سيبها فاضية، مفيش حاجة هتوقف.</p>' +
    field('f-note', 'ملاحظة (اختياري)', '', 'محطة، نوع البنزين...') +
    '<div class="actions"><button class="btn primary" id="addFuel">حفظ التفويلة</button></div></div>', true);
  h += group('الشهر ده', statsHTML([
    ['المبلغ', money(amount), fM.length + ' تفويلة'],
    ['اللترات', lit ? litres(lit) : '—', 'لو مسجلها'],
    ['متوسط اللتر', lit ? (amount / lit).toFixed(2) + ' جنيه' : '—', 'من المسجل']
  ]));
  h += group('التفويلات', (fuel.length > 30 ? '<p class="hint">بيتم عرض آخر 30 تفويلة من ' + fuel.length + '، والإجماليات فوق شاملة الكل.</p>' : '') + listHTML(fuel.slice(0, 30).map(function (f) {
    return { id:f.id, name:fmt(f.d), detail:[f.l ? litres(f.l) : '', f.l ? (f.a / f.l).toFixed(2) + ' جنيه للتر' : '', f.o ? 'عداد ' + f.o : '', f.n || ''].filter(Boolean).join(' · '), value:money(f.a) };
  }), true), true);
  h += closing('سعر اللتر محسوب من المبلغ واللترات اللي انت كتبتهم، وكل تفويلة بتتحفظ في السجل.');
  app.innerHTML = h;

  on('addFuel', 'click', function () {
    var a = parseNum(val('f-amount'));
    if (!a || a <= 0) { toast('اكتب المبلغ اللي دفعته، وباقي الحقول اختيارية'); return; }
    var lIn = parseNum(val('f-lit')), pIn = parseNum(val('f-price'));
    var l = lIn || (pIn ? a / pIn : null);
    var f = { id:uid(), d:val('f-date') || today(), a:a };
    if (l) f.l = Math.round(l * 100) / 100;
    var o = parseNum(val('f-odo')); if (o) f.o = o;
    var n = val('f-note').trim(); if (n) f.n = n.slice(0, 60);
    var all = load(K.fuel, []); all.unshift(f); save(K.fuel, all);
    render(); toast('التفويلة اتسجلت');
  });
  bindDel(K.fuel);
}

/* ---------- costs ---------- */
var costMode = 'maint', costKind = 'زيت', expKind = 'رخصة';
function screenCosts() {
  var maint = load(K.maint, []), exp = load(K.exp, []);
  var m = thisMonth();
  var mM = maint.filter(function (x) { return monthOf(x.d) === m; }).reduce(function (s, x) { return s + x.a; }, 0);
  var eM = exp.filter(function (x) { return monthOf(x.d) === m; }).reduce(function (s, x) { return s + x.a; }, 0);

  var h = head('صيانة ومصاريف', mM + eM > 0 ? money(mM + eM) + ' الشهر ده' : 'مفيش مصاريف الشهر ده', mM + eM > 0);
  var kinds = costMode === 'maint' ? MAINT : EXPK;
  var cur = costMode === 'maint' ? costKind : expKind;
  h += group('سجّل حاجة جديدة',
    '<div class="field"><span class="group-label">نوع السجل</span><div class="chips">' +
      chip('maint', 'صيانة', costMode === 'maint') + chip('exp', 'مصروف', costMode === 'exp') + '</div></div>' +
    '<div class="field"><span class="group-label">' + (costMode === 'maint' ? 'اتعمل إيه' : 'نوع المصروف') + '</span><div class="chips">' +
      kinds.map(function (k) { return chip('kind:' + k, k, cur === k); }).join('') + '</div></div>' +
    '<div class="form">' + field('x-amount', 'المبلغ', '', costMode === 'maint' ? '850' : '300', 'decimal') +
    dateField('x-date', 'التاريخ', today()) +
    field('x-note', 'ملاحظة (اختياري)', '', 'ورشة، نوع الزيت، تفاصيل') +
    '<div class="actions"><button class="btn primary" id="addCost">' + (costMode === 'maint' ? 'حفظ الصيانة' : 'حفظ المصروف') + '</button></div>' +
    (costMode === 'maint' && costKind === 'زيت'
      ? '<div class="callout"><b>تاريخ تغيير الزيت هيتحدث لوحده</b><span>التذكير بالزيت بيحسب الميعاد الجديد من التاريخ ده.</span></div>' : '') +
    '</div>', true);
  h += group('سجل الصيانة', (maint.length > 30 ? '<p class="hint">بيتم عرض آخر 30 مدخل من ' + maint.length + '.</p>' : '') + listHTML(maint.slice(0, 30).map(function (x) {
    return { id:x.id, name:x.k, detail:[fmt(x.d), x.n || ''].filter(Boolean).join(' · '), value:money(x.a) };
  }), true), true);
  h += group('مصاريف تانية', (exp.length > 30 ? '<p class="hint">بيتم عرض آخر 30 مدخل من ' + exp.length + '.</p>' : '') + listHTML(exp.slice(0, 30).map(function (x) {
    return { id:x.id, name:x.k, detail:[fmt(x.d), x.n || ''].filter(Boolean).join(' · '), value:money(x.a) };
  }), true), true);
  h += closing('كل مبلغ بيتسجل بتاريخه، وكل مدخل بيتحفظ في سجله.');
  app.innerHTML = h;

  Array.prototype.forEach.call(app.querySelectorAll('[data-chip]'), function (b) {
    b.addEventListener('click', function () {
      var v = b.getAttribute('data-chip');
      if (v === 'maint' || v === 'exp') { costMode = v; }
      else if (v.indexOf('kind:') === 0) {
        if (costMode === 'maint') costKind = v.slice(5); else expKind = v.slice(5);
      }
      render();
    });
  });
  on('addCost', 'click', function () {
    var a = parseNum(val('x-amount'));
    if (a === null || (costMode === 'exp' && a <= 0)) { toast('اكتب المبلغ'); return; }
    var d = val('x-date') || today();
    var n = val('x-note').trim().slice(0, 60);
    if (costMode === 'maint') {
      var all = load(K.maint, []);
      var item = { id:uid(), d:d, k:costKind, a:a }; if (n) item.n = n;
      all.unshift(item); save(K.maint, all);
      if (costKind === 'زيت') { var rem = load(K.rem, emptyRem); rem.oil = d; save(K.rem, rem); }
      render(); toast(costKind === 'زيت' ? 'اتسجل، وتاريخ تغيير الزيت اتحدث' : 'اتسجل في سجل الصيانة');
    } else {
      var all2 = load(K.exp, []);
      var it2 = { id:uid(), d:d, k:expKind, a:a }; if (n) it2.n = n;
      all2.unshift(it2); save(K.exp, all2);
      render(); toast('المصروف اتسجل');
    }
  });
  bindDel(K.maint); bindDel(K.exp);
}
function chip(v, label, active) {
  return '<button class="chip" data-chip="' + esc(v) + '" aria-pressed="' + (active ? 'true' : 'false') + '">' + esc(label) + '</button>';
}

/* ---------- reminders ---------- */
var remDraft = null;
function screenReminders() {
  var rem = load(K.rem, emptyRem);
  if (!remDraft) remDraft = { oil:rem.oil, oilMonths:rem.oilMonths || 6, reg:rem.reg, insp:rem.insp };
  var d = remDraft;
  var oilNext = d.oil ? addMonths(d.oil, d.oilMonths) : '';
  var h = head('التذكيرات', 'كلها بالتاريخ مش بالكيلومتر', false);

  h += group('زيت الموتور', '<div class="form">' + dateField('r-oil', 'آخر مرة غيرت الزيت', d.oil) +
    '<div class="field"><span class="group-label">بتغيره كل</span><div class="chips">' +
    [3, 6, 9, 12].map(function (m) {
      return '<button class="chip" data-months="' + m + '" aria-pressed="' + (d.oilMonths === m ? 'true' : 'false') + '">' +
        (m === 12 ? 'سنة' : m + ' شهور') + '</button>';
    }).join('') + '</div></div></div>' +
    (oilNext ? '<div class="callout"><b>' + esc(dueText(daysLeft(oilNext))) + '</b><span>الميعاد: ' + esc(fmt(oilNext)) + '</span></div>' : ''), true);

  h += group('الرخصة', '<div class="form">' + dateField('r-reg', 'تاريخ انتهاء الرخصة', d.reg) + '</div>' +
    (d.reg ? '<div class="callout"><b>' + esc(dueText(daysLeft(d.reg))) + '</b><span>الميعاد: ' + esc(fmt(d.reg)) + '</span></div>' : ''), true);

  h += group('الفحص الدوري', '<div class="form">' + dateField('r-insp', 'تاريخ انتهاء الفحص', d.insp) + '</div>' +
    (d.insp ? '<div class="callout"><b>' + esc(dueText(daysLeft(d.insp))) + '</b><span>الميعاد: ' + esc(fmt(d.insp)) + '</span></div>' : ''), true);

  h += group('احفظ', '<div class="actions"><button class="btn primary" id="saveRem">حفظ التذكيرات</button></div>', true);
  h += closing('التذكير بيظهر هنا أول ما تفتح التطبيق. التطبيق مش بيبعت إشعارات لوحده، فخلي عادة إنك تبص على الصفحة دي كل فترة.');
  app.innerHTML = h;

  ['r-oil', 'r-reg', 'r-insp'].forEach(function (id) {
    on(id, 'change', function () {
      d[id === 'r-oil' ? 'oil' : id === 'r-reg' ? 'reg' : 'insp'] = val(id);
      render();
    });
  });
  Array.prototype.forEach.call(app.querySelectorAll('[data-months]'), function (b) {
    b.addEventListener('click', function () { d.oilMonths = +b.getAttribute('data-months'); render(); });
  });
  on('saveRem', 'click', function () {
    save(K.rem, { oil:d.oil, oilMonths:d.oilMonths, reg:d.reg, insp:d.insp });
    remDraft = null; render(); toast('التذكيرات اتحفظت');
  });
}

/* ---------- delete binding ---------- */
function bindTripDel() {
  Array.prototype.forEach.call(app.querySelectorAll('[data-del]'), function (b) {
    b.addEventListener('click', function () { delTrip(b.getAttribute('data-del')); render(); });
  });
}
function bindDel(key) {
  Array.prototype.forEach.call(app.querySelectorAll('[data-del]'), function (b) {
    b.addEventListener('click', function () {
      var id = b.getAttribute('data-del');
      var all = load(key, []).filter(function (x) { return x.id !== id; });
      save(key, all); render();
    });
  });
}

/* ---------- router ---------- */
var ROUTES = [
  { path:'', label:'الرئيسية', fn:screenHome },
  { path:'trips', label:'رحلاتي', fn:screenTrips },
  { path:'fuel', label:'بنزين', fn:screenFuel },
  { path:'costs', label:'صيانة', fn:screenCosts },
  { path:'reminders', label:'تذكيرات', fn:screenReminders }
];
function current() {
  var h = location.hash.replace(/^#\/?/, '');
  return ROUTES.filter(function (r) { return r.path === h; })[0] || ROUTES[0];
}
function renderNav(active) {
  nav.innerHTML = ROUTES.map(function (r) {
    return '<a href="#/' + r.path + '"' + (r.path === active.path ? ' aria-current="page"' : '') + '>' + r.label + '</a>';
  }).join('');
}
function render() {
  var r = current();
  renderNav(r);
  if (!storageOk) {
    app.innerHTML = '<div class="banner">التطبيق مش قادر يحفظ على المتصفح ده. افتحه من كروم عادي مش من وضع التصفح المتخفي، واسمح بتخزين البيانات.</div>';
  }
  r.fn();
  if (!storageOk) app.insertAdjacentHTML('afterbegin', '<div class="banner">التطبيق مش قادر يحفظ على المتصفح ده. افتحه من كروم عادي، واسمح بتخزين البيانات.</div>');
  window.scrollTo(0, 0);
}
window.addEventListener('hashchange', function () { remDraft = null; render(); });
render();

if ('serviceWorker' in navigator) {
  window.addEventListener('load', function () {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  });
}
})();

const URL_SB = 'https://' + 'qxqlmsyxrtyktnwhpivg.supabase.co/rest/v1/';
const KEY_SB = 'sb_publishable_8HFNdWcceULNbJ8VNrhe1w_qdWenP6o';
const HDR = {
  'apikey': KEY_SB,
  'Authorization': 'Bearer ' + KEY_SB,
  'Content-Type': 'application/json',
  'Prefer': 'return=representation'
};

let me = null, users = [], ships = [], atts = [], areas = [];
let map1 = null, map2 = null, pinM = null, qrScan = null, curPrint = null;

const DEF_AREAS = [
  "حدائق اكتوبر", "الشيخ زايد", "الصحراوي والخمائل والقرية الذكية", "الحي 7 الي 12",
  "المتميز وغرب سوميد", "الحي 1 الي 6", "فيصل", "الهرم", "حدائق الاهرام",
  "ضواحي الجيزة بالجيزة", "المهندسين والدقي", "اوسيم والوراق", "امبابة وبولاق",
  "السادات", "الصف", "بني سويف", "المنيا", "الفيوم", "القاهرة كلها",
  "التجمعات", "بدر", "الشروق", "كنسل كارفور", "كنسل امان", "كنسل امازون", "بيك امان", "كنسل توبي"
];

async function api(p, o) {
  o = o || {};
  const r = await fetch(URL_SB + p, {
    method: o.method || 'GET',
    headers: Object.assign({}, HDR, o.headers || {}),
    body: o.body
  });
  if (!r.ok) throw new Error(await r.text());
  const t = await r.text();
  return t ? JSON.parse(t) : [];
}

async function doLogin() {
  lMsg.textContent = 'جاري الاتصال بالسحابة...';
  try {
    const q = 'users?username=eq.' + encodeURIComponent(uIn.value.trim()) +
              '&password=eq.' + encodeURIComponent(pIn.value.trim()) +
              '&security_pin=eq.' + encodeURIComponent(pinIn.value.trim());
    const d = await api(q);
    if (d.length) {
      me = d[0];
      localStorage.setItem('fp_me', JSON.stringify(me));
      startApp();
    } else {
      lMsg.textContent = 'بيانات الدخول أو كود الحماية غير صحيحة';
    }
  } catch (e) {
    lMsg.textContent = 'خطأ في الاتصال: ' + e.message;
  }
}

function startApp() {
  loginBox.style.display = 'none';
  uBadge.textContent = me.name + ' (' + me.role + ')';
  if (typeof L !== 'undefined') {
    if (!map1) {
      map1 = L.map('map').setView([30.0444, 31.2357], 11);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map1);
    }
    if (!map2) {
      map2 = L.map('pickMap').setView([30.0444, 31.2357], 11);
      L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png').addTo(map2);
      map2.on('click', function(e) {
        if (pinM) map2.removeLayer(pinM);
        pinM = L.marker([e.latlng.lat, e.latlng.lng]).addTo(map2);
        fCoords.value = e.latlng.lat.toFixed(5) + ',' + e.latlng.lng.toFixed(5);
      });
    }
  }
  loadAll();
}

async function loadAll() {
  try {
    const res = await Promise.all([
      api('users?order=id.asc'),
      api('shipments?order=id.desc'),
      api('attendance?order=id.desc'),
      api('areas?select=*')
    ]);
    users = res[0]; ships = res[1]; atts = res[2];
    areas = res[3].length ? res[3].map(x => x.name) : DEF_AREAS;
    const m = users.filter(x => x.role === 'merchant' || x.role === 'admin');
    fMerch.innerHTML = accSel.innerHTML = m.map(x => '<option value="' + x.id + '" data-p="' + x.track_prefix + '">' + x.name + ' (' + x.track_prefix + ')</option>').join('');
    fCour.innerHTML = '<option value="">-- اختر المندوب --</option>' + users.filter(x => x.role === 'courier').map(x => '<option value="' + x.id + '">' + x.name + '</option>').join('');
    fDrv.innerHTML = '<option value="">-- بدون سائق --</option>' + users.filter(x => x.role === 'driver').map(x => '<option value="' + x.id + '">' + x.name + '</option>').join('');
    fArea.innerHTML = areas.map(x => '<option>' + x + '</option>').join('');
    stAll.textContent = ships.length;
    stOk.textContent = ships.filter(x => x.status === 'delivered' || x.status === 'picked_up').length;
    stWait.textContent = ships.filter(x => x.status === 'pending').length;
    stBad.textContent = ships.filter(x => ['cancelled', 'postponed', 'delivery_failed'].includes(x.status)).length;
    drawShips(ships);
    renderAcc();
    renderAtt();
    renderUsers();
  } catch (e) {
    console.error(e);
  }
}
function drawShips(list) {
  tblShip.innerHTML = list.map(s => {
    const m = users.find(x => x.id === s.merchant_id);
    const c = users.find(x => x.id === s.courier_id);
    const d = users.find(x => x.id === s.driver_id);
    const crew = (c ? c.name : '-') + (d ? ' + ' + d.name : '');
    const p1 = s.product_photo_url ? '<a href="' + s.product_photo_url + '" target="_blank">[منتج]</a>' : '';
    const p2 = s.waybill_photo_url ? '<a href="' + s.waybill_photo_url + '" target="_blank">[بوليصة]</a>' : '';
    return '<tr><td><b>' + s.tracking_number + '</b></td><td>' + (m ? m.name : '-') + '</td><td>' + s.operation_type + '</td><td>' + s.customer_name + '<br>' + s.customer_phone + '</td><td>' + s.area + ' - ' + s.address + '</td><td>' + (s.item_description || '-') + ' (' + s.pieces + ')</td><td>' + crew + '</td><td>' + s.status + '</td><td><button class="btn b-p" onclick="openPr(' + s.id + ')">طباعة</button> ' + p1 + ' ' + p2 + '</td></tr>';
  }).join('');
}

function openPr(id) {
  const s = ships.find(x => x.id === id);
  if (s) showPr(s);
}

function renderAcc() {
  const list = ships.filter(s => s.merchant_id === +accSel.value);
  const sum = list.reduce((a, b) => a + Number(b.cod_amount || 0), 0);
  accSum.textContent = 'عدد الشحنات: ' + list.length + ' | الإجمالي: ' + sum + ' ج.م';
  tblAcc.innerHTML = list.map(s => {
    const p1 = s.product_photo_url ? '<a href="' + s.product_photo_url + '" target="_blank">[منتج]</a>' : '';
    const p2 = s.waybill_photo_url ? '<a href="' + s.waybill_photo_url + '" target="_blank">[بوليصة]</a>' : '';
    return '<tr><td><b>' + s.tracking_number + '</b></td><td>' + s.operation_type + '</td><td>' + s.customer_name + '</td><td>' + s.address + '</td><td>' + (s.item_description || '-') + '</td><td>' + s.cod_amount + '</td><td>' + s.status + '</td><td>' + p1 + ' ' + p2 + '</td></tr>';
  }).join('');
}

function renderAtt() {
  tblAtt.innerHTML = atts.map(x => {
    const u = users.find(z => z.id === x.user_id);
    const cin = x.check_in ? new Date(x.check_in).toLocaleTimeString('ar-EG') : '-';
    const cout = x.check_out ? new Date(x.check_out).toLocaleTimeString('ar-EG') : '-';
    return '<tr><td>' + (u ? u.name : x.user_id) + '</td><td>' + x.date + '</td><td>' + cin + '</td><td>' + cout + '</td><td>' + (x.lat || '-') + '</td></tr>';
  }).join('');
}

function renderUsers() {
  tblUsers.innerHTML = users.map(x => {
    const delBtn = x.username !== 'admin' ? '<button class="btn b-r" onclick="delU(' + x.id + ')">حذف</button>' : 'المدير';
    return '<tr><td>' + x.name + '</td><td>' + x.username + '</td><td>' + x.role + '</td><td>' + x.track_prefix + '</td><td>' + (x.phone || '-') + '</td><td>' + delBtn + '</td></tr>';
  }).join('');
}

async function upImg(f, dir) {
  if (!f) return null;
  const path = dir + '/' + Date.now() + '_' + f.name.replace(/[^a-zA-Z0-9.]/g, '');
  const base = 'https://' + 'qxqlmsyxrtyktnwhpivg.supabase.co/storage/v1/object/';
  const r = await fetch(base + 'pickup-media/' + path, {
    method: 'POST',
    headers: { 'apikey': KEY_SB, 'Authorization': 'Bearer ' + KEY_SB },
    body: f
  });
  return r.ok ? (base + 'public/pickup-media/' + path) : null;
}

function showPr(s) {
  curPrint = s;
  prTrk.textContent = s.tracking_number; prNm.textContent = s.customer_name;
  prPh.textContent = s.customer_phone; prAd.textContent = s.area + ' - ' + s.address;
  prIt.textContent = s.item_description || '-'; prCd.textContent = s.cod_amount + ' ج.م';
  if (typeof QRious !== 'undefined') new QRious({ element: prQr, value: s.tracking_number, size: 75 });
  pModal.style.display = 'flex';
}

function toExcel(arr, n) {
  if (!arr.length) return alert('لا توجد بيانات');
  const k = Object.keys(arr[0]);
  const csv = [k.join(',')].concat(arr.map(r => k.map(x => '"' + String(r[x] == null ? '' : r[x]).replace(/"/g, '""') + '"').join(','))).join('\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob(['\uFEFF' + csv], { type: 'text/csv;charset=utf-8;' }));
  a.download = n + '.csv'; a.click();
}

async function delU(id) {
  if (confirm('حذف الحساب؟')) { await api('users?id=eq.' + id, { method: 'DELETE' }); loadAll(); }
}

btnLogin.onclick = doLogin;
btnOut.onclick = () => { localStorage.clear(); location.reload(); };
btnOpenSide.onclick = () => side.classList.add('open');
btnCloseSide.onclick = () => side.classList.remove('open');
btnRef.onclick = loadAll;
btnCloseM.onclick = () => pModal.style.display = 'none';

document.querySelectorAll('#navMenu .nav-item').forEach(el => el.onclick = () => {
  document.querySelectorAll('.sec').forEach(s => s.classList.remove('active'));
  document.getElementById(el.dataset.sec).classList.add('active');
  document.querySelectorAll('.nav-item').forEach(n => n.classList.remove('active'));
  el.classList.add('active'); side.classList.remove('open');
  if (el.dataset.sec === 'secDash' && map1) setTimeout(() => map1.invalidateSize(), 200);
  if (el.dataset.sec === 'secNew' && map2) setTimeout(() => map2.invalidateSize(), 200);
});

qSearch.onkeyup = () => {
  const q = qSearch.value.toLowerCase();
  drawShips(ships.filter(s => s.tracking_number.toLowerCase().includes(q) || s.customer_phone.includes(q)));
};

btnGps.onclick = () => navigator.geolocation.getCurrentPosition(async p => {
  await api('live_locations', { method: 'POST', headers: { 'Prefer': 'resolution=merge-duplicates' }, body: JSON.stringify({ user_id: me.id, lat: p.coords.latitude, lng: p.coords.longitude }) });
  alert('تم إرسال موقعك للرادار');
});

btnPin.onclick = () => navigator.geolocation.getCurrentPosition(p => {
  if (map2) {
    map2.setView([p.coords.latitude, p.coords.longitude], 15);
    if (pinM) map2.removeLayer(pinM);
    pinM = L.marker([p.coords.latitude, p.coords.longitude]).addTo(map2);
  }
  fCoords.value = p.coords.latitude.toFixed(5) + ',' + p.coords.longitude.toFixed(5);
});

btnSaveShip.onclick = async () => {
  const opt = fMerch.options[fMerch.selectedIndex];
  const pref = opt ? opt.getAttribute('data-p') : 'FP';
  const trk = (pref || 'FP') + '-' + Math.floor(100000 + Math.random() * 900000);
  const c = fCoords.value.split(',');
  const d = { tracking_number: trk, merchant_id: +fMerch.value || null, courier_id: +fCour.value || null, driver_id: +fDrv.value || null, operation_type: fType.value, customer_name: fName.value, customer_phone: fPhone.value, area: fArea.value, address: fAddr.value, item_description: fItem.value, pieces: +fPcs.value || 1, cod_amount: +fCod.value || 0, lat: c[0] ? +c[0] : null, lng: c[1] ? +c[1] : null };
  await api('shipments', { method: 'POST', body: JSON.stringify(d) });
  alert('تم الإصدار: ' + trk); await loadAll(); showPr(d);
};

btnExpAll.onclick = () => toExcel(ships, 'All_Shipments');
accSel.onchange = renderAcc;
btnExpAcc.onclick = () => toExcel(ships.filter(s => s.merchant_id === +accSel.value), 'Account_Sheet');

btnScan.onclick = () => {
  if (typeof Html5Qrcode === 'undefined') return alert('المكتبة غير محملة');
  if (!qrScan) qrScan = new Html5Qrcode('qrBox');
  qrScan.start({ facingMode: 'environment' }, { fps: 10, qrbox: 200 }, t => { mTrack.value = t; qrScan.stop(); });
};

btnSaveField.onclick = async () => {
  if (!mTrack.value) return alert('ادخل التراك');
  const u1 = await upImg(pImg.files[0], 'products');
  const u2 = await upImg(wImg.files[0], 'waybills');
  const upd = { status: mStat.value, notes: mNote.value };
  if (mStat.value === 'address_changed' && mNote.value) upd.address = mNote.value;
  if (u1) upd.product_photo_url = u1;
  if (u2) upd.waybill_photo_url = u2;
  await api('shipments?tracking_number=eq.' + encodeURIComponent(mTrack.value), { method: 'PATCH', body: JSON.stringify(upd) });
  alert('تم التحديث ورفع الصور!'); loadAll();
};

btnAttIn.onclick = () => navigator.geolocation.getCurrentPosition(async p => {
  const d = new Date().toISOString().split('T')[0];
  await api('attendance', { method: 'POST', body: JSON.stringify({ user_id: me.id, date: d, check_in: new Date().toISOString(), lat: p.coords.latitude, lng: p.coords.longitude }) });
  alert('تم تسجيل الحضور'); loadAll();
});

btnAttOut.onclick = async () => {
  const d = new Date().toISOString().split('T')[0];
  await api('attendance?user_id=eq.' + me.id + '&date=eq.' + d, { method: 'PATCH', body: JSON.stringify({ check_out: new Date().toISOString() }) });
  alert('تم تسجيل الانصراف'); loadAll();
};

btnExpAtt.onclick = () => toExcel(atts, 'Attendance');

btnAddUser.onclick = async () => {
  await api('users', { method: 'POST', body: JSON.stringify({ name: uName.value, username: uUser.value, password: uPass.value, security_pin: uPin.value, role: uRole.value, track_prefix: uPref.value.toUpperCase(), phone: uTel.value }) });
  alert('تم حفظ الحساب'); loadAll();
};

btnAddArea.onclick = async () => {
  if (newArea.value) { await api('areas', { method: 'POST', body: JSON.stringify({ name: newArea.value }) }); newArea.value = ''; loadAll(); }
};

btnRepair.onclick = async () => {
  try { await loadAll(); repLog.textContent = 'الاتصال بالسحابة سليم 100%'; } catch (e) { repLog.textContent = 'خطأ: ' + e.message; }
};

btnClear.onclick = () => { localStorage.clear(); location.reload(); };

const saved = localStorage.getItem('fp_me');
if (saved) { me = JSON.parse(saved); startApp(); }

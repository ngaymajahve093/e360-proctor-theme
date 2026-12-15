// Kiểm tra bản mới trên GitHub Releases và tải lại tiện ích sau khi người dùng đã chép đè file mới
const REPO = 'ngaymajahve093/e360-proctor-theme';
const api = chrome;
const API = 'https://api.github.com/repos/' + REPO + '/releases/latest';
const ZIP = 'https://github.com/' + REPO + '/releases/latest/download/e360-proctor-theme.zip';
const PAGE = 'https://github.com/' + REPO + '/releases/latest';
const EVERY = 6 * 3600 * 1000; // tự kiểm tra tối đa 6 giờ một lần

function newer(a, b) { // a > b ?
  const x = String(a).replace(/^v/i, '').split('.').map(Number), y = String(b).split('.').map(Number);
  for (let i = 0; i < Math.max(x.length, y.length); i++) {
    const d = (x[i] || 0) - (y[i] || 0);
    if (d) return d > 0;
  }
  return false;
}

async function check(force) {
  const cur = api.runtime.getManifest().version;
  const st = await api.storage.local.get(['at', 'latest', 'notes']);
  let latest = st.latest, notes = st.notes || '';
  if (force || !st.at || Date.now() - st.at > EVERY) {
    const r = await fetch(API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
    if (!r.ok) throw new Error('GitHub trả lỗi ' + r.status);
    const j = await r.json();
    latest = String(j.tag_name || '').replace(/^v/i, '');
    notes = String(j.body || '').slice(0, 600);
    await api.storage.local.set({ at: Date.now(), latest, notes });
  }
  return { current: cur, latest: latest || cur, hasUpdate: !!latest && newer(latest, cur), notes, zip: ZIP, page: PAGE };
}

let gtTab = 0, gtBusy = null;
async function gtFetch() {
  const now = Date.now(), st = await chrome.storage.local.get(['e360x-gt-try', 'e360x-gt-tab']);
  if (now - (st['e360x-gt-try'] || 0) < 20 * 60e3) return { ok: false, skip: true };
  await chrome.storage.local.set({ 'e360x-gt-try': now });
  let why = '';
  try {
    const r = await fetch('https://gv.poly.edu.vn/admin', { credentials: 'include', cache: 'no-store' });
    const html = await r.text();
    if (/Giám thị 2/.test(html)) return { ok: true, html };
    why = 'fetch ' + r.status + ' ' + r.url.split('?')[0];
  } catch (e) { why = String(e.message || e); }
  await chrome.storage.local.set({ 'e360x-gt-err': why + ' @' + new Date().toISOString() });
  if (now - (st['e360x-gt-tab'] || 0) < 12 * 3600e3) return { ok: false, error: why };
  const open = await chrome.tabs.query({ url: 'https://gv.poly.edu.vn/*' }).catch(() => []);
  if (open.length) return { ok: false, error: why };
  await chrome.storage.local.set({ 'e360x-gt-tab': now });
  const tab = await chrome.tabs.create({ url: 'https://gv.poly.edu.vn/admin', active: false }).catch(() => null);
  if (!tab) return { ok: false, error: why };
  gtTab = tab.id;
  setTimeout(() => { if (gtTab === tab.id) { chrome.tabs.remove(tab.id, () => void chrome.runtime.lastError); gtTab = 0; } }, 40000);
  return { ok: false, opened: true, error: why };
}
api.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg && msg.type === 'e360x-check') {
    check(!!msg.force).then(reply, (e) => reply({ error: String(e.message || e), current: api.runtime.getManifest().version, zip: ZIP, page: PAGE }));
    return true;
  }
  if (msg && msg.type === 'e360x-update') {
    // Cập nhật một chạm: nhờ chương trình cầu nối (đăng ký bởi CapNhat.bat) tải và chép đè bản mới
    try {
      chrome.runtime.sendNativeMessage('com.e360x.updater', { cmd: 'update', version: msg.version || '' }, (r) => {
        const err = chrome.runtime.lastError;
        if (err) return reply({ ok: false, needSetup: /not found|forbidden|not allowed|native messaging host/i.test(err.message || ''), error: err.message });
        if (!r || !(r.hv >= 2)) return reply({ ok: false, needSetup: true, error: 'Chương trình cập nhật trên máy đã cũ' });
        if (r.ok) chrome.storage.local.remove(['at', 'latest', 'notes']);
        reply(r || { ok: false, error: 'Không nhận được phản hồi' });
      });
    } catch (e) { reply({ ok: false, needSetup: true, error: String(e.message || e) }); }
    return true;
  }
  if (msg && msg.type === 'e360x-gt') {
    // Lấy trang Bảng điều khiển GV (bảng "Lịch thi 7 ngày tới") bằng phiên đăng nhập sẵn có; không đăng nhập hộ.
    // Hạn chế gọi GV: nhiều trang e360 cùng hỏi thì dùng chung 1 lần; mỗi 20 phút tối đa 1 lần;
    // tab nền GV (khi lấy ngầm không được) tối đa 12 giờ/lần và không mở nếu đã có tab GV đang mở.
    if (!gtBusy) gtBusy = gtFetch().finally(() => { gtBusy = null; });
    gtBusy.then(reply, (e) => reply({ ok: false, error: String(e && e.message || e) }));
    return true;
  }
  if (msg && msg.type === 'e360x-gt-done') {
    if (sender.tab && sender.tab.id === gtTab) { chrome.tabs.remove(gtTab, () => void chrome.runtime.lastError); gtTab = 0; }
    return;
  }
  if (msg && msg.type === 'e360x-open') {
    try {
      chrome.runtime.sendNativeMessage('com.e360x.updater', { cmd: 'open' }, (r) => {
        const err = chrome.runtime.lastError;
        if (err) return reply({ ok: false, needSetup: true, error: err.message });
        if (!r || !(r.hv >= 2)) return reply({ ok: false, needSetup: true, error: 'Chương trình cập nhật trên máy đã cũ' });
        reply(r);
      });
    } catch (e) { reply({ ok: false, needSetup: true, error: String(e.message || e) }); }
    return true;
  }
  if (msg && msg.type === 'e360x-setup') {
    setupFile().then(reply, (e) => reply({ ok: false, error: String(e.message || e) }));
    return true;
  }
  if (msg && msg.type === 'e360x-reload') {
    reply({ ok: true });
    setTimeout(() => api.runtime.reload(), 150);
  }
});

// Tạo file "BatCapNhat-E360.bat" (chứa script nativehost/setup.ps1), tải về rồi mở luôn để người dùng chỉ cần bấm chạy
async function setupFile() {
  let ps = await (await fetch(chrome.runtime.getURL('nativehost/setup.ps1'))).text();
  ps = ps.replace(/^\uFEFF/, '');
  const bat = '@echo off\r\nchcp 65001 >nul\r\n' +
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "$s=Get-Content -Raw -Encoding UTF8 -LiteralPath \'%~f0\'; iex ($s.Substring($s.IndexOf(\'#\'+\'PS#\')+4))"\r\n' +
    'echo.\r\npause\r\nexit /b\r\n#PS#\r\n' + ps;
  const bytes = new TextEncoder().encode(bat);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
  const id = await chrome.downloads.download({ url: 'data:application/octet-stream;base64,' + btoa(bin), filename: 'BatCapNhat-E360.bat', conflictAction: 'overwrite', saveAs: false });
  const state = await new Promise((res) => {
    const t = setTimeout(() => { chrome.downloads.onChanged.removeListener(on); res('timeout'); }, 120000);
    function on(d) {
      if (d.id !== id || !d.state) return;
      if (d.state.current === 'complete' || d.state.current === 'interrupted') { clearTimeout(t); chrome.downloads.onChanged.removeListener(on); res(d.state.current); }
    }
    chrome.downloads.onChanged.addListener(on);
    chrome.downloads.search({ id }).then((r) => { if (r[0] && r[0].state !== 'in_progress') { clearTimeout(t); chrome.downloads.onChanged.removeListener(on); res(r[0].state); } });
  });
  if (state !== 'complete') return { ok: false, error: state === 'timeout' ? 'Chưa giữ file tải về (bấm "Giữ lại" ở thanh tải xuống của Chrome)' : 'Tải file bị huỷ' };
  try { await chrome.downloads.open(id); return { ok: true, opened: true }; }
  catch (e) { chrome.downloads.show(id); return { ok: true, opened: false }; }
}

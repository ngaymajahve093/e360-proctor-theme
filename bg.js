// Kiểm tra bản mới trên GitHub Releases và tải lại tiện ích sau khi người dùng đã chép đè file mới
const REPO = 'ngaymajahve093/e360-proctor-theme';
// Chạy được cả trên Chrome (MV3) lẫn Firefox (MV2, có cả Firefox Android). Firefox tự cập nhật qua update_url trong manifest.
const IS_FF = typeof browser !== 'undefined' && !!browser.runtime;
const api = IS_FF ? browser : chrome;
const API = 'https://api.github.com/repos/' + REPO + '/releases/latest';
const ZIP = 'https://github.com/' + REPO + '/releases/latest/download/' + (IS_FF ? 'e360-proctor-theme-firefox.xpi' : 'e360-proctor-theme.zip');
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

// Firefox: nhờ Firefox kiểm tra ngay bản mới đã ký trên Mozilla (theo update_url); có thì tải lại để áp dụng
async function ffUpdate() {
  if (!api.runtime.requestUpdateCheck) return { ok: false, error: 'Firefox sẽ tự cập nhật tiện ích (thường trong vòng một ngày).' };
  try {
    let r = await api.runtime.requestUpdateCheck();
    if (Array.isArray(r)) r = { status: r[0], version: r[1] && r[1].version };
    const status = r && (r.status || r);
    if (status === 'update_available') return { ok: true, version: (r.version || (r.details && r.details.version) || '') };
    if (status === 'throttled') return { ok: false, error: 'Firefox đang giới hạn số lần kiểm tra, thử lại sau ít phút.' };
    return { ok: false, error: 'Firefox chưa nhận được bản mới (bản ký trên Mozilla có thể chưa sẵn sàng). Firefox sẽ tự cập nhật sau.' };
  } catch (e) { return { ok: false, error: String(e.message || e) }; }
}

api.runtime.onMessage.addListener((msg, sender, reply) => {
  if (IS_FF && msg && msg.type === 'e360x-update') { ffUpdate().then(reply); return true; }
  if (msg && msg.type === 'e360x-check') {
    check(!!msg.force).then(reply, (e) => reply({ error: String(e.message || e), current: api.runtime.getManifest().version, zip: ZIP, page: PAGE }));
    return true;
  }
  if (msg && msg.type === 'e360x-update') {
    // Cập nhật một chạm: nhờ chương trình cầu nối (đăng ký bởi CapNhat.bat) tải và chép đè bản mới
    try {
      chrome.runtime.sendNativeMessage('com.e360x.updater', { cmd: 'update' }, (r) => {
        const err = chrome.runtime.lastError;
        if (err) return reply({ ok: false, needSetup: /not found|forbidden|not allowed|native messaging host/i.test(err.message || ''), error: err.message });
        if (!r || !(r.hv >= 2)) return reply({ ok: false, needSetup: true, error: 'Chương trình cập nhật trên máy đã cũ' });
        if (r.ok) chrome.storage.local.remove(['at', 'latest', 'notes']);
        reply(r || { ok: false, error: 'Không nhận được phản hồi' });
      });
    } catch (e) { reply({ ok: false, needSetup: true, error: String(e.message || e) }); }
    return true;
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

// Kiểm tra bản mới trên GitHub Releases và tải lại tiện ích sau khi người dùng đã chép đè file mới
const REPO = 'ngaymajahve093/e360-proctor-theme';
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
  const cur = chrome.runtime.getManifest().version;
  const st = await chrome.storage.local.get(['at', 'latest', 'notes']);
  let latest = st.latest, notes = st.notes || '';
  if (force || !st.at || Date.now() - st.at > EVERY) {
    const r = await fetch(API, { headers: { Accept: 'application/vnd.github+json' }, cache: 'no-store' });
    if (!r.ok) throw new Error('GitHub trả lỗi ' + r.status);
    const j = await r.json();
    latest = String(j.tag_name || '').replace(/^v/i, '');
    notes = String(j.body || '').slice(0, 600);
    await chrome.storage.local.set({ at: Date.now(), latest, notes });
  }
  return { current: cur, latest: latest || cur, hasUpdate: !!latest && newer(latest, cur), notes, zip: ZIP, page: PAGE };
}

chrome.runtime.onMessage.addListener((msg, sender, reply) => {
  if (msg && msg.type === 'e360x-check') {
    check(!!msg.force).then(reply, (e) => reply({ error: String(e.message || e), current: chrome.runtime.getManifest().version, zip: ZIP, page: PAGE }));
    return true;
  }
  if (msg && msg.type === 'e360x-update') {
    // Cập nhật một chạm: nhờ chương trình cầu nối (đăng ký bởi CapNhat.bat) tải và chép đè bản mới
    try {
      chrome.runtime.sendNativeMessage('com.e360x.updater', { cmd: 'update' }, (r) => {
        const err = chrome.runtime.lastError;
        if (err) return reply({ ok: false, needSetup: /not found|forbidden|not allowed|native messaging host/i.test(err.message || ''), error: err.message });
        if (r && r.ok) chrome.storage.local.remove(['at', 'latest', 'notes']);
        reply(r || { ok: false, error: 'Không nhận được phản hồi' });
      });
    } catch (e) { reply({ ok: false, needSetup: true, error: String(e.message || e) }); }
    return true;
  }
  if (msg && msg.type === 'e360x-reload') {
    reply({ ok: true });
    setTimeout(() => chrome.runtime.reload(), 150);
  }
});

# Đóng gói bản Firefox (máy tính + Android) từ cùng mã nguồn với bản Chrome.
#   python build-firefox.py            -> tạo dist/firefox/ và dist/e360-proctor-theme-firefox-unsigned.zip
#   python build-firefox.py --sign     -> ký trên Mozilla (kênh unlisted) bằng web-ext, ra dist/e360-proctor-theme-firefox.xpi
#                                         và ghi firefox/updates.json để Firefox tự cập nhật.
# Khóa ký: biến môi trường AMO_JWT_ISSUER / AMO_JWT_SECRET, hoặc file ../E360-Proctor-Theme-store/amo-keys.txt (2 dòng: issuer, secret).
import json, os, shutil, subprocess, sys, zipfile

HERE = os.path.dirname(os.path.abspath(__file__))
DIST = os.path.join(HERE, 'dist')
OUT = os.path.join(DIST, 'firefox')
REPO = 'ngaymajahve093/e360-proctor-theme'
GECKO_ID = 'e360-proctor-theme@ngaymajahve093.github.io'
UPDATE_URL = 'https://raw.githubusercontent.com/%s/main/firefox/updates.json' % REPO
FILES = ['content.js', 'content.css', 'bg.js', 'icon16.png', 'icon48.png', 'icon128.png']


def build():
    src = json.load(open(os.path.join(HERE, 'manifest.json'), encoding='utf-8'))
    m = {
        'manifest_version': 2,
        'name': 'Coi thi e360 gọn (không chính thức)',   # Firefox giới hạn 45 ký tự
        'short_name': src.get('short_name', src['name']),
        'version': src['version'],
        'description': src['description'],
        'icons': src['icons'],
        'browser_specific_settings': {
            'gecko': {
                'id': GECKO_ID,
                'strict_min_version': '140.0',
                'update_url': UPDATE_URL,
                'data_collection_permissions': {'required': ['none']},
            },
            'gecko_android': {'strict_min_version': '142.0'},
        },
        'permissions': ['storage'],
        'background': {'scripts': ['bg.js']},
        'content_scripts': src['content_scripts'],
    }
    shutil.rmtree(OUT, ignore_errors=True)
    os.makedirs(OUT)
    for f in FILES:
        shutil.copy2(os.path.join(HERE, f), OUT)
    json.dump(m, open(os.path.join(OUT, 'manifest.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=2)
    z = os.path.join(DIST, 'e360-proctor-theme-firefox-unsigned.zip')
    with zipfile.ZipFile(z, 'w', zipfile.ZIP_DEFLATED) as zf:
        for f in FILES + ['manifest.json']:
            zf.write(os.path.join(OUT, f), f)
    print('Đã đóng gói Firefox', m['version'], '->', z)
    return m['version']


def keys():
    i, s = os.environ.get('AMO_JWT_ISSUER'), os.environ.get('AMO_JWT_SECRET')
    if i and s:
        return i, s
    p = os.path.join(HERE, '..', 'E360-Proctor-Theme-store', 'amo-keys.txt')
    if os.path.exists(p):
        lines = [l.strip() for l in open(p, encoding='utf-8') if l.strip()]
        if len(lines) >= 2:
            return lines[0], lines[1]
    sys.exit('Thiếu khóa ký Mozilla (AMO_JWT_ISSUER / AMO_JWT_SECRET hoặc amo-keys.txt).')


def sign(ver):
    issuer, secret = keys()
    art = os.path.join(DIST, 'signed')
    shutil.rmtree(art, ignore_errors=True)
    env = dict(os.environ, WEB_EXT_API_KEY=issuer, WEB_EXT_API_SECRET=secret)
    subprocess.run('npx --yes web-ext sign --channel=unlisted --source-dir "%s" --artifacts-dir "%s" --approval-timeout 900000' % (OUT, art),
                   shell=True, check=True, env=env)
    xpis = [f for f in os.listdir(art) if f.endswith('.xpi')]
    if not xpis:
        sys.exit('Không thấy file .xpi đã ký.')
    dst = os.path.join(DIST, 'e360-proctor-theme-firefox.xpi')
    shutil.copy2(os.path.join(art, xpis[0]), dst)
    os.makedirs(os.path.join(HERE, 'firefox'), exist_ok=True)
    upd = {'addons': {GECKO_ID: {'updates': [{
        'version': ver,
        'update_link': 'https://github.com/%s/releases/download/v%s/e360-proctor-theme-firefox.xpi' % (REPO, ver),
    }]}}}
    json.dump(upd, open(os.path.join(HERE, 'firefox', 'updates.json'), 'w', encoding='utf-8'), indent=2)
    print('Đã ký:', dst)


if __name__ == '__main__':
    v = build()
    if '--sign' in sys.argv:
        sign(v)

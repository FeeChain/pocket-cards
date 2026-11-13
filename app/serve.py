#!/usr/bin/env python3
"""Local library editor + authenticated, read-only LAN sync. Standard library only."""
import argparse, base64, copy, datetime, hmac, ipaddress, json, os, re, secrets, socket, subprocess, threading, webbrowser
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from pathlib import Path
from urllib.parse import urlsplit, unquote
from local_art import status as art_status, generate as generate_art, ArtBusyError
from pairing import Pairing, Bonjour
from connection import ConnectionPolicy

ROOT = Path(__file__).resolve().parent
DIST = ROOT / 'dist'
MAX_BODY = 64 * 1024 * 1024
LANGUAGES = {'zh-Hant', 'zh-Hans', 'en'}
ID = re.compile(r'^[a-zA-Z0-9_-]{1,64}$')

def now():
    return datetime.datetime.now(datetime.timezone.utc).isoformat()

def atomic_json(path, value):
    temporary = path.with_suffix('.tmp')
    with temporary.open('w', encoding='utf-8') as stream:
        json.dump(value, stream, ensure_ascii=False, indent=2)
        stream.flush()
        os.fsync(stream.fileno())
    temporary.replace(path)

def validate_library(raw):
    if not isinstance(raw, dict) or not ID.fullmatch(str(raw.get('id', ''))):
        raise ValueError('字庫 ID 無效。')
    if raw.get('language') not in LANGUAGES:
        raise ValueError('請選擇繁體、簡體或英文。')
    title = raw.get('title')
    if not isinstance(title, str) or not 1 <= len(title.strip()) <= 80:
        raise ValueError('字庫名稱須為 1–80 字。')
    cards = raw.get('cards')
    if not isinstance(cards, list) or len(cards) > 12000:
        raise ValueError('每套字庫最多 12,000 張。')
    seen, result = set(), []
    for card in cards:
        if not isinstance(card, dict): raise ValueError('字卡格式不正確。')
        identifier = card.get('id', '')
        if not isinstance(identifier, str) or not ID.fullmatch(identifier) or identifier in seen or identifier in {'__proto__', 'constructor', 'prototype'}:
            raise ValueError('字卡 ID 不可重複或包含特殊字元。')
        seen.add(identifier)
        word = card.get('word', '')
        if not isinstance(word, str) or not 1 <= len(word.strip()) <= 120:
            raise ValueError('每張字卡的字詞或句子須為 1–120 字。')
        picture = card.get('image', '')
        if not isinstance(picture, str) or len(picture) > 1200000:
            raise ValueError('單張圖片過大，請使用較小圖片。')
        if picture and not re.fullmatch(r'images/[a-zA-Z0-9_-]+\.(svg|png|jpg|jpeg|webp)', picture):
            match = re.fullmatch(r'data:image/(png|jpeg|webp|gif);base64,([A-Za-z0-9+/=]+)', picture)
            if not match: raise ValueError('圖片請選內置插圖或上傳圖片檔。')
            try: base64.b64decode(match.group(2), validate=True)
            except Exception: raise ValueError('圖片資料不完整。')
        kind = card.get('kind', 'word')
        if kind not in {'word', 'sentence'}: raise ValueError('字卡類型須為字詞或句子。')
        theme, source = card.get('theme', '其他'), card.get('source', '')
        if not isinstance(theme, str) or not isinstance(source, str): raise ValueError('分類或來源格式不正確。')
        result.append({'id': identifier, 'word': word.strip(), 'kind': kind, 'theme': theme.strip()[:40] or '其他', 'image': picture, 'source': source[:300],**({'imageStatus':'text-only'} if card.get('imageStatus')=='text-only' else {}),**({'imageCredit':str(card['imageCredit'])[:600]} if 'imageCredit' in card else {})})
    collections=[];collection_ids=set()
    groups=raw.get('collections',[])
    if not isinstance(groups,list) or len(groups)>100:raise ValueError('來源組格式不正確。')
    for group in groups:
        if not isinstance(group,dict) or not ID.fullmatch(str(group.get('id',''))) or group['id'] in collection_ids:raise ValueError('來源組 ID 無效或重複。')
        collection_title=group.get('title');card_ids=group.get('cardIds')
        if not isinstance(collection_title,str) or not 1<=len(collection_title.strip())<=40 or not isinstance(card_ids,list):raise ValueError('來源組格式不正確。')
        collection_ids.add(group['id'])
        collections.append({'id':group['id'],'title':collection_title.strip(),**({'type':'level'} if group.get('type')=='level' else {}),'cardIds':list(dict.fromkeys(i for i in card_ids if isinstance(i,str) and i in seen))})
    return {'version': 1, 'id': raw['id'], 'language': raw['language'], 'title': title.strip(), 'description': str(raw.get('description', ''))[:1000], 'cards': result, 'collections':collections}

class LibraryStore:
    def __init__(self, folder):
        self.folder = Path(folder)
        self.folder.mkdir(parents=True, exist_ok=True)
        self.path = self.folder / 'catalog.json'
        self.lock = threading.RLock()
        if not self.path.exists(): atomic_json(self.path, json.loads((DIST / 'libraries.json').read_text()))
        secret_file = self.folder / 'sync-secret.json'
        if not secret_file.exists():
            atomic_json(secret_file, {'token': secrets.token_urlsafe(24)})
            secret_file.chmod(0o600)
        self.token = json.loads(secret_file.read_text())['token']
        self.admin_token = secrets.token_urlsafe(32)

    def read(self):
        with self.lock: return json.loads(self.path.read_text())

    def save_library(self, identifier, raw, base_revision):
        library = validate_library(raw)
        if library['id'] != identifier: raise ValueError('字庫 ID 不一致。')
        with self.lock:
            catalog = self.read()
            index = next((i for i, item in enumerate(catalog['libraries']) if item['id'] == identifier), None)
            if index is None: raise ValueError('找不到這套字庫。')
            previous = catalog['libraries'][index]
            if previous.get('revision', 1) != base_revision: raise FileExistsError('另一個頁面已修改這套字庫。請重新載入後再儲存。')
            if previous['language'] != library['language']: raise ValueError('不可改變既有字庫的語言。')
            library['revision'], library['updatedAt'] = previous.get('revision', 1) + 1, now()
            backups = self.folder / 'backups'
            backups.mkdir(exist_ok=True)
            backup = backups / ('catalog-%06d.json' % catalog.get('revision', 1))
            if not backup.exists(): atomic_json(backup, catalog)
            catalog['libraries'][index] = library
            catalog['revision'], catalog['updatedAt'] = catalog.get('revision', 1) + 1, now()
            if len(json.dumps(catalog, ensure_ascii=False).encode()) > MAX_BODY: raise ValueError('整套詞庫及圖片超過 64 MB，請縮小圖片。')
            atomic_json(self.path, catalog)
            return copy.deepcopy(library)

def local_ip():
    # Prefer Wi-Fi over VPN routes on macOS so the phone can reach this address.
    if Path('/usr/sbin/ipconfig').exists():
        for interface in ('en0', 'en1'):
            try:
                address = subprocess.check_output(['/usr/sbin/ipconfig', 'getifaddr', interface], timeout=2, stderr=subprocess.DEVNULL).decode().strip()
                if ipaddress.ip_address(address).is_private: return address
            except (OSError, ValueError, subprocess.SubprocessError): pass
    try:
        with socket.socket(socket.AF_INET, socket.SOCK_DGRAM) as probe:
            probe.connect(('192.0.2.1', 9))
            return probe.getsockname()[0]
    except OSError: return '127.0.0.1'

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs): super().__init__(*args, directory=str(DIST), **kwargs)
    def allowed_host(self):
        try: return urlsplit('http://' + self.headers.get('Host', '')).hostname in self.server.allowed_hosts
        except Exception: return False
    def is_local(self): return ipaddress.ip_address(self.client_address[0]).is_loopback and self.allowed_host()
    def admin(self):
        origin, expected = self.headers.get('Origin'), 'http://' + self.headers.get('Host', '')
        return self.is_local() and (not origin or origin == expected) and hmac.compare_digest(self.headers.get('X-Admin-Token', ''), self.server.store.admin_token)
    def reply(self, status, value, cors=False):
        data = json.dumps(value, ensure_ascii=False).encode('utf-8')
        self.send_response(status)
        self.send_header('Content-Type', 'application/json; charset=utf-8')
        self.send_header('Cache-Control', 'no-store')
        self.send_header('Content-Length', str(len(data)))
        if cors: self.send_header('Access-Control-Allow-Origin', '*')
        self.end_headers()
        self.wfile.write(data)
    def do_OPTIONS(self):
        if urlsplit(self.path).path != '/api/sync' or not self.allowed_host(): return self.reply(403, {'error': '不允許此操作。'})
        self.send_response(204)
        self.send_header('Access-Control-Allow-Origin', '*')
        self.send_header('Access-Control-Allow-Methods', 'GET, OPTIONS')
        self.send_header('Access-Control-Allow-Headers', 'Authorization, X-PocketCards-Version')
        self.send_header('Cache-Control', 'no-store')
        self.end_headers()
    def do_GET(self):
        path = urlsplit(self.path).path
        if not self.allowed_host(): return self.reply(403, {'error': '請使用啟動視窗顯示的網址。'})
        if path == '/api/health':
            if not self.is_local(): return self.reply(403, {'error':'只供本機使用。'})
            return self.reply(200, {'app':'pocket-cards','protocol':3})
        if path == '/api/admin-info':
            if not self.is_local(): return self.reply(403, {'error': '詞庫管理只可在這部電腦開啟。'})
            self.server.lan_ip = local_ip()
            self.server.allowed_hosts.add(self.server.lan_ip)
            base = 'http://%s:%s' % (self.server.lan_ip, self.server.server_port)
            images = ['images/' + item.name for item in sorted((DIST / 'images').glob('*.svg')) if item.stem not in {'missing', 'sprout'}]
            return self.reply(200, {'adminToken': self.server.store.admin_token, 'connectionCode': 'PC1|' + base + '|' + self.server.store.token, 'serverUrl': base, 'images': images})
        if path == '/api/connect':
            expected = 'http://' + self.headers.get('Host', '')
            if self.headers.get('Origin') not in {None, expected}: return self.reply(403, {'error':'請從口袋字卡 App 連接。'})
            if not self.server.connection_policy.allows(self.client_address[0]): return self.reply(403, {'error':'請連接家中的 Wi-Fi。'})
            import hashlib
            base = 'http://' + self.headers.get('Host', '')
            return self.reply(200, {'app':'pocket-cards','connectionCode':'PC1|'+base+'|'+self.server.store.token,'serverId':hashlib.sha256(self.server.store.token.encode()).hexdigest()[:20],'name':'家中電腦'})
        if path == '/api/ai-status':
            if not self.is_local(): return self.reply(403, {'error': 'AI 只可在本機管理頁使用。'})
            return self.reply(200, art_status())
        if path == '/api/catalog':
            if not self.is_local(): return self.reply(403, {'error': '請在手機中使用連接碼同步。'})
            return self.reply(200, self.server.store.read())
        if path == '/api/sync':
            supplied = self.headers.get('Authorization', '').removeprefix('Bearer ')
            if not hmac.compare_digest(supplied, self.server.store.token): return self.reply(401, {'error': '連接碼無效，請從電腦重新複製。'}, True)
            catalog=self.server.store.read()
            version=self.headers.get('X-PocketCards-Version','0.0.0')
            compatible=bool(re.fullmatch(r'\d+\.\d+\.\d+',version)) and tuple(map(int,version.split('.')))>=(0,4,6)
            if any(g.get('type')=='level' for lib in catalog['libraries'] for g in lib.get('collections',[])) and not compatible:
                return self.reply(426, {'error':'請先覆蓋安裝 Android 0.4.6 或更新版本，再同步分級詞庫。'}, True)
            return self.reply(200, {'catalog':catalog}, True)
        if path.startswith('/api/'): return self.reply(404, {'error': '找不到此功能。'})
        if path in {'/admin.html', '/admin.js'} and not self.is_local(): return self.reply(403, {'error': '請在電腦開啟 http://localhost:%s/admin.html' % self.server.server_port})
        return super().do_GET()
    def do_POST(self):
        path = urlsplit(self.path).path
        is_pair = path == '/api/pair'
        if is_pair:
            expected = 'http://' + self.headers.get('Host', '')
            if not self.allowed_host() or self.headers.get('Origin') not in {None, expected}:
                return self.reply(403, {'error':'請重新掃描電腦上的二維碼。'})
        elif not self.admin(): return self.reply(403, {'error':'只可從本機詞庫管理頁操作。'})
        if path not in {'/api/illustrate','/api/pairing','/api/pair'}: return self.reply(404, {'error':'找不到此功能。'})
        try:
            if self.headers.get('Content-Type', '').split(';')[0] != 'application/json': raise ValueError('需要 JSON 格式。')
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= 8192: raise ValueError('資料格式不正確。')
            body = json.loads(self.rfile.read(length).decode('utf-8'))
            if path == '/api/pairing':
                self.server.lan_ip = local_ip()
                self.server.allowed_hosts.add(self.server.lan_ip)
                base = 'http://%s:%s' % (self.server.lan_ip, self.server.server_port)
                if self.server.announce: self.server.bonjour.publish(self.server.lan_ip,self.server.server_port)
                return self.reply(200, self.server.pairing.create(base))
            if is_pair:
                self.server.pairing.redeem(body.get('ticket'))
                base = 'http://' + self.headers.get('Host', '')
                return self.reply(200, {'connectionCode':'PC1|'+base+'|'+self.server.store.token})
            return self.reply(200, generate_art(body.get('word'), body.get('model')))
        except ArtBusyError as error: return self.reply(409, {'error':str(error)})
        except (ValueError, TypeError, AttributeError) as error: return self.reply(400, {'error':str(error)})
        except Exception: return self.reply(500, {'error':'暫時未能完成，請再試一次。'})

    def do_PUT(self):
        if not self.admin(): return self.reply(403, {'error': '只可從本機詞庫管理頁儲存。'})
        path = urlsplit(self.path).path
        if not path.startswith('/api/libraries/'): return self.reply(404, {'error': '找不到字庫。'})
        try:
            if self.headers.get('Content-Type', '').split(';')[0] != 'application/json': raise ValueError('需要 JSON 格式。')
            length = int(self.headers.get('Content-Length', '0'))
            if not 0 < length <= MAX_BODY: raise ValueError('資料大小超出限制。')
            body = json.loads(self.rfile.read(length).decode('utf-8'))
            library = self.server.store.save_library(unquote(path.split('/')[-1]), body.get('library'), body.get('baseRevision'))
            return self.reply(200, {'library': library, 'revision': self.server.store.read()['revision']})
        except FileExistsError as error: return self.reply(409, {'error': str(error)})
        except (ValueError, TypeError, AttributeError) as error: return self.reply(400, {'error': str(error)})
        except Exception: return self.reply(500, {'error': '未能儲存；原有資料仍保留。'})
    def end_headers(self):
        self.send_header('Referrer-Policy','no-referrer')
        self.send_header('X-Content-Type-Options','nosniff')
        if not self.path.startswith('/api/'): self.send_header('Cache-Control', 'no-store' if self.path.startswith('/pair.html') else 'no-cache')
        super().end_headers()

def create_server(host, port, data_folder):
    server = ThreadingHTTPServer((host, port), Handler)
    server.store, server.lan_ip = LibraryStore(data_folder), local_ip()
    server.pairing = Pairing()
    server.bonjour, server.announce = Bonjour(), False
    server.connection_policy = ConnectionPolicy()
    server.allowed_hosts = {'localhost', '127.0.0.1', '::1', server.lan_ip}
    return server

def main():
    parser = argparse.ArgumentParser()
    parser.add_argument('--port', type=int, default=8765)
    parser.add_argument('--data-dir', type=Path, default=ROOT / 'data')
    parser.add_argument('--no-open', action='store_true')
    parser.add_argument('--no-discovery', action='store_true')
    args = parser.parse_args()
    try: server = create_server('0.0.0.0', args.port, args.data_dir)
    except OSError:
        print('端口已被使用，請先關閉舊的字卡服務。', flush=True)
        return
    print('\n口袋字卡已啟動\n學習：http://localhost:%s\n管理：http://localhost:%s/admin.html\n手機下載：http://%s:%s/install.html\n\n手機同步：同一 Wi-Fi 打開 App，會自動找到電腦。\n保持視窗開啟；Control+C 停止。\n' % (server.server_port, server.server_port, server.lan_ip, server.server_port), flush=True)
    server.announce = not args.no_discovery
    stopped = threading.Event()
    def advertise():
        while not stopped.is_set():
            address=local_ip()
            server.lan_ip=address;server.allowed_hosts.add(address)
            server.bonjour.publish(address,server.server_port)
            stopped.wait(15)
    if server.announce: threading.Thread(target=advertise,daemon=True).start()
    import signal
    signal.signal(signal.SIGTERM, lambda *_: (_ for _ in ()).throw(SystemExit(0)))
    if not args.no_open: webbrowser.open('http://localhost:%s/admin.html' % server.server_port)
    try: server.serve_forever()
    except KeyboardInterrupt: print('\n字卡服務已停止。')
    finally: stopped.set(); server.bonjour.stop(); server.server_close()

if __name__ == '__main__': main()

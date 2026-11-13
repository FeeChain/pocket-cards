"""Optional offline raster artist, isolated from the desktop server's Python."""
from pathlib import Path
import base64,json,os,secrets,subprocess,tempfile

MODEL_ID='local-z-image-turbo'
CONFIG=Path.home()/'Library/Application Support/PocketCards/local-image-config.json'

def configuration():
    try:
        value=json.loads(CONFIG.read_text())
        if value.get('ready') is not True:return None
        if not Path(value['python']).is_file() or not Path(value['cache']).is_dir():return None
        return value
    except (OSError,ValueError,KeyError,TypeError):return None

def available():return configuration() is not None

def generate(word):
    config=configuration()
    if not config:raise ValueError('本機繪圖模型未準備好，請先完成安裝。')
    env=os.environ.copy()
    env.update(HF_HOME=config['cache'],HF_HUB_OFFLINE='1',TRANSFORMERS_OFFLINE='1',HF_HUB_DISABLE_IMPLICIT_TOKEN='1',HF_HUB_DISABLE_TELEMETRY='1')
    with tempfile.TemporaryDirectory(prefix='pocket-cards-art-') as folder:
        output=Path(folder)/'picture.webp'
        request=Path(folder)/'request.json';request.write_text(json.dumps({'word':word,'seed':secrets.randbelow(2147483647),'output':str(output)},ensure_ascii=False))
        helper=Path(__file__).with_name('local_raster_runner.py')
        try:
            result=subprocess.run([config['python'],str(helper),str(request)],env=env,stdout=subprocess.PIPE,stderr=subprocess.STDOUT,timeout=270,check=False)
        except subprocess.TimeoutExpired:raise ValueError('本機畫圖等待太久，字詞已保留，請稍後再試。')
        if result.returncode or not output.is_file():raise ValueError('本機畫圖未能完成，請確認模型檔仍在原來位置，再試一次。')
        raw=output.read_bytes()
        if not 100<=len(raw)<=2*1024*1024 or raw[:4]!=b'RIFF' or raw[8:12]!=b'WEBP':raise ValueError('本機生成的圖片格式不正確，請重試。')
        return {'word':word,'model':MODEL_ID,'image':'data:image/webp;base64,'+base64.b64encode(raw).decode(),'credit':'Z-Image Turbo · generated locally on this computer · parent preview available'}

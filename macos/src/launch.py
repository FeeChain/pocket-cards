#!/usr/bin/env python3
"""Start/reuse the local service after any reboot; no Terminal window required."""
import argparse, fcntl, json, os, socket, subprocess, sys, time, urllib.request
from pathlib import Path

RUNTIME=Path(__file__).resolve().parent/'runtime'
DEFAULT_DATA=Path.home()/'Library/Application Support/PocketCards'

def health(port):
    try:
        with urllib.request.urlopen('http://127.0.0.1:%d/api/health'%port,timeout=1) as response:
            result=json.load(response)
            return result.get('app')=='pocket-cards' and result.get('protocol',0)>=3
    except Exception:return False

def start(data,port):
    data.mkdir(parents=True,exist_ok=True)
    with (data/'launcher.lock').open('a') as lock:
        fcntl.flock(lock,fcntl.LOCK_EX)
        if health(port):return
        with socket.socket() as probe:
            if probe.connect_ex(('127.0.0.1',port))==0:raise RuntimeError('字卡的端口被舊服務佔用。請先關閉舊的字卡啟動視窗，再重開口袋字卡。')
        with (data/'service.log').open('ab') as log:
            child=subprocess.Popen([sys.executable,str(RUNTIME/'serve.py'),'--no-open','--port',str(port),'--data-dir',str(data)],cwd=RUNTIME,stdin=subprocess.DEVNULL,stdout=log,stderr=log,start_new_session=True,close_fds=True,env={**os.environ,'PYTHONDONTWRITEBYTECODE':'1'})
        (data/'service.pid').write_text(str(child.pid))
        for _ in range(80):
            if health(port):return
            if child.poll() is not None:break
            time.sleep(.15)
        raise RuntimeError('字卡服務未能啟動，請查看「使用說明」中的服務記錄位置。')

def main():
    parser=argparse.ArgumentParser();parser.add_argument('--data-dir',type=Path,default=DEFAULT_DATA);parser.add_argument('--port',type=int,default=8765);parser.add_argument('--no-ollama',action='store_true');args=parser.parse_args()
    try:
        start(args.data_dir,args.port)
        if not args.no_ollama and Path('/Applications/Ollama.app').exists():
            subprocess.Popen(['/usr/bin/open','-gj','/Applications/Ollama.app'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
        print('http://localhost:%d/admin.html'%args.port,flush=True)
    except Exception as error:
        print(str(error),file=sys.stderr,flush=True);return 1
    return 0
if __name__=='__main__':sys.exit(main())

"""Short-lived QR pairing: the long-lived sync key never appears in the QR URL."""
import base64, secrets, sys, threading, time
from pathlib import Path
sys.path.insert(0, str(Path(__file__).resolve().parent/'vendor'))
import qrcode
from qrcode.image.svg import SvgPathImage

class Pairing:
    def __init__(self):
        self.lock=threading.Lock()
        self.tickets={}
    def create(self, base):
        with self.lock:
            ticket=secrets.token_urlsafe(24)
            expiry=time.time()+600
            self.tickets={key:value for key,value in self.tickets.items() if value>time.time()}
            if len(self.tickets)>=50:self.tickets.clear()
            self.tickets[ticket]=expiry
        url=base+'/pair.html#'+ticket
        qr=qrcode.make(url,image_factory=SvgPathImage,border=4,box_size=7)
        picture='data:image/svg+xml;base64,'+base64.b64encode(qr.to_string()).decode()
        return {'url':url,'qrImage':picture,'expiresAt':expiry,'serverUrl':base}
    def redeem(self,ticket):
        if not isinstance(ticket,str) or len(ticket)>100:raise ValueError('連接碼無效，請重新掃描電腦上的二維碼。')
        with self.lock:expiry=self.tickets.pop(ticket,0)
        if expiry<time.time():raise ValueError('二維碼已使用或過期，請在電腦點「刷新二維碼」後重新掃描。')


import subprocess, atexit

class Bonjour:
    """Use macOS's built-in DNS-SD; advertise only the LAN address, never a key."""
    def __init__(self):
        self.process=None;self.address=None;self.lock=threading.Lock()
        atexit.register(self.stop)
    def publish(self,address,port):
        with self.lock:
            target=(address,port)
            if self.process and self.process.poll() is None and self.address==target:return True
            self._stop()
            if not Path('/usr/bin/dns-sd').exists():return False
            self.process=subprocess.Popen(['/usr/bin/dns-sd','-R','PocketCards','_pocketcards._tcp','local',str(port),'v=1','ipv4='+address],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
            self.address=target
            return True
    def _stop(self):
        if self.process and self.process.poll() is None:
            self.process.terminate()
            try:self.process.wait(timeout=2)
            except subprocess.TimeoutExpired:self.process.kill();self.process.wait()
        self.process=None
    def stop(self):
        with self.lock:self._stop()

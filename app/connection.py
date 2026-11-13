"""Connection policy hook. Personal LAN auto-connect is the current product mode.
Future approval/account/pairing modes can implement allows() without changing sync.
"""
import ipaddress

class ConnectionPolicy:
    mode = 'personal-lan'
    networks = tuple(ipaddress.ip_network(n) for n in ('10.0.0.0/8','172.16.0.0/12','192.168.0.0/16','127.0.0.0/8'))
    def allows(self, address):
        try:
            ip=ipaddress.ip_address(address)
            return any(ip in network for network in self.networks)
        except ValueError:
            return False

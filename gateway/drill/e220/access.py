"""Resident adapters. One BLE central or one short HTTP exchange at a time."""
from shared import SERVICE, CHAR, REPLY


def request(relay, head, body, page):
    lines = head.lower().split(b"\r\n")
    if b"host: 192.168.4.1" not in lines:
        return 403, b"Wrong network"
    if lines[0] == b"get / http/1.1":
        return 200, page
    if (lines[0] == b"post /case http/1.1" and b"content-length: 19" in lines
            and b"origin: http://192.168.4.1" in lines and len(body) == 19):
        return 200, relay.command(body)
    return 403, b"INVALID"


class Wifi:
    def __init__(self, relay, password):
        import network, socket, select
        self.relay = relay
        self.ap = network.WLAN(network.AP_IF)
        self.ap.active(True)
        self.ap.config(essid="VELLAM-DRILL", authmode=network.AUTH_WPA2_PSK, password=password)
        self.ap.ifconfig(("192.168.4.1","255.255.255.0","192.168.4.1","192.168.4.1"))
        with open("phone.html", "rb") as f:
            self.page = f.read()
        self.sock = socket.socket()
        self.sock.bind(("192.168.4.1", 80))
        self.sock.listen(3)
        self.poll = select.poll()
        self.poll.register(self.sock, select.POLLIN)

    def step(self):
        if not self.poll.poll(0):
            return
        conn, _ = self.sock.accept()
        try:
            conn.settimeout(0.6)
            data = b""
            for _ in range(10):
                part = conn.recv(512)
                if not part:
                    return
                data += part
                if len(data) > 3072:
                    return
                if b"\r\n\r\n" in data:
                    head, body = data.split(b"\r\n\r\n", 1)
                    if head.startswith(b"GET ") or len(body) >= 19:
                        status, result = request(self.relay, head, body, self.page)
                        mime = "text/html" if result is self.page else "text/plain"
                        header = ("HTTP/1.1 %s\r\nContent-Type: %s; charset=utf-8\r\n"
                                  "Cache-Control: no-store\r\nX-Frame-Options: DENY\r\n"
                                  "Content-Length: %d\r\nConnection: close\r\n\r\n")
                        conn.write((header % ("200 OK" if status == 200 else "403 Forbidden",
                                              mime, len(result))).encode())
                        conn.write(result)
                        return
        except OSError:
            pass  # Failed storage or disconnected phone never gets a success.
        finally:
            conn.close()


class Ble:
    def __init__(self, relay, bt=None):
        if bt is None:
            import bluetooth as bt
        self.relay = relay
        self.ble = bt.BLE()
        self.ble.active(True)
        service = bt.UUID(SERVICE)
        chars = ((bt.UUID(CHAR), bt.FLAG_WRITE), (bt.UUID(REPLY), bt.FLAG_READ))
        ((self.handle, self.reply),) = self.ble.gatts_register_services(((service, chars),))
        self.conn = None
        self.pending = None
        self.adv = b"\x02\x01\x06\x11\x07" + bytes(service) + b"\x07\x09VELLAM"
        self.ble.irq(self.irq)
        self.advertise()

    def advertise(self):
        self.ble.gatts_write(self.reply, b"WAIT")
        self.ble.gap_advertise(150000, adv_data=self.adv)

    def irq(self, event, data):
        if event == 1:  # central connected
            if self.conn is not None:
                self.ble.gap_disconnect(data[0])
            else:
                self.conn = data[0]
        elif event == 2 and data[0] == self.conn:
            self.conn = self.pending = None
            self.advertise()
        elif event == 3 and data[0] == self.conn and data[1] == self.handle:
            raw = self.ble.gatts_read(self.handle)
            self.ble.gatts_write(self.reply, b"WAIT")
            self.pending = (self.conn, raw)

    def step(self):
        op = self.pending
        if op is not None:
            self.pending = None
            result = self.relay.command(op[1])
            if self.conn == op[0] and not self.pending:
                self.ble.gatts_write(self.reply, result)

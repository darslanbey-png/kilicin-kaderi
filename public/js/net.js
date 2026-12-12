// WebSocket bağlantısı: otomatik yeniden bağlanma (üstel bekleme), ping/RTT ölçümü.
export class Net {
  constructor(token, handlers) {
    this.token = token; this.h = handlers; this.ws = null; this.retry = 0; this.closedByUs = false; this.rtt = 0;
    this.serverOffset = 0;
  }
  url() { return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`; }
  connect() {
    this.closedByUs = false;
    const ws = new WebSocket(this.url());
    this.ws = ws;
    ws.onopen = () => { this.retry = 0; ws.send(JSON.stringify({ t: 'auth', token: this.token })); this.h.onStatus?.('open'); };
    ws.onmessage = (ev) => {
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      if (m.t === 'pong') { this.rtt = performance.now() - m.c; this.serverOffset = m.st + this.rtt / 2 - Date.now(); return; }
      this.h.onMessage(m);
    };
    ws.onclose = (ev) => {
      if (this.ws !== ws) return;
      // 4100: karakter öldü · 4001: başka cihazdan bağlanıldı · 4003/4004: oturum/karakter yok
      if (this.closedByUs || [4100, 4001, 4003, 4004, 4005].includes(ev.code)) { this.h.onStatus?.('closed', ev.code); return; }
      this.h.onStatus?.('reconnecting');
      const delay = Math.min(10_000, 500 * 2 ** this.retry++) + Math.random() * 300;
      setTimeout(() => this.connect(), delay);
    };
    clearInterval(this.pingTimer);
    this.pingTimer = setInterval(() => this.send({ t: 'ping', c: performance.now() }), 5000);
  }
  send(m) { if (this.ws?.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(m)); }
  close() { this.closedByUs = true; clearInterval(this.pingTimer); this.ws?.close(); }
}

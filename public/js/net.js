// Conexão WebSocket com reconexão automática.
import { profile, progress } from './profile.js';

export class Net {
  constructor() {
    this.handlers = {};
    this.ws = null; this.open = false; this.tries = 0;
    this.queue = [];
  }
  on(t, fn) { (this.handlers[t] ||= []).push(fn); return this; }
  emit(t, d) { (this.handlers[t] || []).forEach(f => f(d)); }
  connect() {
    const proto = location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(`${proto}://${location.host}/ws`);
    this.ws = ws;
    ws.onopen = () => {
      this.open = true; this.tries = 0;
      ws.send(JSON.stringify({ t: 'hello', sid: profile.sid, name: profile.name || 'Jogador', avatar: profile.avatar, level: progress().level }));
      this.emit('status', 'online');
      this.queue.splice(0).forEach(m => ws.send(m));
      clearInterval(this.ping);
      this.ping = setInterval(() => this.send({ t: 'ping' }), 20000);
    };
    ws.onmessage = e => { try { const m = JSON.parse(e.data); this.emit(m.t, m); } catch { /* */ } };
    ws.onclose = () => {
      this.open = false; clearInterval(this.ping);
      this.emit('status', 'offline');
      this.tries++;
      setTimeout(() => this.connect(), Math.min(5000, 400 * this.tries));
    };
    ws.onerror = () => { try { ws.close(); } catch { /* */ } };
  }
  send(o) {
    const s = JSON.stringify(o);
    if (this.open && this.ws.readyState === 1) this.ws.send(s);
    else if (o.t !== 'ping') this.queue.push(s);
  }
}

// Chat de voz entre jogadores (WebRTC ponto-a-ponto; o servidor só faz a sinalização).
const ICE = { iceServers: [{ urls: 'stun:stun.l.google.com:19302' }] };

export class Voice {
  constructor(net, onSpeaking) {
    this.net = net; this.onSpeaking = onSpeaking;
    this.stream = null; this.peers = new Map(); this.active = false; this.muted = false;
    this.meId = null; this.analysers = new Map(); this.speaking = new Set();
    this.actx = null;
    this._loop = this._loop.bind(this);
  }

  get supported() { return !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia && window.RTCPeerConnection); }

  async start(roomPlayers, meId) {
    if (!this.supported) throw new Error('Seu navegador/endereço não permite microfone. Use https ou localhost.');
    this.meId = meId;
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true }, video: false });
    this.active = true; this.muted = false;
    this._watch(meId, this.stream);
    this.net.send({ t: 'voice', on: true });
    // quem entra liga para quem já está no canal
    for (const p of roomPlayers) if (p.id !== meId && p.voice) this._call(p.id);
    if (!this.raf) this.raf = requestAnimationFrame(this._loop);
  }

  stop() {
    this.active = false;
    for (const id of [...this.peers.keys()]) this._close(id);
    if (this.stream) this.stream.getTracks().forEach(t => t.stop());
    this.stream = null; this.analysers.clear(); this.speaking.clear();
    this.net.send({ t: 'voice', on: false });
    cancelAnimationFrame(this.raf); this.raf = null;
  }

  setMuted(m) {
    this.muted = m;
    if (this.stream) this.stream.getAudioTracks().forEach(t => { t.enabled = !m; });
  }

  /** Chamado a cada atualização da sala para fechar quem saiu do canal. */
  sync(players) {
    if (!this.active) return;
    for (const id of [...this.peers.keys()]) {
      const p = players.find(x => x.id === id);
      if (!p || !p.voice) this._close(id);
    }
  }

  _pc(id) {
    let e = this.peers.get(id);
    if (e) return e;
    const pc = new RTCPeerConnection(ICE);
    e = { pc, audio: null };
    this.peers.set(id, e);
    this.stream.getTracks().forEach(t => pc.addTrack(t, this.stream));
    pc.onicecandidate = ev => { if (ev.candidate) this.net.send({ t: 'rtc', to: id, data: { ice: ev.candidate } }); };
    pc.ontrack = ev => {
      if (!e.audio) {
        const a = document.createElement('audio');
        a.autoplay = true; a.playsInline = true; a.srcObject = ev.streams[0];
        a.style.display = 'none'; document.body.appendChild(a);
        e.audio = a;
        this._watch(id, ev.streams[0]);
      }
    };
    pc.onconnectionstatechange = () => { if (['failed', 'closed'].includes(pc.connectionState)) this._close(id); };
    return e;
  }

  async _call(id) {
    const { pc } = this._pc(id);
    const offer = await pc.createOffer();
    await pc.setLocalDescription(offer);
    this.net.send({ t: 'rtc', to: id, data: { sdp: pc.localDescription } });
  }

  async signal(from, data) {
    if (!this.active) return;
    const e = this._pc(from); const pc = e.pc;
    try {
      if (data.sdp) {
        await pc.setRemoteDescription(data.sdp);
        if (data.sdp.type === 'offer') {
          const ans = await pc.createAnswer();
          await pc.setLocalDescription(ans);
          this.net.send({ t: 'rtc', to: from, data: { sdp: pc.localDescription } });
        }
      } else if (data.ice) {
        await pc.addIceCandidate(data.ice);
      }
    } catch (err) { console.warn('rtc', err); }
  }

  _close(id) {
    const e = this.peers.get(id); if (!e) return;
    try { e.pc.close(); } catch { /* */ }
    if (e.audio) { e.audio.srcObject = null; e.audio.remove(); }
    this.peers.delete(id); this.analysers.delete(id);
    if (this.speaking.delete(id)) this.onSpeaking(id, false);
  }

  _watch(id, stream) {
    try {
      this.actx ||= new (window.AudioContext || window.webkitAudioContext)();
      const src = this.actx.createMediaStreamSource(stream);
      const an = this.actx.createAnalyser(); an.fftSize = 512;
      src.connect(an);
      this.analysers.set(id, { an, buf: new Uint8Array(an.fftSize) });
    } catch { /* */ }
  }

  _loop() {
    if (!this.active) return;
    for (const [id, a] of this.analysers) {
      a.an.getByteTimeDomainData(a.buf);
      let peak = 0;
      for (let i = 0; i < a.buf.length; i++) peak = Math.max(peak, Math.abs(a.buf[i] - 128));
      const on = peak > 14 && !(id === this.meId && this.muted);
      if (on !== this.speaking.has(id)) { on ? this.speaking.add(id) : this.speaking.delete(id); this.onSpeaking(id, on); }
    }
    this.raf = requestAnimationFrame(this._loop);
  }
}

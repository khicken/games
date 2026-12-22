// Voice chat: one WebRTC connection for each bird that I may hear. Audio goes browser to browser.
// The game server only relays the small setup messages (ClientMsg "signal").
// setPeers is the secrecy rule: a removed slot goes silent here at once, in both directions,
// with no help from the other side. The connection itself stays open: closing it would tell a living
// player that a bird was secretly bagged.

export type VoiceOptions = {
  me: number;
  send(to: number, data: unknown): void;
  onSpeaking(slot: number, on: boolean): void;
  onFailed?(slots: number[]): void; // peers that cannot connect: "Voice blocked by network"
  iceServers?: RTCIceServer[];
};
export interface Voice {
  enable(): Promise<boolean>; // asks for the microphone, call after a click
  disable(): void; // microphone off, still hears
  setPeers(slots: number[]): void;
  signal(from: number, data: unknown): void;
  setGain(slot: number, gain: number): void; // 0..1
  setMuted(muted: boolean): void; // my microphone
  failed(): number[];
  connections(): ReadonlyMap<number, RTCPeerConnection>; // for tests and stats
  dispose(): void;
}

// Every message carries the sender's connection id. `to` is the id of the connection it answers,
// so that messages for a closed connection are dropped.
type Msg = { sid: number; to?: number; hello?: true; description?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit | null };

type Peer = {
  slot: number;
  on: boolean; // in setPeers; when false nothing is sent or played
  sid: number;
  remote: number | null; // the other side's sid
  pc: RTCPeerConnection;
  sender: RTCRtpSender | null;
  receiver: RTCRtpReceiver | null;
  audio: HTMLAudioElement;
  makingOffer: boolean;
  ignoreOffer: boolean;
  queue: Promise<void>;
  failTimer: ReturnType<typeof setTimeout> | null;
  restarted: boolean;
  closed: boolean;
};

const CONNECT_MS = 10000;
const SPEAK_LEVEL = 0.02;
const SPEAK_HOLD_MS = 300;
const STUN: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }];
const OPUS = "minptime=10;useinbandfec=1;usedtx=1;stereo=0;sprop-stereo=0;maxaveragebitrate=24000";

// The fmtp line in the description that I receive controls how my browser encodes.
function tune(sdp: string): string {
  const pt = /a=rtpmap:(\d+) opus\//i.exec(sdp)?.[1];
  if (!pt) return sdp;
  const fmtp = new RegExp(`a=fmtp:${pt} [^\r\n]*`);
  const line = `a=fmtp:${pt} ${OPUS}`;
  const out = fmtp.test(sdp) ? sdp.replace(fmtp, line) : sdp.replace(new RegExp(`(a=rtpmap:${pt} [^\r\n]*)`), `$1\r\n${line}`);
  return /a=ptime:/.test(out) ? out : out.replace(new RegExp(`(a=fmtp:${pt} [^\r\n]*)`), "$1\r\na=ptime:20");
}

export function createVoice(o: VoiceOptions): Voice {
  const peers = new Map<number, Peer>();
  const hellos = new Map<number, number>(); // from a slot that I do not have yet
  const gains = new Map<number, number>();
  const bad = new Set<number>();
  const speaking = new Map<number, number>(); // slot -> time of the last sound
  let mic: MediaStreamTrack | null = null;
  let meter: { ctx: AudioContext; an: AnalyserNode; data: Float32Array<ArrayBuffer> } | null = null;
  let muted = false, disposed = false, lastSid = 0, enabling = 0;
  let blocked = false; // autoplay refused; retry on the next gesture

  const newSid = () => (lastSid = Math.max(lastSid + 1, Date.now()));
  const warn = (e: unknown) => console.warn("[voice]", e);

  function setBad(slot: number, on: boolean) {
    if (on === bad.has(slot)) return;
    if (on) bad.add(slot);
    else bad.delete(slot);
    o.onFailed?.([...bad]);
  }
  function setSpeaking(slot: number, on: boolean) {
    if (on) {
      const fresh = !speaking.has(slot);
      speaking.set(slot, performance.now());
      if (fresh) o.onSpeaking(slot, true);
    } else if (speaking.delete(slot)) o.onSpeaking(slot, false);
  }

  function send(p: Peer, m: Omit<Msg, "sid" | "to">) {
    if (!p.closed) o.send(p.slot, { ...m, sid: p.sid, to: p.remote ?? undefined } satisfies Msg);
  }

  function play(p: Peer) {
    p.audio.play().catch((e) => { if (e?.name === "NotAllowedError") blocked = true; });
  }
  const gesture = () => {
    if (!blocked) return;
    blocked = false;
    peers.forEach(play);
  };

  async function configureSender(s: RTCRtpSender) {
    try {
      const params = s.getParameters();
      if (!params.encodings?.length) return;
      params.encodings[0].maxBitrate = 24000;
      params.encodings[0].priority = "high";
      params.encodings[0].networkPriority = "high";
      await s.setParameters(params);
    } catch (e) { warn(e); }
  }

  function lowDelay(r: RTCRtpReceiver) {
    const x = r as unknown as { jitterBufferTarget?: number | null; playoutDelayHint?: number };
    try {
      if ("jitterBufferTarget" in x) x.jitterBufferTarget = 0;
      else x.playoutDelayHint = 0;
    } catch (e) { warn(e); }
  }

  function opusOnly(t: RTCRtpTransceiver) {
    try {
      const codecs = RTCRtpReceiver.getCapabilities("audio")?.codecs.filter((c) => /opus/i.test(c.mimeType));
      if (codecs?.length) t.setCodecPreferences(codecs);
    } catch (e) { warn(e); }
  }

  const outgoing = (p: Peer) => (p.on ? mic : null);

  function silence(p: Peer) {
    p.on = false;
    p.audio.muted = true;
    p.audio.pause();
    p.audio.srcObject = null;
    p.sender?.replaceTrack(null).catch(warn);
    setSpeaking(p.slot, false);
    setBad(p.slot, false);
  }

  function hear(p: Peer) {
    if (!p.on || !p.receiver) return;
    p.audio.muted = false;
    p.audio.srcObject = new MediaStream([p.receiver.track]);
    play(p);
  }

  function watch(p: Peer) {
    if (p.failTimer) clearTimeout(p.failTimer);
    p.failTimer = setTimeout(() => { if (p.on && p.pc.connectionState !== "connected") setBad(p.slot, true); }, CONNECT_MS);
  }

  function close(p: Peer) {
    silence(p);
    p.closed = true;
    if (p.failTimer) clearTimeout(p.failTimer);
    p.pc.close();
  }

  function open(slot: number, on: boolean): Peer {
    const pc = new RTCPeerConnection({ iceServers: o.iceServers ?? STUN, bundlePolicy: "max-bundle" });
    const audio = new Audio();
    audio.autoplay = true;
    audio.volume = gains.get(slot) ?? 1;
    const p: Peer = { slot, on, sid: newSid(), remote: null, pc, sender: null, receiver: null, audio, makingOffer: false, ignoreOffer: false, queue: Promise.resolve(), failTimer: null, restarted: false, closed: false };
    peers.set(slot, p);
    pc.onnegotiationneeded = async () => {
      try {
        p.makingOffer = true;
        await pc.setLocalDescription();
        send(p, { description: pc.localDescription!.toJSON() });
      } catch (e) { if (!p.closed) warn(e); } finally { p.makingOffer = false; }
    };
    pc.onicecandidate = (e) => send(p, { candidate: e.candidate?.toJSON() ?? null });
    pc.ontrack = (e) => {
      if (p.closed) return;
      p.receiver = e.receiver;
      lowDelay(e.receiver);
      hear(p);
    };
    pc.onconnectionstatechange = () => {
      if (p.closed) return;
      const s = pc.connectionState;
      if (s === "connected") {
        if (p.failTimer) clearTimeout(p.failTimer);
        p.failTimer = null;
        p.restarted = false;
        setBad(slot, false);
        if (p.sender) void configureSender(p.sender);
      } else if (s === "failed") {
        if (p.on) setBad(slot, true);
        if (!p.restarted) { p.restarted = true; pc.restartIce(); }
      }
    };
    return p;
  }

  // The other side now exists. The lower slot makes the offer.
  function bind(p: Peer, remote: number) {
    if (p.remote !== null) return;
    p.remote = remote;
    watch(p);
    if (o.me < p.slot) {
      const t = p.pc.addTransceiver(outgoing(p) ?? "audio", { direction: "sendrecv" });
      opusOnly(t);
      p.sender = t.sender;
    }
  }

  async function handle(p: Peer, m: Msg) {
    const pc = p.pc;
    const polite = o.me > p.slot;
    if (m.description) {
      const d = m.description;
      const collision = d.type === "offer" && (p.makingOffer || pc.signalingState !== "stable");
      p.ignoreOffer = !polite && collision;
      if (p.ignoreOffer || (d.type === "answer" && pc.signalingState !== "have-local-offer")) return;
      await pc.setRemoteDescription({ type: d.type, sdp: tune(d.sdp ?? "") });
      if (p.closed || d.type !== "offer") return;
      const t = pc.getTransceivers()[0];
      if (t) {
        t.direction = "sendrecv";
        opusOnly(t);
        p.sender = t.sender;
        await t.sender.replaceTrack(outgoing(p));
      }
      if (p.closed) return;
      await pc.setLocalDescription();
      send(p, { description: pc.localDescription!.toJSON() });
    } else if (m.candidate !== undefined) {
      try {
        await pc.addIceCandidate(m.candidate ?? undefined);
      } catch (e) { if (!p.ignoreOffer && !p.closed) warn(e); }
    }
  }

  function useMic(track: MediaStreamTrack | null) {
    mic = track;
    if (mic) mic.enabled = !muted;
    peers.forEach((p) => p.sender?.replaceTrack(outgoing(p)).catch(warn));
  }

  function dropMic() {
    mic?.stop();
    useMic(null);
    void meter?.ctx.close().catch(() => {});
    meter = null;
    setSpeaking(o.me, false);
  }

  const poll = setInterval(() => {
    const now = performance.now();
    peers.forEach((p) => {
      if (!p.on) return;
      const level = p.receiver?.getSynchronizationSources()[0]?.audioLevel ?? 0;
      if (level > SPEAK_LEVEL) setSpeaking(p.slot, true);
    });
    if (meter && mic?.enabled) {
      meter.an.getFloatTimeDomainData(meter.data);
      let sum = 0;
      for (const v of meter.data) sum += v * v;
      if (Math.sqrt(sum / meter.data.length) > SPEAK_LEVEL) setSpeaking(o.me, true);
    }
    speaking.forEach((at, slot) => { if (now - at > SPEAK_HOLD_MS) setSpeaking(slot, false); });
  }, 100);
  if (typeof window !== "undefined") window.addEventListener("pointerdown", gesture);

  return {
    async enable() {
      if (disposed) return false;
      if (mic?.readyState === "live") return true;
      const turn = ++enabling;
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
        const track = stream.getAudioTracks()[0];
        // disable() or dispose() while the permission box was open
        if (disposed || turn !== enabling) { track.stop(); return false; }
        useMic(track);
        try {
          const ctx = new AudioContext();
          const an = ctx.createAnalyser();
          an.fftSize = 1024;
          ctx.createMediaStreamSource(stream).connect(an);
          void ctx.resume().catch(() => {});
          meter = { ctx, an, data: new Float32Array(an.fftSize) };
        } catch (e) { warn(e); }
        gesture();
        return true;
      } catch (e) {
        warn(e);
        return false;
      }
    },
    disable() {
      enabling++;
      dropMic();
    },
    setPeers(slots) {
      if (disposed) return;
      const want = new Set(slots.filter((s) => s !== o.me));
      peers.forEach((p, slot) => { if (p.on && !want.has(slot)) silence(p); });
      for (const slot of want) {
        let p = peers.get(slot);
        if (p?.on) continue;
        try {
          if (p && (p.pc.connectionState === "failed" || p.pc.connectionState === "closed")) {
            close(p);
            peers.delete(slot);
            p = undefined;
          }
          if (p) {
            p.on = true;
            p.sender?.replaceTrack(mic).catch(warn);
            hear(p);
            if (p.remote !== null && p.pc.connectionState !== "connected") watch(p);
            continue;
          }
          p = open(slot, true);
          const known = hellos.get(slot);
          hellos.delete(slot);
          if (known !== undefined) bind(p, known);
          send(p, { hello: true });
        } catch (e) { warn(e); setBad(slot, true); }
      }
    },
    signal(from, data) {
      const m = data as Msg | null;
      if (disposed || from === o.me || !m || typeof m !== "object" || typeof m.sid !== "number") return;
      let p = peers.get(from);
      if (!p) {
        // not allowed to talk now: keep only the fact that the other side is ready
        if (m.hello && m.to === undefined) hellos.set(from, m.sid);
        return;
      }
      if ((m.to !== undefined && m.to !== p.sid) || (p.remote !== null && m.sid < p.remote)) return;
      try {
        if (p.remote !== null && m.sid > p.remote) {
          // the other side made a new connection; make a new one here too
          const on = p.on;
          close(p);
          p = open(from, on);
          bind(p, m.sid);
          send(p, { hello: true });
        } else if (p.remote === null) {
          bind(p, m.sid);
          if (m.hello && m.to === undefined) send(p, { hello: true });
        }
      } catch (e) { warn(e); return; }
      const peer = p;
      if (!m.hello) peer.queue = peer.queue.then(() => (peer.closed ? undefined : handle(peer, m))).catch((e) => { if (!peer.closed) warn(e); });
    },
    setGain(slot, g) {
      const v = Number.isFinite(g) ? Math.max(0, Math.min(1, g)) : 1;
      gains.set(slot, v);
      const p = peers.get(slot);
      if (p) p.audio.volume = v;
    },
    setMuted(b) {
      muted = b;
      if (mic) mic.enabled = !b;
      if (b) setSpeaking(o.me, false);
    },
    failed: () => [...bad],
    connections: () => new Map([...peers].map(([s, p]) => [s, p.pc])),
    dispose() {
      if (disposed) return;
      disposed = true;
      enabling++;
      clearInterval(poll);
      if (typeof window !== "undefined") window.removeEventListener("pointerdown", gesture);
      peers.forEach(close);
      peers.clear();
      dropMic();
    },
  };
}

// Proximity voice over the WebRTC mesh. My mic goes to every peer as a media stream; each remote stream
// plays through an HRTF PannerNode placed at that player's head, silent beyond 30 m.
// Nothing here throws: no mic, no AudioContext, or a peer that vanished mid-call all fail quietly.

import type { RemotePlayer } from "./contracts";

export const VOICE_RANGE = 30; // m, silent beyond
const REF_DIST = 2; // m, full volume inside
const HEAD = 1.6; // m above the feet
const TALK_ON = 0.018; // RMS that counts as speech
const TALK_HOLD = 350; // ms a word keeps the talking flag on

// The slice of a trystero room voice needs. Kept structural so net.ts can swap rooms on a shard move.
export type MediaRoom = {
  addStream(stream: MediaStream, options?: { target?: string | string[] | null }): Promise<void>[];
  removeStream(stream: MediaStream, options?: { target?: string | string[] | null }): void;
};

type Remote = {
  stream: MediaStream;
  el: HTMLAudioElement | null;
  src: MediaStreamAudioSourceNode | null;
  an: AnalyserNode | null;
  pan: PannerNode | null;
  gain: GainNode | null;
  talkUntil: number;
  wired: boolean;
};

export interface Voice {
  enable(): Promise<boolean>;
  disable(): void;
  readonly on: boolean;
  setListener(x: number, y: number, z: number, yaw: number): void;
  selfLevel(): number;
  talking(id: string): boolean;
  // net.ts plumbing
  attach(room: MediaRoom | null): void;
  peerJoined(id: string): void;
  stream(stream: MediaStream, id: string): void;
  drop(id: string): void;
  dropAll(): void;
  readonly hearing: number; // remote streams wired into audio
  dispose(): void;
}

type Ctor = typeof AudioContext;

export function createVoice(remotes: () => ReadonlyMap<string, RemotePlayer>): Voice {
  let ctx: AudioContext | null = null;
  let master: GainNode | null = null;
  let room: MediaRoom | null = null;
  let mic: MediaStream | null = null;
  let micSrc: MediaStreamAudioSourceNode | null = null;
  let micAn: AnalyserNode | null = null;
  let level = 0;
  let disposed = false;
  let pending: Promise<boolean> | null = null;
  const peers = new Map<string, Remote>();
  const buf = new Float32Array(512);
  const lis = { x: 0, y: 0, z: 0, yaw: 0 };

  function ensureCtx(): AudioContext | null {
    if (ctx || disposed) return ctx;
    try {
      const C: Ctor | undefined =
        typeof window !== "undefined"
          ? window.AudioContext ?? (window as unknown as { webkitAudioContext?: Ctor }).webkitAudioContext
          : undefined;
      if (!C) return null;
      ctx = new C();
      master = ctx.createGain();
      master.gain.value = 1.4;
      master.connect(ctx.destination);
      resume();
    } catch (e) {
      console.warn("voice: no AudioContext:", e);
      ctx = null;
    }
    return ctx;
  }

  function resume() {
    try {
      if (ctx && ctx.state === "suspended") void ctx.resume().catch(() => {});
    } catch {}
  }

  // Browsers keep a new AudioContext suspended until a gesture. Remote voices can arrive before one.
  const gesture = () => {
    resume();
    for (const r of peers.values()) {
      wire(r);
      void r.el?.play().catch(() => {});
    }
  };
  const GESTURES = ["pointerdown", "keydown", "touchstart"] as const;
  if (typeof window !== "undefined") for (const g of GESTURES) window.addEventListener(g, gesture, { passive: true });

  function wire(r: Remote) {
    if (r.wired) return;
    const c = ensureCtx();
    if (!c || !master) return;
    try {
      r.src = c.createMediaStreamSource(r.stream);
      r.an = c.createAnalyser();
      r.an.fftSize = 512;
      r.pan = c.createPanner();
      r.pan.panningModel = "HRTF";
      r.pan.distanceModel = "linear";
      r.pan.refDistance = REF_DIST;
      r.pan.maxDistance = VOICE_RANGE;
      r.pan.rolloffFactor = 1;
      r.gain = c.createGain();
      r.gain.gain.value = 0; // set from distance in place() before anything is heard
      r.src.connect(r.an);
      r.src.connect(r.pan);
      r.pan.connect(r.gain);
      r.gain.connect(master);
      r.wired = true;
    } catch (e) {
      console.warn("voice: wire:", e);
      unwire(r);
    }
  }

  function unwire(r: Remote) {
    for (const n of [r.src, r.an, r.pan, r.gain]) {
      try { n?.disconnect(); } catch {}
    }
    r.src = r.an = r.pan = r.gain = null;
    r.wired = false;
  }

  function stream(s: MediaStream, id: string) {
    if (disposed || !s.getAudioTracks().length) return;
    const old = peers.get(id);
    if (old?.stream === s) return;
    if (old) drop(id);
    const r: Remote = { stream: s, el: null, src: null, an: null, pan: null, gain: null, talkUntil: 0, wired: false };
    // Chrome only feeds a remote WebRTC stream into Web Audio while a media element plays it.
    // The element stays muted: all sound goes through the panner.
    try {
      const el = new Audio();
      el.muted = true;
      el.autoplay = true;
      el.srcObject = s;
      void el.play().catch(() => {});
      r.el = el;
    } catch {}
    peers.set(id, r);
    wire(r);
    for (const t of s.getAudioTracks()) t.addEventListener("ended", () => { if (peers.get(id) === r) drop(id); });
  }

  function drop(id: string) {
    const r = peers.get(id);
    if (!r) return;
    peers.delete(id);
    unwire(r);
    if (r.el) {
      try { r.el.pause(); } catch {}
      r.el.srcObject = null;
    }
  }

  function send(target?: string) {
    if (!room || !mic) return;
    try {
      for (const p of room.addStream(mic, target ? { target } : undefined)) void p?.catch?.(() => {});
    } catch (e) {
      console.warn("voice: addStream:", e);
    }
  }

  function rms(an: AnalyserNode): number {
    an.getFloatTimeDomainData(buf);
    let s = 0;
    for (let i = 0; i < buf.length; i++) s += buf[i] * buf[i];
    return Math.sqrt(s / buf.length);
  }

  function setParam(p: AudioParam | undefined, v: number, t: number) {
    if (!p) return false;
    try { p.setTargetAtTime(v, t, 0.04); } catch { p.value = v; }
    return true;
  }

  async function enable(): Promise<boolean> {
    if (mic) return true;
    if (pending) return pending;
    pending = (async () => {
      try {
        if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) return false;
        const s = await navigator.mediaDevices.getUserMedia({
          audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
          video: false,
        });
        if (disposed) {
          s.getTracks().forEach((t) => t.stop());
          return false;
        }
        mic = s;
        const c = ensureCtx();
        if (c) {
          try {
            micSrc = c.createMediaStreamSource(s);
            micAn = c.createAnalyser();
            micAn.fftSize = 512;
            micSrc.connect(micAn); // meter only, never to the speakers
          } catch {}
        }
        for (const r of peers.values()) wire(r); // enable() runs from a click: a good moment to wire
        send();
        return true;
      } catch (e) {
        console.warn("voice: mic denied:", e);
        return false;
      } finally {
        pending = null;
      }
    })();
    return pending;
  }

  function disable() {
    if (!mic) return;
    const s = mic;
    mic = null;
    try { room?.removeStream(s); } catch {}
    s.getTracks().forEach((t) => t.stop());
    try { micSrc?.disconnect(); } catch {}
    micSrc = null;
    micAn = null;
    level = 0;
  }

  return {
    enable,
    disable,
    get on() { return mic !== null; },
    get hearing() {
      let n = 0;
      for (const r of peers.values()) if (r.wired) n++;
      return n;
    },
    setListener(x, y, z, yaw) {
      lis.x = x; lis.y = y; lis.z = z; lis.yaw = yaw;
      if (micAn) level += (Math.min(1, rms(micAn) * 6) - level) * 0.35;
      if (!ctx || !peers.size) return;
      try {
        const t = ctx.currentTime;
        const L = ctx.listener;
        const hy = y + HEAD;
        const fx = -Math.sin(yaw), fz = -Math.cos(yaw);
        if (!setParam(L.positionX, x, t)) L.setPosition(x, hy, z);
        else { setParam(L.positionY, hy, t); setParam(L.positionZ, z, t); }
        if (!setParam(L.forwardX, fx, t)) L.setOrientation(fx, 0, fz, 0, 1, 0);
        else { setParam(L.forwardY, 0, t); setParam(L.forwardZ, fz, t); setParam(L.upX, 0, t); setParam(L.upY, 1, t); setParam(L.upZ, 0, t); }
        const all = remotes();
        const now = performance.now();
        for (const [id, r] of peers) {
          if (!r.wired || !r.pan || !r.gain || !r.an) continue;
          const p = all.get(id);
          // unknown position: keep it silent rather than in my ear
          const audible = !!p && Math.hypot(p.x - x, p.z - z) < VOICE_RANGE + 2;
          setParam(r.gain.gain, audible ? 1 : 0, t);
          if (p) {
            if (!setParam(r.pan.positionX, p.x, t)) r.pan.setPosition(p.x, p.y + HEAD, p.z);
            else { setParam(r.pan.positionY, p.y + HEAD, t); setParam(r.pan.positionZ, p.z, t); }
          }
          if (rms(r.an) > TALK_ON) r.talkUntil = now + TALK_HOLD;
        }
      } catch (e) {
        console.warn("voice: listener:", e);
      }
    },
    selfLevel() { return mic ? level : 0; },
    talking(id) {
      const r = peers.get(id);
      return !!r && r.talkUntil > performance.now();
    },
    attach(r) {
      if (room === r) return;
      if (room && mic) try { room.removeStream(mic); } catch {}
      room = r;
      send();
    },
    peerJoined(id) { send(id); },
    stream,
    drop,
    dropAll() { for (const id of [...peers.keys()]) drop(id); },
    dispose() {
      if (disposed) return;
      disable();
      disposed = true;
      if (typeof window !== "undefined") for (const g of GESTURES) window.removeEventListener(g, gesture);
      for (const id of [...peers.keys()]) drop(id);
      try { master?.disconnect(); } catch {}
      master = null;
      const c = ctx;
      ctx = null;
      if (c) void c.close().catch(() => {});
      room = null;
    },
  };

}

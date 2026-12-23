"use client";
// Audio lab: a button for each sound, an offline level check, and a voice mesh between tabs.
// /lab/audio?slot=0 ; the tabs signal each other with a BroadcastChannel.
import { useEffect, useRef, useState } from "react";
import { createSound, SOUND_NAMES, type Sound } from "@/audio/sound";
import { AMBIENT_EVENTS, DEFS, EVENT_DEFS, measure, renderBed, renderEvent, renderSound, renderTension, type EventName } from "@/audio/synth";
import { createVoice, type Voice } from "@/audio/voice";

const MAPS = ["sf", "ny", "sr"] as const;

async function analyse() {
  const jobs: [string, () => AudioBuffer | Promise<AudioBuffer>][] = [];
  for (const n of SOUND_NAMES) for (let k = 0; k < (DEFS[n].takes ?? 1); k++) jobs.push([(DEFS[n].takes ?? 1) > 1 ? `${n}.${k}` : n, () => renderSound(n, k)]);
  for (const e of new Set(Object.values(AMBIENT_EVENTS).flat().map((x) => x[0]))) jobs.push([`event.${e}`, () => renderEvent(e as EventName)]);
  for (const m of MAPS) jobs.push([`bed.${m}`, () => renderBed(m)]);
  jobs.push(["tension", renderTension]);
  const rows = [];
  for (const [name, make] of jobs) {
    const b = await make();
    const d = b.getChannelData(0);
    const m = measure(d, b.sampleRate);
    // the last 5 ms must be near silent, or the sound ends with a click
    const tail = Math.max(...d.slice(-Math.round(b.sampleRate * 0.001)).map(Math.abs));
    const target = name.startsWith("event.") ? EVENT_DEFS[name.slice(6) as EventName].db : name.startsWith("bed.") || name === "tension" ? null : DEFS[name.split(".")[0] as keyof typeof DEFS].db;
    rows.push({ name, seconds: +b.duration.toFixed(2), peakDb: +(20 * Math.log10(m.peak)).toFixed(1), rmsDb: +(20 * Math.log10(m.rms)).toFixed(1), target, nan: m.nan, tail: +tail.toFixed(3) });
  }
  return rows;
}

export default function AudioLab() {
  const sound = useRef<Sound | null>(null);
  const voice = useRef<Voice | null>(null);
  const [slot, setSlot] = useState(0);
  const [talking, setTalking] = useState<number[]>([]);
  const [peers, setPeers] = useState("");
  const [failed, setFailed] = useState<number[]>([]);
  const [rows, setRows] = useState<Awaited<ReturnType<typeof analyse>>>([]);

  useEffect(() => {
    const me = Number(new URLSearchParams(location.search).get("slot") ?? 0);
    setSlot(me);
    const s = createSound();
    const bus = new BroadcastChannel("shady-bird-voice-lab");
    const stats = { messages: 0, bytes: 0, largest: 0 };
    const v = createVoice({
      me,
      send(to, data) {
        const n = JSON.stringify(data).length;
        stats.messages++;
        stats.bytes += n;
        stats.largest = Math.max(stats.largest, n);
        bus.postMessage({ from: me, to, data });
      },
      onSpeaking: (who, on) => setTalking((t) => (on ? [...new Set([...t, who])] : t.filter((x) => x !== who))),
      onFailed: setFailed,
    });
    bus.onmessage = (e) => { if (e.data.to === me) v.signal(e.data.from, e.data.data); };
    sound.current = s;
    voice.current = v;
    Object.assign(window, { lab: { sound: s, voice: v, stats, analyse } });
    return () => { bus.close(); v.dispose(); s.dispose(); };
  }, []);

  const unlock = () => { sound.current?.unlock(); return sound.current!; };
  const button = { padding: "6px 10px", margin: 3, border: "1px solid #888", borderRadius: 6, cursor: "pointer" } as const;

  return (
    <main style={{ padding: 16, height: "100dvh", overflow: "auto", userSelect: "text" }}>
      <h1>Audio lab, slot {slot}</h1>
      <p>
        {SOUND_NAMES.map((n) => (
          <button key={n} style={button} onClick={() => unlock().play(n, { voice: slot })}>{n}</button>
        ))}
      </p>
      <p>
        Coo by slot: {Array.from({ length: 10 }, (_, i) => <button key={i} style={button} onClick={() => unlock().play("coo", { voice: i })}>{i}</button>)}
        <button style={button} onClick={() => { const s = unlock(); s.setListener(0, 0); s.play("coo", { x: 8, z: 0 }); }}>coo 8 m east</button>
      </p>
      <p>
        Ambience: {[...MAPS, null].map((m) => <button key={String(m)} style={button} onClick={() => unlock().setAmbience(m)}>{m ?? "off"}</button>)}
        Tension: <input type="range" min={0} max={1} step={0.05} defaultValue={0} onChange={(e) => unlock().setTension(Number(e.target.value))} />
        Volume: <input type="range" min={0} max={1} step={0.05} defaultValue={0.8} onChange={(e) => unlock().setVolume(Number(e.target.value))} />
      </p>
      <h2>Voice</h2>
      <p>
        <button style={button} onClick={() => voice.current?.enable()}>Mic on</button>
        <button style={button} onClick={() => voice.current?.disable()}>Mic off</button>
        Peers: <input value={peers} placeholder="1,2" onChange={(e) => { setPeers(e.target.value); voice.current?.setPeers(e.target.value.split(",").filter((x) => x.trim() !== "").map(Number)); }} style={{ border: "1px solid #888" }} />
        Speaking: {talking.join(", ") || "none"}
      </p>
      {failed.length > 0 && <p>Voice blocked by network: {failed.join(", ")}</p>}
      <h2>Levels</h2>
      <button style={button} onClick={async () => setRows(await analyse())}>Render and measure</button>
      <table>
        <tbody>
          <tr><th>sound</th><th>s</th><th>peak dB</th><th>loudest dB</th></tr>
          {rows.map((r) => <tr key={r.name}><td>{r.name}</td><td>{r.seconds}</td><td>{r.peakDb}</td><td>{r.rmsDb}</td></tr>)}
        </tbody>
      </table>
    </main>
  );
}

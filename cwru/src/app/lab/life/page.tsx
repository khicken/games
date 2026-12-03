"use client";

// Lab for campus life (life.ts): real world + buildings + player + camera + labels, plus a fake remote peer.
// Query: ?weather=snow|clear  &hours=12.5  &reset=1 (wipe progress)  &q=low|medium|high
// Dev handle: window.__life = { life, player, world, state, tp(x,z), setHours(h), setWeather(w), remote }

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { GameEvent, NetEvent, Quality, Quest, RemotePlayer, Weather, Progress } from "@/game/contracts";
import { CAMPUS } from "@/game/data/campus";
import { createWorld } from "@/game/world";
import { createBuildings } from "@/game/buildings";
import { createAvatar, randomLook } from "@/game/avatar";
import { createPlayer } from "@/game/player";
import { createCameraRig } from "@/game/camera";
import { createInput } from "@/game/input";
import { createLabels } from "@/game/labels";
import { createLife, xpToNext } from "@/game/life";
import { PROGRESS_KEY } from "@/game/life-progress";

interface Hud {
  prompt: { key: string; label: string } | null;
  quest: (Quest & { dist: number | null }) | null;
  progress: Progress;
  log: string[];
  fps: number;
  zone: string;
}

export default function LifeLab() {
  const host = useRef<HTMLDivElement>(null);
  const [hud, setHud] = useState<Hud | null>(null);

  useEffect(() => {
    const el = host.current!;
    const qs = new URLSearchParams(location.search);
    if (qs.get("reset") === "1") localStorage.removeItem(PROGRESS_KEY);
    const quality = (qs.get("q") as Quality) || "medium";
    let weather: Weather = (qs.get("weather") as Weather) || "clear";
    let hours = Number(qs.get("hours") ?? 13);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(weather === "snow" ? "#c9d3dc" : "#9cc4e8");
    scene.fog = new THREE.Fog(scene.background as THREE.Color, 120, 520);
    const camera = new THREE.PerspectiveCamera(60, 1, 0.1, 2000);
    const hemi = new THREE.HemisphereLight("#dfeeff", "#5a6a4a", 0.9);
    scene.add(hemi);
    const sun = new THREE.DirectionalLight("#fff3dd", 2.4);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = sc.bottom = -45;
    sc.right = sc.top = 45;
    sc.far = 260;
    scene.add(sun, sun.target);

    const world = createWorld(scene, CAMPUS, quality);
    const buildings = createBuildings(scene, world, quality);
    const input = createInput(el);
    const player = createPlayer(scene, world, randomLook(7));
    const sp = CAMPUS.spawn;
    player.teleport(sp.x, sp.z, sp.yaw);
    const rig = createCameraRig(camera, world);
    rig.snap(sp.yaw);
    const labels = createLabels(el);
    const t0 = performance.now();
    const life = createLife(scene, world, player, createAvatar);
    const createMs = performance.now() - t0;
    life.setSelfId("me-peer");

    // Fake remote peer standing near spawn: throws back whatever you throw at it.
    const remoteAv = createAvatar(randomLook(99));
    scene.add(remoteAv.root);
    const remote: RemotePlayer = {
      id: "peer1", name: "Alex (online)", look: remoteAv.look, talking: false, ping: 40,
      x: sp.x - 7, y: world.heightAt(sp.x - 7, sp.z - 3), z: sp.z - 3, yaw: 0, speed: 0, anim: "idle", held: "none",
    };
    const remotes = new Map<string, RemotePlayer>([["peer1", remote]]);
    const pending: { at: number; ev: NetEvent }[] = [];

    const log: string[] = [];
    const push = (s: string) => {
      log.push(s);
      if (log.length > 9) log.shift();
    };
    const onEvents = (evs: GameEvent[]) => {
      for (const e of evs) {
        if (e.t === "say") push(`💬 ${e.who}: ${e.text}`);
        else if (e.t === "toast") push(`${e.icon ?? "•"} ${e.text}`);
        else if (e.t === "quest") push(`${e.done ? "✅" : "📍"} ${e.title}`);
        else if (e.t === "level") push(`⬆️ Level ${e.level} · ${e.title}`);
        else if (e.t === "hit") push(`💥 hit${e.me ? " (me)" : ""}${e.by ? " by " + e.by : ""}`);
        else if (e.t === "squirrel" || e.t === "catch" || e.t === "coffee" || e.t === "bell") push(`· ${e.t}`);
        else if (e.t === "shake") rig.shake(e.amount);
      }
    };

    let raf = 0;
    let last = performance.now();
    let frames = 0, fpsT = 0, fps = 0, hudT = 0;
    let frameMsMax = 0, lifeMs = 0;
    const state = { frame: 0, lifeMsAvg: 0, lifeMsMax: 0, createMs, events: [] as string[] };
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min((now - last) / 1000, 1 / 30);
      last = now;
      frames++;
      fpsT += dt;
      if (fpsT > 1) {
        fps = Math.round(frames / fpsT);
        frames = 0;
        fpsT = 0;
      }
      input.update();
      const P = player.state;
      onEvents(player.update(dt, input.state, rig.yaw));

      // remote peer: face me, replay its queued throws
      remote.yaw = Math.atan2(-(P.x - remote.x), -(P.z - remote.z));
      remoteAv.root.position.set(remote.x, remote.y, remote.z);
      remoteAv.root.rotation.y = remote.yaw;
      remoteAv.update(dt, remote.anim, 0);
      for (let i = pending.length - 1; i >= 0; i--)
        if (pending[i].at <= now) {
          onEvents(life.onNet("peer1", pending[i].ev));
          pending.splice(i, 1);
        }

      const ta = performance.now();
      const evs = life.update(dt, { player: P, input: input.state, hours, weather, remotes });
      const tl = performance.now() - ta;
      lifeMs += tl;
      state.lifeMsMax = Math.max(state.lifeMsMax, state.frame > 60 ? tl : 0);
      onEvents(evs);
      for (const o of life.drainOutgoing()) {
        push(`📡 out: ${o.t}${o.t === "jab" ? " → " + o.target : ""}`);
        // the fake peer throws a snowball / frisbee back at me 1.2 s later
        if (o.t === "throw") {
          const dx = P.x - remote.x, dz = P.z - remote.z, d = Math.hypot(dx, dz) || 1;
          const sp2 = o.kind === "snowball" ? 16 : 10;
          const tt = d / sp2;
          pending.push({
            at: now + 1600,
            ev: { t: "throw", kind: o.kind, x: remote.x, y: remote.y + 1.4, z: remote.z, vx: (dx / d) * sp2, vy: o.kind === "snowball" ? (0.5 * 9.8 * tt * tt - 0.2) / tt : 2, vz: (dz / d) * sp2, seq: 900000 + state.frame },
          });
        }
        if (o.t === "jab") pending.push({ at: now + 700, ev: { t: "jab", target: "me-peer", x: remote.x, z: remote.z } });
      }
      rig.update(dt, player.position, input.state, P.yaw, P.speed > 0.2);
      world.update(dt, player.position);
      buildings.update(dt, camera.position, 0);
      sun.position.set(P.x + 60, P.y + 110, P.z + 40);
      sun.target.position.set(P.x, P.y, P.z);

      for (const t of life.npcTags(40)) labels.set(t.key, t.pos, t.name, { bubble: t.bubble, npc: true });
      labels.set("peer1", new THREE.Vector3(remote.x, remote.y + 2, remote.z), remote.name, { level: 3 });
      const w = el.clientWidth, h = el.clientHeight;
      if (renderer.domElement.width !== Math.floor(w * renderer.getPixelRatio())) {
        renderer.setSize(w, h, false);
        camera.aspect = w / h;
        camera.updateProjectionMatrix();
      }
      labels.commit(camera, w, h);
      const tr = performance.now();
      renderer.render(scene, camera);
      frameMsMax = Math.max(frameMsMax, performance.now() - tr);
      state.frame++;
      state.lifeMsAvg = lifeMs / state.frame;

      hudT += dt;
      if (hudT > 0.12) {
        hudT = 0;
        const q = life.quest();
        const dist = q?.target ? Math.hypot(q.target.x - P.x, q.target.z - P.z) : null;
        setHud({ prompt: life.prompt(), quest: q ? { ...q, dist } : null, progress: life.progress(), log: log.slice(), fps, zone: world.zoneAt(P.x, P.z)?.name ?? "" });
      }
    };
    raf = requestAnimationFrame(loop);

    const w = window as unknown as Record<string, unknown>;
    w.__life = {
      life, player, world, state, remote,
      tp(x: number, z: number, yaw = 0) {
        player.teleport(x, z, yaw);
        rig.snap(yaw);
      },
      setHours(hh: number) {
        hours = hh;
      },
      setWeather(ww: Weather) {
        weather = ww;
        scene.background = new THREE.Color(ww === "snow" ? "#c9d3dc" : "#9cc4e8");
      },
      cam(yaw: number, pitch = 0.32) {
        rig.snap(yaw, pitch);
      },
      xpToNext,
    };
    return () => {
      cancelAnimationFrame(raf);
      life.dispose();
      labels.dispose();
      input.dispose();
      player.dispose();
      rig.dispose();
      buildings.dispose();
      world.dispose();
      remoteAv.dispose();
      renderer.dispose();
      el.removeChild(renderer.domElement);
      delete w.__life;
    };
  }, []);

  const p = hud?.progress;
  return (
    <div style={{ position: "fixed", inset: 0, background: "#000", fontFamily: "system-ui, sans-serif" }}>
      <div ref={host} style={{ position: "absolute", inset: 0 }} />
      {hud && (
        <>
          <div id="lab-top" style={{ position: "absolute", left: 12, top: 12, color: "#fff", background: "rgba(9,20,58,.75)", padding: "8px 12px", borderRadius: 10, fontSize: 13, maxWidth: 380 }}>
            <div style={{ fontWeight: 800 }}>
              Lv {p?.level} · {p?.title} · {p?.xp}/{p ? xpToNext(p.level) : 0} XP · {p?.coins} CaseCash
            </div>
            <div style={{ opacity: 0.7 }}>{hud.zone} · {hud.fps} fps</div>
            {hud.quest && (
              <div id="lab-quest" style={{ marginTop: 6, borderTop: "1px solid rgba(255,255,255,.2)", paddingTop: 6 }}>
                <div style={{ fontWeight: 700, color: "#ffd84a" }}>
                  📍 {hud.quest.title}
                  {hud.quest.progress ? ` (${hud.quest.progress.n}/${hud.quest.progress.of})` : ""}
                </div>
                <div>{hud.quest.detail}</div>
                <div style={{ opacity: 0.8 }}>
                  {hud.quest.dist !== null ? `${Math.round(hud.quest.dist)} m` : "anywhere"}
                  {hud.quest.timer !== undefined ? ` · ⏱ ${Math.ceil(hud.quest.timer)} s` : ""}
                </div>
              </div>
            )}
          </div>
          {hud.prompt && (
            <div id="lab-prompt" style={{ position: "absolute", left: "50%", bottom: 90, transform: "translateX(-50%)", color: "#fff", background: "rgba(9,20,58,.8)", padding: "8px 14px", borderRadius: 999, fontWeight: 700 }}>
              <span style={{ background: "#fff", color: "#09143a", borderRadius: 6, padding: "1px 8px", marginRight: 8 }}>{hud.prompt.key}</span>
              {hud.prompt.label}
            </div>
          )}
          <div id="lab-log" style={{ position: "absolute", right: 12, top: 12, color: "#fff", background: "rgba(0,0,0,.5)", padding: "8px 12px", borderRadius: 10, fontSize: 12, width: 360 }}>
            {hud.log.map((l, i) => (
              <div key={i}>{l}</div>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

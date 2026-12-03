"use client";

// Wardrobe / avatar editor: live 3D preview (drag to rotate), category tabs, styles and swatches, unlock locks.

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { AvatarLook } from "@/game/contracts";
import { playUi } from "@/game/audio";
import { ILock, IShuffle, ICheck } from "./icons";
import { Btn, cx } from "./kit";
import { BOTTOMS, CLOTH, HAIR, HAIR_COLORS, HATS, PRINTS, SHOES, SKINS, TOPS, cleanNameLocal, randomLookLocal } from "./prefs";
import { itemId, lockLevel, makeAvatar } from "./looks";

// ---------------------------------------------------------------------------------------------
// 3D preview

export function AvatarPreview({ look, className, spin = 0 }: { look: AvatarLook; className?: string; spin?: number }) {
  const host = useRef<HTMLDivElement>(null);
  const lookRef = useRef(look);
  const api = useRef<{ setLook(l: AvatarLook): void } | null>(null);

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
    } catch {
      return;
    }
    renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
    renderer.shadowMap.enabled = true;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block;touch-action:none";
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 50);
    cam.position.set(0, 1.25, 4.6);
    cam.lookAt(0, 0.95, 0);
    scene.add(new THREE.HemisphereLight("#dff0ff", "#1b2a5a", 1.6));
    const key = new THREE.DirectionalLight("#ffffff", 2.4);
    key.position.set(2, 4, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(512, 512);
    scene.add(key);
    const rim = new THREE.DirectionalLight("#7fb0ff", 1.6);
    rim.position.set(-3, 2, -3);
    scene.add(rim);
    const podGeo = new THREE.CylinderGeometry(0.75, 0.8, 0.08, 48);
    const podMat = new THREE.MeshStandardMaterial({ color: "#16306f", roughness: 0.5, metalness: 0.1 });
    const pod = new THREE.Mesh(podGeo, podMat);
    pod.position.y = -0.04;
    pod.receiveShadow = true;
    scene.add(pod);
    const ringGeo = new THREE.TorusGeometry(0.8, 0.012, 8, 64);
    const ringMat = new THREE.MeshBasicMaterial({ color: "#a6d2e6" });
    const ring = new THREE.Mesh(ringGeo, ringMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.005;
    scene.add(ring);

    const turn = new THREE.Group();
    scene.add(turn);
    let av = makeAvatar(lookRef.current);
    av.root.rotation.y = Math.PI; // face the camera (+z)
    av.root.traverse((o) => (o.castShadow = true));
    turn.add(av.root);
    api.current = {
      setLook(l) {
        try {
          av.setLook(l);
        } catch {
          turn.remove(av.root);
          av.dispose();
          av = makeAvatar(l);
          av.root.rotation.y = Math.PI;
          turn.add(av.root);
        }
      },
    };

    let yaw = -0.45,
      vel = 0,
      dragging = -1,
      lastX = 0,
      idle = 0;
    const down = (e: PointerEvent) => {
      dragging = e.pointerId;
      lastX = e.clientX;
      el.setPointerCapture(e.pointerId);
    };
    const move = (e: PointerEvent) => {
      if (e.pointerId !== dragging) return;
      const dx = e.clientX - lastX;
      lastX = e.clientX;
      yaw += dx * 0.012;
      vel = dx * 0.012 * 60;
      idle = 0;
    };
    const up = (e: PointerEvent) => {
      if (e.pointerId === dragging) dragging = -1;
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointermove", move);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);

    const resize = () => {
      const w = el.clientWidth,
        h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      cam.aspect = w / h;
      // Fit the whole body on narrow / short stages.
      const fitH = 2.3,
        fitW = 1.6;
      const vf = (cam.fov * Math.PI) / 180;
      const dist = Math.max(fitH / 2 / Math.tan(vf / 2), fitW / 2 / (Math.tan(vf / 2) * cam.aspect));
      cam.position.set(0, 1.1, dist + 0.6);
      cam.lookAt(0, 0.98, 0);
      cam.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(el);
    resize();

    let raf = 0;
    let last = performance.now();
    const loop = () => {
      raf = requestAnimationFrame(loop);
      const now = performance.now();
      const dt = Math.min(0.05, (now - last) / 1000);
      last = now;
      idle += dt;
      if (dragging < 0) {
        yaw += vel * dt;
        vel *= Math.exp(-dt * 4);
        if (idle > 2.5) yaw += dt * 0.25 * Math.min(1, (idle - 2.5) / 2);
      }
      turn.rotation.y = yaw + spin;
      try {
        av.update(dt, "idle", 0);
      } catch {
        /* preview must not crash */
      }
      renderer.render(scene, cam);
    };
    loop();
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      av.dispose();
      podGeo.dispose();
      podMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
  }, [spin]);

  useEffect(() => {
    lookRef.current = look;
    api.current?.setLook(look);
  }, [look]);

  return <div ref={host} className={cx("cursor-grab active:cursor-grabbing", className)} />;
}

// ---------------------------------------------------------------------------------------------
// Editor

type Tab = "skin" | "hair" | "top" | "print" | "bottom" | "hat" | "extras";
const TABS: { id: Tab; label: string }[] = [
  { id: "skin", label: "Skin" },
  { id: "hair", label: "Hair" },
  { id: "top", label: "Top" },
  { id: "print", label: "Print" },
  { id: "bottom", label: "Bottom" },
  { id: "hat", label: "Hat" },
  { id: "extras", label: "Extras" },
];

const NICE: Record<string, string> = {
  buzz: "Buzz",
  short: "Short",
  curly: "Curly",
  afro: "Afro",
  long: "Long",
  bun: "Bun",
  ponytail: "Ponytail",
  bald: "Bald",
  hoodie: "Hoodie",
  tee: "T-shirt",
  jersey: "Jersey",
  jacket: "Jacket",
  puffer: "Puffer",
  sweater: "Sweater",
  labcoat: "Lab coat",
  jeans: "Jeans",
  joggers: "Joggers",
  shorts: "Shorts",
  skirt: "Skirt",
  none: "None",
  beanie: "Beanie",
  cap: "Cap",
  earmuffs: "Earmuffs",
  grad: "Grad cap",
};
const PRINT_ART: Record<AvatarLook["topPrint"], string> = { none: "Plain", case: "CASE", cwru: "CWRU", spartans: "SPARTANS", thinkbox: "think[box]", number: "23" };

export function Wardrobe({
  look: initial,
  name: initialName,
  level,
  unlocked,
  onDone,
  onCancel,
}: {
  look: AvatarLook;
  name: string;
  level: number;
  unlocked: readonly string[];
  onDone: (look: AvatarLook, name: string) => void;
  onCancel: () => void;
}) {
  const [look, setLook] = useState(initial);
  const [name, setName] = useState(initialName);
  const [tab, setTab] = useState<Tab>("top");
  const set = <K extends keyof AvatarLook>(k: K, v: AvatarLook[K]) => {
    playUi("click");
    setLook((l) => ({ ...l, [k]: v }));
  };

  const styles = <T extends string>(k: keyof AvatarLook, list: readonly T[], slot?: "hat" | "top" | "print", art?: Record<string, string>) => (
    <div className="grid grid-cols-3 gap-[.5rem] sm:grid-cols-4">
      {list.map((v) => {
        const lock = slot ? lockLevel(itemId(slot, v), level, unlocked) : 0;
        const on = look[k] === v;
        return (
          <button
            key={v}
            type="button"
            disabled={!!lock}
            onMouseEnter={() => playUi("hover")}
            onClick={() => set(k, v as AvatarLook[typeof k])}
            className={cx(
              "relative flex h-[3.6rem] cursor-pointer flex-col items-center justify-center rounded-[.8rem] border-2 px-[.3rem] text-center transition",
              on ? "border-force bg-force/25" : "border-white/10 bg-white/6 hover:border-white/30 hover:bg-white/10",
              lock > 0 && "cursor-not-allowed border-dashed",
            )}
          >
            <span className={cx(lock > 0 && "text-white/45")}>
              {art ? <span className={cx("font-display text-[.95rem] font-black tracking-tight", v === "none" && "font-semibold text-white/60")}>{art[v]}</span> : <span className="text-[.85rem] font-bold">{NICE[v] ?? v}</span>}
            </span>
            {lock > 0 && (
              <span className="mt-[.2rem] inline-flex items-center gap-[.25rem] rounded-full bg-navy/80 px-[.45rem] py-[.1rem] text-[.64rem] font-bold whitespace-nowrap text-sky">
                <ILock className="text-[.8rem]" />
                Level {lock}
              </span>
            )}
            {on && <ICheck className="absolute top-[.25rem] right-[.3rem] text-[.75rem] text-sky" strokeWidth={3} />}
          </button>
        );
      })}
    </div>
  );

  const swatches = (k: keyof AvatarLook, list: readonly string[], label: string) => (
    <div>
      <div className="mb-[.5rem] text-[.72rem] font-bold tracking-[.14em] text-sky/70 uppercase">{label}</div>
      <div className="flex flex-wrap gap-[.5rem]">
        {list.map((c) => (
          <button
            key={c}
            type="button"
            aria-label={`${label} ${c}`}
            onMouseEnter={() => playUi("hover")}
            onClick={() => set(k, c as AvatarLook[typeof k])}
            className={cx("h-[2.1rem] w-[2.1rem] cursor-pointer rounded-full border-2 shadow-inner transition hover:scale-110", look[k] === c ? "scale-110 border-white ring-2 ring-force ring-offset-2 ring-offset-[#0c1a48]" : "border-white/20")}
            style={{ background: c }}
          />
        ))}
      </div>
    </div>
  );

  const toggle = (k: "backpack" | "glasses", label: string) => (
    <button
      type="button"
      onClick={() => set(k, !look[k])}
      className={cx("flex h-[3.4rem] cursor-pointer items-center justify-between rounded-[.8rem] border-2 px-[1rem] text-[.95rem] font-bold transition", look[k] ? "border-force bg-force/25" : "border-white/10 bg-white/6 hover:bg-white/10")}
    >
      {label}
      <span className={cx("relative h-[1.4rem] w-[2.5rem] rounded-full transition", look[k] ? "bg-force" : "bg-white/20")}>
        <span className={cx("absolute top-[.2rem] h-[1rem] w-[1rem] rounded-full bg-white transition-all", look[k] ? "left-[1.3rem]" : "left-[.2rem]")} />
      </span>
    </button>
  );

  return (
    <div className="cwru-fade absolute inset-0 z-40 grid place-items-center bg-navy/60 p-[1rem] backdrop-blur-[8px]">
      <div className="cwru-pop flex h-full max-h-[44rem] w-full max-w-[66rem] overflow-hidden rounded-[1.4rem] border border-line bg-[#0c1a48]/96 shadow-[0_1.5rem_4rem_rgb(0_0_0/.5)]">
        {/* Stage */}
        <div className="relative flex w-[42%] shrink-0 flex-col bg-[radial-gradient(circle_at_50%_40%,#2a4fb8_0%,#11286a_45%,#09143a_100%)]">
          <div className="absolute top-[1.1rem] left-[1.3rem] z-10">
            <div className="text-[.72rem] font-bold tracking-[.18em] text-sky uppercase">Wardrobe</div>
            <div className="font-display text-[1.9rem] leading-none font-black">Your look</div>
          </div>
          <AvatarPreview look={look} className="min-h-0 flex-1" />
          <div className="pointer-events-none absolute bottom-[4.4rem] left-0 w-full text-center text-[.75rem] font-semibold text-white/50">Drag to rotate</div>
          <div className="flex gap-[.5rem] p-[1rem] pt-0">
            <Btn
              className="flex-1"
              onClick={() => {
                const r = randomLookLocal();
                const ok = (slot: "hat" | "top" | "print", v: string) => !lockLevel(itemId(slot, v), level, unlocked);
                setLook({ ...r, hat: ok("hat", r.hat) ? r.hat : "beanie", top: ok("top", r.top) ? r.top : "hoodie", topPrint: ok("print", r.topPrint) ? r.topPrint : "none" });
              }}
            >
              <IShuffle /> Randomize
            </Btn>
          </div>
        </div>
        {/* Controls */}
        <div className="flex min-w-0 flex-1 flex-col">
          <div className="flex items-end gap-[.8rem] border-b border-line px-[1.3rem] pt-[1rem] pb-[.9rem]">
            <label className="flex min-w-0 flex-1 flex-col gap-[.3rem]">
              <span className="text-[.72rem] font-bold tracking-[.14em] text-sky/70 uppercase">Name</span>
              <input
                value={name}
                maxLength={18}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => e.stopPropagation()}
                className="h-[2.5rem] rounded-[.7rem] border border-white/15 bg-white/8 px-[.8rem] font-display text-[1.1rem] font-bold outline-none focus:border-sky"
              />
            </label>
            <span className="mb-[.3rem] rounded-full bg-white/10 px-[.7rem] py-[.3rem] text-[.78rem] font-bold text-sky">Lv {level}</span>
          </div>
          <div className="cwru-scroll flex gap-[.3rem] overflow-x-auto border-b border-line px-[1rem] py-[.6rem]">
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  playUi("click");
                  setTab(t.id);
                }}
                className={cx("shrink-0 cursor-pointer rounded-full px-[.95rem] py-[.42rem] font-display text-[.95rem] font-bold transition", tab === t.id ? "bg-white text-cwru" : "text-white/70 hover:bg-white/10 hover:text-white")}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="cwru-scroll flex min-h-0 flex-1 flex-col gap-[1.2rem] overflow-y-auto p-[1.3rem]">
            {tab === "skin" && swatches("skin", SKINS, "Skin tone")}
            {tab === "hair" && (
              <>
                {styles("hair", HAIR)}
                {swatches("hairColor", HAIR_COLORS, "Hair color")}
              </>
            )}
            {tab === "top" && (
              <>
                {styles("top", TOPS, "top")}
                {swatches("topColor", CLOTH, "Color")}
              </>
            )}
            {tab === "print" && styles("topPrint", PRINTS, "print", PRINT_ART)}
            {tab === "bottom" && (
              <>
                {styles("bottom", BOTTOMS)}
                {swatches("bottomColor", CLOTH, "Color")}
                {swatches("shoes", SHOES, "Shoes")}
              </>
            )}
            {tab === "hat" && (
              <>
                {styles("hat", HATS, "hat")}
                {look.hat !== "none" && swatches("hatColor", CLOTH, "Color")}
              </>
            )}
            {tab === "extras" && (
              <div className="grid gap-[.6rem] sm:grid-cols-2">
                {toggle("backpack", "Backpack")}
                {toggle("glasses", "Glasses")}
              </div>
            )}
          </div>
          <div className="flex justify-end gap-[.6rem] border-t border-line p-[1rem]">
            <Btn onClick={onCancel}>Cancel</Btn>
            <Btn variant="primary" onClick={() => onDone(look, cleanNameLocal(name) || initialName)}>
              <ICheck /> Done
            </Btn>
          </div>
        </div>
      </div>
    </div>
  );
}

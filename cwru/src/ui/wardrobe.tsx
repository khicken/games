"use client";

// Customizer: a frosted panel on the left, the character standing full size in the live world on the right.
// On the title screen the world is the backdrop (startBackdrop's showcase mode); in game a transparent preview
// stands over the running campus. Head / Top / Bottom tabs hold every option, with level locks.

import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import type { AvatarLook } from "@/game/contracts";
import type { Backdrop, ShowcaseFrame } from "@/game/game";
import { playUi } from "@/game/audio";
import { ILock, IShuffle } from "./icons";
import { Btn, Lbl, cx, usePortrait } from "./kit";
import { BOTTOMS, CLOTH, HAIR, HAIR_COLORS, HATS, PRINTS, SHOES, SKINS, TOPS, cleanNameLocal, randomLookLocal, randomName } from "./prefs";
import { itemId, lockLevel } from "./looks";
import { makeAvatar } from "./looks-avatar";

// ---------------------------------------------------------------------------------------------
// 3D preview (own renderer). `bare`: transparent, no podium, just a soft contact shadow, for standing over the world.

export function AvatarPreview({ look, className, spin = 0, bare }: { look: AvatarLook; className?: string; spin?: number; bare?: boolean }) {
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
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    el.appendChild(renderer.domElement);
    renderer.domElement.style.cssText = "width:100%;height:100%;display:block;touch-action:none";
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(28, 1, 0.1, 50);
    scene.add(new THREE.HemisphereLight("#e6f2ff", "#2a3550", bare ? 1.9 : 1.6));
    const key = new THREE.DirectionalLight("#fff6ea", 2.4);
    key.position.set(2, 4, 3);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.radius = 6;
    scene.add(key);
    const rim = new THREE.DirectionalLight("#9cc4ff", 1.4);
    rim.position.set(-3, 2, -3);
    scene.add(rim);
    const disposables: { dispose(): void }[] = [];
    if (bare) {
      const g = new THREE.PlaneGeometry(4, 4);
      const m = new THREE.ShadowMaterial({ opacity: 0.32 });
      const floor = new THREE.Mesh(g, m);
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);
      disposables.push(g, m);
    } else {
      const podGeo = new THREE.CylinderGeometry(0.75, 0.8, 0.08, 48);
      const podMat = new THREE.MeshStandardMaterial({ color: "#16306f", roughness: 0.5, metalness: 0.1 });
      const pod = new THREE.Mesh(podGeo, podMat);
      pod.position.y = -0.04;
      pod.receiveShadow = true;
      scene.add(pod);
      disposables.push(podGeo, podMat);
    }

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

    let yaw = -0.35,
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
      const fitH = 2.25,
        fitW = 1.4;
      const vf = (cam.fov * Math.PI) / 180;
      const dist = Math.max(fitH / 2 / Math.tan(vf / 2), fitW / 2 / (Math.tan(vf / 2) * cam.aspect));
      cam.position.set(0, 1.05, dist + 0.4);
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
        if (!bare && idle > 2.5) yaw += dt * 0.25 * Math.min(1, (idle - 2.5) / 2);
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
      for (const d of disposables) d.dispose();
      renderer.dispose();
      renderer.domElement.remove();
      api.current = null;
    };
  }, [spin, bare]);

  useEffect(() => {
    lookRef.current = look;
    api.current?.setLook(look);
  }, [look]);

  return <div ref={host} className={cx("cursor-grab active:cursor-grabbing", className)} />;
}

// ---------------------------------------------------------------------------------------------
// Editor

type Tab = "head" | "top" | "bottom";
const TABS: { id: Tab; label: string }[] = [
  { id: "head", label: "Head" },
  { id: "top", label: "Top" },
  { id: "bottom", label: "Bottom" },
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
const PRINT_ART: Record<AvatarLook["topPrint"], string> = { none: "Plain", case: "CASE", cwru: "CWRU", spartans: "Spartans", thinkbox: "think[box]", number: "23" };

const PANEL_REM = 24.5; // desktop panel width incl. margin, for framing the character beside it

export function Wardrobe({
  look: initial,
  name: initialName,
  level,
  unlocked,
  backdrop,
  onDone,
  onCancel,
}: {
  look: AvatarLook;
  name: string;
  level: number;
  unlocked: readonly string[];
  /** Title screen: stand the character in the backdrop world. In game: null, a preview stands over the game. */
  backdrop?: Backdrop | null;
  onDone: (look: AvatarLook, name: string) => void;
  onCancel: () => void;
}) {
  const [look, setLook] = useState(initial);
  const [name, setName] = useState(initialName);
  const [tab, setTab] = useState<Tab>("top");
  const portrait = usePortrait();
  const drag = useRef<{ id: number; x: number } | null>(null);

  const set = <K extends keyof AvatarLook>(k: K, v: AvatarLook[K]) => {
    playUi("click");
    setLook((l) => ({ ...l, [k]: v }));
  };

  // Showcase in the backdrop world: frame the character beside the panel (desktop) or above the sheet (phone).
  useEffect(() => {
    if (!backdrop) return;
    const frame = (): ShowcaseFrame => {
      const W = window.innerWidth;
      if (portrait) return { x: 0, y: 0.5, h: 0.4 };
      const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
      const cxPx = (PANEL_REM * rem + W) / 2;
      return { x: (cxPx / W) * 2 - 1, y: -0.02, h: 0.74 };
    };
    backdrop.showcase(look, frame());
    const r = () => backdrop.showcase(look, frame());
    window.addEventListener("resize", r);
    return () => window.removeEventListener("resize", r);
  }, [backdrop, look, portrait]);
  useEffect(() => () => backdrop?.showcase(null), [backdrop]);

  useEffect(() => {
    if (!backdrop) return; // in game, app.tsx closes overlays on Esc
    const k = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement | null)?.tagName === "INPUT") return;
      if (e.key === "Escape") onCancel();
    };
    window.addEventListener("keydown", k);
    return () => window.removeEventListener("keydown", k);
  }, [onCancel, backdrop]);

  const chips = <T extends string>(k: keyof AvatarLook, list: readonly T[], slot?: "hat" | "top" | "print", art?: Record<string, string>) => (
    <div className="grid grid-cols-3 gap-[.4rem]">
      {list.map((v) => {
        const lock = slot ? lockLevel(itemId(slot, v), level, unlocked) : 0;
        const on = look[k] === v;
        return (
          <button
            key={v}
            type="button"
            disabled={!!lock}
            title={lock ? `Unlocks at level ${lock}` : undefined}
            onMouseEnter={() => !lock && playUi("hover")}
            onClick={() => set(k, v as AvatarLook[typeof k])}
            className={cx(
              "lbl relative flex h-[2.35rem] cursor-pointer items-center justify-center gap-[.35rem] rounded-full border px-[.4rem] text-[.58rem] tracking-[.16em] transition",
              on ? "border-white/55 bg-white/16 text-white shadow-[inset_0_1px_0_rgb(255_255_255/.2)]" : "border-white/14 text-white/70 hover:border-white/30 hover:text-white",
              lock > 0 && "cursor-not-allowed border-dashed text-white/30 hover:border-white/14 hover:text-white/30",
            )}
          >
            {lock > 0 ? (
              <>
                <ILock className="text-[.8rem]" /> Lv {lock}
              </>
            ) : art ? (
              art[v]
            ) : (
              (NICE[v] ?? v)
            )}
          </button>
        );
      })}
    </div>
  );

  const swatches = (k: keyof AvatarLook, list: readonly string[], label: string) => (
    <div className="grid grid-cols-8 gap-[.55rem]">
      {list.map((c) => (
        <button
          key={c}
          type="button"
          aria-label={`${label} ${c}`}
          data-on={look[k] === c ? "1" : "0"}
          onMouseEnter={() => playUi("hover")}
          onClick={() => set(k, c as AvatarLook[typeof k])}
          className="swatch aspect-square w-full"
          style={{ background: c }}
        />
      ))}
    </div>
  );

  const onOff = (k: "backpack" | "glasses", label: string) => (
    <div className="grid grid-cols-3 gap-[.4rem]">
      {[false, true].map((v) => (
        <button
          key={String(v)}
          type="button"
          onClick={() => set(k, v)}
          className={cx(
            "lbl h-[2.35rem] cursor-pointer rounded-full border text-[.58rem] tracking-[.16em] transition",
            look[k] === v ? "border-white/55 bg-white/16 text-white" : "border-white/14 text-white/70 hover:border-white/30 hover:text-white",
          )}
        >
          {v ? label : "None"}
        </button>
      ))}
    </div>
  );

  const section = (label: string, body: React.ReactNode) => (
    <section className="flex flex-col gap-[.7rem]">
      <Lbl className="text-[.62rem] text-white/50">{label}</Lbl>
      {body}
    </section>
  );

  const shuffle = () => {
    playUi("click");
    const r = randomLookLocal();
    const ok = (slot: "hat" | "top" | "print", v: string) => !lockLevel(itemId(slot, v), level, unlocked);
    setLook({ ...r, hat: ok("hat", r.hat) ? r.hat : "beanie", top: ok("top", r.top) ? r.top : "hoodie", topPrint: ok("print", r.topPrint) ? r.topPrint : "none" });
  };

  return (
    <div className="cwru-fade absolute inset-0 z-40">
      {/* In game: soften the world a touch so the panel and character read. */}
      {!backdrop && <div className="absolute inset-0 bg-[linear-gradient(90deg,rgb(9_20_58/.45),rgb(9_20_58/.12)_45%,rgb(9_20_58/.05))]" />}

      {/* The stage: the character (in game) and the drag-to-turn surface. */}
      <div
        className={cx("absolute touch-none", portrait ? "inset-x-0 top-0 h-[46%]" : "inset-y-0 right-0")}
        style={portrait ? undefined : { left: `${PANEL_REM}rem` }}
        onPointerDown={(e) => {
          if (!backdrop) return;
          e.currentTarget.setPointerCapture(e.pointerId);
          drag.current = { id: e.pointerId, x: e.clientX };
        }}
        onPointerMove={(e) => {
          const d = drag.current;
          if (!d || d.id !== e.pointerId || !backdrop) return;
          backdrop.turn((e.clientX - d.x) * 0.011);
          d.x = e.clientX;
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
      >
        {!backdrop && <AvatarPreview look={look} bare className={cx("absolute", portrait ? "inset-0" : "inset-y-[6%] left-1/2 w-[min(30rem,80%)] -translate-x-1/2")} />}
        <div className={cx("lbl on-world pointer-events-none absolute left-1/2 -translate-x-1/2 text-[.56rem] text-white/55", portrait ? "bottom-[.6rem]" : "bottom-[2rem]")}>Drag to turn</div>
      </div>

      {/* The panel */}
      <div
        className={cx(
          "glass cwru-slide-r absolute flex flex-col overflow-hidden rounded-[1.3rem]",
          portrait ? "inset-x-[.6rem] bottom-[max(.6rem,env(safe-area-inset-bottom))] h-[53%]" : "top-[1.6rem] bottom-[1.6rem] left-[1.6rem] w-[22rem]",
        )}
      >
        <div className="flex items-center justify-between px-[1.4rem] pt-[1.3rem]">
          <Lbl className="text-[.68rem] text-white/80">Character</Lbl>
          <span className="lbl text-[.56rem] text-sky/80">Level {level}</span>
        </div>

        <div className="px-[1.4rem] pt-[1rem]">
          <Lbl className="text-[.6rem] text-white/50">Name</Lbl>
          <div className="mt-[.5rem] flex items-center gap-[.4rem] rounded-full border border-white/16 bg-white/[.05] pr-[.3rem] pl-[1rem] focus-within:border-sky/60">
            <input
              value={name}
              maxLength={18}
              placeholder="Your name"
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => {
                e.stopPropagation();
                if (e.key === "Enter") (e.target as HTMLInputElement).blur();
              }}
              className="h-[2.4rem] min-w-0 flex-1 bg-transparent font-sans text-[.95rem] font-light text-white outline-none placeholder:text-white/35"
            />
            <button
              type="button"
              aria-label="Random name"
              title="Random name"
              onClick={() => {
                playUi("click");
                setName(randomName());
              }}
              className="grid h-[1.9rem] w-[1.9rem] cursor-pointer place-items-center rounded-full text-[.95rem] text-white/60 hover:bg-white/10 hover:text-white"
            >
              <IShuffle />
            </button>
          </div>
        </div>

        <div className="mt-[1.1rem] flex gap-[1.4rem] border-b border-white/10 px-[1.4rem]">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => {
                playUi("click");
                setTab(t.id);
              }}
              className={cx("lbl relative -mb-px cursor-pointer border-b pb-[.7rem] text-[.62rem] transition", tab === t.id ? "border-white text-white" : "border-transparent text-white/45 hover:text-white/80")}
            >
              {t.label}
            </button>
          ))}
        </div>

        <div key={tab} className="cwru-scroll cwru-fade flex min-h-0 flex-1 flex-col gap-[1.3rem] overflow-y-auto px-[1.4rem] py-[1.2rem]">
          {tab === "head" && (
            <>
              {section("Skin", swatches("skin", SKINS, "Skin tone"))}
              {section("Hair", chips("hair", HAIR))}
              {section("Hair color", swatches("hairColor", HAIR_COLORS, "Hair color"))}
              {section("Hat", chips("hat", HATS, "hat"))}
              {look.hat !== "none" && section("Hat color", swatches("hatColor", CLOTH, "Hat color"))}
              {section("Glasses", onOff("glasses", "Glasses"))}
            </>
          )}
          {tab === "top" && (
            <>
              {section("Style", chips("top", TOPS, "top"))}
              {section("Color", swatches("topColor", CLOTH, "Top color"))}
              {section("Print", chips("topPrint", PRINTS, "print", PRINT_ART))}
              {section("Backpack", onOff("backpack", "Backpack"))}
            </>
          )}
          {tab === "bottom" && (
            <>
              {section("Style", chips("bottom", BOTTOMS))}
              {section("Color", swatches("bottomColor", CLOTH, "Bottom color"))}
              {section("Shoes", swatches("shoes", SHOES, "Shoes"))}
            </>
          )}
        </div>

        <div className="flex items-center gap-[.4rem] border-t border-white/10 p-[1rem]">
          <button type="button" aria-label="Shuffle look" title="Shuffle look" onClick={shuffle} className="grid h-[2.5rem] w-[2.5rem] shrink-0 cursor-pointer place-items-center rounded-full border border-white/16 text-white/75 transition hover:border-white/32 hover:text-white">
            <IShuffle />
          </button>
          <Btn className="flex-1" onClick={onCancel}>
            Cancel
          </Btn>
          <Btn variant="primary" className="flex-1" onClick={() => onDone(look, cleanNameLocal(name) || initialName)}>
            Done
          </Btn>
        </div>
      </div>
    </div>
  );
}

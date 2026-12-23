"use client";
import { memo, useMemo, useState, type CSSProperties } from "react";
import { TIMES, type MapDef, type PrivateState, type Trouble } from "../shared/contracts";
import { RoleBadge } from "./badge";
import { Chat } from "./chat";
import { ConnMark, Icon, Key, Portrait, Press, useLeft, useMedia, useTouch, type IconName } from "./kit";
import type { HudProps, Now } from "./props";
import { SoundButton } from "./sound";

export function jobList(me: PrivateState, map: MapDef) {
  return me.jobs.map((j) => {
    const s = map.stations.find((x) => x.id === j.station);
    return { id: j.station, done: j.done, label: s?.label ?? j.station, zone: map.zones.find((z) => z.id === s?.zone)?.name ?? "" };
  });
}

function TroubleAlert({ trouble, map, now, less, two }: { trouble: Trouble; map: MapDef; now: Now; less: boolean; two: boolean }) {
  const def = map.troubles[trouble.kind];
  const left = useLeft(trouble.endAt, now);
  return (
    <section className={`sp-alert ${trouble.kind}`} role="alert">
      {trouble.endAt !== null && <strong>{left}</strong>}
      <div>
        <b>{trouble.fixed.length ? "One is fixed. Now fix the other one!" : def.alert}</b>
        <small>{trouble.endAt !== null ? (two ? "At 0, the cuckoos win." : "At 0, the cuckoo wins.") : `${less ? "You" : "Pigeons"} see less until it is fixed.`}</small>
        <ul>{def.panels.map((p) => { const ok = trouble.fixed.includes(p.id); const zone = map.zones.find((z) => p.x >= z.x0 && p.x <= z.x1 && p.z >= z.z0 && p.z <= z.z1)?.name; return <li key={p.id} className={ok ? "ok" : ""}><Icon n={ok ? "check" : "fix"} />{p.label}{zone && ` (${zone})`}</li>; })}</ul>
      </div>
    </section>
  );
}

// The ring empties by CSS, so it costs no renders.
function Ring({ at, total, now }: { at: number; total: number; now: Now }) {
  // Set once for each cooldown. A delay that changes on each render makes the ring run too fast.
  const delay = useMemo(() => at - now() - total * 1000, [at, total, now]);
  if (at <= now()) return null;
  return <svg key={at} className="sp-ring" viewBox="0 0 100 100" aria-hidden><circle cx="50" cy="50" r="46" pathLength="100" style={{ animationDuration: `${total}s`, animationDelay: `${delay}ms` }} /></svg>;
}

function CuckooButton(p: { icon: IconName; label: string; k: string; at: number; total: number; now: Now; blocked?: boolean; hot?: boolean; touch: boolean; cls: string; onPress(): void }) {
  const left = useLeft(p.at, p.now);
  const off = left > 0 || !!p.blocked;
  return (
    <Press className={`sp-act ${p.cls} ${p.hot && !off ? "hot" : ""}`} aria-disabled={off} aria-label={left ? `${p.label}, ready in ${left} s` : p.label} onPress={p.onPress}>
      <span className="sp-disc"><Ring at={p.at} total={p.total} now={p.now} />{left > 0 ? <em>{left}<small>s</small></em> : <Icon n={p.icon} />}</span>
      <span className="sp-act-label">{!p.touch && <Key>{p.k}</Key>}{p.label}</span>
    </Press>
  );
}

export const Hud = memo(function Hud(p: HudProps) {
  const { state, me, map, now, context } = p;
  const touch = useTouch();
  const small = useMedia("(max-width: 700px), (max-height: 500px)");
  const [list, setList] = useState<boolean | null>(null);
  const [chat, setChat] = useState<boolean | null>(null);
  const jobs = useMemo(() => jobList(me, map), [me, map]);
  const done = jobs.filter((j) => j.done).length;
  const next = jobs.find((j) => !j.done);
  const cuckoo = me.role === "cuckoo";
  const open = list ?? !small;
  const chatOpen = !me.waiting && (chat ?? !small);
  const target = state.players.find((x) => x.slot === p.bagTarget);
  const as = p.mimic && state.players.find((x) => x.slot === p.mimic!.as);
  const mimicLeft = useLeft(p.mimic?.until ?? null, now);
  const pct = state.jobsTotal ? state.jobsDone / state.jobsTotal : 0;
  const spirit = !me.alive;
  return (
    <div className={`sp-root sp-hud ${touch ? "touch" : ""} ${small ? "small" : ""}`}>
      <div className="sp-hud-left">
        <RoleBadge state={state} you={p.you} me={me} out={p.out} intro={p.intro}
          look={as && mimicLeft > 0 ? <><Portrait look={as.look} /><span>You look like {as.name}. <b>{mimicLeft} s</b></span></> : undefined} />
        <section className="sp-plate sp-flock" aria-label="Everyone’s jobs">
          <span>Everyone’s jobs</span><b>{state.jobsDone}/{state.jobsTotal}</b>
          <i role="progressbar" aria-valuenow={state.jobsDone} aria-valuemin={0} aria-valuemax={state.jobsTotal}><u style={{ transform: `scaleX(${pct})` }} /></i>
        </section>
        {jobs.length > 0 && !(spirit && cuckoo) && (
          <section className={`sp-ticket sp-jobs ${open ? "open" : ""}`}>
            <Press className="sp-jobs-top" aria-expanded={open} onPress={() => setList(!open)}>
              <span>{open || !next || cuckoo ? (cuckoo ? "Look busy here" : next ? "Your jobs" : "Jobs done. Now watch the others.") : `Next: ${next.label} (${next.zone})`}</span><b>{cuckoo ? "" : open || !next ? `${done}/${jobs.length}` : `${jobs.length - done} left`}</b><Icon n="down" />
            </Press>
            {open && <ul>{jobs.map((j) => <li key={j.id} className={j.done ? "done" : ""}><Icon n={j.done ? "check" : "todo"} /><span>{j.label}<small>{j.zone}</small></span></li>)}</ul>}
          </section>
        )}
      </div>

      <div className="sp-hud-top">
        {state.trouble && <TroubleAlert trouble={state.trouble} map={map} now={now} less={!spirit && !cuckoo} two={state.settings.cuckoos === 2} />}
      </div>

      <div className="sp-hud-right">
        <ConnMark conn={p.conn} />
        <div>
          <Press className="sp-tool" aria-label="Map" onPress={p.onMap}><Icon n="map" />{!touch && <Key>M</Key>}</Press>
          <Press className={`sp-tool ${p.mic ? "on" : ""}`} aria-pressed={p.mic} aria-label={p.mic ? "Turn mic off" : "Turn mic on"} onPress={p.onMic}><Icon n={p.mic ? "mic" : "micOff"} />{!touch && <Key>V</Key>}</Press>
          {spirit && !me.waiting && small && p.onChat && <Press className={`sp-tool ${chatOpen ? "on" : ""}`} aria-label="Ghost chat" aria-expanded={chatOpen} onPress={() => setChat(!chatOpen)}><Icon n="chat" /></Press>}
        </div>
        <SoundButton />
        {p.talking && p.talking.length > 0 && <ul className="sp-talk">{state.players.filter((x) => p.talking!.includes(x.slot)).map((x) => <li key={x.slot}><Icon n="mic" />{x.name}</li>)}</ul>}
      </div>

      {spirit && p.onChat && chatOpen && <div className="sp-spirit-chat"><Chat lines={p.chat ?? []} players={state.players} you={p.you} onChat={p.onChat} note="Only players who are out can read this." /></div>}

      <div className="sp-acts">
        {cuckoo && !spirit && <>
          <CuckooButton cls="mimic" icon="mimic" label="Disguise" k="F" at={me.mimicAt} total={TIMES.mimic + TIMES.mimicCooldown} blocked={!!me.hatch} now={now} touch={touch} onPress={p.onMimic} />
          <CuckooButton cls="trouble" icon="trouble" label="Sabotage" k="R" at={me.troubleAt} total={TIMES.troubleCooldown} blocked={!!state.trouble} now={now} touch={touch} onPress={p.onTrouble} />
          <CuckooButton cls="bag" icon="bag" label={target ? `Bag ${target.name}` : "Bag"} k="Q" at={me.bagAt} total={state.settings.bagCooldown} blocked={!target} hot={!!target} now={now} touch={touch} onPress={p.onBag} />
        </>}
      </div>
      {(context || touch) && (
        <Press key={context?.kind} className={`sp-use ${context?.kind ?? "none"}`} aria-disabled={!context || !!context.off} releaseAfter={context?.kind === "fix" ? TIMES.fixHold * 1000 + 200 : 0}
          style={{ "--p": context?.progress ?? 0 } as CSSProperties} onPress={() => context && p.onUse()} onRelease={() => context && p.onUseEnd()}>
          <span className="sp-disc">{context ? <Icon n={context.kind} /> : null}</span>
          <span className="sp-use-label">{!touch && <Key>E</Key>}{context ? context.off ?? (context.kind === "fix" ? `Hold: ${context.label}` : context.label) : "Use"}</span>
        </Press>
      )}
    </div>
  );
});

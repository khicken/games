"use client";
import type { ReactNode } from "react";
import { TIMES, type TroubleKind } from "../shared/contracts";
import { Icon, Key, Portrait, Press, useKey, useTouch } from "./kit";
import type { MimicPickerProps, TroubleMenuProps } from "./props";

export function Panel({ title, sub, badge, cls = "", onClose, children }: { title: string; sub?: string; badge?: ReactNode; cls?: string; onClose(): void; children: ReactNode }) {
  useKey((e) => { if (e.key === "Escape") onClose(); });
  return (
    <div className="sp-root sp-shade" onPointerDown={(e) => e.target === e.currentTarget && onClose()}>
      <section className={`sp-ticket sp-panel ${cls}`} role="dialog" aria-label={title}>
        <header><div className="sp-panel-title"><h2>{title}</h2>{badge}</div>{sub && <p>{sub}</p>}<Press className="sp-close" aria-label="Close" onPress={onClose}><Icon n="x" /></Press></header>
        {children}
      </section>
    </div>
  );
}

const KINDS: TroubleKind[] = ["dim", "crisis"];
export function TroubleMenu({ map, badge, onPick, onClose }: TroubleMenuProps) {
  const touch = useTouch();
  useKey((e) => { const k = KINDS[Number(e.key) - 1]; if (k) onPick(k); });
  return (
    <Panel title="Break something" badge={badge} cls="sp-troubles" onClose={onClose}>
      {KINDS.map((k, i) => (
        <Press key={k} className={`sp-trouble ${k}`} onPress={() => onPick(k)}>
          {!touch && <Key>{i + 1}</Key>}
          <span><b>{map.troubles[k].name}</b>{k === "dim" ? "Pigeons see less until they fix it." : `You win if it is not fixed in ${TIMES.crisis} seconds.`}</span>
        </Press>
      ))}
    </Panel>
  );
}

export function MimicPicker({ state, you, badge, onPick, onClose }: MimicPickerProps) {
  return (
    <Panel title="Look like another bird" sub={`The others see that bird for ${TIMES.mimic} seconds.`} badge={badge} cls="sp-mimics" onClose={onClose}>
      <ul>{state.players.filter((p) => p.slot !== you && p.alive).map((p) => <li key={p.slot}><Press onPress={() => onPick(p.slot)}><Portrait look={p.look} /><span>{p.name}</span></Press></li>)}</ul>
    </Panel>
  );
}

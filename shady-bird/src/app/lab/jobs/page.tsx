"use client";
import { useEffect, useState } from "react";
import { JobPanel } from "../../../jobs";
import { JOB_KINDS, type JobKind } from "../../../shared/contracts";

const LABELS: Record<JobKind, string> = { clock: "Set the clock", coffee: "Pour the coffee", crumbs: "Sweep the table", grip: "Test your grip", kite: "Untangle the kite", marquee: "Fix the sign", photo: "Take the photo", pipes: "Fix the pipes", post: "Sort the post", scale: "Weigh the flour" };

// /lab/jobs?k=clock&seed=1. window.__job counts the callbacks for scripts.
export default function Lab() {
  const [q, setQ] = useState<{ k: JobKind | null; seed: number; prop?: string } | null>(null);
  const [n, setN] = useState({ done: 0, closed: 0 });
  useEffect(() => {
    const s = new URLSearchParams(location.search);
    const k = s.get("k") as JobKind;
    setQ({ k: JOB_KINDS.includes(k) ? k : null, seed: Number(s.get("seed") ?? 1), prop: s.get("prop") ?? undefined });
  }, []);
  const count = (key: "done" | "closed") => {
    const w = window as unknown as { __job?: { done: number; closed: number } };
    w.__job ??= { done: 0, closed: 0 };
    w.__job[key]++;
    setN({ ...w.__job });
    setQ((v) => v && { ...v, k: null });
  };
  return (
    <main style={{ position: "fixed", inset: 0, background: "#1c2033", color: "#f3e9d2", padding: 12, font: "14px system-ui" }}>
      {JOB_KINDS.map((k) => (
        <a key={k} href={`?k=${k}&seed=${q?.seed ?? 1}`} style={{ marginRight: 10, color: "#7fd8be" }}>{k}</a>
      ))}
      <p>done {n.done}, closed {n.closed}</p>
      {q?.k && <JobPanel kind={q.k} seed={q.seed} label={LABELS[q.k]} prop={q.prop} onDone={() => count("done")} onClose={() => count("closed")} />}
    </main>
  );
}

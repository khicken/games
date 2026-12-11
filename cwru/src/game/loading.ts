// Loading progress and cooperative building. No three.js here: the UI imports this before the game code arrives.
//
// UI signal: onLoadProgress((s) => ...) is called at once and then on every change; loadState() reads the latest.
//   s.p      0..1, never goes backwards within one load
//   s.label  short plain text for the loading card ("Building campus")
//   s.ready  true once the campus is compiled, uploaded and drawn at least once: only then is there a scene to show
// The same state is also sent as window event "cwru:load" (detail = LoadState).

export interface LoadState {
  p: number;
  label: string;
  ready: boolean;
}

let state: LoadState = { p: 0, label: "Opening the map", ready: false };
const subs = new Set<(s: LoadState) => void>();

export const loadState = (): LoadState => state;

export function onLoadProgress(cb: (s: LoadState) => void): () => void {
  subs.add(cb);
  cb(state);
  return () => void subs.delete(cb);
}

/** Set progress. Going backwards is ignored unless `reset` (a new load starts). */
export function setLoad(p: number, label: string, ready = false, reset = false) {
  if (!reset) p = Math.max(state.p, p);
  if (p === state.p && label === state.label && ready === state.ready) return;
  state = { p, label, ready };
  for (const s of subs) s(state);
  if (typeof window !== "undefined") window.dispatchEvent(new CustomEvent("cwru:load", { detail: state }));
}

// ---------------------------------------------------------------------------------------------
// Cooperative building: heavy builders are generators that `yield` at safe points; runSteps drives one and hands the
// main thread back to the browser (input, paint) whenever a slice has used up its budget.

/** Let the browser handle input and paint. A message (not a timer) so background tabs and nesting are not clamped. */
export const pause = () =>
  new Promise<void>((r) => {
    const c = new MessageChannel();
    c.port1.onmessage = () => {
      c.port1.close();
      r();
    };
    c.port2.postMessage(0);
  });

const SLICE_MS = 16;

export async function runSteps<Y, R>(gen: Generator<Y, R, void>, onStep?: (y: Y) => void): Promise<R> {
  let t = performance.now();
  for (;;) {
    const n = gen.next();
    if (n.done) return n.value;
    onStep?.(n.value);
    if (performance.now() - t > SLICE_MS) {
      await pause();
      t = performance.now();
    }
  }
}

/** Run a step generator to the end in one go. */
export function drain<Y, R>(gen: Generator<Y, R, void>): R {
  for (;;) {
    const n = gen.next();
    if (n.done) return n.value;
  }
}

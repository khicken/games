// Stands in for net/transport.ts in host-rig: records what the host sends.
export async function createTransport() {
  const w = (globalThis as unknown as { __wire: { onMessage?: unknown; onPeer?: unknown; sent: unknown[] } }).__wire;
  const record = (to: string, m: object) => void w.sent.push([to, structuredClone(m)]);
  return {
    id: "host", relayUp: 0, relayDown: false, peers: () => [], direct: () => true, heardAt: () => 0, rtt: () => 20, backlog: () => 0,
    leave() {}, sendBin() {}, broadcast() {}, send: record, sendFast: record,
    set onMessage(f: unknown) {
      w.onMessage = f;
    },
    set onPeer(f: unknown) {
      w.onPeer = f;
    },
  };
}

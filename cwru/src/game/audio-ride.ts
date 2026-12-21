// Continuous ride sound for the local player: the e-scooter's quiet electric whine, the skateboard's wheel roll,
// and a car's engine (the same two oscillators, low and low-passed, a gear change every 4.5 m/s) over tyre roar.
// Built once on first use, then only gains and pitches move. Nothing here may throw (callers wrap it).

import type { Vehicle } from "./contracts";
import type { Core } from "./audio-core";

export interface RideLoop {
  set(veh: Vehicle | "car", speed: number, grounded: boolean, load?: number): void;
  dispose(): void;
}

export function createRideLoop(c: Core): RideLoop {
  const ctx = c.ctx;
  // e-scooter: hub motor whine (two detuned oscillators, low-passed) + a little tire hiss
  const whine = ctx.createGain();
  whine.gain.value = 0;
  whine.connect(c.sfx);
  const wf = ctx.createBiquadFilter();
  wf.type = "lowpass";
  wf.frequency.value = 1400;
  wf.Q.value = 2;
  wf.connect(whine);
  const o1 = ctx.createOscillator();
  o1.type = "sawtooth";
  const o2 = ctx.createOscillator();
  o2.type = "triangle";
  o2.detune.value = 9;
  const o1g = ctx.createGain();
  o1g.gain.value = 0.35;
  o1.connect(o1g).connect(wf);
  o2.connect(wf);
  o1.frequency.value = 300;
  o2.frequency.value = 600;
  o1.start();
  o2.start();
  // skateboard (and scooter tires): looped noise, band-passed, brighter with speed
  const roll = ctx.createGain();
  roll.gain.value = 0;
  roll.connect(c.sfx);
  const rf = ctx.createBiquadFilter();
  rf.type = "bandpass";
  rf.frequency.value = 500;
  rf.Q.value = 0.9;
  rf.connect(roll);
  const ns = ctx.createBufferSource();
  ns.buffer = c.pink;
  ns.loop = true;
  ns.connect(rf);
  ns.start();
  // the wheel "clack" over pavement joints: amplitude wobble on the roll
  const lfo = ctx.createOscillator();
  lfo.frequency.value = 6;
  const lfoG = ctx.createGain();
  lfoG.gain.value = 0;
  lfo.connect(lfoG).connect(roll.gain);
  lfo.start();

  let dead = false;
  return {
    set(veh, speed, grounded, load = 0) {
      if (dead) return;
      const t = ctx.currentTime;
      if (veh === "car") {
        const v = Math.abs(speed), gear = Math.min(2, Math.floor(v / 4.5)), f = 34 + gear * 7 + (v - gear * 4.5) * 9 + load * 10;
        o1.frequency.setTargetAtTime(f, t, 0.1);
        o2.frequency.setTargetAtTime(f * 2.01, t, 0.1);
        wf.frequency.setTargetAtTime(260 + 420 * load + 20 * v, t, 0.1);
        whine.gain.setTargetAtTime(0.05 + 0.05 * load, t, 0.1);
        roll.gain.setTargetAtTime(v > 0.5 ? 0.012 + 0.006 * v : 0, t, 0.1);
        rf.frequency.setTargetAtTime(220 + 30 * v, t, 0.1);
        lfoG.gain.setTargetAtTime(0, t, 0.05);
        return;
      }
      wf.frequency.setTargetAtTime(1400, t, 0.05);
      const s = Math.min(1, Math.abs(speed) / 8);
      const scoot = veh === "scooter" && Math.abs(speed) > 0.2;
      whine.gain.setTargetAtTime(scoot ? 0.012 + 0.028 * s : 0, t, 0.08);
      if (scoot) {
        o1.frequency.setTargetAtTime(260 + 95 * Math.abs(speed), t, 0.12);
        o2.frequency.setTargetAtTime(2 * (260 + 95 * Math.abs(speed)), t, 0.12);
      }
      const rolling = (veh === "skate" || veh === "scooter") && grounded && Math.abs(speed) > 0.3;
      const rg = rolling ? (veh === "skate" ? 0.03 + 0.09 * s : 0.012 + 0.025 * s) : 0;
      roll.gain.setTargetAtTime(rg, t, rolling ? 0.06 : 0.025);
      lfoG.gain.setTargetAtTime(veh === "skate" && rolling ? rg * 0.35 : 0, t, 0.06);
      rf.frequency.setTargetAtTime(380 + 650 * s, t, 0.1);
      lfo.frequency.setTargetAtTime(2 + Math.abs(speed) * 1.4, t, 0.2);
    },
    dispose() {
      if (dead) return;
      dead = true;
      for (const n of [o1, o2, ns, lfo]) {
        try {
          n.stop();
        } catch {
          /* already stopped */
        }
      }
      whine.disconnect();
      roll.disconnect();
    },
  };
}

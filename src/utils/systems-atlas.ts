/**
 * Policy-gate routing math for the Beyond systems atlas.
 * Pure functions: the canvas study and the unit tests share this module.
 * No DOM, no timers, no employer or product names.
 */

export const ATLAS_WIDTH = 960;
export const ATLAS_HEIGHT = 540;
export const GATE_COUNT = 4;
export const HOLD_LIMIT = 8;
export const PACKET_SPEED = 0.012;

export type PacketState = 'flight' | 'held' | 'passed' | 'dropped';

export type Gate = {
  id: number;
  x: number;
  threshold: number;
};

export type Packet = {
  id: number;
  x: number;
  y: number;
  score: number;
  state: PacketState;
  hops: number;
  hold: number;
  crossed: number;
};

export type World = {
  tick: number;
  rng: number;
  nextId: number;
  sourceY: number;
  selected: number;
  cap: number;
  gates: Gate[];
  packets: Packet[];
  passed: number;
  dropped: number;
  hopSum: number;
};

export type Telemetry = {
  tick: number;
  inFlight: number;
  held: number;
  passed: number;
  dropped: number;
  meanHops: number;
  threshold: number;
  selected: number;
  sourceY: number;
};

export const DEFAULT_GATES: Gate[] = [
  { id: 1, x: 0.28, threshold: 0.35 },
  { id: 2, x: 0.46, threshold: 0.48 },
  { id: 3, x: 0.64, threshold: 0.55 },
  { id: 4, x: 0.82, threshold: 0.42 },
];

export function clamp01(n: number): number {
  if (n < 0) return 0;
  if (n > 1) return 1;
  return n;
}

export function nextRng(state: number): { state: number; value: number } {
  const next = (Math.imul(state, 1664525) + 1013904223) >>> 0;
  return { state: next, value: next / 0x100000000 };
}

export function createWorld(seed = 1, cap = 36): World {
  return {
    tick: 0,
    rng: seed >>> 0 || 1,
    nextId: 1,
    sourceY: 0.5,
    selected: 1,
    cap,
    gates: DEFAULT_GATES.map((g) => ({ ...g })),
    packets: [],
    passed: 0,
    dropped: 0,
    hopSum: 0,
  };
}

function spawn(world: World): void {
  const live = world.packets.filter((p) => p.state === 'flight' || p.state === 'held').length;
  if (live >= world.cap) return;
  const a = nextRng(world.rng);
  const b = nextRng(a.state);
  world.rng = b.state;
  const jitter = (b.value - 0.5) * 0.28;
  world.packets.push({
    id: world.nextId++,
    x: 0.04,
    y: clamp01(world.sourceY + jitter),
    score: a.value,
    state: 'flight',
    hops: 0,
    hold: 0,
    crossed: 0,
  });
}

export function setSourceY(world: World, y: number): void {
  world.sourceY = clamp01(y);
}

export function selectGate(world: World, id: number): void {
  if (world.gates.some((g) => g.id === id)) world.selected = id;
}

export function setGateThreshold(world: World, id: number, threshold: number): void {
  const gate = world.gates.find((g) => g.id === id);
  if (!gate) return;
  gate.threshold = clamp01(threshold);
}

export function selectedGate(world: World): Gate {
  return world.gates.find((g) => g.id === world.selected) ?? world.gates[0];
}

function resolveGate(packet: Packet, gate: Gate): void {
  if (packet.score >= gate.threshold) {
    packet.hops += 1;
    packet.crossed = gate.id;
    packet.state = 'flight';
    packet.hold = 0;
    return;
  }
  packet.state = 'held';
  packet.hold = 0;
  packet.crossed = gate.id;
}

export function stepWorld(world: World): void {
  world.tick += 1;
  spawn(world);

  for (const packet of world.packets) {
    if (packet.state === 'passed' || packet.state === 'dropped') continue;

    if (packet.state === 'held') {
      const gate = world.gates.find((g) => g.id === packet.crossed);
      if (gate && packet.score >= gate.threshold) {
        packet.hops += 1;
        packet.state = 'flight';
        packet.hold = 0;
        continue;
      }
      packet.hold += 1;
      if (packet.hold >= HOLD_LIMIT) {
        packet.state = 'dropped';
        world.dropped += 1;
      }
      continue;
    }

    const prev = packet.x;
    packet.x = Math.min(1, packet.x + PACKET_SPEED);
    for (const gate of world.gates) {
      if (packet.crossed >= gate.id) continue;
      if (prev < gate.x && packet.x >= gate.x) {
        resolveGate(packet, gate);
        break;
      }
    }
    if (packet.state === 'flight' && packet.x >= 0.97) {
      packet.state = 'passed';
      world.passed += 1;
      world.hopSum += packet.hops;
    }
  }

  world.packets = world.packets.filter((p) => p.state === 'flight' || p.state === 'held');
}

export function readTelemetry(world: World): Telemetry {
  const inFlight = world.packets.filter((p) => p.state === 'flight').length;
  const held = world.packets.filter((p) => p.state === 'held').length;
  const decided = world.passed;
  return {
    tick: world.tick,
    inFlight,
    held,
    passed: world.passed,
    dropped: world.dropped,
    meanHops: decided === 0 ? 0 : world.hopSum / decided,
    threshold: selectedGate(world).threshold,
    selected: world.selected,
    sourceY: world.sourceY,
  };
}

export function nearestPacket(world: World, x: number, y: number): Packet | null {
  let best: Packet | null = null;
  let bestD = 0.08;
  for (const packet of world.packets) {
    const d = Math.hypot(packet.x - x, packet.y - y);
    if (d < bestD) {
      bestD = d;
      best = packet;
    }
  }
  return best;
}

export function gateAt(world: World, x: number, y: number): Gate | null {
  void y;
  let best: Gate | null = null;
  let bestD = 0.04;
  for (const gate of world.gates) {
    const d = Math.abs(gate.x - x);
    if (d < bestD) {
      bestD = d;
      best = gate;
    }
  }
  return best;
}

export function pad2(n: number): string {
  const v = Math.max(0, Math.floor(n));
  return v < 10 ? `0${v}` : String(v);
}

export function formatScore(n: number): string {
  return n.toFixed(2);
}

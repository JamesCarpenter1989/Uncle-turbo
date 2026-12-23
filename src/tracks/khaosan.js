// tracks/khaosan.js — "Monument Loop": Khao San Road, Ratchadamnoen Klang and Democracy Monument. A LAP race (stage 6b).
// A TRACK DESCRIPTION (see yaowarat.js for the format). What is different here:
//   * the main road is a CLOSED spline (`closed: true`) and the race is `laps` times round it. Places on it are given as
//     points near it (`at: [x, z]`, see P() below), not as a z: a loop passes every z twice.
//   * the road changes WIDTH (`widths`): four lanes everywhere but on Khao San, which is a strip two lanes wide. The traffic's
//     two outer lanes close there (the drivers merge before it) and its buses turn back before it (`traffic.busEnd`).
//   * the loop runs past itself along Ratchadamnoen: out on one side of the planted median, round the monument, back on
//     the other. The city never builds on the median, the monument's island or the temple's ground (`district`).
// The geography, compressed (the real block is ~400 x 250 m; this lap is ~1.2 km): the start line is on Ratchadamnoen Klang
// facing Democracy Monument -> clockwise round the monument (Thailand drives on the left) -> back down the far side of the
// avenue, past the Khok Wua corner and on west -> right into Chakrabongse past the temple wall (or through the tree-lined
// soi behind the temple: the shortcut) -> right into Khao San, the backpacker strip -> right down Tanao -> left onto the avenue.
// Layout coordinates: e = metres east of the start line, n = metres north of it. World: the start looks down -z, so
// east is -z and north is -x.
const P = (e, n) => [-n, -e];
const ring = (ce, cn, r, a0, a1, step) => { const out = []; for (let a = a0; step > 0 ? a <= a1 + 0.01 : a >= a1 - 0.01; a += step) out.push([ce + r * Math.cos((a * Math.PI) / 180), cn + r * Math.sin((a * Math.PI) / 180)]); return out; };
/** A run of straight streets with rounded corners: [[e, n, corner radius]...] -> points every few metres (the spline through them keeps the radius). */
const streets = (V) => {
  const out = [], line = (a, b) => { const d = Math.hypot(b[0] - a[0], b[1] - a[1]), k = Math.max(1, Math.round(d / 9)); for (let i = 0; i < k; i++) out.push([a[0] + ((b[0] - a[0]) * i) / k, a[1] + ((b[1] - a[1]) * i) / k]); };
  let from = V[0];
  for (let i = 1; i < V.length - 1; i++) {
    const [x, y, r] = V[i], a = V[i - 1], b = V[i + 1];
    const d1 = [x - a[0], y - a[1]], l1 = Math.hypot(...d1), d2 = [b[0] - x, b[1] - y], l2 = Math.hypot(...d2);
    const u1 = [d1[0] / l1, d1[1] / l1], u2 = [d2[0] / l2, d2[1] / l2], cr = u1[0] * u2[1] - u1[1] * u2[0], phi = Math.acos(Math.max(-1, Math.min(1, u1[0] * u2[0] + u1[1] * u2[1])));
    const t = r * Math.tan(phi / 2), sg = cr > 0 ? 1 : -1, A = [x - u1[0] * t, y - u1[1] * t], c = [A[0] - sg * u1[1] * r, A[1] + sg * u1[0] * r];
    line(from, A);
    const a0 = Math.atan2(A[1] - c[1], A[0] - c[0]), n = Math.max(2, Math.round((r * phi) / 6));
    for (let k = 0; k < n; k++) { const an = a0 + sg * phi * (k / n); out.push([c[0] + r * Math.cos(an), c[1] + r * Math.sin(an)]); }
    from = [x + u2[0] * t, y + u2[1] * t];
  }
  line(from, V[V.length - 1]);
  return out;
};
const MON = { e: 150, n: -14, r: 32 }; // Democracy Monument: the centre of its roundabout, and the radius the road runs at
const ROUTE = [
  ...streets([[-12, 0], [62, 0]]), [62, 0], [89, 1.5], [113, 6.5],                                   // Ratchadamnoen Klang, towards the monument
  ...ring(MON.e, MON.n, MON.r, 120, -120, -20),                                                       // clockwise round it
  [113, -34.5], [89, -29.5],
  // back down the far side of the median, past Khok Wua and on west; right into Chakrabongse; right into Khao San; right down
  // Tanao; left onto the avenue
  ...streets([[62, -28], [-60, -28, 220], [-290, -15, 28], [-290, 122, 26], [-60, 122, 24], [-60, 0, 28], [-12, 0]]),
].map(([e, n]) => P(e, n));

export default {
  id: 'khaosan',
  key: 'khaosan-v1',
  name: 'MONUMENT LOOP', place: 'KHAO SAN', thai: 'ข้าวสาร · ราชดำเนิน',
  music: 'khaosan',

  roads: {
    main: {
      name: 'monument-loop', closed: true, halfRoad: 7, sidewalk: 3, lanes: [-5.25, -1.75, 1.75, 5.25], oneWay: true,
      pts: ROUTE,
      // Khao San: a strip two lanes wide between the two corners
      widths: [[{ at: P(-262, 122) }, { at: P(-86, 122) }, 4.4, 20]],
    },
    ring: null,
    // Soi Rambutan: a tree-lined lane behind the temple, across the corner into Chakrabongse (leaves from the right-hand kerb)
    shortcuts: [{
      name: 'soi-rambutan', label: 'Soi Rambutan', from: P(-176, -23), to: P(-290, 62), side: 1, halfRoad: 3.4, sidewalk: 1.3, markIn: 'soiIn', markOut: 'soiOut',
      pts: [P(-190, -8), P(-208, 8), P(-228, 20), P(-250, 33), P(-270, 48)],
    }],
    cross: [
      { name: 'ratchadamnoen-east', mark: 'east', at: P(MON.e + MON.r, MON.n), left: 76, right: 0, halfRoad: 7.5, sidewalk: 3, heavy: true, cycle: 58 },
      { name: 'dinso', mark: 'dinso', at: P(MON.e, MON.n - MON.r), left: 62, right: 0, halfRoad: 4.8, cycle: 64 },
      { name: 'tanao-south', mark: 'khokwua', at: P(-60, -28), left: 66, right: 0, halfRoad: 5.2, cycle: 52 },
    ],
  },
  marks: {
    monIn: P(113, 6.5), monTop: P(MON.e, MON.n + MON.r), monOut: P(113, -34.5), medianEnd: P(-34, -28),
    templeA: P(-212, -19), templeB: P(-290, 46), chakra: P(-290, 60), khaoIn: P(-264, 122), khaoMid: P(-174, 122), khaoOut: P(-84, 122),
    tanao: P(-60, 64), avenueIn: P(-32, 0), busEnd: P(-128, -27),
  },
  race: {
    laps: 3, startAt: P(0, 0), startLat: 1.75, checkpoints: 8, par: 330,
    grid: [[9, -1.75], [6, 5.0], [3, -1.75], [-3, 5.0], [-6, -1.75]], gridPos: 4,
  },
  monument: { at: P(MON.e, MON.n), r: MON.r },

  rivals: {
    cands: [-5.25, -3.5, -1.75, 0, 1.75, 3.5, 5.25], candsSoi: [-1.5, 0, 1.5],
    kerb: 5, lineK: 3.5, lineKSoi: 1.2,
    soiLat: 3.5, soiExitLat: 1.75,
    finishLats: [-5.25, -1.75, 1.75, 5.25, -3.5],
  },

  traffic: {
    density: { race: 22, free: 32 },
    bikeSlots: [-3.5, -1.75, 0, 1.75, 3.5], bikeCentres: [1, 3], bikesMax: 12,
    kerbSlots: [0, 3], kerbSides: [-1],
    spawn: { car: [1, 2], bike: [2, 0, 4, 1, 3] },
    kerbBand: 5.4, turnBand: 5.3, stopLat: { bus: 5.55, taxi: 5.75 }, parkLat: 5.38, signLat: 7.45,
    // its own mix: tuk-tuks and taxis touting, songthaews, motorbikes; buses on Ratchadamnoen only
    pool: [[16, ['bike', 'bike']], [7, ['pink', 'taxi'], ['green', 'taxi']], [4, ['song', 'song']], [2, ['carSilver', 'car'], ['carWhite', 'car']], [3, ['bus', 'bus']]],
    tuks: 5,
    parked: {
      keys: ['bus', 'pink', 'green', 'bus', 'song', 'pink', 'carWhite', 'song', 'green', 'pink'],
      from: { start: 38 }, to: { mark: 'chakra', off: 0 }, step: [74, 44], sides: [-1],
      avoid: [{ at: { mark: 'monTop', off: 50 }, r: 95 }, { at: { mark: 'busEnd', off: -20 }, r: 70 }], // (nothing parked round the monument, nor at the buses' terminus)
      extra: [['pink', { start: -17 }, -1], ['song', { mark: 'tanao', off: 34 }, -1]],
      cross: ['green', 'carWhite'],
    },
    // Khao San: nobody hurries, people wander over wherever they like (two walkers' crossings with short phases)
    crossings: [{ cross: 'all', cycle: 56, t: 14, tStep: 19 }, { at: { mark: 'khaoMid', off: -46 }, cycle: 21, t: 4 }, { at: { mark: 'khaoMid', off: 44 }, cycle: 26, t: 15 }],
    zones: [{ from: { mark: 'khaoIn', off: -26 }, to: { mark: 'khaoOut', off: 6 }, vmax: 6.2 }],
    bendSpeed: 3.6,                    // m/s² across: the drivers slow for the corners (the other tracks have none this tight)
    busEnd: { at: { mark: 'busEnd' }, side: -1 }, // the buses' terminus: they pull in here and are put away once nobody is looking
    busFrom: { start: -14 },
    busStops: { from: { start: 30 }, to: { mark: 'busEnd', off: -70 }, gap: 150 },
    keepClear: [{ at: { mark: 'monTop' }, bus: 110, taxi: 100 }, { at: { mark: 'khaoMid' }, bus: 150, taxi: 120 }],
    soiBikes: 1, soiPeds: true,
  },

  // [road, where, metres across, risky?]
  pills: [
    ['main', { start: 60 }, -1.75], ['main', { mark: 'monTop', off: -6 }, 8.6, 1], ['main', { mark: 'east', off: 30 }, 8.6, 1], ['main', { mark: 'monOut', off: 40 }, 1.75],
    ['main', { mark: 'khokwua', off: 46 }, -5.25, 1],
    [0, 0.3, 0.8, 1], [0, 0.62, -0.8, 1],
    ['main', { mark: 'chakra', off: 12 }, -1.75],
    ['main', { mark: 'khaoMid', off: -62 }, -3.1, 1], ['main', { mark: 'khaoMid', off: 0 }, 3.1, 1], ['main', { mark: 'khaoMid', off: 58 }, -3.1, 1],
    ['main', { mark: 'tanao', off: 0 }, 1.75],
  ],
  pillDodge: 3.5,

  district: {
    builder: 'khaosan',               // src/districts/khaosan.js
    loading: 'กำลังสร้างข้าวสาร · BUILDING KHAO SAN…',
    fog: { color: 0x241030, density: 0.0056 }, background: 0x07051a,
    probeAt: { start: 40 },
  },
};

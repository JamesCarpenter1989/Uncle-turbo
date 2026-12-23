// tracks/yaowarat.js — "Dragon Gold Run": Yaowarat Road, from the Chinatown Gate on Odeon Circle to Saphan Han.
// A TRACK DESCRIPTION (stage 6): plain data. track.js builds the route from `roads` / `race` / `marks`; traffic.js, rivals.js,
// yaba.js, score.js, hud.js and the city builder (`district`) read the rest. Places are "refs" (track.sOf): metres along the
// main road, or { mark, off } | { z, off } | { start: off } | { finish: off } | { cross: i, off }.
//
// The shape: Odeon Circle + the Chinatown Gate, then Yaowarat's "dragon" west: a long belly to the left, back to
// the right, and a last left-hander down to Saphan Han. Phadung Dao (Soi Texas) cuts straight across the belly.
// Distances are compressed (the real road is ~1.5 km; this is ~1.4 km of driving), the order of things is real:
// gate -> Soi Texas -> Plaeng Nam -> Mangkon -> Ratchawong -> Chakkrawat / Saphan Han.
export default {
  id: 'yaowarat',
  key: 'yaowarat-v1',                 // storage: ut-best-<key>, ut-bestscore-<key>, ut-bestpos-<key>
  name: 'DRAGON GOLD RUN', place: 'YAOWARAT', thai: 'เยาวราช',
  music: 'race',                      // assets/music/<name>.mp3 when it is listed in tracks.json

  roads: {
    // one-way, four lanes
    main: {
      name: 'yaowarat', halfRoad: 7, sidewalk: 3, lanes: [-5.25, -1.75, 1.75, 5.25], oneWay: true, capStart: true, capEnd: true,
      pts: [[0, 48], [0, 0], [0, -80], [-4, -160], [-24, -262], [-70, -380], [-118, -470], [-134, -545], [-122, -625], [-80, -720], [-30, -800],
        [5, -870], [22, -950], [14, -1040], [-12, -1120], [-45, -1200], [-72, -1290], [-88, -1372]],
    },
    // Odeon Circle: the roundabout the gate stands in
    ring: { name: 'odeon', circle: { x: 0, z: -40, r: 14 }, halfRoad: 13, sidewalk: 3, lanes: [-6, 0, 6] },
    // Phadung Dao / Soi Texas: the narrow seafood lane that cuts across the belly (leaves from the right-hand side)
    shortcuts: [{
      name: 'soi-texas', label: 'Soi Texas', fromZ: -262, toZ: -826, side: 1, halfRoad: 3.4, sidewalk: 1.3, markIn: 'soiTexas', markOut: 'soiEnd',
      pts: [[2, -293], [12, -340], [14, -420], [10, -520], [2, -620], [-8, -700], [-10, -760]],
    }],
    // crossing roads: short, closed off by buildings after a block
    cross: [
      { name: 'plaeng-nam', mark: 'plaengNam', z: -545, left: 78, right: 0, halfRoad: 4.6 },
      { name: 'mangkon', mark: 'mangkon', z: -912, left: 72, right: 72, halfRoad: 5 },
      { name: 'ratchawong', mark: 'ratchawong', z: -1082, left: 84, right: 84, halfRoad: 6.4 },
    ],
  },
  marks: { gate: -40 },               // named places, by their z on the main road (shortcuts and crossing roads add theirs)
  race: {
    startZ: 0, finishZ: -1290, start: { x: 0, z: 0, heading: 0 }, checkpoints: 12,
    par: 150,                         // s: the time bonus counts down from here (score.js)
    // the grid: [metres ahead of the player's start, metres across]; the player is `gridPos`-th
    grid: [[9, -3.0], [6, 3.0], [3, -3.0], [-3, 3.0], [-6, -3.0]], gridPos: 4,
  },

  // ---- the rivals' lines (rivals.js) ----
  rivals: {
    cands: [-5.25, -3.5, -1.75, 0, 1.75, 3.5, 5.25], candsSoi: [-1.5, 0, 1.5],
    kerb: 5,                          // |lat| beyond this is a kerb lane (things pull out, things are parked)
    lineK: 3.5, lineKSoi: 1.2,        // how far off the centre the racing line goes on the bends
    soiLat: 3.5,                      // where the fork into the shortcut is taken from
    soiExitLat: 1.75,                 // the lane it comes back out into
    finishLats: [-5.25, 5.25, -1.75, 1.75, 3.5],
  },

  // ---- traffic (traffic.js) ----
  traffic: {
    density: { race: 25, free: 36 },
    bikeSlots: [-3.5, -1.75, 0, 1.75, 3.5], bikeCentres: [1, 3], bikesMax: 12,
    kerbSlots: [0, 3], kerbSides: [1, -1],
    spawn: { car: [1, 2], bike: [2, 0, 4, 1, 3] },
    kerbBand: 5.4, turnBand: 5.3, stopLat: { bus: 5.55, taxi: 5.75 }, parkLat: 5.38, signLat: 7.45,
    // the fleet: [how many, [model, kind]...] made in this order (interleaved within a row)
    pool: [[18, ['bike', 'bike']], [5, ['pink', 'taxi'], ['green', 'taxi']], [3, ['carSilver', 'car'], ['carWhite', 'car'], ['song', 'song']], [2, ['carBlue', 'car']], [3, ['bus', 'bus']]],
    tuks: 3,
    parked: {
      keys: ['pink', 'bus', 'song', 'carSilver', 'green', 'song', 'carBlue', 'bus', 'green', 'carWhite', 'song', 'green', 'bus', 'pink'],
      from: { start: 62 }, to: { finish: -30 }, step: [78, 40],
      extra: [['pink', { start: -19 }, -1], ['song', { start: -3 }, 1]],
      ring: ['pink', 'green', 'bike', 'bike', 'bike', 'song', 'pink', 'carSilver', 'bike', 'bike', 'green', 'song'],
      cross: ['carWhite', 'green'],
    },
    // red-light phases, in this order: a zebra away from a junction, or `cross: 'all'` = one per crossing road
    crossings: [{ at: { mark: 'soiTexas', off: -16 }, cycle: 46, t: 20 }, { cross: 'all', cycle: 40, t: 8, tStep: 13 }, { at: { finish: -60 }, cycle: 44, t: 30 }],
    busStops: { from: { start: 130 }, to: { finish: -60 }, gap: 230 },
    keepClear: [{ at: { mark: 'gate' }, bus: 60, taxi: 50 }], // no kerb stops round the gate
    soiBikes: 4, soiPeds: true,
    endMargin: 34,                    // the road ends this far before the end of the spline
  },

  // ---- Yaba pills (yaba.js): [road ('main' | shortcut index), where, metres across, risky?] ----
  pills: [
    ['main', { start: 118 }, 0], ['main', { mark: 'soiTexas', off: -46 }, -3.5],
    [0, 0.22, 0.9, 1], [0, 0.52, -1.0, 1], [0, 0.82, 0.6, 1],
    ['main', { mark: 'soiTexas', off: 150 }, 3.5], ['main', { mark: 'plaengNam', off: 2 }, -1.75, 1], ['main', { mark: 'soiEnd', off: -118 }, 0, 1],
    ['main', { mark: 'mangkon', off: 1 }, 1.75, 1], ['main', { mark: 'mangkon', off: 86 }, -5.0, 1], ['main', { mark: 'ratchawong', off: 1 }, 0, 1],
    ['main', { mark: 'ratchawong', off: 66 }, 3.5], ['main', { finish: -60 }, -1.75, 1],
  ],
  pillDodge: 3.5,                     // a pill that would sit in a parked car moves this far across

  // ---- the district (city.js: the dressing recipe) ----
  district: {
    builder: 'yaowarat',              // src/city.js dresses this one itself (the approved stage 2-5 street)
    loading: 'กำลังสร้างเยาวราช · BUILDING YAOWARAT…',
    fog: { color: 0x220b30, density: 0.0056 }, background: 0x07051a,
    probeAt: { start: 64 },
  },
};

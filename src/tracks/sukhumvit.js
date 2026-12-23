// tracks/sukhumvit.js — "Skytrain Sprint": Sukhumvit Road, from Nana station east to the Asok junction.
// A TRACK DESCRIPTION (see yaowarat.js for the format). What is different here:
//   * the main road is TWO-WAY: Thailand drives on the left, so the race runs down the left-hand side (lanes at negative
//     offsets) and the oncoming traffic comes up the right-hand side, the far side of a median (`median`).
//   * the Skytrain viaduct stands on that median: a row of concrete pillars. Where the median OPENS (`median.openings`) there
//     is no barrier between the pillars: slalom through to the oncoming lanes (pills over there) and back.
//   * a neon bar soi (Soi Rodeo) cuts the inside of the road's long right-hand bow: the shortcut, from the left kerb.
// Distances are compressed and the bow is exaggerated (the real road is nearly straight); the order of things is real:
// Nana station -> the sois -> Asok station -> the Asok junction (Terminal-style mall on the corner) -> the finish.
export default {
  id: 'sukhumvit',
  key: 'sukhumvit-v1',
  name: 'SKYTRAIN SPRINT', place: 'SUKHUMVIT', thai: 'ถนนสุขุมวิท',
  music: 'sukhumvit',

  roads: {
    // two-way: three lanes each way either side of the median. `lanes` = the race's own side; the far side mirrors them.
    main: {
      name: 'sukhumvit', halfRoad: 12, sidewalk: 3.5, lanes: [-10.25, -6.75, -3.25], oneWay: true, twoWay: true, capStart: true, capEnd: true,
      pts: [[0, 70], [0, 0], [0, -110], [10, -200], [52, -296], [108, -386], [146, -486], [150, -596], [122, -700], [70, -790], [20, -875], [0, -980],
        [0, -1100], [0, -1230], [0, -1330], [0, -1420], [0, -1504]],
    },
    ring: null,
    // Soi Rodeo: a narrow lane of neon bars, straight across the inside of the bow (leaves from the left-hand kerb)
    shortcuts: [{
      name: 'soi-rodeo', label: 'Soi Rodeo', fromZ: -226, toZ: -884, side: -1, halfRoad: 3.4, sidewalk: 1.3, markIn: 'soiIn', markOut: 'soiOut',
      pts: [[-7, -258], [-10, -320], [-9, -420], [-8, -540], [-6, -660], [-2, -760], [6, -836]],
    }],
    cross: [
      { name: 'soi-11', mark: 'soi11', z: -118, left: 74, right: 0, halfRoad: 4.4, cycle: 52 },
      { name: 'soi-19', mark: 'soi19', z: -1030, left: 74, right: 0, halfRoad: 4.4, cycle: 48 },
      { name: 'asok', mark: 'asok', z: -1236, left: 92, right: 92, halfRoad: 8.5, sidewalk: 3, heavy: true, cycle: 30 },
    ],
  },
  marks: { nana: -8, asokStation: -1126 },
  race: {
    startZ: 0, finishZ: -1302, startLat: -6.75, checkpoints: 12, par: 140,
    grid: [[9, -9.6], [6, -3.9], [3, -9.6], [-3, -3.9], [-6, -9.6]], gridPos: 4,
  },
  // the median the viaduct stands on. Pillars every `pitch` m; a barrier between them except in the openings ([where, metres]).
  median: {
    half: 1.5, pitch: 22,
    openings: [[{ z: -40 }, 64], [{ z: -330 }, 92], [{ z: -520 }, 92], [{ z: -700 }, 86], [{ z: -935 }, 64], [{ z: -1090 }, 60]],
  },

  rivals: {
    cands: [-10.25, -8.5, -6.75, -5, -3.25], candsSoi: [-1.5, 0, 1.5],
    kerb: 9.6, lineMid: -6.75, lineK: 3.2, lineKSoi: 1.2,
    soiLat: -10.25, soiExitLat: -6.75,
    finishLats: [-10.25, -10.25, -10.25, -10.25, -10.25], // past the flag they pull in to the kerb, nose to tail (three lanes: the traffic must get by)
    latMin: -11.15, latMax: -2.5,
  },

  traffic: {
    density: { race: 17, free: 24 }, opp: { race: 13, free: 16 },
    bikeSlots: [-8.5, -6.75, -5, -3.25], bikeCentres: [1, 3], bikesMax: 12,
    kerbSlots: [0], kerbSides: [-1],
    spawn: { car: [1, 2], bike: [0, 2, 1, 3] },
    kerbBand: 10.4, turnBand: 10.3, stopLat: { bus: 10.55, taxi: 10.75 }, parkLat: 10.38, signLat: 12.45,
    pool: [[18, ['bike', 'bike']], [7, ['pink', 'taxi'], ['green', 'taxi']], [4, ['carSilver', 'car'], ['carWhite', 'car']], [3, ['carBlue', 'car']], [4, ['bus', 'bus']], [2, ['song', 'song']]],
    tuks: 2,
    parked: {
      keys: ['green', 'carSilver', 'pink', 'bus', 'carWhite', 'green', 'carBlue', 'pink', 'bus', 'carSilver', 'green', 'pink'],
      from: { start: 78 }, to: { finish: -110 }, step: [84, 40],
      extra: [['pink', { start: -22 }, -1], ['green', { start: -30 }, 1]],
      cross: ['carWhite', 'green'],
    },
    crossings: [{ cross: 'all', cycle: 44, t: 10, tStep: 17 }],
    busStops: { from: { start: 150 }, to: { finish: -150 }, gap: 250 },
    keepClear: [{ at: { mark: 'nana' }, bus: 70, taxi: 50 }, { at: { mark: 'asokStation' }, bus: 60, taxi: 30 }],
    soiBikes: 3, soiPeds: true,
    endMargin: 34,
  },

  // [road, where, metres across, risky?]: + offsets = among the oncoming traffic, 0 = under the viaduct between two pillars
  pills: [
    ['main', { start: 96 }, -6.75], ['main', { z: -62 }, 0, 1], ['main', { z: -190 }, -3.25],
    [0, 0.2, 0.8, 1], [0, 0.5, -0.9, 1], [0, 0.8, 0.6, 1],
    ['main', { z: -330 }, 3.25, 1], ['main', { z: -376 }, 0, 1], ['main', { z: -520 }, 6.75, 1], ['main', { z: -566 }, 0, 1],
    ['main', { z: -640 }, -8.5], ['main', { z: -706 }, 3.25, 1], ['main', { z: -935 }, 0, 1],
    ['main', { z: -1090 }, 5, 1], ['main', { mark: 'asok', off: 0 }, -5, 1], ['main', { finish: -46 }, -8.5],
  ],

  district: {
    builder: 'sukhumvit',             // src/districts/sukhumvit.js
    loading: 'กำลังสร้างสุขุมวิท · BUILDING SUKHUMVIT…',
    fog: { color: 0x1c0c34, density: 0.0054 }, background: 0x06051c,
    probeAt: { start: 90 },
    stations: [{ mark: 'nana', name: 'nana', len: 86 }, { mark: 'asokStation', name: 'asok', len: 86 }],
    viaduct: { y: 12.6, width: 9.4 },
    train: { speed: 27, cars: 4 },
  },
};

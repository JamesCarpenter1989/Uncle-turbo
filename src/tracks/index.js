// tracks/index.js — STAGE 6: the list of tracks (what the track select shows), and how each one's description is loaded.
// A track's own code and art are only fetched when it is chosen (dynamic import): the first screen costs what it always did.
export const TRACKS = [
  { n: 1, id: 'yaowarat', key: 'yaowarat-v1', playable: true, css: '#ffcf3a', name: 'DRAGON GOLD RUN', place: 'YAOWARAT', thai: 'เยาวราช',
    tagline: 'Chinatown Gate → Saphan Han · gold shops, dragons, the Soi Texas shortcut' },
  { n: 2, id: 'sukhumvit', key: 'sukhumvit-v1', playable: true, css: '#19e3ff', name: 'SKYTRAIN SPRINT', place: 'SUKHUMVIT', thai: 'ถนนสุขุมวิท',
    tagline: 'Nana → Asok · slalom the BTS pillars, oncoming traffic, the neon soi' },
  { n: 3, id: 'khaosan', key: 'khaosan-v1', playable: true, css: '#ff2e88', name: 'MONUMENT LOOP', place: 'KHAO SAN', thai: 'ข้าวสาร',
    tagline: 'A lap race · Democracy Monument roundabout, the Khao San strip, the temple soi',
    // v1.0: the player picks the laps on the card. `lapBase` = what the track's par and its first best times were for (they keep their keys).
    lapChoice: [1, 2, 3], lapDefault: 2, lapBase: 3 },
  { n: 4, id: 'rama8', key: 'rama8-v1', playable: false, css: '#ffa23a', name: 'GOLDEN BRIDGE', place: 'RAMA VIII', thai: 'สะพานพระราม ๘',
    tagline: 'Over the river on the golden cable-stayed bridge' },
  { n: 5, id: 'victory', key: 'victory-v1', playable: false, css: '#3dff8a', name: 'VICTORY CIRCLE', place: 'VICTORY MONUMENT', thai: 'อนุสาวรีย์ชัยฯ',
    tagline: 'The big roundabout: vans, buses and no mercy' },
];

/** -> { desc, district }: the track description, and (for every track but Yaowarat) the function that makes its district module. */
export async function loadTrackDef(id) {
  if (id === 'sukhumvit') {
    const [d, m] = await Promise.all([import('./sukhumvit.js'), import('../districts/sukhumvit.js')]);
    return { desc: d.default, district: m.createDistrict };
  }
  if (id === 'khaosan') {
    const [d, m] = await Promise.all([import('./khaosan.js'), import('../districts/khaosan.js')]);
    return { desc: d.default, district: m.createDistrict };
  }
  return { desc: (await import('./yaowarat.js')).default, district: null };
}

export const SHOP = 'Maple & Blade';
export const OPEN = 9 * 60, CLOSE = 18 * 60, STEP = 30;
export const SERVICES = [
  { id: 'cut',   name: 'Classic cut',     dur: 30, price: 28, note: 'Scissors or clippers, neck shave' },
  { id: 'fade',  name: 'Skin fade',       dur: 45, price: 35, note: 'Tight blend, styled finish' },
  { id: 'beard', name: 'Beard trim',      dur: 30, price: 18, note: 'Shape, line-up, oil' },
  { id: 'combo', name: 'Cut and beard',   dur: 60, price: 48, note: 'The full tidy-up' },
  { id: 'shave', name: 'Hot towel shave', dur: 30, price: 30, note: 'Straight razor, warm towels' },
];
export const BARBERS = [
  { id: 'marco', name: 'Marco', role: 'Fades and classic cuts', tint: '#E6F6EC' },
  { id: 'dana',  name: 'Dana',  role: 'Beards and shaves',      tint: '#FBEFD5' },
  { id: 'eli',   name: 'Eli',   role: 'Long hair and styling',  tint: '#ECE9E3' },
];
const NAMES = ['Alex','Sam','Jordan','Chris','Luca','Nico','Mateo','Theo','Ben','Omar','Kai','Leo','Noah','Ravi','Tom','Jay'];

export const pad = n => String(n).padStart(2, '0');
export const dateKey = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const parseKey = k => { const [y, m, d] = k.split('-').map(Number); return new Date(y, m - 1, d); };
export const fmtTime = m => { const h = Math.floor(m / 60), mm = m % 60; return `${h % 12 || 12}:${pad(mm)} ${h < 12 ? 'AM' : 'PM'}`; };
export const money = n => '$' + n;
export const isClosed = key => parseKey(key).getDay() === 0;
export const nextDays = (n = 14) => Array.from({ length: n }, (_, i) => { const d = new Date(); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() + i); return dateKey(d); });
export const nowMinutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes(); };

function rng(seed) { let a = 0; for (const c of seed) a = (a * 31 + c.charCodeAt(0)) | 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }

export function seedDay(key) {
  if (isClosed(key)) return [];
  const out = [], r = rng(key);
  for (const b of BARBERS) {
    let t = OPEN + (r() < .5 ? 0 : STEP);
    while (t < CLOSE) {
      if (r() < .36) {
        const s = SERVICES[Math.floor(r() * SERVICES.length)];
        if (t + s.dur <= CLOSE) {
          out.push({ id: `s-${key}-${b.id}-${t}`, type: 'booking', barber: b.id, date: key, start: t, dur: s.dur, service: s.id, name: NAMES[Math.floor(r() * NAMES.length)], price: s.price, demo: true });
          t += Math.ceil(s.dur / STEP) * STEP; continue;
        }
      }
      t += STEP;
    }
  }
  return out;
}

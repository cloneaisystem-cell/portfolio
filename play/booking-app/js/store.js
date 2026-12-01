import { seedDay, SERVICES } from './data.js';
const KEY = 'chair-demo-v1';
let state = read();
function read() { try { const s = JSON.parse(localStorage.getItem(KEY)); if (s && Array.isArray(s.items)) return s; } catch {} return { items: [], seeded: [] }; }
function write() { try { localStorage.setItem(KEY, JSON.stringify(state)); } catch {} }
export function reload() { state = read(); }
export function ensureDay(key) {
  if (state.seeded.includes(key)) return;
  state.seeded.push(key); state.items.push(...seedDay(key)); write();
}
export const dayItems = (key, barber) => { ensureDay(key); return state.items.filter(i => i.date === key && (!barber || i.barber === barber)); };
const overlaps = (i, s, d) => s < i.start + i.dur && i.start < s + d;
export const isTaken = (barber, key, start, dur) => dayItems(key, barber).some(i => overlaps(i, start, dur));
export function book({ barber, date, start, service, name }) {
  const s = SERVICES.find(x => x.id === service);
  if (isTaken(barber, date, start, s.dur)) return null;
  const item = { id: 'b-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: 'booking', barber, date, start, dur: s.dur, service, name, price: s.price };
  state.items.push(item); write(); return item;
}
export function block(barber, date, start) {
  if (isTaken(barber, date, start, 30)) return;
  state.items.push({ id: 'k-' + Date.now().toString(36), type: 'block', barber, date, start, dur: 30 }); write();
}
export function remove(id) { state.items = state.items.filter(i => i.id !== id); write(); }
export function reset() { state = { items: [], seeded: [] }; write(); }

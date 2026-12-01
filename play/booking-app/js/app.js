import { SERVICES, BARBERS, OPEN, CLOSE, STEP, nextDays, parseKey, fmtTime, money, isClosed, nowMinutes, dateKey, pad } from './data.js';
import * as store from './store.js';

const $ = s => document.querySelector(s);
const main = $('#main'), bar = $('#bar'), barSum = $('#bar-sum'), nextBtn = $('#next'), backBtn = $('#back'), toastEl = $('#toast');
const DAYS = nextDays(14);
const svc = id => SERVICES.find(s => s.id === id);
const bar_ = id => BARBERS.find(b => b.id === id);
const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const longDate = k => { const d = parseKey(k); return `${WD[d.getDay()]}, ${MO[d.getMonth()]} ${d.getDate()}`; };
const firstOpen = () => DAYS.find(d => !isClosed(d));

const S = {
  mode: 'client', step: 1,
  service: null, barber: null, date: firstOpen(), time: null, name: '', done: null,
  oDate: DAYS[0], oBarber: BARBERS[0].id,
};
const TITLES = ['Service', 'Barber', 'Day and time', 'Your name'];

let toastTimer;
function toast(msg) { toastEl.textContent = msg; toastEl.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => toastEl.classList.remove('on'), 2600); }

const initials = b => b.name[0];
const avatar = b => `<span class="avatar" style="background:${b.tint}" aria-hidden="true">${initials(b)}</span>`;

/* ---------- client ---------- */
function progress() {
  return `<div class="progress"><div class="progress-top"><span>Step ${S.step} of 4</span><span>${TITLES[S.step - 1]}</span></div><div class="progress-bar" aria-hidden="true"><i style="--p:${S.step / 4}"></i></div></div>`;
}
function slotsFor(barber, date, dur) {
  const out = [], today = date === dateKey(new Date());
  for (let t = OPEN; t + dur <= CLOSE; t += STEP) {
    const past = today && t <= nowMinutes();
    out.push({ t, off: past || store.isTaken(barber, date, t, dur) });
  }
  return out;
}
function viewClient() {
  if (S.done) return viewDone();
  const s = svc(S.service), b = bar_(S.barber);
  let h = progress();
  if (S.step === 1) {
    h += `<h1 class="title" tabindex="-1">Pick a service</h1><p class="sub">Prices and times are fixed. Pay in the shop.</p><div class="list list--2">` +
      SERVICES.map(x => `<button type="button" class="opt" data-service="${x.id}" aria-pressed="${S.service === x.id}"><span class="opt-main"><span class="opt-name">${x.name}</span><span class="opt-note">${x.note}</span></span><span class="opt-side"><b>${money(x.price)}</b>${x.dur} min</span></button>`).join('') + '</div>';
  } else if (S.step === 2) {
    h += `<h1 class="title" tabindex="-1">Choose your barber</h1><p class="sub">${s.name}, ${s.dur} min.</p><div class="list list--3">` +
      BARBERS.map(x => `<button type="button" class="opt" data-barber="${x.id}" aria-pressed="${S.barber === x.id}">${avatar(x)}<span class="opt-main"><span class="opt-name">${x.name}</span><span class="opt-note">${x.role}</span></span></button>`).join('') + '</div>';
  } else if (S.step === 3) {
    const slots = slotsFor(S.barber, S.date, s.dur);
    const free = slots.filter(x => !x.off).length;
    h += `<h1 class="title" tabindex="-1">Pick a day and time</h1><p class="sub">With ${b.name}. Struck-through times are taken.</p>
      <div class="days" role="group" aria-label="Day">` + DAYS.map(d => { const dt = parseKey(d), c = isClosed(d); return `<button type="button" class="day" data-date="${d}" aria-pressed="${S.date === d}" ${c ? 'disabled' : ''} aria-label="${longDate(d)}${c ? ', closed' : ''}"><small>${WD[dt.getDay()]}</small><b>${dt.getDate()}</b></button>`; }).join('') + `</div>
      <div class="label">${longDate(S.date)}<span>${free} free</span></div>` +
      (free ? `<div class="slots" role="group" aria-label="Time">` + slots.map(x => `<button type="button" class="slot" data-time="${x.t}" aria-pressed="${S.time === x.t}" ${x.off ? 'disabled' : ''}>${fmtTime(x.t)}</button>`).join('') + '</div>' : `<div class="empty">Fully booked this day. Try another day.</div>`);
  } else {
    h += `<h1 class="title" tabindex="-1">Almost done</h1><p class="sub">Only your first name. Nothing leaves this device.</p>
      <div class="field"><label for="name">First name</label><input id="name" name="given-name" autocomplete="given-name" maxlength="30" value="${esc(S.name)}" placeholder="e.g. Sam" enterkeyhint="done"><p class="hint">The barber sees this on the schedule.</p></div>` + summaryCard();
  }
  return h;
}
function summaryCard() {
  const s = svc(S.service), b = bar_(S.barber);
  return `<div class="card"><div class="row"><span>Service</span><b>${s.name}</b></div><div class="row"><span>Barber</span><b>${b.name}</b></div><div class="row"><span>When</span><b>${longDate(S.date)}, ${fmtTime(S.time)}</b></div><div class="row"><span>Length</span><b>${s.dur} min</b></div><div class="row"><span>Price</span><b>${money(s.price)}</b></div></div>`;
}
function viewDone() {
  const d = S.done, s = svc(d.service), b = bar_(d.barber);
  return `<div class="done"><div class="check"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg></div><h1 class="title" tabindex="-1">You're booked, ${esc(d.name)}</h1><p class="sub">See you at ${fmtTime(d.start)} on ${longDate(d.date)}. This is a demo, so no real booking was made.</p></div>
    <div class="card"><div class="row"><span>Service</span><b>${s.name}</b></div><div class="row"><span>Barber</span><b>${b.name}</b></div><div class="row"><span>When</span><b>${longDate(d.date)}, ${fmtTime(d.start)}</b></div><div class="row"><span>Price</span><b>${money(d.price)}</b></div></div>
    <div class="stack"><button type="button" class="btn btn--go" data-act="ics">Add to calendar</button><button type="button" class="btn btn--ghost" data-act="again">Book another</button></div>`;
}

function icsFor(d) {
  const s = svc(d.service), b = bar_(d.barber), day = d.date.replace(/-/g, '');
  const at = m => `${day}T${pad(Math.floor(m / 60))}${pad(m % 60)}00`;
  const now = new Date(), stamp = `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}T${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}Z`;
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Chair demo//EN', 'CALSCALE:GREGORIAN', 'BEGIN:VEVENT', `UID:${d.id}@chair-demo`, `DTSTAMP:${stamp}`, `DTSTART:${at(d.start)}`, `DTEND:${at(d.start + d.dur)}`,
    `SUMMARY:${s.name} with ${b.name} (Maple & Blade demo)`, 'DESCRIPTION:Demo booking. No real appointment.', 'LOCATION:Maple & Blade (demo)', 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
}
function downloadIcs(d) {
  const url = URL.createObjectURL(new Blob([icsFor(d)], { type: 'text/calendar' }));
  const a = Object.assign(document.createElement('a'), { href: url, download: 'haircut-booking.ics' });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(url), 1000);
  toast('Calendar file downloaded');
}

function canNext() {
  return (S.step === 1 && S.service) || (S.step === 2 && S.barber) || (S.step === 3 && S.time != null) || (S.step === 4 && S.name.trim().length > 0);
}
function updateBar() {
  const show = S.mode === 'client' && !S.done;
  bar.hidden = !show;
  if (!show) return;
  const s = svc(S.service), b = bar_(S.barber);
  const when = S.time != null && S.step > 2 ? `${WD[parseKey(S.date).getDay()]} ${fmtTime(S.time)} · ` : '';
  const who = [s && s.name, b && b.name].filter(Boolean).join(' · ');
  barSum.innerHTML = who ? `<b>${who}</b>${when}${money(s.price)} · ${s.dur} min` : 'Nothing selected yet';
  backBtn.hidden = S.step === 1;
  nextBtn.textContent = S.step === 4 ? 'Confirm booking' : 'Continue';
  nextBtn.disabled = !canNext();
}

/* ---------- owner ---------- */
function viewOwner() {
  const date = S.oDate, closed = isClosed(date);
  const items = closed ? [] : store.dayItems(date);
  const bookings = items.filter(i => i.type === 'booking');
  const revenue = bookings.reduce((a, i) => a + i.price, 0);
  let h = `<h1 class="title" tabindex="-1">Owner view</h1><p class="sub">${longDate(date)}${date === DAYS[0] ? ' (today)' : ''}. Cancel a booking or block a slot.</p>
    <div class="days" role="group" aria-label="Day">` + DAYS.map(d => { const dt = parseKey(d), c = isClosed(d); return `<button type="button" class="day" data-odate="${d}" aria-pressed="${S.oDate === d}" ${c ? 'disabled' : ''} aria-label="${longDate(d)}${c ? ', closed' : ''}"><small>${WD[dt.getDay()]}</small><b>${dt.getDate()}</b></button>`; }).join('') + '</div>';
  if (closed) return h + '<div class="closed">Closed on Sundays.</div>' + resetBtn();
  h += `<div class="stats"><div class="stat"><small>Bookings</small><b>${bookings.length}</b></div><div class="stat"><small>Expected revenue</small><b>${money(revenue)}</b></div></div>
    <div class="tabs" role="group" aria-label="Barber">` + BARBERS.map(b => `<button type="button" class="tab" data-obarber="${b.id}" aria-pressed="${S.oBarber === b.id}">${avatar(b)}${b.name}</button>`).join('') + '</div><div class="cols">';
  for (const b of BARBERS) {
    const mine = items.filter(i => i.barber === b.id);
    h += `<section class="col ${S.oBarber === b.id ? 'on' : ''}" aria-label="${b.name}'s schedule"><h3>${avatar(b)}${b.name}</h3><div class="tl">`;
    for (let t = OPEN; t < CLOSE; t += STEP) {
      const starts = mine.find(i => i.start === t);
      const covered = mine.some(i => i.start < t && t < i.start + i.dur);
      if (covered) continue;
      const span = starts ? Math.max(1, Math.ceil(starts.dur / STEP)) : 1;
      let cell;
      if (starts && starts.type === 'booking') {
        const s = svc(starts.service);
        cell = `<div class="cell cell--book" style="min-height:${span * 52 + (span - 1) * 4}px"><div><b>${esc(starts.name)}</b><small>${s.name} · ${starts.dur} min · ${money(starts.price)}</small></div><button type="button" class="btn btn--sm btn--danger" data-cancel="${starts.id}" aria-label="Cancel ${esc(starts.name)}'s booking">Cancel</button></div>`;
      } else if (starts) {
        cell = `<div class="cell cell--block"><b>Blocked</b><button type="button" class="btn btn--sm btn--ghost" data-unblock="${starts.id}">Unblock</button></div>`;
      } else {
        const past = date === DAYS[0] && t + STEP <= nowMinutes();
        cell = `<div class="cell cell--free"><span>Free</span>${past ? '' : `<button type="button" class="btn btn--sm btn--ghost" data-block="${b.id}|${t}" aria-label="Block ${fmtTime(t)} for ${b.name}">Block</button>`}</div>`;
      }
      h += `<div class="t"><time>${fmtTime(t)}</time>${cell}</div>`;
    }
    h += '</div></section>';
  }
  return h + '</div>' + resetBtn();
}
const resetBtn = () => '<div class="reset"><button type="button" data-act="reset">Reset demo data</button></div>';

/* ---------- render + events ---------- */
function render(focus = true) {
  document.body.dataset.mode = S.mode;
  document.querySelectorAll('.mode-btn').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.mode === S.mode)));
  const keepScroll = !focus;
  const y = window.scrollY, dayStrip = document.querySelector('.days')?.scrollLeft || 0;
  main.innerHTML = `<div class="view ${focus ? 'enter' : ''}">${S.mode === 'client' ? viewClient() : viewOwner()}</div>`;
  const strip = document.querySelector('.days'); if (strip) { strip.scrollLeft = dayStrip; const on = strip.querySelector('[aria-pressed="true"]'); if (focus && on && !dayStrip) on.scrollIntoView({ inline: 'nearest', block: 'nearest' }); }
  if (keepScroll) window.scrollTo(0, y);
  else { window.scrollTo(0, 0); main.querySelector('.title')?.focus({ preventScroll: true }); }
  updateBar();
}
function goStep(n) { S.step = n; render(); }

main.addEventListener('click', e => {
  const t = e.target.closest('button'); if (!t) return;
  const d = t.dataset;
  if (d.service) { if (S.service !== d.service) { S.service = d.service; S.time = null; } render(false); }
  else if (d.barber) { if (S.barber !== d.barber) { S.barber = d.barber; S.time = null; } render(false); }
  else if (d.date) { S.date = d.date; S.time = null; render(false); }
  else if (d.time) { S.time = Number(d.time); render(false); }
  else if (d.odate) { S.oDate = d.odate; render(false); }
  else if (d.obarber) { S.oBarber = d.obarber; render(false); }
  else if (d.block) { const [b, s] = d.block.split('|'); store.block(b, S.oDate, Number(s)); toast('Slot blocked'); render(false); }
  else if (d.unblock) { store.remove(d.unblock); toast('Slot is free again'); render(false); }
  else if (d.cancel) {
    if (!t.dataset.armed) { t.dataset.armed = '1'; t.textContent = 'Sure?'; setTimeout(() => { if (t.isConnected) { delete t.dataset.armed; t.textContent = 'Cancel'; } }, 3000); }
    else { store.remove(d.cancel); toast('Booking cancelled'); render(false); }
  }
  else if (d.act === 'ics') downloadIcs(S.done);
  else if (d.act === 'again') { Object.assign(S, { step: 1, service: null, barber: null, time: null, name: '', done: null, date: firstOpen() }); render(); }
  else if (d.act === 'reset') { store.reset(); toast('Demo data reset'); render(false); }
});
main.addEventListener('input', e => { if (e.target.id === 'name') { S.name = e.target.value; updateBar(); } });
main.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.id === 'name' && canNext()) { e.preventDefault(); next(); } });

function next() {
  if (!canNext()) return;
  if (S.step < 4) return goStep(S.step + 1);
  const item = store.book({ barber: S.barber, date: S.date, start: S.time, service: S.service, name: S.name.trim() });
  if (!item) { S.time = null; toast('Sorry, that time was just taken. Pick another.'); return goStep(3); }
  S.done = item; render();
}
nextBtn.addEventListener('click', next);
backBtn.addEventListener('click', () => S.step > 1 && goStep(S.step - 1));
document.querySelectorAll('.mode-btn').forEach(b => b.addEventListener('click', () => { if (S.mode === b.dataset.mode) return; S.mode = b.dataset.mode; render(); }));
window.addEventListener('storage', e => { if (e.key === 'chair-demo-v1') { store.reload(); render(false); } });

render(false);

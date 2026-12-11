'use strict';

const macroFields = [['protein', 'Protein'], ['carbs', 'Carbs'], ['fat', 'Fat']];
const dayFormatter = new Intl.DateTimeFormat(undefined, {weekday:'long', month:'long', day:'numeric', year:'numeric'});
const monthFormatter = new Intl.DateTimeFormat(undefined, {month:'long', year:'numeric'});
const shortMonth = new Intl.DateTimeFormat(undefined, {month:'long'});
let selectedDay = null;
let calendarMonth = null;

function foodNumber(value) {
  if (typeof value !== 'number' && (typeof value !== 'string' || !value.trim())) return null;
  const number = Number(value);
  return Number.isFinite(number) && number >= 0 ? number : null;
}

function readMacros(readValue) {
  return Object.fromEntries(macroFields.map(([key]) => [key, foodNumber(readValue(key))]));
}

function dateFromKey(key) {
  return new Date(key + 'T12:00:00');
}

function monthStart(date, offset = 0) {
  return new Date(date.getFullYear(), date.getMonth() + offset, 1, 12);
}

function entriesOn(key) {
  return state.entries.filter(entry => dayOf(entry.at) === key);
}

function showDay(key) {
  selectedDay = key === today() ? null : key;
  nav('home');
  $('#dashboardDate')?.focus({preventScroll:true});
}

function openCalendar() {
  calendarMonth = monthStart(dateFromKey(selectedDay || today()));
  nav('calendar');
}

function weekHTML(key) {
  const date = dateFromKey(key);
  const mondayOffset = (date.getDay() + 6) % 7;
  const loggedDays = new Set(state.entries.map(entry => dayOf(entry.at)));
  return Array.from({length:7}, (_, index) => {
    const day = new Date(date);
    day.setDate(date.getDate() + index - mondayOffset);
    const dayKey = dayOf(day);
    return `<button class="date-button" data-dashboard-day="${dayKey}" aria-pressed="${dayKey === key}" aria-label="${esc(dayFormatter.format(day))}${loggedDays.has(dayKey) ? ', food logged' : ''}" ${dayKey > today() ? 'disabled' : ''}>
      <span>${esc(day.toLocaleDateString(undefined, {weekday:'short'}))}</span><strong>${day.getDate()}</strong>${loggedDays.has(dayKey) ? '<i aria-hidden="true"></i>' : ''}
    </button>`;
  }).join('');
}

function homeHTML() {
  const key = selectedDay || today();
  const date = dateFromKey(key);
  const entries = entriesOn(key);
  const total = entries.reduce((sum, entry) => sum + kcal(entry.calories), 0);
  const plan = caloriePlan();
  const goal = plan.ok ? (plan.low + plan.high) / 2 : null;
  const percent = goal > 0 ? Math.min(100, total / goal * 100) : 0;
  const totals = macroFields.map(([field, label]) => {
    const values = entries.map(entry => foodNumber(entry[field])).filter(value => value !== null);
    const total = values.reduce((sum, value) => sum + value, 0);
    const value = entries.length && !values.length ? '—' : `${total.toLocaleString(undefined, {maximumFractionDigits:1})} g`;
    return {label, value, incomplete:values.length < entries.length};
  });
  return `<div class="calendar-top"><button class="secondary compact" id="openCalendar" aria-label="Open food calendar for ${esc(monthFormatter.format(date))}">${esc(monthFormatter.format(date))} <span aria-hidden="true">▾</span></button>
    ${selectedDay ? '<button class="secondary compact" id="jumpToday">Today</button>' : ''}</div>
    <div class="date-grid" aria-label="Week">${weekHTML(key)}</div>
    <h1 class="dashboard-date" id="dashboardDate" tabindex="-1">${key === today() ? 'Today' : esc(dayFormatter.format(date))}</h1>
    <section class="nutrition-card" aria-label="Nutrition totals">
      <div class="eyebrow">Calories logged</div>
      <div class="nutrition-grid"><div class="calorie-ring" style="--ring-progress:${percent}%">
        <div class="ring-center"><strong>${total.toLocaleString()}</strong><small>${goal > 0 ? `of ${goal.toLocaleString()} kcal` : 'kcal logged'}</small></div>
      </div><dl class="macro-totals">${totals.map(({label,value}) => `<div><dt>${label}</dt><dd>${value}</dd></div>`).join('')}</dl></div>
      ${selectedDay && goal > 0 ? '<p class="fine">Ring uses your current calorie goal.</p>' : ''}
      ${totals.some(({incomplete}) => incomplete) ? '<p class="fine">Some foods are missing macro values. Totals use the values logged.</p>' : ''}
    </section>
    <div class="section-head"><h2>Food log</h2><span>${entries.length} logged</span></div>
    ${entries.length ? entries.slice().reverse().map(entryHTML).join('') : '<p class="empty">No food logged for this day.</p>'}
    ${key === today() ? `<div class="dashboard-actions"><button class="primary" data-go="photo">Scan food</button><button class="secondary" data-go="barcode">Scan barcode</button></div>${planSummaryHTML()}` : ''}`;
}

function calendarHTML() {
  const month = calendarMonth;
  const current = dateFromKey(today());
  const currentMonth = monthStart(current);
  const year = month.getFullYear();
  const last = new Date(year, month.getMonth()+1, 0, 12).getDate();
  const loggedDays = new Set(state.entries.map(entry => dayOf(entry.at)));
  const earliest = Math.min(1900, ...state.entries.map(entry => new Date(entry.at).getFullYear()).filter(Number.isFinite));
  const selected = selectedDay || today();
  const cells = Array.from({length:last}, (_, index) => {
    const date = new Date(year, month.getMonth(), index+1, 12);
    const key = dayOf(date);
    const logged = loggedDays.has(key);
    return `<button class="date-button" data-dashboard-day="${key}" aria-pressed="${key === selected}" aria-label="${esc(dayFormatter.format(date))}${logged ? ', food logged' : ''}" ${key > today() ? 'disabled' : ''}><strong>${index+1}</strong>${logged ? '<i aria-hidden="true"></i>' : ''}</button>`;
  }).join('');
  return `<div class="calendar-top"><button class="secondary compact" data-go="home">‹ Dashboard</button><button class="secondary compact" id="jumpToday">Today</button></div>
    <h1 class="page-title">Food calendar</h1>
    <section class="panel calendar-panel" aria-label="Choose a date">
      <div class="calendar-top"><button class="iconbtn" data-month-step="-1" aria-label="Previous month" ${year === earliest && month.getMonth() === 0 ? 'disabled' : ''}>‹</button>
      <strong aria-live="polite">${esc(monthFormatter.format(month))}</strong><button class="iconbtn" data-month-step="1" aria-label="Next month" ${month >= currentMonth ? 'disabled' : ''}>›</button></div>
      <div class="date-grid calendar-weekdays" aria-hidden="true">${['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(day => `<span>${day}</span>`).join('')}</div>
      <div class="date-grid">${'<span></span>'.repeat((month.getDay()+6)%7)}${cells}</div>
    </section>
    <div class="split"><div class="field"><label for="calendarMonth">Month</label><select id="calendarMonth">
    ${Array.from({length:12},(_,i)=>`<option value="${i}" ${i === month.getMonth() ? 'selected' : ''} ${year === current.getFullYear() && i > current.getMonth() ? 'disabled' : ''}>${esc(shortMonth.format(new Date(2000,i,1)))}</option>`).join('')}</select></div>
    <div class="field"><label for="calendarYear">Year</label><select id="calendarYear">
    ${Array.from({length:current.getFullYear()-earliest+1},(_,i)=>current.getFullYear()-i).map(y=>`<option value="${y}" ${y === year ? 'selected' : ''}>${y}</option>`).join('')}</select></div></div>`;
}

function bindDashboard() {
  $('#openCalendar')?.addEventListener('click', openCalendar);
  $('#jumpToday')?.addEventListener('click', () => showDay(today()));
  view.querySelectorAll('[data-dashboard-day]').forEach(button => {
    button.onclick = () => showDay(button.dataset.dashboardDay);
  });
  view.querySelectorAll('[data-month-step]').forEach(button => {
    button.onclick = () => {
      calendarMonth = monthStart(calendarMonth, Number(button.dataset.monthStep));
      render();
      const replacement = view.querySelector(`[data-month-step="${button.dataset.monthStep}"]`);
      (replacement.disabled ? $('#calendarMonth') : replacement).focus({preventScroll:true});
    };
  });
  const calendar = view.querySelector('.calendar-panel');
  if (calendar) {
    let start;
    calendar.addEventListener('touchstart', event => {
      start = event.touches.length === 1 ? event.touches[0] : null;
    }, {passive:true});
    calendar.addEventListener('touchend', event => {
      if (!start || event.touches.length) return;
      const dx = event.changedTouches[0].clientX - start.clientX;
      const dy = event.changedTouches[0].clientY - start.clientY;
      start = null;
      if (Math.abs(dx) < 60 || Math.abs(dx) < 2 * Math.abs(dy)) return;
      calendar.querySelector(`[data-month-step="${dx > 0 ? -1 : 1}"]:not(:disabled)`)?.click();
    }, {passive:true});
    calendar.addEventListener('touchcancel', () => { start = null; }, {passive:true});
  }
  for (const id of ['calendarMonth','calendarYear']) {
    $('#'+id)?.addEventListener('change', () => {
      const chosen = new Date(Number($('#calendarYear').value), Number($('#calendarMonth').value), 1, 12);
      const latest = monthStart(dateFromKey(today()));
      calendarMonth = chosen > latest ? latest : chosen;
      render();
      $('#'+id).focus({preventScroll:true});
    });
  }
}

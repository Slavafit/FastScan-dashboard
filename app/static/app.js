const formatNumber = new Intl.NumberFormat('ru-RU');
const formatWeight = new Intl.NumberFormat('ru-RU', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
let dashboard = { summary: {}, history: [], parties: [], health: {} };
let selectedPeriod = '7';
let lastDashboardAttempt = null;
let hasRenderedDashboard = false;

const $ = (id) => document.getElementById(id);
const safe = (value) => String(value ?? '').replace(/[&<>'"]/g, (char) => ({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[char]));

function render(data) {
  const updateAttempt = data.health?.last_attempt || null;
  const shouldAnimateChart = hasRenderedDashboard
    && updateAttempt
    && lastDashboardAttempt
    && updateAttempt !== lastDashboardAttempt;
  dashboard = data;
  const summary = data.summary || {};
  $('orders').textContent = formatNumber.format(summary.orders || 0);
  $('weight').textContent = formatWeight.format(summary.weight || 0);
  $('boxes').textContent = formatNumber.format(summary.boxes || 0);
  $('searches').textContent = formatNumber.format(summary.searches || 0);
  $('dimensions-filled').textContent = formatNumber.format(summary.dimensions_filled || 0);
  $('search-detail').textContent = `найдено ${summary.searches_found || 0} · не найдено ${summary.searches_not_found || 0}`;
  $('open-parties').textContent = formatNumber.format(summary.open_parties || 0);
  renderHeavyBoxes(data.boxes || []);
  renderHealth(data.health || {});
  renderParties(data.parties || []);
  renderChart();
  if (shouldAnimateChart) animateChartRefresh();
  if (updateAttempt) lastDashboardAttempt = updateAttempt;
  hasRenderedDashboard = true;
}

function animateChartRefresh() {
  const panel = document.querySelector('.chart-panel');
  if (!panel) return;
  panel.classList.remove('refresh-sweep');
  void panel.offsetWidth;
  panel.classList.add('refresh-sweep');
  window.setTimeout(() => panel.classList.remove('refresh-sweep'), 1300);
}

function renderHeavyBoxes(boxes) {
  const weightedBoxes = (boxes || [])
    .map((box) => ({ ...box, weight: Number(box.gross_weight), timestamp: Date.parse(box.created_at || '') }))
    .filter((box) => Number.isFinite(box.weight) && box.weight > 0);
  const byWeight = (left, right) => right.weight - left.weight;
  const allTime = [...weightedBoxes].sort(byWeight).slice(0, 3);
  const currentDay = String(dashboard.summary?.day || '');
  const currentMonth = currentDay.slice(0, 7);
  const monthFormatter = new Intl.DateTimeFormat('en', {
    timeZone: 'Europe/Madrid', year: 'numeric', month: '2-digit',
  });
  const thisMonth = weightedBoxes
    .filter((box) => {
      if (!Number.isFinite(box.timestamp)) return false;
      const parts = Object.fromEntries(monthFormatter.formatToParts(new Date(box.timestamp)).map((part) => [part.type, part.value]));
      return `${parts.year}-${parts.month}` === currentMonth;
    })
    .sort(byWeight)
    .slice(0, 5);
  const monthLabel = currentMonth
    ? new Date(`${currentMonth}-01T12:00:00`).toLocaleDateString('ru-RU', { month: 'long', year: 'numeric', timeZone: 'Europe/Madrid' })
    : 'этот месяц';
  const rowsFor = (items) => items.map((box, index) => {
    const created = Number.isFinite(box.timestamp)
      ? new Date(box.timestamp).toLocaleDateString('ru-RU', { timeZone: 'Europe/Madrid' })
      : '—';
    return `<tr>
      <td>${index + 1}</td>
      <td><strong>${formatWeight.format(box.weight)} кг</strong></td>
      <td>${created}</td>
      <td>${safe(box.partial_name || '—')}</td>
    </tr>`;
  });
  const rows = [
    '<tr class="heavy-boxes-group"><td colspan="4">Топ 3 · за всё время</td></tr>',
    ...(rowsFor(allTime).length
      ? rowsFor(allTime)
      : ['<tr><td colspan="4" class="heavy-boxes-empty">Нет коробок с указанным весом</td></tr>']),
    `<tr class="heavy-boxes-group"><td colspan="4">Топ 5 · ${safe(monthLabel)}</td></tr>`,
    ...(rowsFor(thisMonth).length
      ? rowsFor(thisMonth)
      : ['<tr><td colspan="4" class="heavy-boxes-empty">В этом месяце коробок с указанным весом нет</td></tr>']),
  ];
  $('heavy-boxes').innerHTML = rows.join('');
}

function renderHealth(health) {
  const connection = $('connection');
  const online = ['online', 'demo'].includes(health.onza) && ['online', 'demo'].includes(health.firebase);
  const partial = ['online', 'demo'].includes(health.onza) || ['online', 'demo'].includes(health.firebase);
  connection.className = `connection ${online ? 'online' : partial ? '' : 'error'}`;
  connection.querySelector('strong').textContent = online ? 'Все системы доступны' : partial ? 'Частичные данные' : 'Нет подключения';
  const sourceStatus = `Onza: ${health.onza || '—'} · Firebase: ${health.firebase || '—'}`;
  const detail = health.message && health.message !== 'All data sources are available' ? health.message : sourceStatus;
  connection.querySelector('small').textContent = detail;
  connection.title = `${sourceStatus}${health.message ? ` · ${health.message}` : ''}`;
  const date = health.last_success ? new Date(health.last_success) : null;
  $('last-update').textContent = `Последнее обновление: ${date ? date.toLocaleTimeString('ru-RU') : '—'}`;
}

function renderParties(parties) {
  const latestParties = [...parties]
    .sort((left, right) => {
      const leftDate = Date.parse(left.created_at || '') || 0;
      const rightDate = Date.parse(right.created_at || '') || 0;
      return rightDate - leftDate;
    })
    .slice(0, 15);
  const rows = latestParties.map((party) => {
    const open = Number(party.status) === 0;
    const created = party.created_at ? new Date(party.created_at).toLocaleDateString('ru-RU') : '—';
    return `<tr>
      <td>${safe(party.name || party.code || '—')}</td>
      <td><span class="badge ${open ? '' : 'closed'}">${open ? 'В работе' : 'Закрыта'}</span></td>
      <td>${formatNumber.format(party.box_count || 0)}</td>
      <td>${formatNumber.format(party.order_count || 0)}</td>
      <td>${formatWeight.format(party.gross_weight || 0)} кг</td>
      <td>${created}</td>
    </tr>`;
  });
  $('parties').innerHTML = rows.length ? rows.join('') : '<tr><td colspan="6" class="empty">Партии пока не получены</td></tr>';
}

function renderChart() {
  const history = dashboard.history || [];
  const year = String(dashboard.summary?.day || '').slice(0, 4);
  const rows = selectedPeriod === 'year'
    ? history.filter((row) => row.day.startsWith(year + '-'))
    : history.slice(-Number(selectedPeriod));
  const svg = $('chart');
  if (!rows.length) { svg.innerHTML = ''; return; }

  const width = Math.max(360, svg.clientWidth || 360);
  const height = Math.max(270, svg.clientHeight || 270);
  const pad = { left: 58, right: 62, top: 30, bottom: 42 };
  const countMax = Math.max(1, ...rows.map((row) => Number(row.orders || 0)), ...rows.map((row) => Number(row.boxes || 0)));
  const weightMax = Math.max(1, ...rows.map((row) => Number(row.weight || 0)));
  const plotHeight = height - pad.top - pad.bottom;
  const x = (index) => pad.left + (index / Math.max(1, rows.length - 1)) * (width - pad.left - pad.right);
  const yCount = (value) => pad.top + (1 - value / countMax) * plotHeight;
  const yWeight = (value) => pad.top + (1 - value / weightMax) * plotHeight;
  const makeLine = (values, scale) => values.map((value, index) =>
    (index ? 'L' : 'M') + x(index).toFixed(1) + ',' + scale(value).toFixed(1)
  ).join(' ');
  const orderValues = rows.map((row) => Number(row.orders || 0));
  const boxValues = rows.map((row) => Number(row.boxes || 0));
  const weightValues = rows.map((row) => Number(row.weight || 0));
  const ordersLine = makeLine(orderValues, yCount);
  const boxesLine = makeLine(boxValues, yCount);
  const weightLine = makeLine(weightValues, yWeight);

  const grid = [0, .25, .5, .75, 1].map((ratio) => {
    const y = pad.top + ratio * plotHeight;
    const countLabel = formatNumber.format(Math.round(countMax * (1 - ratio)));
    const weightLabel = formatWeight.format(weightMax * (1 - ratio));
    return '<line class="chart-grid" x1="' + pad.left + '" y1="' + y + '" x2="' + (width - pad.right) + '" y2="' + y + '"/>'
      + '<text class="chart-label" text-anchor="end" x="' + (pad.left - 8) + '" y="' + (y + 4) + '">' + countLabel + '</text>'
      + '<text class="chart-label" x="' + (width - pad.right + 8) + '" y="' + (y + 4) + '">' + weightLabel + '</text>';
  }).join('');

  const step = Math.max(1, Math.ceil(rows.length / 7));
  const labels = rows.map((row, index) => {
    if (index % step !== 0 && index !== rows.length - 1) return '';
    const date = new Date(row.day + 'T12:00:00').toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit' });
    return '<text class="chart-label" text-anchor="middle" x="' + x(index) + '" y="' + (height - 10) + '">' + date + '</text>';
  }).join('');

  const points = rows.length > 62 ? '' : rows.map((row, index) => {
    const title = row.day + ' · Заказы: ' + orderValues[index]
      + ' · Вес: ' + formatWeight.format(weightValues[index]) + ' кг'
      + ' · Коробки: ' + boxValues[index];
    return '<circle class="chart-point orders" cx="' + x(index) + '" cy="' + yCount(orderValues[index]) + '" r="3.5"><title>' + title + '</title></circle>'
      + '<circle class="chart-point weight" cx="' + x(index) + '" cy="' + yWeight(weightValues[index]) + '" r="3.5"><title>' + title + '</title></circle>'
      + '<circle class="chart-point boxes" cx="' + x(index) + '" cy="' + yCount(boxValues[index]) + '" r="3.5"><title>' + title + '</title></circle>';
  }).join('');

  const valueLabels = selectedPeriod === '7'
    ? rows.map((row, index) => {
      const ordersY = yCount(orderValues[index]);
      const boxesY = yCount(boxValues[index]);
      const weightY = yWeight(weightValues[index]);
      const weightOffset = weightY < pad.top + 26 ? 16 : -11;
      return '<text class="chart-value-label orders" text-anchor="end" dominant-baseline="middle" x="' + (x(index) - 8) + '" y="' + (ordersY + 4) + '">' + formatNumber.format(orderValues[index]) + '</text>'
        + '<text class="chart-value-label weight" text-anchor="middle" dominant-baseline="middle" x="' + x(index) + '" y="' + (weightY + weightOffset) + '">' + formatWeight.format(weightValues[index]) + '</text>'
        + '<text class="chart-value-label boxes" text-anchor="start" dominant-baseline="middle" x="' + (x(index) + 8) + '" y="' + (boxesY + 4) + '">' + formatNumber.format(boxValues[index]) + '</text>';
    }).join('')
    : '';

  svg.setAttribute('viewBox', '0 0 ' + width + ' ' + height);
  svg.innerHTML = grid
    + '<text class="chart-axis-title" text-anchor="middle" x="' + (pad.left + 68) + '" y="16">Штук</text>'
    + '<text class="chart-axis-title" text-anchor="middle" x="' + (width - pad.right - 26) + '" y="16">Кг</text>'
    + '<path class="chart-line orders" d="' + ordersLine + '"/>'
    + '<path class="chart-line weight" d="' + weightLine + '"/>'
    + '<path class="chart-line boxes" d="' + boxesLine + '"/>'
    + points + valueLabels + labels;
}
document.querySelectorAll('[data-period]').forEach((button) => button.addEventListener('click', () => {
  document.querySelectorAll('[data-period]').forEach((item) => item.classList.remove('active'));
  button.classList.add('active');
  selectedPeriod = button.dataset.period;
  renderChart();
}));
$('refresh').addEventListener('click', async () => {
  $('refresh').disabled = true;
  try { await fetch('/api/refresh', { method: 'POST' }); } finally { $('refresh').disabled = false; }
});
window.addEventListener('resize', renderChart);

fetch('/api/dashboard').then((response) => response.json()).then(render).catch(() => {});
const events = new EventSource('/events');
events.onmessage = (event) => render(JSON.parse(event.data));
events.onerror = () => $('connection').className = 'connection error';

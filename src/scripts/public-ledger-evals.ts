type FamilyScore = {
  family: string;
  itemsRun: number;
  itemsPassed: number;
  accuracy: number | null;
  wilsonLow: number | null;
  wilsonHigh: number | null;
};

type Model = {
  provider: string;
  modelIdRequested: string;
  modelIdResolved: string | null;
  itemsRun: number;
  itemsPassed: number;
  accuracy: number | null;
  wilsonLow: number | null;
  wilsonHigh: number | null;
  latencyMsMedian: number | null;
  tokensIn: number;
  tokensOut: number;
  status: string;
  families?: FamilyScore[];
};

type Miss = {
  taskId: string;
  family: string;
  provider: string;
  question: string;
  modelAnswer: string;
  key: string;
  missReason: string;
};

type Latest = {
  source?: string;
  status?: string;
  finishedAt?: string | null;
  evalRunId?: string | null;
  night?: string | null;
  label?: string;
  models?: Model[];
  misses?: Miss[];
  effortCurveLabel?: string;
  effortCurves?: Array<{
    loopsRequested: number;
    loopsExecuted: number;
    convergedAtRound: number | null;
    earlyExitRate: number;
    wallClockS: number;
    criticalPathS: number;
    speedupFactor: number;
    qualityScore: number;
    passRate: number;
    qualityGain: number;
  }>;
};

type History = {
  source?: string;
  runs?: Array<{ night: string; evalRunId: string; status: string }>;
};

let evalsAbort: AbortController | null = null;

function text(el: Element | null, value: string) {
  if (el) el.textContent = value;
}

function pct(value: number | null | undefined): string {
  if (typeof value !== 'number') return 'n/a';
  return `${(value * 100).toFixed(1)}%`;
}

function wilson(low: number | null | undefined, high: number | null | undefined): string {
  if (typeof low !== 'number' || typeof high !== 'number') return 'n/a';
  return `${(low * 100).toFixed(1)} to ${(high * 100).toFixed(1)}`;
}

function heatLevel(accuracy: number | null | undefined): string {
  if (typeof accuracy !== 'number') return 'empty';
  if (accuracy < 0.5) return 'low';
  if (accuracy < 0.85) return 'mid';
  return 'high';
}

function renderMisses(root: Element, misses: Miss[]) {
  const section = root.querySelector('#misses');
  if (!section) return;
  const note = section.querySelector('.pl-note');
  if (misses.length === 0) {
    if (note) note.textContent = 'No published misses in this run.';
    return;
  }
  const wrap = document.createElement('div');
  wrap.className = 'pl-table-wrap';
  const table = document.createElement('table');
  table.className = 'pl-table';
  const caption = document.createElement('caption');
  caption.className = 'sr-only';
  caption.textContent = 'Published misses';
  table.appendChild(caption);
  const thead = document.createElement('thead');
  const hr = document.createElement('tr');
  for (const label of ['Task', 'Family', 'Model', 'Question', 'Answer', 'Key', 'Reason']) {
    const th = document.createElement('th');
    th.scope = 'col';
    th.textContent = label;
    hr.appendChild(th);
  }
  thead.appendChild(hr);
  table.appendChild(thead);
  const tbody = document.createElement('tbody');
  for (const row of misses) {
    const tr = document.createElement('tr');
    for (const value of [row.taskId, row.family, row.provider, row.question, `miss. ${row.modelAnswer}`, row.key, row.missReason]) {
      const td = document.createElement('td');
      td.textContent = value;
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
  wrap.appendChild(table);
  if (note) note.replaceWith(wrap);
  else section.appendChild(wrap);
}

function paintEffort(root: Element, data: Latest) {
  const curves = data.effortCurves || [];
  if (!curves.length) return;
  text(root.querySelector('[data-effort-label]'), data.effortCurveLabel || '');
  for (const curve of curves) {
    const row = root.querySelector(`[data-effort-k="${curve.loopsRequested}"]`);
    if (!row) continue;
    const cells = row.querySelectorAll('td');
    if (cells[1]) cells[1].textContent = curve.loopsExecuted.toFixed(3);
    if (cells[2]) cells[2].textContent = curve.convergedAtRound == null ? 'n/a' : curve.convergedAtRound.toFixed(3);
    if (cells[3]) cells[3].textContent = pct(curve.earlyExitRate);
    if (cells[4]) cells[4].textContent = curve.wallClockS.toFixed(3);
    if (cells[5]) cells[5].textContent = curve.criticalPathS.toFixed(3);
    if (cells[6]) cells[6].textContent = curve.speedupFactor.toFixed(3);
    if (cells[7]) cells[7].textContent = pct(curve.qualityScore);
    if (cells[8]) cells[8].textContent = pct(curve.passRate);
    if (cells[9]) cells[9].textContent = pct(curve.qualityGain);
  }
}

function paintKpis(root: Element, data: Latest, history: History | null) {
  const models = data.models || [];
  const itemsRun = models.reduce((sum, model) => sum + model.itemsRun, 0);
  const itemsPassed = models.reduce((sum, model) => sum + model.itemsPassed, 0);
  const passRate = itemsRun > 0 ? itemsPassed / itemsRun : null;
  const nights = history?.runs?.length || 0;
  text(root.querySelector('[data-kpi-pass]'), pct(passRate));
  text(root.querySelector('[data-kpi-reg]'), nights >= 2 ? String((data.misses || []).length) : 'n/a');
  text(root.querySelector('[data-kpi-run]'), data.finishedAt || 'none');
}

function paintHeat(root: Element, models: Model[]) {
  const cells = root.querySelectorAll<HTMLButtonElement>('[data-heat-cell]');
  cells.forEach((cell) => {
    const model = models.find((item) => item.provider === cell.dataset.provider);
    const family = model?.families?.find((item) => item.family === cell.dataset.family);
    const accuracy = family?.accuracy ?? null;
    cell.dataset.level = heatLevel(accuracy);
    cell.textContent = pct(accuracy);
    cell.setAttribute('aria-label', `${cell.dataset.provider} ${cell.dataset.family} ${pct(accuracy)}`);
  });
}

function bindHeat(root: Element, signal: AbortSignal) {
  const cells = Array.from(root.querySelectorAll<HTMLButtonElement>('[data-heat-cell]'));
  const read = root.querySelector('[data-heat-read]');
  if (!cells.length) return;
  const show = (cell: HTMLButtonElement) => {
    text(read, `${cell.dataset.provider}, ${cell.dataset.family}: ${cell.textContent}.`);
  };
  cells.forEach((cell) => {
    cell.addEventListener('click', () => show(cell), { signal });
    cell.addEventListener(
      'keydown',
      (event) => {
        const row = Number(cell.dataset.row);
        const col = Number(cell.dataset.col);
        let next: HTMLButtonElement | undefined;
        if (event.key === 'ArrowRight') next = cells.find((item) => Number(item.dataset.row) === row && Number(item.dataset.col) === col + 1);
        if (event.key === 'ArrowLeft') next = cells.find((item) => Number(item.dataset.row) === row && Number(item.dataset.col) === col - 1);
        if (event.key === 'ArrowDown') next = cells.find((item) => Number(item.dataset.row) === row + 1 && Number(item.dataset.col) === col);
        if (event.key === 'ArrowUp') next = cells.find((item) => Number(item.dataset.row) === row - 1 && Number(item.dataset.col) === col);
        if (!next) return;
        event.preventDefault();
        next.focus();
        show(next);
      },
      { signal },
    );
  });
}

function bindTrend(root: Element, signal: AbortSignal) {
  const figure = root.querySelector<HTMLElement>('[data-eval-trend]');
  if (!figure) return;
  const svg = figure.querySelector('svg');
  figure.querySelectorAll<HTMLButtonElement>('[data-trend-zoom]').forEach((btn) => {
    btn.addEventListener(
      'click',
      () => {
        const current = Number(figure.dataset.zoom || '1');
        const next = btn.dataset.trendZoom === 'in' ? Math.min(3, current + 1) : Math.max(1, current - 1);
        figure.dataset.zoom = String(next);
        if (svg) svg.style.transform = `scale(${next})`;
        if (svg) svg.style.transformOrigin = 'left center';
      },
      { signal },
    );
  });
}

async function readJson<T>(url: string): Promise<T | null> {
  try {
    const response = await fetch(url, { credentials: 'same-origin' });
    if (!response.ok) return null;
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

async function hydrate() {
  const root = document.querySelector('[data-evals-root]');
  if (!root) return;
  evalsAbort?.abort();
  evalsAbort = new AbortController();
  const { signal } = evalsAbort;
  bindHeat(root, signal);
  bindTrend(root, signal);

  const live = await readJson<Latest>('/api/ledger/evals/latest.json');
  const history = (await readJson<History>('/api/ledger/evals/history.json'))
    || (await readJson<History>('/data/public-ledger/evals/history.json'));
  const data = live && live.source !== 'static-fallback' ? live : null;
  if (!data || !data.finishedAt || !data.evalRunId) return;
  if (!Array.isArray(data.models) || data.models.length === 0) return;

  root.setAttribute('data-eval-source', data.source || 'live');
  text(root.querySelector('[data-eval-label]'), data.label || `Eval run ${data.evalRunId}.`);
  text(root.querySelector('[data-eval-run]'), data.evalRunId);
  text(root.querySelector('[data-eval-status]'), data.status || 'n/a');
  text(root.querySelector('[data-eval-night]'), data.night || 'n/a');
  text(root.querySelector('[data-eval-finished]'), data.finishedAt);
  paintKpis(root, data, history);
  paintHeat(root, data.models);
  paintEffort(root, data);

  for (const model of data.models) {
    const row = root.querySelector(`[data-eval-model="${model.provider}"]`);
    if (!row) continue;
    text(row.querySelector('[data-eval-requested]'), model.modelIdRequested);
    text(row.querySelector('[data-eval-resolved]'), model.modelIdResolved || 'n/a');
    text(row.querySelector('[data-eval-run-count]'), String(model.itemsRun));
    text(row.querySelector('[data-eval-passed]'), String(model.itemsPassed));
    text(row.querySelector('[data-eval-accuracy]'), pct(model.accuracy));
    text(row.querySelector('[data-eval-wilson]'), wilson(model.wilsonLow, model.wilsonHigh));
    text(row.querySelector('[data-eval-latency]'), model.latencyMsMedian == null ? 'n/a' : String(model.latencyMsMedian));
    text(row.querySelector('[data-eval-tokens]'), `${model.tokensIn} / ${model.tokensOut}`);
    text(row.querySelector('[data-eval-model-status]'), model.status);
  }

  const familyRows = root.querySelectorAll('#families tbody tr');
  const firstFamilies = data.models[0]?.families || [];
  familyRows.forEach((row, index) => {
    const score = firstFamilies[index];
    if (!score) return;
    const cells = row.querySelectorAll('td');
    if (cells[2]) cells[2].textContent = pct(score.accuracy);
    if (cells[3]) cells[3].textContent = wilson(score.wilsonLow, score.wilsonHigh);
  });

  renderMisses(root, data.misses || []);
}

document.addEventListener('astro:page-load', hydrate);
document.addEventListener('astro:before-swap', () => {
  evalsAbort?.abort();
  evalsAbort = null;
});

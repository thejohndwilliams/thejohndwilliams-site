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
};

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

async function hydrate() {
  const root = document.querySelector('[data-evals-root]');
  if (!root) return;
  try {
    const response = await fetch('/api/ledger/evals/latest.json', { credentials: 'same-origin' });
    if (!response.ok) return;
    const data = (await response.json()) as Latest;
    if (!data || data.source === 'static-fallback') return;
    if (!data.finishedAt || !data.evalRunId) return;
    if (!Array.isArray(data.models) || data.models.length === 0) return;

    root.setAttribute('data-eval-source', data.source || 'live');
    text(root.querySelector('[data-eval-label]'), data.label || `Eval run ${data.evalRunId}.`);
    text(root.querySelector('[data-eval-run]'), data.evalRunId);
    text(root.querySelector('[data-eval-status]'), data.status || 'n/a');
    text(root.querySelector('[data-eval-night]'), data.night || 'n/a');
    text(root.querySelector('[data-eval-finished]'), data.finishedAt);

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
  } catch {
    // Leave the static view untouched.
  }
}

document.addEventListener('astro:page-load', hydrate);

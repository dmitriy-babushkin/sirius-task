(function () {
  'use strict';

  const SAVE_KEY = 'delivergo_save_v1';
  const stage = document.getElementById('stage');
  const kpiBar = document.getElementById('kpiBar');
  const clockEl = document.getElementById('clock');
  const restartEl = document.getElementById('restartBtn');

  let scenario = null;
  let state = null;
  let history = [];
  let returnsCount = 0;
  let currentNodeId = null;
  let startedAt = null;
  let screenShownAt = 0;

  let choiceOrder = {};   // nodeId -> порядковый номер развилки
  let totalChoices = 0;

  // ---------- иконки ----------
  const svg = p => '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + p + '</svg>';
  const KPI_ICON = {
    queue: svg('<line x1="4" y1="7" x2="20" y2="7"/><line x1="4" y1="12" x2="20" y2="12"/><line x1="4" y1="17" x2="14" y2="17"/>'),
    load: svg('<path d="M4 14a8 8 0 0 1 16 0"/><line x1="12" y1="14" x2="16" y2="10"/>'),
    orders: svg('<path d="M6 8h12l-1 12H7L6 8Z"/><path d="M9 8a3 3 0 0 1 6 0"/>'),
    profit: svg('<polyline points="4 16 10 10 14 14 20 7"/><polyline points="20 11 20 7 16 7"/>'),
    sla: svg('<circle cx="12" cy="12" r="8"/><polyline points="12 8 12 12 15 14"/>'),
    nps: svg('<path d="M12 20s-7-4.5-7-9a4 4 0 0 1 7-2 4 4 0 0 1 7 2c0 4.5-7 9-7 9Z"/>'),
    team: svg('<circle cx="9" cy="9" r="3"/><path d="M3 19a6 6 0 0 1 12 0"/><path d="M16 7a3 3 0 0 1 0 6"/><path d="M18 19a6 6 0 0 0-3-5"/>')
  };
  const METRIC_ICON = {
    optimality: svg('<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/>'),
    time: KPI_ICON.sla,
    consistency: svg('<circle cx="12" cy="12" r="9"/><polygon points="15 9 11 11 9 15 13 13 15 9"/>'),
    returns: svg('<polyline points="9 7 4 12 9 17"/><path d="M4 12h11a5 5 0 0 1 0 10h-1"/>'),
    cost: KPI_ICON.nps,
    verdict: svg('<circle cx="12" cy="12" r="9"/><polyline points="8 12 11 15 16 9"/>')
  };

  // ---------- утилиты ----------
  const clone = o => JSON.parse(JSON.stringify(o));

  function formatKpi(key, val) {
    if (key === 'profit') return Math.round(val).toLocaleString('ru-RU') + ' ₽';
    if (key === 'queue') return Number(val).toFixed(1);
    const unit = scenario.meta.kpiUnits[key] || '';
    return Math.round(val) + unit;
  }

  function chrome(show) {
    clockEl.hidden = !show;
    restartEl.hidden = !show;
    kpiBar.hidden = !show;
  }

  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify({ currentNodeId, state, history, returnsCount, startedAt }));
    } catch (e) { console.warn('localStorage недоступен', e); }
  }

  function loadSave() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch (e) { return null; }
  }

  function resetProgress() {
    localStorage.removeItem(SAVE_KEY);
    state = clone(scenario.initialState);
    history = [];
    returnsCount = 0;
    startedAt = Date.now();
    goTo(scenario.startNode);
  }

  // ---------- KPI-панель ----------
  function renderKpiBar(changed) {
    changed = changed || {};
    kpiBar.hidden = false;
    kpiBar.innerHTML = '';
    scenario.meta.kpiOrder.forEach(key => {
      const d = changed[key] || 0;
      const box = document.createElement('div');
      box.className = 'kpi' + (d > 0 ? ' flash-up' : d < 0 ? ' flash-down' : '');
      let badge = '';
      if (d !== 0) {
        const sign = d > 0 ? '+' : '';
        const txt = key === 'profit' ? sign + '₽' : sign + d;
        badge = '<span class="kpi-badge show ' + (d > 0 ? 'up' : 'down') + '">' + txt + '</span>';
      }
      box.innerHTML =
        '<div class="kpi-top">' + KPI_ICON[key] + '<span class="kpi-label">' + scenario.meta.kpiLabels[key] + '</span></div>' +
        '<div class="kpi-value">' + formatKpi(key, state[key]) + '</div>' + badge;
      kpiBar.appendChild(box);
    });
  }

  // ---------- навигация ----------
  function goTo(nodeId) {
    currentNodeId = nodeId;
    const node = scenario.nodes[nodeId];
    clockEl.textContent = node.time || '';
    window.scrollTo({ top: 0, behavior: 'smooth' });
    save();
    if (node.type === 'info') return renderInfo(node);
    if (node.type === 'choice') return renderChoice(node);
    if (node.type === 'final') return renderFinal(node);
  }

  function renderInfo(node) {
    chrome(false);
    const facts = [
      { t: '3 кухни', c: 'var(--brand)' },
      { t: '12 курьеров', c: 'var(--brand-2)' },
      { t: '10 кризисов', c: 'var(--warn)' },
      { t: '1 день', c: 'var(--good)' }
    ];
    let factsHtml = facts.map(f =>
      '<span class="fact"><span class="fact-dot" style="background:' + f.c + '"></span>' + f.t + '</span>').join('');

    stage.innerHTML =
      '<div class="card">' +
        '<div class="eyebrow"><span class="dot"></span>' + scenario.meta.company + ' · Operations</div>' +
        '<h1 class="screen-title">' + node.title + '</h1>' +
        '<p class="subtitle">' + scenario.meta.subtitle + '</p>' +
        '<div class="hero-gradient"></div>' +
        '<p class="screen-text">' + node.text + '</p>' +
        '<div class="hero-facts">' + factsHtml + '</div>' +
        '<div class="actions-row"><span class="hint">Ваша роль: ' + scenario.meta.role + '</span>' +
          '<button class="btn btn-primary" id="startBtn">' + (node.cta || 'Далее') + ' →</button></div>' +
      '</div>';
    document.getElementById('startBtn').onclick = () => goTo(node.next);
  }

  function renderChoice(node) {
    chrome(true);
    renderKpiBar();
    screenShownAt = Date.now();

    const step = choiceOrder[node.id] || (history.length + 1);
    const pct = Math.round(step / totalChoices * 100);

    let html =
      '<div class="card">' +
        '<div class="progress-head">' +
          '<span class="eyebrow" style="margin:0"><span class="dot"></span>' + (node.time || '') +
            (node.ai && node.ai.enabled ? ' · точка ИИ' : '') + '</span>' +
          '<span class="step-label">Развилка ' + step + ' из ' + totalChoices + '</span>' +
        '</div>' +
        '<div class="progress-track"><span class="progress-fill" style="width:' + pct + '%"></span></div>' +
        '<h2 class="screen-title">' + node.title + '</h2>' +
        '<p class="screen-text">' + node.text + '</p>' +
        '<div class="options">';

    node.options.forEach(opt => {
      html +=
        '<button class="option" data-opt="' + opt.id + '">' +
          '<div class="opt-label">' + opt.label + '</div>' +
          '<div class="opt-desc">' + opt.description + '</div>' +
          '<span class="opt-tag">' + (Metrics.styleNames[opt.style] || opt.style) + '</span>' +
        '</button>';
    });
    html += '</div>';

    if (history.length > 0) {
      html += '<div class="actions-row"><button class="btn btn-ghost btn-sm" id="backBtn">← Вернуться к прошлому шагу</button>' +
              '<span class="hint">возвраты учитываются в метриках</span></div>';
    }
    html += '</div>';

    stage.innerHTML = html;
    stage.querySelectorAll('.option').forEach(btn => {
      btn.onclick = () => choose(node, btn.getAttribute('data-opt'));
    });
    const back = document.getElementById('backBtn');
    if (back) back.onclick = () => goBack();
  }

  function goBack() {
    if (!history.length) return;
    const last = history.pop();
    Object.keys(last.effects || {}).forEach(k => { state[k] -= last.effects[k]; });
    returnsCount++;
    goTo(last.nodeId);
  }

  function choose(node, optId) {
    const opt = node.options.find(o => o.id === optId);
    if (!opt) return;

    const decisionMs = Date.now() - screenShownAt;
    const bestQuality = Math.max.apply(null, node.options.map(o => o.quality));

    const changed = {};
    Object.keys(opt.effects || {}).forEach(k => {
      state[k] += opt.effects[k];
      changed[k] = opt.effects[k];
    });

    history.push({
      nodeId: node.id, title: node.title, time: node.time,
      optionId: opt.id, optionLabel: opt.label, style: opt.style,
      quality: opt.quality, bestQuality: bestQuality, decisionMs: decisionMs,
      effects: opt.effects || {},
      aiUsed: !!(node.ai && node.ai.enabled && opt.aiDraftKey)
    });
    save();
    renderResult(node, opt, changed);
  }

  // ---------- экран результата ----------
  function renderResult(node, opt, changed) {
    chrome(true);
    renderKpiBar(changed);

    const best = Math.max.apply(null, node.options.map(o => o.quality));
    const positive = opt.quality >= best;

    let html =
      '<div class="card">' +
        '<div class="result-head">' +
          '<div class="verdict ' + (positive ? 'ok' : 'meh') + '">' + (positive ? '↑' : '≈') + '</div>' +
          '<h2 class="screen-title" style="margin:0">' + opt.label + '</h2>' +
        '</div>';

    const isAi = node.ai && node.ai.enabled && opt.aiDraftKey;
    if (isAi) {
      html +=
        '<div class="ai-panel" id="aiPanel">' +
          '<div class="ai-head"><span class="ai-badge"><span class="pulse"></span>GEN AI</span>' + node.ai.assistantLabel + '</div>' +
          '<div class="ai-io">' +
            '<div><b>Вход →</b><span>' + node.ai.inputHint + '</span></div>' +
            '<div><b>Выход →</b><span>' + node.ai.outputHint + '</span></div>' +
          '</div>' +
          '<div class="ai-output" id="aiOut">модель генерирует ответ…</div>' +
          '<div class="risk" id="aiRisk"></div>' +
        '</div>';
    }

    html += '<div class="deltas" id="deltas"' + (isAi ? ' style="opacity:.35"' : '') + '>' + deltaRows(changed) + '</div>';
    html += '<p class="screen-text" id="resultText" style="margin-top:18px"' + (isAi ? ' hidden' : '') + '>' + opt.resultText + '</p>';
    html += '<div class="actions-row"><span class="hint"></span>' +
            '<button class="btn btn-primary" id="nextBtn"' + (isAi ? ' disabled style="opacity:.5"' : '') + '>Далее →</button></div>';
    html += '</div>';

    stage.innerHTML = html;
    const nextBtn = document.getElementById('nextBtn');
    nextBtn.onclick = () => goTo(opt.next);

    if (isAi) {
      const out = document.getElementById('aiOut');
      const riskEl = document.getElementById('aiRisk');
      out.textContent = 'модель генерирует ответ';
      out.classList.add('ai-typing');
      AI.generate(node, opt.aiDraftKey, 750).then(res => {
        AI.typeInto(out, res.text, () => {
          const rc = res.risk === 'низкий' ? 'risk-low' : (res.risk === 'высокий' ? 'risk-high' : 'risk-mid');
          riskEl.className = 'risk ' + rc;
          riskEl.innerHTML = 'Оценка репутационного риска: <b>' + res.risk + '</b>';
          document.getElementById('deltas').style.opacity = '1';
          document.getElementById('resultText').hidden = false;
          nextBtn.disabled = false;
          nextBtn.style.opacity = '1';
        });
      });
    }
  }

  function deltaRows(changed) {
    let rows = '';
    scenario.meta.kpiOrder.forEach(key => {
      if (!(key in changed) || changed[key] === 0) return;
      const val = changed[key];
      const up = val > 0;
      const cls = up ? 'up' : 'down';
      const before = state[key] - val;
      const sign = up ? '+' : '';
      const deltaTxt = key === 'profit' ? sign + Math.round(val).toLocaleString('ru-RU') + ' ₽' : sign + val;
      rows +=
        '<div class="delta-row ' + cls + '">' +
          '<span class="d-name">' + scenario.meta.kpiLabels[key] + '</span>' +
          '<span class="d-track"><span class="d-fill" style="width:' + barWidth(key, val) +
            '%;background:' + (up ? 'var(--good)' : 'var(--bad)') + '"></span></span>' +
          '<span class="d-val">' + formatKpi(key, before) + ' <span class="d-arrow">→</span> ' + formatKpi(key, state[key]) +
            '<span class="d-delta">' + deltaTxt + '</span></span>' +
        '</div>';
    });
    return rows || '<div class="hint">Показатели не изменились.</div>';
  }

  function barWidth(key, val) {
    const scale = { profit: 30000, orders: 25, queue: 4, load: 15, sla: 8, nps: 8, team: 12 };
    return Math.min(100, Math.round(Math.abs(val) / (scale[key] || 10) * 100));
  }

  // ---------- финальный экран ----------
  function renderFinal(node) {
    chrome(true);
    renderKpiBar();
    const m = Metrics.computeAll({ history, returnsCount, state, targets: scenario.targets });
    const profit = state.profit;

    let html =
      '<div class="card">' +
        '<div style="text-align:center"><span class="eyebrow"><span class="dot"></span>' + node.time + ' · Итоги дня</span></div>' +
        '<div class="pnl-wrap">' +
          '<div class="pnl-label">Прибыль за день (P&L)</div>' +
          '<div class="pnl-hero ' + (profit >= 0 ? 'pos' : 'neg') + '">' +
            (profit >= 0 ? '+' : '') + Math.round(profit).toLocaleString('ru-RU') + ' ₽</div>' +
          '<div class="verdict-pill ' + (m.verdict.passed ? 'pass' : 'fail') + '">' +
            (m.verdict.passed ? '✓ День пройден сбалансированно' : '⚠ День закрыт с перекосами') + '</div>' +
        '</div>' +
        '<p class="screen-text" style="text-align:center;max-width:620px;margin:14px auto 0">' + verdictLine(m.verdict) + '</p>';

    // цели
    html += '<div class="section-label">Показатели относительно плана</div><div class="targets">';
    scenario.meta.kpiOrder.forEach(key => {
      const cur = state[key], tgt = scenario.targets[key];
      let ratio;
      if (key === 'queue') ratio = cur <= 0 ? 100 : Math.max(0, 100 - cur * 15);
      else ratio = tgt ? Math.min(100, Math.round(cur / tgt * 100)) : 100;
      const col = ratio >= 90 ? 'var(--good)' : (ratio >= 60 ? 'var(--warn)' : 'var(--bad)');
      html +=
        '<div class="target">' +
          '<div class="t-top"><span class="t-name">' + scenario.meta.kpiLabels[key] + '</span>' +
            '<span class="t-nums">' + formatKpi(key, cur) + ' / ' + formatKpi(key, tgt) + '</span></div>' +
          '<div class="t-bar"><span class="t-fill" style="width:' + Math.max(4, ratio) + '%;background:' + col + '"></span></div>' +
        '</div>';
    });
    html += '</div>';

    // метрики
    html += '<div class="section-label">Метрики качества прохождения</div><div class="metric-cards">';
    html += metricCard('optimality', 'Оптимальность пути', m.optimality.score + '%',
      'Совпало с лучшим вариантом на ' + m.optimality.optimalHits + ' из ' + m.optimality.total + ' развилок. Насколько маршрут близок к идеальному по последствиям.');
    html += metricCard('time', 'Среднее время на развилке', m.decisionTime.avgSec + ' сек',
      'Всего на решения ушло ' + m.decisionTime.totalSec + ' сек. Быстро — уверенность или невнимательность; долго — вдумчивость.');
    html += metricCard('consistency', 'Согласованность стратегии', m.consistency.share + '%',
      'Доминирующий стиль: «' + (Metrics.styleNames[m.consistency.dominant] || '—') + '». Высокая доля — цельная линия поведения.');
    html += metricCard('returns', 'Возвраты к прошлым шагам', String(m.backtracking.returns),
      'Сколько раз участник переигрывал выбор. Косвенный признак неуверенности.');
    html += metricCard('cost', 'Человеческая цена', m.humanCost.teamLoss + ' к морали',
      'Суммарные потери настроения команды (плюс ' + m.humanCost.npsLoss + ' к NPS). Цена прибыли, невидимая в P&L.');
    html += metricCard('verdict', 'Базовая оценка', m.verdict.passed ? 'Пройдено' : 'Не пройдено',
      'Прибыль ' + (m.verdict.profitOk ? '✓' : '✗') + ', команда ' + (m.verdict.teamOk ? '✓' : '✗') + ', NPS ' + (m.verdict.npsOk ? '✓' : '✗') + '. Классическое «прошёл/не прошёл».');
    html += '</div>';

    // путь
    html += '<div class="section-label">Пройденный путь</div><div class="path-list">';
    history.forEach(h => {
      html +=
        '<div class="path-item">' +
          '<div class="p-time">' + (h.time || '') + '</div>' +
          '<div><div class="p-title">' + h.title + (h.aiUsed ? '<span class="p-ai-tag">ИИ</span>' : '') + '</div>' +
            '<div class="p-choice">→ ' + h.optionLabel + '</div></div>' +
        '</div>';
    });
    html += '</div>';

    html += '<div class="actions-row"><span class="hint">Данные сохранены в localStorage</span>' +
            '<button class="btn btn-primary" id="againBtn">Пройти заново</button></div>';
    html += '</div>';

    stage.innerHTML = html;
    document.getElementById('againBtn').onclick = () => resetProgress();
  }

  function verdictLine(v) {
    if (v.passed) return 'День закрыт в плюс, и при этом команда и клиенты не в критической зоне — сбалансированное прохождение.';
    if (v.profitOk && !v.teamOk) return 'План по прибыли выполнен, но ценой команды: мораль ушла в критическую зону. Прибыль сегодня — за счёт завтрашнего дня.';
    if (!v.profitOk) return 'План по выручке не выполнен. Возможно, стоило где-то рискнуть решительнее.';
    return 'День закрыт, но с перекосами по ключевым показателям.';
  }

  function metricCard(icon, name, val, note) {
    return '<div class="metric">' +
             '<div class="m-top"><span class="m-icon">' + (METRIC_ICON[icon] || '') + '</span>' +
               '<span class="m-name">' + name + '</span></div>' +
             '<div class="m-val">' + val + '</div>' +
             '<div class="m-note">' + note + '</div></div>';
  }

  // ---------- старт ----------
  function boot(data) {
    scenario = data;
    let i = 0;
    Object.keys(scenario.nodes).forEach(id => {
      if (scenario.nodes[id].type === 'choice') { i++; choiceOrder[id] = i; }
    });
    totalChoices = i;

    restartEl.onclick = () => { if (confirm('Сбросить прогресс и начать день заново?')) resetProgress(); };

    const saved = loadSave();
    if (saved && saved.state && saved.currentNodeId) {
      state = saved.state;
      history = saved.history || [];
      returnsCount = saved.returnsCount || 0;
      startedAt = saved.startedAt || Date.now();
      goTo(saved.currentNodeId);
    } else {
      state = clone(scenario.initialState);
      startedAt = Date.now();
      goTo(scenario.startNode);
    }
  }

  fetch('data/scenario.json')
    .then(r => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
    .then(boot)
    .catch(err => {
      chrome(false);
      stage.innerHTML = '<div class="card"><h2 class="screen-title">Не удалось загрузить сценарий</h2>' +
        '<p class="screen-text">' + err.message + '. Запустите проект через локальный веб-сервер (см. README), ' +
        'иначе браузер блокирует fetch к JSON по протоколу file://.</p></div>';
    });
})();

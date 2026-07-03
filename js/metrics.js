// Расчёт метрик прохождения квеста.
// Работает поверх истории шагов, которую собирает app.js и хранит в localStorage.
// Каждая запись истории: { nodeId, title, time, optionId, optionLabel, style,
//   quality, bestQuality, decisionMs, effects, aiUsed }

const Metrics = (function () {

  function avg(arr) {
    if (!arr.length) return 0;
    return arr.reduce((a, b) => a + b, 0) / arr.length;
  }

  // 1. Среднее время на развилке (в секундах)
  function decisionTime(history) {
    const times = history.map(h => h.decisionMs).filter(ms => ms > 0);
    return {
      avgSec: +(avg(times) / 1000).toFixed(1),
      totalSec: +(times.reduce((a, b) => a + b, 0) / 1000).toFixed(1),
      count: times.length
    };
  }

  // 2. Отклонение выбранного пути от оптимального.
  // На каждой развилке есть вариант с максимальным quality. Считаем, сколько
  // "качества" участник недобрал, и нормируем к 0..100 (100 = всегда лучший вариант).
  function pathOptimality(history) {
    let lost = 0, maxLost = 0, optimalHits = 0;
    history.forEach(h => {
      lost += (h.bestQuality - h.quality);
      maxLost += h.bestQuality; // худший случай — набрать 0
      if (h.quality >= h.bestQuality) optimalHits++;
    });
    const score = maxLost > 0 ? Math.round((1 - lost / maxLost) * 100) : 100;
    return { score, optimalHits, total: history.length, lostPoints: lost };
  }

  // 3. Согласованность выборов по стилю.
  // У каждого варианта есть тег стратегии (profit / team / customer / efficiency / balanced).
  // Метрика = доля выборов, попавших в самый частый стиль. Высокая доля = цельная стратегия.
  function consistency(history) {
    const counts = {};
    history.forEach(h => { counts[h.style] = (counts[h.style] || 0) + 1; });
    let top = null, topN = 0;
    Object.keys(counts).forEach(k => { if (counts[k] > topN) { topN = counts[k]; top = k; } });
    const share = history.length ? Math.round((topN / history.length) * 100) : 0;
    return { share, dominant: top, breakdown: counts };
  }

  // 4. "Стоимость" прохождения: как решения сказались на команде и клиентах.
  // Отдельно суммируем всё, что решения отняли у морали команды и у NPS —
  // это скрытая цена погони за прибылью.
  function humanCost(history) {
    let teamLoss = 0, npsLoss = 0, profitGain = 0;
    history.forEach(h => {
      const e = h.effects || {};
      if (e.team && e.team < 0) teamLoss += e.team;
      if (e.nps && e.nps < 0) npsLoss += e.nps;
      if (e.profit && e.profit > 0) profitGain += e.profit;
    });
    return { teamLoss, npsLoss, profitGain };
  }

  // 5. Возвраты к предыдущим шагам (сколько раз жали "Назад").
  function backtracking(returnsCount) {
    return { returns: returnsCount || 0 };
  }

  // Бинарная базовая оценка "прошёл / не прошёл": план по прибыли выполнен
  // и ключевые люди-метрики не в критической зоне.
  function baselineVerdict(state, targets) {
    const profitOk = state.profit >= targets.profit;
    const teamOk = state.team >= 40;   // <40 — критическая зона
    const npsOk = state.nps >= 40;
    return {
      passed: profitOk && teamOk && npsOk,
      profitOk, teamOk, npsOk
    };
  }

  function computeAll(ctx) {
    // ctx: { history, returnsCount, state, targets }
    return {
      decisionTime: decisionTime(ctx.history),
      optimality: pathOptimality(ctx.history),
      consistency: consistency(ctx.history),
      humanCost: humanCost(ctx.history),
      backtracking: backtracking(ctx.returnsCount),
      verdict: baselineVerdict(ctx.state, ctx.targets)
    };
  }

  const styleNames = {
    profit: 'ставка на прибыль',
    team: 'забота о команде',
    customer: 'фокус на клиенте',
    efficiency: 'оптимизация процессов',
    balanced: 'баланс'
  };

  return { computeAll, styleNames };
})();

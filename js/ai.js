// Заглушка генеративной модели.
// В реальной системе здесь был бы вызов LLM (запрос к API с промптом).
// Для прототипа возвращаем заранее заготовленный текст из сценария, но
// имитируем сетевую задержку и "печатающийся" ответ, чтобы в интерфейсе
// было явно видно момент обращения к модели.

const AI = (function () {

  function buildPrompt(node, state) {
    // Показываем пользователю, что реально ушло бы в модель.
    return [
      'СИСТЕМА: ты — ассистент службы поддержки DeliverGo. Тон дружелюбный, без канцелярита.',
      'КОНТЕКСТ:',
      '  жалоба: "' + node.text.slice(0, 120) + '..."',
      '  текущий NPS: ' + state.nps + ', SLA: ' + state.sla + '%',
      'ЗАДАЧА: предложи черновик публичного ответа для выбранной стратегии и оцени репутационный риск.'
    ].join('\n');
  }

  // Возвращает промис с { text, risk }. delay имитирует ожидание модели.
  function generate(node, draftKey, delay) {
    const drafts = (node.ai && node.ai.drafts) || {};
    const draft = drafts[draftKey] || { text: 'Нет черновика для этого варианта.', risk: 'средний' };
    return new Promise(resolve => {
      setTimeout(() => resolve({ text: draft.text, risk: draft.risk }), delay || 700);
    });
  }

  // Печать по буквам в указанный элемент.
  function typeInto(el, text, done) {
    el.textContent = '';
    el.classList.add('ai-typing');
    let i = 0;
    const step = Math.max(1, Math.round(text.length / 90)); // ~90 тиков на любой длине
    const timer = setInterval(() => {
      i += step;
      el.textContent = text.slice(0, i);
      if (i >= text.length) {
        clearInterval(timer);
        el.textContent = text;
        el.classList.remove('ai-typing');
        if (done) done();
      }
    }, 18);
  }

  return { buildPrompt, generate, typeInto };
})();

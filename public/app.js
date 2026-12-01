const form = document.querySelector('#question-form');
const questionField = document.querySelector('#question');
const count = document.querySelector('#character-count');
const result = document.querySelector('#result');
const askButton = document.querySelector('#ask-button');
const resetButton = document.querySelector('#reset-button');
let activeQuestion = '';
let attemptedIds = [];

function element(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

function showResult() {
  result.hidden = false;
  resetButton.hidden = false;
  result.replaceChildren();
}

function showError(message) {
  showResult();
  result.append(element('p', '', message));
}

function action(label, callback) {
  const button = element('button', '', label);
  button.type = 'button';
  button.addEventListener('click', callback);
  return button;
}

function downloadTicket(ticket) {
  const blob = new Blob([JSON.stringify(ticket, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'previa-chamado.json';
  link.click();
  URL.revokeObjectURL(url);
}

function renderAnswer(data) {
  showResult();
  if (data.status === 'ticket') {
    result.append(element('span', 'result-kicker', 'Encaminhamento'));
    result.append(element('h3', '', data.reason === 'no_match' ? 'Não encontrei uma solução confiável.' : 'Ainda não resolvemos.'));
    result.append(element('p', '', 'Preparei uma prévia de chamado com sua descrição e o que já foi tentado. Nesta demo, nenhum chamado real é aberto.'));
    const actions = element('div', 'result-actions');
    actions.append(action('Baixar prévia do chamado', () => downloadTicket(data.ticket)));
    result.append(actions);
    return;
  }

  const article = data.article;
  result.append(element('span', 'result-kicker', `Solução encontrada · ${article.id}`));
  result.append(element('h3', '', article.title));
  const steps = element('ol');
  for (const step of article.steps) {
    const item = element('li', '', step.replace(/^\d+\.\s*/, ''));
    steps.append(item);
  }
  result.append(steps);
  const actions = element('div', 'result-actions');
  actions.append(action('Resolveu meu problema', () => {
    showResult();
    result.append(element('span', 'result-kicker', 'Concluído'));
    result.append(element('h3', '', 'Que bom que resolveu.'));
    result.append(element('p', '', `A orientação ${article.id} foi útil nesta demonstração.`));
  }));
  actions.append(action('Ainda não resolveu', () => {
    attemptedIds.push(article.id);
    fetchAnswer();
  }));
  result.append(actions);
  result.append(element('p', 'result-meta', data.remaining ? `Há até ${data.remaining} outra orientação relevante para testar.` : 'Se esta orientação não resolver, o caso será encaminhado.'));
}

async function fetchAnswer() {
  askButton.disabled = true;
  showResult();
  result.append(element('p', '', 'Buscando na base de soluções...'));
  try {
    const response = await fetch('/api/answer', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ question: activeQuestion, attempted_ids: attemptedIds }),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.detail || 'Não foi possível consultar a base.');
    renderAnswer(data);
  } catch (error) {
    showError(error.message || 'Não foi possível consultar a base. Tente novamente.');
  } finally {
    askButton.disabled = false;
  }
}

form.addEventListener('submit', (event) => {
  event.preventDefault();
  const value = questionField.value.trim();
  if (value.length < 4) {
    questionField.focus();
    return;
  }
  activeQuestion = value;
  attemptedIds = [];
  fetchAnswer();
});

questionField.addEventListener('input', () => { count.textContent = `${questionField.value.length} / 500 caracteres`; });
for (const button of document.querySelectorAll('[data-example]')) {
  button.addEventListener('click', () => {
    questionField.value = button.dataset.example;
    questionField.dispatchEvent(new Event('input'));
    questionField.focus();
  });
}
resetButton.addEventListener('click', () => {
  activeQuestion = '';
  attemptedIds = [];
  questionField.value = '';
  questionField.dispatchEvent(new Event('input'));
  result.replaceChildren();
  result.hidden = true;
  resetButton.hidden = true;
  questionField.focus();
});

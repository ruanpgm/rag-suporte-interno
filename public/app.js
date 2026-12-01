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

const guidedButton = document.querySelector('#run-demo');
const guidedCases = document.querySelector('#demo-cases');
const guidedSteps = [...document.querySelectorAll('#demo-progress li')];
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function progress(step) {
  guidedSteps.forEach((item, index) => {
    item.classList.toggle('active', index === step);
    item.classList.toggle('done', index < step);
  });
}

async function askDemo(question, attemptedIds = []) {
  const response = await fetch('/api/answer', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ question, attempted_ids: attemptedIds }),
  });
  if (!response.ok) throw new Error('A consulta da demonstração falhou. Tente novamente.');
  return response.json();
}

function demoCard(label, question, outcome, description, kind) {
  const card = element('article', `demo-case ${kind}`);
  card.append(element('span', 'case-label', label));
  card.append(element('h4', '', question));
  card.append(element('strong', 'case-outcome', outcome));
  card.append(element('p', '', description));
  guidedCases.append(card);
}

guidedButton.addEventListener('click', async () => {
  guidedButton.disabled = true;
  guidedButton.textContent = 'Executando casos...';
  guidedCases.hidden = false;
  guidedCases.replaceChildren();
  progress(0);
  try {
    const vpnQuestion = 'A VPN não conecta depois que troquei minha senha';
    const vpn = await askDemo(vpnQuestion);
    if (vpn.status !== 'solution') throw new Error('O caso de VPN não retornou uma orientação.');
    demoCard('CASO 1 · ORIENTAÇÃO', vpnQuestion, `Artigo ${vpn.article.id}: ${vpn.article.title}`, `A base encontrou uma solução. Nesta simulação, o usuário confirma que ela resolveu o problema.`, 'success');
    await pause(550);

    progress(1);
    const networkQuestion = 'Não consigo acessar a rede nem a pasta compartilhada';
    const network = await askDemo(networkQuestion);
    if (network.status !== 'solution') throw new Error('O caso de rede não retornou uma orientação.');
    const followup = await askDemo(networkQuestion, [network.article.id]);
    if (followup.status !== 'ticket') throw new Error('O encaminhamento do caso de rede falhou.');
    demoCard('CASO 2 · NÃO RESOLVEU', networkQuestion, `Artigo ${network.article.id} testado → prévia de chamado`, 'A resposta negativa foi registrada no histórico; o sistema encerrou as tentativas relevantes e preparou o encaminhamento.', 'review');
    await pause(550);

    progress(2);
    const unknownQuestion = 'Qual é o horário do almoço do refeitório?';
    const unknown = await askDemo(unknownQuestion);
    if (unknown.status !== 'ticket' || unknown.reason !== 'no_match') throw new Error('O caso fora da base não foi encaminhado.');
    demoCard('CASO 3 · FORA DA BASE', unknownQuestion, 'Sem resposta inventada → prévia de chamado', 'Nenhum artigo confiável foi encontrado. A dúvida fica pronta para atendimento humano, sem abrir chamado real.', 'review');
    guidedButton.textContent = '↻ Rodar novamente';
    guidedSteps.forEach((item) => { item.classList.remove('active'); item.classList.add('done'); });
  } catch (error) {
    demoCard('ERRO NA DEMONSTRAÇÃO', 'Não foi possível concluir os casos', 'Tente rodar novamente', error.message, 'error');
    guidedButton.textContent = '↻ Tentar novamente';
  } finally {
    guidedButton.disabled = false;
  }
});

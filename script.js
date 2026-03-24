/* =============================================
   FINANCEFLOW — script.js
   Gustavo Alves · Portfólio Front-end

   ARQUITETURA:
   Estado centralizado → funções CRUD →
   persistência (localStorage) → renderização.
   Toda mudança segue esse fluxo.
============================================= */


/* ══════════════════════════════════════
   1. DADOS E ESTADO GLOBAL
══════════════════════════════════════ */

/* Mapa de categorias: chave → ícone e label.
   Facilita exibir a info certa em cada transação. */
const CATEGORIES = {
  salario:        { icon: '💼', label: 'Salário' },
  freelance:      { icon: '💻', label: 'Freelance' },
  investimento:   { icon: '📈', label: 'Investimento' },
  'outros-receita':{ icon: '✨', label: 'Outros' },
  alimentacao:    { icon: '🍔', label: 'Alimentação' },
  transporte:     { icon: '🚗', label: 'Transporte' },
  moradia:        { icon: '🏠', label: 'Moradia' },
  saude:          { icon: '💊', label: 'Saúde' },
  lazer:          { icon: '🎮', label: 'Lazer' },
  educacao:       { icon: '📚', label: 'Educação' },
  roupas:         { icon: '👕', label: 'Roupas' },
  outros:         { icon: '📦', label: 'Outros' },
};

/* Cores para o gráfico de rosca */
const CHART_COLORS = [
  '#c8ff00','#ff4d6d','#00d4ff','#f79c61',
  '#a161f7','#3ecf8e','#f7e161','#f761d4',
];

/* Nomes dos meses em português */
const MONTHS_PT = [
  'Janeiro','Fevereiro','Março','Abril','Maio','Junho',
  'Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'
];

/* Estado global — fonte única da verdade */
let state = {
  transactions: [],               // todas as transações
  currentMonth: new Date().getMonth(),  // 0=Jan … 11=Dez
  currentYear:  new Date().getFullYear(),
  editingId:    null,             // null = nova | string = editando
  selectedType: 'income',         // tipo no formulário
  chart:        null,             // instância do Chart.js
};


/* ══════════════════════════════════════
   2. PERSISTÊNCIA — localStorage
══════════════════════════════════════ */

/* Salva o array de transações como JSON */
function saveToStorage() {
  localStorage.setItem('financeflow_transactions', JSON.stringify(state.transactions));
}

/* Carrega as transações salvas (ou array vazio) */
function loadFromStorage() {
  const saved = localStorage.getItem('financeflow_transactions');
  return saved ? JSON.parse(saved) : [];
}


/* ══════════════════════════════════════
   3. UTILITÁRIOS
══════════════════════════════════════ */

/* Formata número para moeda brasileira
   Ex: 1500.5 → "R$ 1.500,50" */
function formatCurrency(value) {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency', currency: 'BRL',
  }).format(value);
}

/* Converte "2026-03-15" → "15/03/2026" */
function formatDate(dateStr) {
  const [y, m, d] = dateStr.split('-');
  return `${d}/${m}/${y}`;
}

/* "Março 2026" */
function getMonthName(monthIndex, year) {
  return `${MONTHS_PT[monthIndex]} ${year}`;
}

/* ID único: timestamp + aleatoriedade */
function generateId() {
  return `${Date.now()}_${Math.random().toString(36).slice(2,7)}`;
}

/* Escapa HTML para prevenir XSS */
function escapeHTML(str) {
  const map = { '&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#039;' };
  return str.replace(/[&<>"']/g, ch => map[ch]);
}


/* ══════════════════════════════════════
   4. REFERÊNCIAS AO DOM
══════════════════════════════════════ */

const modalOverlay   = document.getElementById('modalOverlay');
const toastEl        = document.getElementById('toast');
const emptyState     = document.getElementById('emptyState');
const transactionList= document.getElementById('transactionList');
const chartCanvas    = document.getElementById('categoryChart');
const chartEmptyEl   = document.getElementById('chartEmpty');

/* Inputs */
const inputDesc   = document.getElementById('inputDescription');
const inputAmt    = document.getElementById('inputAmount');
const inputCat    = document.getElementById('inputCategory');
const inputDate   = document.getElementById('inputDate');
const editingIdEl = document.getElementById('editingId');

/* Botões de tipo */
const typeBtnIncome  = document.getElementById('typeIncome');
const typeBtnExpense = document.getElementById('typeExpense');


/* ══════════════════════════════════════
   5. MODAL
══════════════════════════════════════ */

/* Abre o modal.
   Se passar um id, entra em modo edição. */
function openModal(transactionId = null) {
  state.editingId = transactionId;

  if (transactionId) {
    // Modo edição: preenche os campos com os dados existentes
    const t = state.transactions.find(x => x.id === transactionId);
    if (!t) return;
    document.getElementById('modalTitle').textContent = 'Editar Transação';
    setType(t.type);
    inputDesc.value  = t.description;
    inputAmt.value   = t.amount;
    inputCat.value   = t.category;
    inputDate.value  = t.date;
    editingIdEl.value= t.id;
  } else {
    // Modo criação: limpa tudo
    document.getElementById('modalTitle').textContent = 'Nova Transação';
    resetForm();
    // Data padrão: hoje
    inputDate.value = new Date().toISOString().split('T')[0];
  }

  clearErrors();
  modalOverlay.classList.add('active');
  inputDesc.focus();
}

function closeModal() {
  modalOverlay.classList.remove('active');
  state.editingId = null;
  resetForm();
}

function resetForm() {
  inputDesc.value = '';
  inputAmt.value  = '';
  inputCat.value  = '';
  inputDate.value = '';
  editingIdEl.value = '';
  setType('income');
}

/* Define o tipo selecionado e atualiza os botões visuais */
function setType(type) {
  state.selectedType = type;
  typeBtnIncome.classList.toggle('active',  type === 'income');
  typeBtnExpense.classList.toggle('active', type === 'expense');
}


/* ══════════════════════════════════════
   6. VALIDAÇÃO
══════════════════════════════════════ */

function clearErrors() {
  ['Description','Amount','Category','Date'].forEach(field => {
    const el = document.getElementById(`error${field}`);
    if (el) el.textContent = '';
  });
  [inputDesc, inputAmt, inputCat, inputDate].forEach(el => el.classList.remove('error'));
}

function showFieldError(fieldId, message) {
  const field = document.getElementById(fieldId);
  const errorId = 'error' + fieldId.replace('input','');
  const errorEl = document.getElementById(errorId);
  if (field) field.classList.add('error');
  if (errorEl) errorEl.textContent = message;
}

function validateForm() {
  clearErrors();
  let valid = true;

  const desc   = inputDesc.value.trim();
  const amount = parseFloat(inputAmt.value);
  const cat    = inputCat.value;
  const date   = inputDate.value;

  if (!desc || desc.length < 2) {
    showFieldError('inputDescription', 'Informe uma descrição (mín. 2 caracteres).');
    valid = false;
  }
  if (!inputAmt.value || isNaN(amount) || amount <= 0) {
    showFieldError('inputAmount', 'Informe um valor maior que zero.');
    valid = false;
  } else if (amount > 999999999) {
    showFieldError('inputAmount', 'Valor muito alto.');
    valid = false;
  }
  if (!cat) {
    showFieldError('inputCategory', 'Selecione uma categoria.');
    valid = false;
  }
  if (!date) {
    showFieldError('inputDate', 'Selecione uma data.');
    valid = false;
  }

  return valid;
}


/* ══════════════════════════════════════
   7. TOAST (notificação temporária)
══════════════════════════════════════ */

function showToast(message, type = 'success') {
  toastEl.textContent = message;
  toastEl.className = `toast show ${type}`;
  setTimeout(() => toastEl.classList.remove('show'), 3000);
}


/* ══════════════════════════════════════
   8. CRUD
══════════════════════════════════════ */

/* Salva transação nova ou editada */
function saveTransaction() {
  if (!validateForm()) return;

  const data = {
    id:          generateId(),
    type:        state.selectedType,
    description: inputDesc.value.trim(),
    amount:      parseFloat(parseFloat(inputAmt.value).toFixed(2)),
    category:    inputCat.value,
    date:        inputDate.value,
    createdAt:   new Date().toISOString(),
  };

  if (state.editingId) {
    // Edição: substitui o objeto no array
    data.id = state.editingId;
    const idx = state.transactions.findIndex(t => t.id === state.editingId);
    state.transactions[idx] = data;
    showToast('Transação atualizada! ✓', 'success');
  } else {
    // Criação: insere no início (mais recente primeiro)
    state.transactions.unshift(data);
    showToast('Transação adicionada! ✓', 'success');
  }

  saveToStorage();
  closeModal();
  renderAll();
}

/* Deleta após confirmação via modal customizado */
function deleteTransaction(id) {
  const t = state.transactions.find(t => t.id === id);
  if (!t) return;
  showConfirm(`Remover "${escapeHTML(t.description)}"?`, () => {
    state.transactions = state.transactions.filter(t => t.id !== id);
    saveToStorage();
    renderAll();
    showToast('Transação removida.', 'info');
  });
}

/* ── MODAL DE CONFIRMAÇÃO CUSTOMIZADO ──
   Substitui o confirm() nativo do browser,
   que quebra o estilo e exibe o domínio. */
function showConfirm(message, onConfirm) {
  // Cria o overlay dinamicamente
  const overlay = document.createElement('div');
  overlay.className = 'confirm-overlay';
  overlay.innerHTML = `
    <div class="confirm-box">
      <p class="confirm-msg">${message}</p>
      <div class="confirm-actions">
        <button class="confirm-btn confirm-btn--cancel">Cancelar</button>
        <button class="confirm-btn confirm-btn--ok">Remover</button>
      </div>
    </div>`;
  document.body.appendChild(overlay);

  // Pequeno delay para a animação de entrada funcionar
  requestAnimationFrame(() => overlay.classList.add('active'));

  function close() { overlay.classList.remove('active'); setTimeout(() => overlay.remove(), 200); }

  overlay.querySelector('.confirm-btn--cancel').addEventListener('click', close);
  overlay.querySelector('.confirm-btn--ok').addEventListener('click', () => {
    close();
    onConfirm(); // executa a ação confirmada
  });
  // Fecha ao clicar fora
  overlay.addEventListener('click', e => { if (e.target === overlay) close(); });
}


/* ══════════════════════════════════════
   9. FILTRO DE MÊS
══════════════════════════════════════ */

/* Retorna só as transações do mês/ano selecionado */
function getFilteredTransactions() {
  return state.transactions.filter(t => {
    const [y, m] = t.date.split('-').map(Number);
    return m - 1 === state.currentMonth && y === state.currentYear;
  });
}

function nextMonth() {
  if (state.currentMonth === 11) { state.currentMonth = 0; state.currentYear++; }
  else state.currentMonth++;
  renderAll();
}

function prevMonth() {
  if (state.currentMonth === 0) { state.currentMonth = 11; state.currentYear--; }
  else state.currentMonth--;
  renderAll();
}


/* ══════════════════════════════════════
   10. RENDERIZAÇÃO
══════════════════════════════════════ */

/* Renderiza TUDO — chamado sempre que o estado muda */
function renderAll() {
  const filtered = getFilteredTransactions();
  renderHeader();
  renderSummaryCards(filtered);
  renderTransactionList(filtered);
  renderChart(filtered);
}

/* Atualiza o label do mês */
function renderHeader() {
  document.getElementById('monthLabel').textContent =
    getMonthName(state.currentMonth, state.currentYear);
}

/* Atualiza os cards de saldo, receitas e despesas */
function renderSummaryCards(transactions) {
  const incomes  = transactions.filter(t => t.type === 'income');
  const expenses = transactions.filter(t => t.type === 'expense');

  const totalIncome  = incomes.reduce((s, t) => s + t.amount, 0);
  const totalExpense = expenses.reduce((s, t) => s + t.amount, 0);
  const balance      = totalIncome - totalExpense;

  document.getElementById('totalBalance').textContent = formatCurrency(balance);
  document.getElementById('totalIncome').textContent  = formatCurrency(totalIncome);
  document.getElementById('totalExpense').textContent = formatCurrency(totalExpense);
  document.getElementById('incomeCount').textContent  = `${incomes.length} entrada${incomes.length !== 1 ? 's' : ''}`;
  document.getElementById('expenseCount').textContent = `${expenses.length} saída${expenses.length !== 1 ? 's' : ''}`;

  const statusEl = document.getElementById('balanceStatus');
  if (transactions.length === 0)  statusEl.textContent = 'Nenhuma transação';
  else if (balance > 0)           statusEl.textContent = '↑ Saldo positivo';
  else if (balance < 0)           statusEl.textContent = '↓ Saldo negativo';
  else                            statusEl.textContent = '= Saldo zerado';

  /* Muda a cor do saldo conforme o resultado */
  const balanceEl = document.getElementById('totalBalance');
  balanceEl.style.color = balance > 0
    ? 'var(--accent)'
    : balance < 0
      ? 'var(--accent2)'
      : 'var(--text)';
}

/* Renderiza a lista de transações */
function renderTransactionList(transactions) {
  document.getElementById('transactionCount').textContent =
    `${transactions.length} registro${transactions.length !== 1 ? 's' : ''}`;

  if (transactions.length === 0) {
    emptyState.style.display    = 'flex';
    transactionList.style.display = 'none';
    return;
  }

  emptyState.style.display    = 'none';
  transactionList.style.display = 'block';

  /* Ordena por data mais recente */
  const sorted = [...transactions].sort((a, b) => b.date.localeCompare(a.date));

  /* map() transforma cada transação em HTML */
  transactionList.innerHTML = sorted.map(t => {
    const cat  = CATEGORIES[t.category] || { icon: '💰', label: t.category };
    const sign = t.type === 'income' ? '+' : '-';
    const amt  = `${sign} ${formatCurrency(t.amount)}`;

    return `
      <li class="transaction-item">
        <div class="transaction-icon transaction-icon--${t.type}">
          ${cat.icon}
        </div>
        <div class="transaction-info">
          <p class="transaction-desc">${escapeHTML(t.description)}</p>
          <p class="transaction-meta">${cat.label} · ${formatDate(t.date)}</p>
        </div>
        <div class="transaction-right">
          <span class="transaction-amount transaction-amount--${t.type}">${amt}</span>
          <div class="transaction-actions">
            <button class="action-btn action-btn--edit"
              onclick="openModal('${t.id}')"
              title="Editar" aria-label="Editar">✎</button>
            <button class="action-btn action-btn--delete"
              onclick="deleteTransaction('${t.id}')"
              title="Excluir" aria-label="Excluir">✕</button>
          </div>
        </div>
      </li>`;
  }).join('');
}

/* Renderiza o gráfico de rosca com Chart.js */
function renderChart(transactions) {
  const expenses = transactions.filter(t => t.type === 'expense');

  if (expenses.length === 0) {
    chartCanvas.style.display  = 'none';
    chartEmptyEl.style.display = 'block';
    if (state.chart) { state.chart.destroy(); state.chart = null; }
    return;
  }

  chartCanvas.style.display  = 'block';
  chartEmptyEl.style.display = 'none';

  /* Agrupa valores por categoria */
  const grouped = {};
  expenses.forEach(t => {
    const label = CATEGORIES[t.category]?.label || t.category;
    grouped[label] = (grouped[label] || 0) + t.amount;
  });

  const labels = Object.keys(grouped);
  const data   = Object.values(grouped);

  const config = {
    type: 'doughnut',
    data: {
      labels,
      datasets: [{
        data,
        backgroundColor: CHART_COLORS.slice(0, labels.length),
        borderWidth: 2,
        borderColor: 'transparent',
        hoverOffset: 8,
      }],
    },
    options: {
      responsive: true,
      maintainAspectRatio: false,
      cutout: '68%',
      plugins: {
        legend: {
          position: 'bottom',
          labels: {
            padding: 14,
            usePointStyle: true,
            color: '#666',
            font: { family: 'DM Mono', size: 11 },
          },
        },
        tooltip: {
          callbacks: {
            label: (ctx) => ` ${formatCurrency(ctx.parsed)}`,
          },
        },
      },
    },
  };

  if (state.chart) {
    /* Atualiza o gráfico existente sem recriar */
    state.chart.data = config.data;
    state.chart.update();
  } else {
    state.chart = new Chart(chartCanvas, config);
  }
}


/* ══════════════════════════════════════
   11. CURSOR CUSTOMIZADO
   Idêntico ao do portfólio.
══════════════════════════════════════ */

const cursor = document.getElementById('cursor');
const ring   = document.getElementById('cursor-ring');
let mx = 0, my = 0, rx = 0, ry = 0;

document.addEventListener('mousemove', e => {
  mx = e.clientX; my = e.clientY;
  cursor.style.left = mx + 'px';
  cursor.style.top  = my + 'px';
});

function animateCursor() {
  rx += (mx - rx) * 0.12;
  ry += (my - ry) * 0.12;
  ring.style.left = rx + 'px';
  ring.style.top  = ry + 'px';
  requestAnimationFrame(animateCursor);
}
animateCursor();

/* Expande ao passar em links/botões */
document.querySelectorAll('a, button').forEach(el => {
  el.addEventListener('mouseenter', () => {
    cursor.style.width = '20px'; cursor.style.height = '20px';
    ring.style.width   = '56px'; ring.style.height   = '56px';
    ring.style.opacity = '0.8';
  });
  el.addEventListener('mouseleave', () => {
    cursor.style.width = '12px'; cursor.style.height = '12px';
    ring.style.width   = '36px'; ring.style.height   = '36px';
    ring.style.opacity = '0.5';
  });
});

/* Esconde o cursor customizado quando está sobre o canvas do gráfico.
   O canvas tem seu próprio cursor do Chart.js e os elementos
   do cursor customizado ficam visíveis por cima de forma estranha. */
chartCanvas.addEventListener('mouseenter', () => {
  cursor.style.opacity = '0';
  ring.style.opacity   = '0';
});
chartCanvas.addEventListener('mouseleave', () => {
  cursor.style.opacity = '1';
  ring.style.opacity   = '0.5';
});

document.querySelectorAll('a, button').forEach(el => {
  el.addEventListener('mouseenter', () => {
    cursor.style.width = '20px'; cursor.style.height = '20px';
    ring.style.width   = '56px'; ring.style.height   = '56px';
    ring.style.opacity = '0.8';
  });
  el.addEventListener('mouseleave', () => {
    cursor.style.width = '12px'; cursor.style.height = '12px';
    ring.style.width   = '36px'; ring.style.height   = '36px';
    ring.style.opacity = '0.5';
  });
});


/* ══════════════════════════════════════
   12. EVENT LISTENERS
══════════════════════════════════════ */

/* Header scroll */
const navbar = document.getElementById('navbar');
window.addEventListener('scroll', () => {
  navbar.classList.toggle('scrolled', window.scrollY > 40);
});

/* Modal */
document.getElementById('btnOpenModal').addEventListener('click', () => openModal());
document.getElementById('btnCloseModal').addEventListener('click', closeModal);
document.getElementById('btnCancel').addEventListener('click', closeModal);
document.getElementById('btnSave').addEventListener('click', saveTransaction);

/* Fecha ao clicar fora do modal */
modalOverlay.addEventListener('click', e => {
  if (e.target === modalOverlay) closeModal();
});

/* Tipo (receita/despesa) */
typeBtnIncome.addEventListener('click',  () => setType('income'));
typeBtnExpense.addEventListener('click', () => setType('expense'));

/* Navegação de mês */
document.getElementById('prevMonth').addEventListener('click', prevMonth);
document.getElementById('nextMonth').addEventListener('click', nextMonth);

/* Teclado: Escape fecha o modal */
document.addEventListener('keydown', e => {
  if (e.key === 'Escape' && modalOverlay.classList.contains('active')) closeModal();
  /* Enter no modal salva (exceto em select/button) */
  if (e.key === 'Enter' && modalOverlay.classList.contains('active')) {
    const tag = document.activeElement.tagName;
    if (tag !== 'SELECT' && tag !== 'BUTTON') saveTransaction();
  }
});

/* Remove erro visual ao digitar */
[inputDesc, inputAmt, inputCat, inputDate].forEach(el => {
  el.addEventListener('input', () => el.classList.remove('error'));
});


/* ══════════════════════════════════════
   13. INICIALIZAÇÃO
══════════════════════════════════════ */

function init() {
  /* Carrega transações salvas */
  state.transactions = loadFromStorage();

  /* Dados de exemplo se não houver nada salvo */
  if (state.transactions.length === 0) {
    const y = state.currentYear;
    const m = String(state.currentMonth + 1).padStart(2, '0');
    state.transactions = [
      { id: generateId(), type: 'income',  description: 'Salário',          amount: 5000, category: 'salario',     date: `${y}-${m}-05`, createdAt: new Date().toISOString() },
      { id: generateId(), type: 'income',  description: 'Freelance React',  amount: 1200, category: 'freelance',   date: `${y}-${m}-10`, createdAt: new Date().toISOString() },
      { id: generateId(), type: 'expense', description: 'Aluguel',          amount: 1500, category: 'moradia',     date: `${y}-${m}-01`, createdAt: new Date().toISOString() },
      { id: generateId(), type: 'expense', description: 'Supermercado',     amount: 680,  category: 'alimentacao', date: `${y}-${m}-08`, createdAt: new Date().toISOString() },
      { id: generateId(), type: 'expense', description: 'Netflix + Spotify',amount: 80,   category: 'lazer',       date: `${y}-${m}-12`, createdAt: new Date().toISOString() },
      { id: generateId(), type: 'expense', description: 'Transporte',       amount: 250,  category: 'transporte',  date: `${y}-${m}-15`, createdAt: new Date().toISOString() },
    ];
    saveToStorage();
  }

  renderAll();
}

init();

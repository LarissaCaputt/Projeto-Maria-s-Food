/* ==========================================================================
   MARIA'S FOOD — LÓGICA DO PROTÓTIPO ACESSÍVEL (VOZ, DITADO E USER STORIES)
   ========================================================================== */

const STORAGE_KEY = 'marias_food_data_v1';

const defaultState = {
  muted: false,
  user: null, // { name, phone, email, pin }
  store: {
    name: '',
    category: '',
    payments: [],
    isOpen: false
  },
  products: [], // { id, name, priceCents, image, emoji }
  orders: [],   // { id, customer, productName, totalCents, payment, stage }
  salesTodayCents: 0
};

let state = loadState();
let lastSpokenText = "Bem-vindo ao Maria's Food. Toque em Criar Conta para começar.";

function loadState() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved ? { ...defaultState, ...JSON.parse(saved) } : { ...defaultState };
  } catch (e) {
    return { ...defaultState };
  }
}

function saveState() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch (e) {
    // Fallback em memória caso o navegador bloqueie localStorage
  }
}

/* ==================== SÍNTESE DE VOZ & MUDO ==================== */
function speak(text) {
  lastSpokenText = text;
  const bannerText = document.getElementById('speech-text');
  if (bannerText) bannerText.textContent = text;

  if (state.muted || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(text);
    utter.lang = 'pt-BR';
    utter.rate = 0.95;
    window.speechSynthesis.speak(utter);
  } catch (e) {}
}

function updateMuteUI() {
  const btn = document.getElementById('btn-toggle-mute');
  const label = document.getElementById('mute-label');
  const iconOn = document.getElementById('icon-sound-on');
  const iconOff = document.getElementById('icon-sound-off');
  const btnRepeat = document.getElementById('btn-repeat-voice');

  if (state.muted) {
    btn.classList.add('muted');
    btn.setAttribute('aria-pressed', 'true');
    label.textContent = 'Mudo';
    iconOn.classList.add('hidden');
    iconOff.classList.remove('hidden');
    btnRepeat.classList.add('hidden');
    if ('speechSynthesis' in window) window.speechSynthesis.cancel();
  } else {
    btn.classList.remove('muted');
    btn.setAttribute('aria-pressed', 'false');
    label.textContent = 'Som';
    iconOn.classList.remove('hidden');
    iconOff.classList.add('hidden');
    btnRepeat.classList.remove('hidden');
  }
}

document.getElementById('btn-toggle-mute').addEventListener('click', () => {
  state.muted = !state.muted;
  saveState();
  updateMuteUI();
  if (!state.muted) speak(lastSpokenText);
});

document.getElementById('btn-repeat-voice').addEventListener('click', () => {
  speak(lastSpokenText);
});

/* ==================== DITADO POR MICROFONE ==================== */
function startDictation(onResult, isEmail = false, buttonEl = null) {
  const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!SpeechRecognition) {
    speak('Seu navegador não tem microfone ativado. Por favor, digite no campo.');
    return;
  }

  const recognition = new SpeechRecognition();
  recognition.lang = 'pt-BR';
  recognition.interimResults = false;

  if (buttonEl) buttonEl.classList.add('listening');
  speak('Pode falar agora...');

  recognition.onresult = (event) => {
    let transcript = event.results[0][0].transcript.trim();
    if (isEmail) {
      transcript = transcript
        .toLowerCase()
        .replace(/\s+arroba\s+/g, '@')
        .replace(/arroba/g, '@')
        .replace(/\s+ponto\s+/g, '.')
        .replace(/ponto/g, '.')
        .replace(/\s+/g, '');
    }
    onResult(transcript);
    speak('Você disse: ' + transcript);
  };

  recognition.onerror = () => {
    speak('Não consegui ouvir. Tente falar mais perto ou digite.');
  };

  recognition.onend = () => {
    if (buttonEl) buttonEl.classList.remove('listening');
  };

  recognition.start();
}

/* ==================== NAVEGAÇÃO ENTRE TELAS ==================== */
function showScreen(screenId) {
  document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
  document.getElementById('app-shell').classList.add('hidden');

  if (screenId === 'app-shell') {
    document.getElementById('app-shell').classList.remove('hidden');
    renderApp();
  } else {
    document.getElementById(screenId).classList.add('active');
  }
}

function triggerError(cardEl, errorEl, msg) {
  errorEl.textContent = msg;
  errorEl.classList.remove('hidden');
  cardEl.classList.remove('shake');
  void cardEl.offsetWidth;
  cardEl.classList.add('shake');
  if (navigator.vibrate) navigator.vibrate(180);
  speak(msg);
}

/* ==================== FORMATAÇÃO ==================== */
function formatPhone(digits) {
  const d = digits.padEnd(11, '_');
  return `(${d.slice(0,2)}) ${d.slice(2,7)}-${d.slice(7,11)}`;
}

function formatPin(digits) {
  return '●'.repeat(digits.length) + '○'.repeat(4 - digits.length);
}

function formatMoney(cents) {
  return (cents / 100).toLocaleString('pt-BR', { style: 'currency', currency: 'BRL' });
}

/* ==================== FLUXO 1: REALIZAR CADASTRO (5 PASSOS SEM CPF) ==================== */
const regSteps = [
  { key: 'name', type: 'text', question: 'Qual é o seu nome?', hint: 'Digite seu nome ou aperte o microfone para falar.' },
  { key: 'phone', type: 'phone', question: 'Qual é o seu celular?', hint: 'Digite os 11 números com DDD no teclado abaixo.' },
  { key: 'email', type: 'email', question: 'Qual é o seu e-mail?', hint: 'Se não tiver e-mail, toque em Pular.' },
  { key: 'pin', type: 'pin', question: 'Crie uma senha de 4 números', hint: 'Escolha 4 números fáceis de lembrar.' },
  { key: 'pinConfirm', type: 'pin', question: 'Repita a senha de 4 números', hint: 'Digite os mesmos 4 números de novo.' }
];

let regIndex = 0;
let regDraft = { name: '', phone: '', email: '', pin: '', pinConfirm: '' };

function startRegister() {
  regIndex = 0;
  regDraft = { name: '', phone: '', email: '', pin: '', pinConfirm: '' };
  showScreen('screen-register');
  renderRegStep();
}

function renderRegStep() {
  const step = regSteps[regIndex];
  document.getElementById('reg-question').textContent = step.question;
  document.getElementById('reg-hint').textContent = step.hint;
  document.getElementById('reg-error').classList.add('hidden');

  const dots = document.getElementById('reg-dots');
  dots.innerHTML = regSteps.map((_, i) =>
    `<span class="step-dot ${i < regIndex ? 'done' : i === regIndex ? 'active' : ''}"></span>`
  ).join('');

  const textArea = document.getElementById('reg-text-area');
  const numArea = document.getElementById('reg-num-area');
  const skipBtn = document.getElementById('reg-btn-skip');

  if (step.type === 'text' || step.type === 'email') {
    textArea.classList.remove('hidden');
    numArea.classList.add('hidden');
    const input = document.getElementById('reg-text-input');
    input.value = regDraft[step.key];
    input.placeholder = step.type === 'email' ? 'exemplo@email.com' : 'Seu nome';
    skipBtn.classList.toggle('hidden', step.type !== 'email');
  } else {
    textArea.classList.add('hidden');
    numArea.classList.remove('hidden');
    skipBtn.classList.add('hidden');
    updateRegNumDisplay();
  }

  speak(step.question + ' ' + step.hint);
}

function updateRegNumDisplay() {
  const step = regSteps[regIndex];
  const val = regDraft[step.key];
  document.getElementById('reg-num-display').textContent =
    step.type === 'phone' ? formatPhone(val) : formatPin(val);
}

document.getElementById('reg-mic-btn').addEventListener('click', (e) => {
  const step = regSteps[regIndex];
  startDictation((text) => {
    document.getElementById('reg-text-input').value = text;
    regDraft[step.key] = text;
  }, step.type === 'email', e.currentTarget);
});

document.getElementById('reg-btn-skip').addEventListener('click', () => {
  regDraft.email = '';
  regIndex++;
  renderRegStep();
});

document.getElementById('reg-btn-back').addEventListener('click', () => {
  if (regIndex > 0) {
    regIndex--;
    renderRegStep();
  } else {
    showScreen('screen-landing');
    speak("Tela inicial do Maria's Food.");
  }
});

document.getElementById('reg-btn-next').addEventListener('click', () => {
  const step = regSteps[regIndex];
  const card = document.getElementById('reg-card');
  const err = document.getElementById('reg-error');

  if (step.type === 'text') {
    const val = document.getElementById('reg-text-input').value.trim();
    if (val.length < 2) return triggerError(card, err, 'Por favor, diga ou digite seu nome.');
    regDraft.name = val;
  } else if (step.type === 'phone') {
    if (regDraft.phone.length < 11) return triggerError(card, err, 'Faltam números no celular. Digite 11 números.');
  } else if (step.type === 'email') {
    regDraft.email = document.getElementById('reg-text-input').value.trim();
  } else if (step.type === 'pin') {
    if (regDraft.pin.length < 4) return triggerError(card, err, 'Digite 4 números para sua senha.');
  } else if (step.key === 'pinConfirm') {
    if (regDraft.pinConfirm !== regDraft.pin) {
      regDraft.pinConfirm = '';
      updateRegNumDisplay();
      return triggerError(card, err, 'As senhas não são iguais. Digite os 4 números de novo.');
    }
  }

  if (regIndex < regSteps.length - 1) {
    regIndex++;
    renderRegStep();
  } else {
    state.user = {
      name: regDraft.name,
      phone: regDraft.phone,
      email: regDraft.email,
      pin: regDraft.pin
    };
    saveState();
    showScreen('app-shell');
    speak(`Parabéns, ${state.user.name}! Sua conta foi criada. Agora cadastre sua loja.`);
  }
});

/* ==================== FLUXO 2: REALIZAR LOGIN ==================== */
let loginStep = 0; // 0 = phone, 1 = pin
let loginDraft = { phone: '', pin: '' };

function startLogin() {
  loginStep = 0;
  loginDraft = { phone: '', pin: '' };
  showScreen('screen-login');
  renderLoginStep();
}

function renderLoginStep() {
  document.getElementById('login-error').classList.add('hidden');
  document.getElementById('login-not-found-box').classList.add('hidden');
  document.getElementById('login-dots').innerHTML = [0, 1].map(i =>
    `<span class="step-dot ${i < loginStep ? 'done' : i === loginStep ? 'active' : ''}"></span>`
  ).join('');

  if (loginStep === 0) {
    document.getElementById('login-question').textContent = 'Qual é o seu celular?';
    document.getElementById('login-hint').textContent = 'Digite os 11 números da sua conta.';
    document.getElementById('login-num-display').textContent = formatPhone(loginDraft.phone);
    speak('Para entrar, digite o número do seu celular.');
  } else {
    document.getElementById('login-question').textContent = 'Digite sua senha de 4 números';
    document.getElementById('login-hint').textContent = 'Use o teclado numérico abaixo.';
    document.getElementById('login-num-display').textContent = formatPin(loginDraft.pin);
    speak('Agora digite sua senha de 4 números.');
  }
}

document.getElementById('login-btn-back').addEventListener('click', () => {
  if (loginStep === 1) {
    loginStep = 0;
    loginDraft.pin = '';
    renderLoginStep();
  } else {
    showScreen('screen-landing');
  }
});

document.getElementById('login-btn-next').addEventListener('click', () => {
  const card = document.getElementById('login-card');
  const err = document.getElementById('login-error');

  if (loginStep === 0) {
    if (loginDraft.phone.length < 11) return triggerError(card, err, 'Faltam números no celular.');
    if (!state.user || state.user.phone !== loginDraft.phone) {
      document.getElementById('login-not-found-box').classList.remove('hidden');
      return triggerError(card, err, 'Não achei conta com esse celular.');
    }
    loginStep = 1;
    renderLoginStep();
  } else {
    if (loginDraft.pin !== state.user.pin) {
      loginDraft.pin = '';
      document.getElementById('login-num-display').textContent = formatPin('');
      return triggerError(card, err, 'Senha incorreta. Tente novamente.');
    }
    showScreen('app-shell');
    speak(`Olá, ${state.user.name}! Bem-vindo de volta ao Maria's Food.`);
  }
});

document.getElementById('btn-go-register-from-login').addEventListener('click', startRegister);

/* ==================== TECLADOS NUMÉRICOS UNIFICADOS ==================== */
let prodPriceCents = 0;

document.querySelectorAll('.numpad').forEach(pad => {
  pad.addEventListener('click', (e) => {
    const btn = e.target.closest('button');
    if (!btn) return;
    const key = btn.dataset.key;
    const target = pad.dataset.target;

    if (target === 'register') {
      const step = regSteps[regIndex];
      const maxLen = step.type === 'phone' ? 11 : 4;
      let val = regDraft[step.key];
      if (key === 'clear') val = '';
      else if (key === 'del') val = val.slice(0, -1);
      else if (val.length < maxLen) val += key;
      regDraft[step.key] = val;
      updateRegNumDisplay();
    } else if (target === 'login') {
      if (loginStep === 0) {
        if (key === 'clear') loginDraft.phone = '';
        else if (key === 'del') loginDraft.phone = loginDraft.phone.slice(0, -1);
        else if (loginDraft.phone.length < 11) loginDraft.phone += key;
        document.getElementById('login-num-display').textContent = formatPhone(loginDraft.phone);
      } else {
        if (key === 'clear') loginDraft.pin = '';
        else if (key === 'del') loginDraft.pin = loginDraft.pin.slice(0, -1);
        else if (loginDraft.pin.length < 4) loginDraft.pin += key;
        document.getElementById('login-num-display').textContent = formatPin(loginDraft.pin);
      }
    } else if (target === 'price') {
      let raw = String(prodPriceCents);
      if (key === 'clear') raw = '0';
      else if (key === 'del') raw = raw.slice(0, -1) || '0';
      else if (raw.length < 7) raw = raw + key;
      prodPriceCents = parseInt(raw, 10) || 0;
      document.getElementById('prod-price-display').textContent = formatMoney(prodPriceCents);
    }
  });
});

/* ==================== PAINEL PRINCIPAL & ABAS ==================== */
document.querySelectorAll('.nav-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    const tabId = btn.dataset.tab;
    document.querySelectorAll('.nav-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    document.querySelectorAll('.tab-view').forEach(v => v.classList.remove('active'));
    document.getElementById(tabId).classList.add('active');

    const tabNames = {
      'tab-home': 'Tela inicial da sua loja.',
      'tab-orders': 'Tela de pedidos dos clientes.',
      'tab-menu': 'Seu cardápio de produtos.',
      'tab-profile': 'Configurações da sua loja e da sua conta.'
    };
    speak(tabNames[tabId]);
  });
});

document.getElementById('btn-toggle-store').addEventListener('click', () => {
  state.store.isOpen = !state.store.isOpen;
  saveState();
  renderApp();
  speak(state.store.isOpen ? 'Loja aberta! Agora você pode receber pedidos.' : 'Loja fechada.');
});

function renderApp() {
  if (!state.user) return;

  // Saudação e Status da Loja
  document.getElementById('home-greeting').textContent = `Olá, ${state.user.name}!`;
  document.getElementById('home-store-name').textContent = state.store.name || 'Minha Cozinha';
  const pill = document.getElementById('btn-toggle-store');
  const pillLabel = document.getElementById('status-pill-label');
  const statusText = document.getElementById('home-store-status-text');

  if (state.store.isOpen) {
    pill.className = 'status-pill open';
    pillLabel.textContent = 'ABERTA';
    statusText.textContent = 'Recebendo pedidos no Maria's Food';
  } else {
    pill.className = 'status-pill closed';
    pillLabel.textContent = 'FECHADA';
    statusText.textContent = 'Toque no botão para abrir a loja';
  }

  // KPIs
  const newCount = state.orders.filter(o => o.stage === 'new').length;
  const prepCount = state.orders.filter(o => o.stage === 'prep' || o.stage === 'ready').length;
  document.getElementById('kpi-new').textContent = newCount;
  document.getElementById('kpi-prep').textContent = prepCount;
  document.getElementById('kpi-sales').textContent = formatMoney(state.salesTodayCents);

  // Badge na barra inferior
  const badge = document.getElementById('nav-order-badge');
  badge.textContent = newCount;
  badge.classList.toggle('hidden', newCount === 0);

  // Checklist Primeiros Passos
  const hasStore = Boolean(state.store.name);
  const hasProd = state.products.length > 0;
  const hasOrder = state.orders.length > 0;

  const stepStore = document.getElementById('step-setup-store');
  stepStore.classList.toggle('done', hasStore);
  document.getElementById('check-store-icon').textContent = hasStore ? '✓' : '2';

  const stepProd = document.getElementById('step-setup-product');
  stepProd.classList.toggle('done', hasProd);
  document.getElementById('check-prod-icon').textContent = hasProd ? '✓' : '3';

  const stepOrder = document.getElementById('step-test-order');
  stepOrder.classList.toggle('done', hasOrder);
  document.getElementById('check-order-icon').textContent = hasOrder ? '✓' : '4';

  document.getElementById('onboarding-checklist').classList.toggle('hidden', hasStore && hasProd && hasOrder);

  // Perfil
  document.getElementById('prof-store-name').textContent = state.store.name || 'Não cadastrado';
  document.getElementById('prof-store-cat').textContent = state.store.category || 'Não escolhido';
  document.getElementById('prof-store-pay').textContent = state.store.payments.length ? state.store.payments.join(', ') : 'Não configurado';
  document.getElementById('prof-user-name').textContent = state.user.name;
  document.getElementById('prof-user-phone').textContent = formatPhone(state.user.phone);
  document.getElementById('prof-user-email').textContent = state.user.email || 'Não informado';

  renderProducts();
  renderOrders();
}

/* ==================== CADASTRAR / EDITAR LOJA ==================== */
let selectedCategory = '';
let selectedPayments = [];

function openStoreModal() {
  document.getElementById('store-name-input').value = state.store.name || '';
  selectedCategory = state.store.category || '';
  selectedPayments = [...(state.store.payments || [])];

  document.querySelectorAll('#store-category-grid .choice-tile').forEach(t => {
    t.classList.toggle('selected', t.dataset.cat === selectedCategory);
  });
  document.querySelectorAll('#store-payment-grid .pay-tile').forEach(t => {
    t.classList.toggle('selected', selectedPayments.includes(t.dataset.pay));
  });

  document.getElementById('modal-store').classList.remove('hidden');
  speak('Configure sua loja. Fale ou digite o nome, escolha o que vende e as formas de pagamento.');
}

document.getElementById('step-setup-store').addEventListener('click', openStoreModal);
document.getElementById('btn-edit-store').addEventListener('click', openStoreModal);

document.getElementById('btn-mic-store').addEventListener('click', (e) => {
  startDictation((txt) => {
    document.getElementById('store-name-input').value = txt;
  }, false, e.currentTarget);
});

document.querySelectorAll('#store-category-grid .choice-tile').forEach(tile => {
  tile.addEventListener('click', () => {
    selectedCategory = tile.dataset.cat;
    document.querySelectorAll('#store-category-grid .choice-tile').forEach(t => t.classList.remove('selected'));
    tile.classList.add('selected');
    speak(selectedCategory);
  });
});

document.querySelectorAll('#store-payment-grid .pay-tile').forEach(tile => {
  tile.addEventListener('click', () => {
    const pay = tile.dataset.pay;
    if (selectedPayments.includes(pay)) {
      selectedPayments = selectedPayments.filter(p => p !== pay);
      tile.classList.remove('selected');
    } else {
      selectedPayments.push(pay);
      tile.classList.add('selected');
    }
    speak(pay);
  });
});

document.getElementById('btn-save-store').addEventListener('click', () => {
  const name = document.getElementById('store-name-input').value.trim();
  if (!name) {
    speak('Por favor, digite ou fale o nome da sua loja.');
    return;
  }
  state.store.name = name;
  state.store.category = selectedCategory || 'Comida Caseira';
  state.store.payments = selectedPayments.length ? selectedPayments : ['Pix', 'Dinheiro'];
  state.store.isOpen = true;
  saveState();
  document.getElementById('modal-store').classList.add('hidden');
  renderApp();
  speak(`Loja ${name} salva e aberta com sucesso!`);
});

/* ==================== CADASTRAR / EDITAR PRODUTOS ==================== */
let editingProductId = null;
let prodPhotoDataUrl = '';
let prodEmoji = '🍲';

function openProductModal(product = null) {
  editingProductId = product ? product.id : null;
  document.getElementById('modal-prod-title').textContent = product ? 'Editar Produto' : 'Novo Produto';
  document.getElementById('prod-name-input').value = product ? product.name : '';
  prodPriceCents = product ? product.priceCents : 0;
  prodPhotoDataUrl = product ? product.image : '';
  prodEmoji = product ? product.emoji : '🍲';

  document.getElementById('prod-price-display').textContent = formatMoney(prodPriceCents);
  updatePhotoPreview();

  document.getElementById('modal-product').classList.remove('hidden');
  speak(product ? 'Editando produto.' : 'Cadastre um produto. Tire uma foto ou escolha um desenho, fale o nome e digite o preço.');
}

function updatePhotoPreview() {
  const box = document.getElementById('prod-photo-preview');
  if (prodPhotoDataUrl) {
    box.innerHTML = `<img src="${prodPhotoDataUrl}" alt="Foto do produto" />`;
  } else {
    box.textContent = prodEmoji;
  }
}

document.getElementById('btn-open-new-product').addEventListener('click', () => openProductModal());
document.getElementById('step-setup-product').addEventListener('click', () => {
  document.querySelector('[data-tab="tab-menu"]').click();
  openProductModal();
});

document.getElementById('prod-photo-input').addEventListener('change', (e) => {
  const file = e.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    prodPhotoDataUrl = reader.result;
    updatePhotoPreview();
    speak('Foto adicionada!');
  };
  reader.readAsDataURL(file);
});

document.querySelectorAll('#prod-emoji-row button').forEach(btn => {
  btn.addEventListener('click', () => {
    prodPhotoDataUrl = '';
    prodEmoji = btn.dataset.emoji;
    updatePhotoPreview();
  });
});

document.getElementById('btn-mic-prod').addEventListener('click', (e) => {
  startDictation((txt) => {
    document.getElementById('prod-name-input').value = txt;
  }, false, e.currentTarget);
});

document.getElementById('btn-save-product').addEventListener('click', () => {
  const name = document.getElementById('prod-name-input').value.trim();
  if (!name) {
    speak('Fale ou digite o nome do produto.');
    return;
  }
  if (prodPriceCents <= 0) {
    speak('Digite o preço do produto no teclado numérico.');
    return;
  }

  if (editingProductId) {
    const idx = state.products.findIndex(p => p.id === editingProductId);
    if (idx !== -1) {
      state.products[idx] = { id: editingProductId, name, priceCents: prodPriceCents, image: prodPhotoDataUrl, emoji: prodEmoji };
    }
  } else {
    state.products.push({
      id: Date.now().toString(),
      name,
      priceCents: prodPriceCents,
      image: prodPhotoDataUrl,
      emoji: prodEmoji
    });
  }

  saveState();
  document.getElementById('modal-product').classList.add('hidden');
  renderApp();
  speak(`Produto ${name} salvo por ${formatMoney(prodPriceCents)}.`);
});

function renderProducts() {
  const container = document.getElementById('products-list');
  if (!state.products.length) {
    container.innerHTML = `<div class="empty-state">Você ainda não cadastrou nenhum prato.<br>Toque em <strong>NOVO PRODUTO</strong> abaixo.</div>`;
    return;
  }

  container.innerHTML = state.products.map(p => `
    <div class="product-card">
      <div class="product-info">
        <h3>${p.name}</h3>
        <div class="product-price">${formatMoney(p.priceCents)}</div>
        <div class="product-btns">
          <button type="button" class="btn-outline-sm" onclick="editProduct('${p.id}')">Editar</button>
          <button type="button" class="btn-del-sm" onclick="deleteProduct('${p.id}')">Apagar</button>
        </div>
      </div>
      <div class="product-thumb">
        ${p.image ? `<img src="${p.image}" alt="${p.name}">` : p.emoji}
      </div>
    </div>
  `).join('');
}

window.editProduct = function(id) {
  const prod = state.products.find(p => p.id === id);
  if (prod) openProductModal(prod);
};

window.deleteProduct = function(id) {
  const prod = state.products.find(p => p.id === id);
  if (!prod) return;
  if (confirm(`Deseja apagar "${prod.name}" do cardápio?`)) {
    state.products = state.products.filter(p => p.id !== id);
    saveState();
    renderApp();
    speak(`Produto ${prod.name} apagado.`);
  }
};

/* ==================== PEDIDOS (CONFIRMAR E FINALIZAR) ==================== */
let currentOrderStage = 'new';

document.querySelectorAll('.stage-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    currentOrderStage = btn.dataset.stage;
    document.querySelectorAll('.stage-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    renderOrders();
  });
});

function simulateCustomerOrder() {
  if (!state.products.length) {
    speak('Cadastre primeiro um produto no cardápio para receber pedidos.');
    document.querySelector('[data-tab="tab-menu"]').click();
    return;
  }
  const randomProd = state.products[Math.floor(Math.random() * state.products.length)];
  const customers = ['Ana Paula', 'Carlos Eduardo', 'Dona Lúcia', 'João Pedro'];
  const customer = customers[Math.floor(Math.random() * customers.length)];
  const pay = state.store.payments.length ? state.store.payments[0] : 'Pix';

  const order = {
    id: Math.floor(100 + Math.random() * 900).toString(),
    customer,
    productName: `1x ${randomProd.name}`,
    totalCents: randomProd.priceCents,
    payment: pay,
    stage: 'new'
  };

  state.orders.unshift(order);
  saveState();
  currentOrderStage = 'new';
  document.querySelector('[data-tab="tab-orders"]').click();
  document.querySelectorAll('.stage-btn').forEach(b => b.classList.toggle('active', b.dataset.stage === 'new'));
  renderApp();
  speak(`Novo pedido! ${customer} pediu ${randomProd.name}, pagamento em ${pay}. Toque em Aceitar se você tem o produto.`);
}

document.getElementById('btn-sim-order').addEventListener('click', simulateCustomerOrder);
document.getElementById('btn-home-sim-order').addEventListener('click', simulateCustomerOrder);
document.getElementById('step-test-order').addEventListener('click', simulateCustomerOrder);

function renderOrders() {
  ['new', 'prep', 'ready', 'done'].forEach(st => {
    document.getElementById(`cnt-${st}`).textContent = state.orders.filter(o => o.stage === st).length;
  });

  const filtered = state.orders.filter(o => o.stage === currentOrderStage);
  const container = document.getElementById('orders-list');

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state">Nenhum pedido nesta etapa no momento.</div>`;
    return;
  }

  container.innerHTML = filtered.map(o => {
    let actionHtml = '';
    if (o.stage === 'new') {
      actionHtml = `
        <button type="button" class="btn-reject" onclick="rejectOrder('${o.id}')">✕ RECUSAR</button>
        <button type="button" class="btn-accept" onclick="advanceOrder('${o.id}', 'prep')">✓ ACEITAR PEDIDO</button>
      `;
    } else if (o.stage === 'prep') {
      actionHtml = `
        <button type="button" class="btn-advance" onclick="advanceOrder('${o.id}', 'ready')">PRONTO PARA ENTREGADOR BUSCAR</button>
      `;
    } else if (o.stage === 'ready') {
      actionHtml = `
        <button type="button" class="btn-advance" onclick="advanceOrder('${o.id}', 'done')">CONFIRMAR ENVIO DO PEDIDO</button>
      `;
    } else {
      actionHtml = `<span style="color:var(--verde);font-weight:800;">✓ Pedido entregue / finalizado</span>`;
    }

    return `
      <div class="order-card">
        <div class="order-top">
          <span>Pedido #${o.id} • ${o.customer}</span>
          <span>${formatMoney(o.totalCents)}</span>
        </div>
        <div class="order-item-line">${o.productName}</div>
        <div class="order-meta">Pagamento: <strong>${o.payment}</strong></div>
        <div class="order-actions">${actionHtml}</div>
      </div>
    `;
  }).join('');
}

window.advanceOrder = function(id, nextStage) {
  const order = state.orders.find(o => o.id === id);
  if (!order) return;
  order.stage = nextStage;
  if (nextStage === 'done') {
    state.salesTodayCents += order.totalCents;
  }
  saveState();
  renderApp();

  const msgs = {
    prep: 'Pedido aceito! Prepare a comida e avise quando estiver pronta.',
    ready: 'Pedido marcado como pronto! O entregador já pode vir buscar.',
    done: 'Pedido enviado e finalizado! Valor somado nas suas vendas de hoje.'
  };
  speak(msgs[nextStage]);
};

window.rejectOrder = function(id) {
  if (confirm('Tem certeza que deseja recusar este pedido?')) {
    state.orders = state.orders.filter(o => o.id !== id);
    saveState();
    renderApp();
    speak('Pedido recusado.');
  }
};

/* ==================== EDITAR MINHAS INFORMAÇÕES ==================== */
document.getElementById('btn-edit-account').addEventListener('click', () => {
  document.getElementById('edit-acc-name').value = state.user.name;
  document.getElementById('edit-acc-phone').value = state.user.phone;
  document.getElementById('edit-acc-email').value = state.user.email || '';
  document.getElementById('edit-acc-pin').value = state.user.pin;
  document.getElementById('modal-account').classList.remove('hidden');
  speak('Edite suas informações pessoais e toque em Salvar.');
});

document.getElementById('btn-save-account').addEventListener('click', () => {
  const name = document.getElementById('edit-acc-name').value.trim();
  const phone = document.getElementById('edit-acc-phone').value.replace(/\D/g, '');
  const email = document.getElementById('edit-acc-email').value.trim();
  const pin = document.getElementById('edit-acc-pin').value.replace(/\D/g, '');

  if (name.length < 2 || phone.length !== 11 || pin.length !== 4) {
    speak('Verifique seu nome, celular com 11 números e senha com 4 números.');
    return;
  }

  state.user = { name, phone, email, pin };
  saveState();
  document.getElementById('modal-account').classList.add('hidden');
  renderApp();
  speak('Suas informações foram atualizadas!');
});

/* ==================== FECHAR MODAIS & LOGOUT ==================== */
document.querySelectorAll('.btn-close-modal').forEach(btn => {
  btn.addEventListener('click', () => {
    document.getElementById(btn.dataset.close).classList.add('hidden');
  });
});

document.getElementById('btn-logout').addEventListener('click', () => {
  showScreen('screen-landing');
  speak('Você saiu da sua conta. Toque em Entrar quando quiser voltar.');
});

/* ==================== INICIALIZAÇÃO ==================== */
document.getElementById('btn-start-register').addEventListener('click', startRegister);
document.getElementById('btn-start-login').addEventListener('click', startLogin);

updateMuteUI();
if (state.user) {
  showScreen('app-shell');
} else {
  showScreen('screen-landing');
}

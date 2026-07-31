// ── UI Utilities ────────────────────────────────────────────────────

const chatWindow = document.getElementById('chat-window');
const typingEl   = document.getElementById('typing-indicator');
const typingLbl  = document.getElementById('typing-label');
const badgeGpt   = document.getElementById('badge-gpt');
const badgeGroq  = document.getElementById('badge-groq');
const lastModel  = document.getElementById('last-model-info');

// ── Sounds ──────────────────────────────────────────────────────────
const audioCtx = new (window.AudioContext || window.webkitAudioContext)();

function playTone(freq, duration, type = 'sine') {
  if (audioCtx.state === 'suspended') audioCtx.resume();
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, audioCtx.currentTime);
  gain.gain.setValueAtTime(0.1, audioCtx.currentTime);
  gain.gain.exponentialRampToValueAtTime(0.0001, audioCtx.currentTime + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start();
  osc.stop(audioCtx.currentTime + duration);
}

export function playSendSound() { playTone(440, 0.1); }
export function playReceiveSound() { playTone(660, 0.15); }

// ── Typing indicator ─────────────────────────────────────────────
export function showTyping(modelHint = '') {
  typingLbl.textContent = modelHint ? `Consultando ${modelHint}...` : 'Pensando...';
  typingEl.classList.add('visible');
  typingEl.setAttribute('aria-hidden', 'false');
  scrollToBottom();
}

export function hideTyping() {
  typingEl.classList.remove('visible');
  typingEl.setAttribute('aria-hidden', 'true');
}

// ── Scroll ───────────────────────────────────────────────────────
export function scrollToBottom() {
  requestAnimationFrame(() => {
    chatWindow.scrollTo({ top: chatWindow.scrollHeight, behavior: 'smooth' });
  });
}

// ── Model badge highlight ────────────────────────────────────────
export function highlightModel(modelStr) {
  badgeGpt.classList.remove('active');
  badgeGroq.classList.remove('active');

  const isGroq = modelStr?.toLowerCase().includes('groq');
  if (isGroq) badgeGroq.classList.add('active');
  else        badgeGpt.classList.add('active');

  setTimeout(() => {
    badgeGpt.classList.remove('active');
    badgeGroq.classList.remove('active');
  }, 3000);

  // Update sidebar last model card
  const tag   = isGroq ? 'groq' : 'gpt';
  const label = isGroq ? '⚡ Groq LLaMA 3.3' : '🧠 GPT-4o';
  const now   = new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });

  lastModel.innerHTML = `
    <span class="model-tag ${tag}">${label}</span>
    <span class="model-tag-time">Última respuesta · ${now}</span>
  `;
}

// ── Render a user message ────────────────────────────────────────
export function appendUserMessage(text) {
  const div = document.createElement('div');
  div.className = 'message message-user';
  div.innerHTML = `
    <div class="msg-avatar">👤</div>
    <div class="msg-body">
      <div class="msg-bubble">${escapeHtml(text)}</div>
      <div class="msg-meta">
        <span class="msg-time">${timeNow()}</span>
      </div>
    </div>
  `;
  chatWindow.appendChild(div);
  scrollToBottom();
}

// ── Render a bot message ─────────────────────────────────────────
export function appendBotMessage(text, modelStr, products = []) {
  const isGroq   = modelStr?.toLowerCase().includes('groq');
  const modelTag = isGroq
    ? '<span class="msg-model-tag groq">⚡ Groq</span>'
    : '<span class="msg-model-tag gpt">🧠 GPT-4o</span>';

  const div = document.createElement('div');
  div.className = 'message message-bot';
  div.innerHTML = `
    <div class="msg-avatar">🤖</div>
    <div class="msg-body">
      <div class="msg-bubble">${formatMarkdown(text)}</div>
      <div class="msg-meta">
        ${modelTag}
        <span class="msg-time">${timeNow()}</span>
      </div>
      ${products.length ? renderProductCards(products) : ''}
    </div>
  `;
  chatWindow.appendChild(div);
  scrollToBottom();
}

// ── Render an error message ──────────────────────────────────────
export function appendErrorMessage(msg) {
  const div = document.createElement('div');
  div.className = 'message message-bot';
  div.innerHTML = `
    <div class="msg-avatar">⚠️</div>
    <div class="msg-body">
      <div class="msg-bubble error-bubble">
        Lo siento, ocurrió un error: <strong>${escapeHtml(msg)}</strong>.<br/>
        Por favor intenta nuevamente.
      </div>
    </div>
  `;
  chatWindow.appendChild(div);
  scrollToBottom();
}

// ── Lead Capture ─────────────────────────────────────────────────
export function renderLeadCapture() {
  const div = document.createElement('div');
  div.className = 'message message-bot lead-capture-msg';
  div.id = 'lead-capture-msg';
  div.innerHTML = `
    <div class="msg-avatar">🤖</div>
    <div class="msg-body">
      <div class="msg-bubble">
        <p><strong>Paso obligatorio para continuar:</strong> escribe tu nombre completo.</p>
      </div>
      <div class="msg-meta">
        <span class="msg-time">${timeNow()}</span>
      </div>
    </div>
  `;
  chatWindow.appendChild(div);
  
  // Update input hint
  const inputEl = document.getElementById('chat-input');
  inputEl.placeholder = "Tu nombre completo...";
  document.getElementById('quick-chips').style.display = 'none'; // hide chips initially
  scrollToBottom();
}

// ── Welcome Menu ─────────────────────────────────────────────────
export function renderWelcomeMenu(userName) {
  const div = document.createElement('div');
  div.className = 'message message-bot welcome-msg';
  div.id = 'welcome-msg';
  div.innerHTML = `
    <div class="msg-avatar">🤖</div>
    <div class="msg-body">
      <div class="msg-bubble">
        <p>¡Hola <strong>${escapeHtml(userName)}</strong>! 👋 Bienvenido a nuestro asistente virtual.</p>
        <p>¿En qué puedo ayudarte hoy?</p>
        <div class="welcome-menu">
          <button class="menu-btn" data-intent="Quiero comprar">Quiero comprar</button>
          <button class="menu-btn" data-intent="Seguimiento Pedido">Seguimiento Pedido</button>
          <button class="menu-btn" data-intent="PostVenta">Soporte PostVenta</button>
        </div>
      </div>
      <div class="msg-meta">
        <span class="msg-time">${timeNow()}</span>
      </div>
    </div>
  `;
  chatWindow.appendChild(div);
  
  // Restore input hint
  const inputEl = document.getElementById('chat-input');
  inputEl.placeholder = "Escribe tu pregunta...";
  document.getElementById('quick-chips').style.display = 'flex'; // show chips again
  scrollToBottom();
}

// ── Streaming Bot Message ────────────────────────────────────────
export function appendBotMessageStream(initialModelStr = '') {
  const isGroq = initialModelStr?.toLowerCase().includes('groq');
  const modelTag = isGroq
    ? '<span class="msg-model-tag groq">⚡ Groq</span>'
    : '<span class="msg-model-tag gpt">🧠 GPT-4o</span>';

  const div = document.createElement('div');
  div.className = 'message message-bot';
  
  // We'll update the text in here
  div.innerHTML = `
    <div class="msg-avatar">🤖</div>
    <div class="msg-body">
      <div class="msg-bubble" id="streaming-bubble"></div>
      <div class="msg-meta" style="opacity: 0" id="streaming-meta">
        ${initialModelStr ? modelTag : ''}
        <span class="msg-time">${timeNow()}</span>
      </div>
    </div>
  `;
  chatWindow.appendChild(div);
  scrollToBottom();

  const bubble = div.querySelector('#streaming-bubble');
  const meta = div.querySelector('#streaming-meta');
  const body = div.querySelector('.msg-body');

  // We remove IDs so they don't clash with the next stream
  bubble.removeAttribute('id');
  meta.removeAttribute('id');

  let fullText = '';

  return {
    appendText(chunk) {
      fullText += chunk;
      bubble.innerHTML = formatMarkdown(fullText);
      scrollToBottom();
    },
    setProducts(products) {
      if (products && products.length) {
        body.insertAdjacentHTML('beforeend', renderProductCards(products));
        scrollToBottom();
      }
    },
    finalize() {
      meta.style.opacity = '1';
    }
  };
}

// ── Render product cards ─────────────────────────────────────────
function renderProductCards(products) {
  if (!products?.length) return '';
  const cards = products.map((p) => {
    const inStock  = p.stock && !p.stock.toLowerCase().includes('sin');
    const stockCls = inStock ? '' : 'out';
    const imgSrc   = p.imageUrl || '';
    return `
      <div class="product-card">
        ${imgSrc ? `<img class="product-img" src="${imgSrc}" alt="${escapeHtml(p.title)}" loading="lazy" onerror="this.style.display='none'" />` : ''}
        <div class="product-info">
          <h4 class="product-title">${escapeHtml(p.title)}</h4>
          <div class="product-meta">
            <span class="product-price">${escapeHtml(p.price)}</span>
            <span class="product-stock ${stockCls}">${escapeHtml(p.stock)}</span>
          </div>
          <a class="product-link" href="${p.url}" target="_blank" rel="noopener">
            Ver producto →
          </a>
        </div>
      </div>
    `;
  }).join('');
  return `<div class="products-row">${cards}</div>`;
}

// ── Update sidebar store info ────────────────────────────────────
export function updateStoreInfo(count, domain) {
  const nameEl = document.getElementById('store-name');
  const countEl = document.getElementById('stat-products');
  if (nameEl)  nameEl.textContent  = domain || '—';
  if (countEl) countEl.textContent = count ?? '—';
}

// ── Helpers ──────────────────────────────────────────────────────
function timeNow() {
  return new Date().toLocaleTimeString('es-CL', { hour: '2-digit', minute: '2-digit' });
}

function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g,'&amp;')
    .replace(/</g,'&lt;')
    .replace(/>/g,'&gt;')
    .replace(/"/g,'&quot;');
}

/** Minimal markdown → HTML or full markdown if marked is loaded */
function formatMarkdown(text) {
  if (window.marked && typeof window.marked.parse === 'function') {
    return window.marked.parse(text);
  }
  return escapeHtml(text)
    // **bold**
    .replace(/\*\*(.*?)\*\*/g, '<strong>$1</strong>')
    // [text](url)
    .replace(/\[([^\]]+)\]\((https?:\/\/[^\)]+)\)/g,
      '<a href="$2" target="_blank" rel="noopener">$1</a>')
    // bare https links
    .replace(/(https?:\/\/[^\s<]+)/g,
      '<a href="$1" target="_blank" rel="noopener">$1</a>')
    // newlines → paragraphs
    .split(/\n\n+/).map(p => `<p>${p.replace(/\n/g,'<br/>')}</p>`).join('');
}

// ── Theme toggle ─────────────────────────────────────────────────
export function initThemeToggle() {
  const btn = document.getElementById('btn-theme');
  const root = document.documentElement;
  const saved = localStorage.getItem('shopbot-theme') || 'dark';
  root.setAttribute('data-theme', saved);

  btn.addEventListener('click', () => {
    const current = root.getAttribute('data-theme');
    const next = current === 'dark' ? 'light' : 'dark';
    root.setAttribute('data-theme', next);
    localStorage.setItem('shopbot-theme', next);
  });
}

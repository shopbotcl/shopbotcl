// ── Chat Controller ─────────────────────────────────────────────────
import { streamChatMessage, fetchProducts, checkHealth } from './api.js';
import {
  showTyping, hideTyping,
  appendUserMessage, appendBotMessage, appendErrorMessage, appendBotMessageStream,
  highlightModel, updateStoreInfo, initThemeToggle,
  playSendSound, playReceiveSound
} from './ui.js';

// ── State ────────────────────────────────────────────────────────
const SESSION_KEY = 'shopbot_session';
const HISTORY_KEY = 'shopbot_history';
const USER_KEY = 'shopbot_user_name';

let sessionId   = localStorage.getItem(SESSION_KEY) || `session_${Date.now()}_${Math.random().toString(36).slice(2,7)}`;
localStorage.setItem(SESSION_KEY, sessionId);

let chatHistory = JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
let userName    = localStorage.getItem(USER_KEY) || null;
let isLoading   = false;

// ── DOM refs ─────────────────────────────────────────────────────
const inputEl  = document.getElementById('chat-input');
const sendBtn  = document.getElementById('send-btn');

// ── Init ─────────────────────────────────────────────────────────
async function init() {
  if (window.location.search.includes('widget=true')) {
    document.body.classList.add('is-widget');
  }
  
  initThemeToggle();
  restoreChatHistory();
  await loadStoreInfo();
  bindEvents();
}

function restoreChatHistory() {
  // Clear default welcome 
  const welcome = document.getElementById('welcome-msg');
  if (welcome) welcome.remove();

  if (chatHistory.length > 0) {
    // Re-render
    chatHistory.forEach(msg => {
      if (msg.role === 'user') {
        appendUserMessage(msg.content);
      } else {
        appendBotMessage(msg.content, msg.model, msg.products);
      }
    });
  } else if (!userName) {
    import('./ui.js').then(ui => ui.renderLeadCapture());
  } else {
    import('./ui.js').then(ui => ui.renderWelcomeMenu(userName));
  }
}

function pushHistory(role, content, model = null, products = null) {
  chatHistory.push({ role, content, model, products });
  // Keep last 20 messages matching backend
  if (chatHistory.length > 20) chatHistory = chatHistory.slice(-20);
  localStorage.setItem(HISTORY_KEY, JSON.stringify(chatHistory));
}

async function loadStoreInfo() {
  try {
    const [health, products] = await Promise.all([checkHealth(), fetchProducts()]);
    const domain = health?.models ? 'maxxgo-arnv111a.myshopify.com' : 'Tienda conectada';
    updateStoreInfo(products.count, domain);
  } catch {
    updateStoreInfo('?', 'Sin conexión');
  }
}

// ── Send message ─────────────────────────────────────────────────
async function handleSend() {
  const text = inputEl.value.trim();
  if (!text || isLoading) return;

  isLoading = true;
  sendBtn.disabled = true;
  inputEl.value = '';
  autoResizeTextarea();

  // Remove default welcome
  const welcome = document.getElementById('welcome-msg');
  if (welcome) welcome.remove();
  
  const leadCapture = document.getElementById('lead-capture-msg');
  if (leadCapture) leadCapture.remove();

  // If we don't have a user name, this first message is their name
  if (!userName) {
    userName = text;
    localStorage.setItem(USER_KEY, userName);
    appendUserMessage(text);
    isLoading = false;
    sendBtn.disabled = false;
    import('./ui.js').then(ui => ui.renderWelcomeMenu(userName));
    return;
  }

  appendUserMessage(text);
  pushHistory('user', text);
  playSendSound();
  showTyping('Shopify + IA');

  let streamHandler = null;
  let finalModel = '';
  let finalProducts = [];
  let fullResponse = '';

  streamChatMessage(text, sessionId, userName, {
    onStart: (model, products) => {
      hideTyping();
      finalModel = model;
      finalProducts = products;
      highlightModel(model);
      streamHandler = appendBotMessageStream(model);
    },
    onChunk: (chunk) => {
      if (!streamHandler) {
        hideTyping();
        streamHandler = appendBotMessageStream(finalModel);
      }
      fullResponse += chunk;
      streamHandler.appendText(chunk);
    },
    onDone: () => {
      if (streamHandler) {
        streamHandler.setProducts(finalProducts);
        streamHandler.finalize();
      } else {
        hideTyping();
        // If stream closed with no chunks, might be empty response
      }
      playReceiveSound();
      pushHistory('assistant', fullResponse, finalModel, finalProducts);
      
      isLoading = false;
      sendBtn.disabled = false;
      inputEl.focus();
    },
    onError: (err) => {
      hideTyping();
      appendErrorMessage(err.message || 'Error desconocido');
      isLoading = false;
      sendBtn.disabled = false;
    }
  });
}

// ── Events ───────────────────────────────────────────────────────
function bindEvents() {
  // Send button
  sendBtn.addEventListener('click', handleSend);

  // Widget close button
  const closeBtn = document.getElementById('widget-close-btn');
  if (closeBtn) {
    closeBtn.addEventListener('click', () => {
      window.parent.postMessage('shopbot-close', '*');
    });
  }

  // Enter to send, Shift+Enter for newline
  inputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSend();
    }
  });

  // Auto-resize textarea
  inputEl.addEventListener('input', autoResizeTextarea);

  // Quick chips (bottom)
  document.getElementById('quick-chips').addEventListener('click', (e) => {
    const chip = e.target.closest('.chip');
    if (!chip) return;
    inputEl.value = chip.dataset.msg;
    handleSend();
  });

  // Sidebar suggestion chips
  document.getElementById('sidebar-suggestions').addEventListener('click', (e) => {
    const chip = e.target.closest('.suggestion-chip');
    if (!chip) return;
    inputEl.value = chip.dataset.msg;
    handleSend();
  });

  // Welcome menu action buttons (they are injected dynamically)
  document.getElementById('chat-window').addEventListener('click', (e) => {
    const btn = e.target.closest('.menu-btn');
    if (!btn) return;
    
    // Convert button click to a specific prompt
    const intent = btn.dataset.intent;
    if (intent === 'Quiero comprar') {
      inputEl.value = "Quiero comprar un producto, ¿me puedes recomendar algo?";
    } else if (intent === 'Seguimiento Pedido') {
      inputEl.value = "Quiero hacer seguimiento a mi pedido.";
    } else if (intent === 'PostVenta') {
      inputEl.value = "Necesito ayuda de soporte o postventa.";
    } else {
      inputEl.value = intent;
    }
    
    handleSend();
  });
}

function autoResizeTextarea() {
  inputEl.style.height = 'auto';
  inputEl.style.height = Math.min(inputEl.scrollHeight, 140) + 'px';
}

// ── Boot ─────────────────────────────────────────────────────────
init();

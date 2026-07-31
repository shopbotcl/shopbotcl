// ── API Client ──────────────────────────────────────────────────────
const API_BASE = 'http://localhost:3001/api';

export async function sendChatMessage(message, sessionId) {
  const res = await fetch(`${API_BASE}/chat`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ message, sessionId }),
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || `HTTP ${res.status}`);
  }
  return res.json(); // { reply, model, products, sessionId }
}

export function streamChatMessage(message, sessionId, userName, callbacks) {
  const { onStart, onChunk, onDone, onError } = callbacks;
  const url = new URL(`${API_BASE}/chat/stream`);
  url.searchParams.set('message', message);
  url.searchParams.set('sessionId', sessionId);
  if (userName) url.searchParams.set('userName', userName);

  const eventSource = new EventSource(url.toString());

  eventSource.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      if (data.type === 'start') {
        if (onStart) onStart(data.model, data.products);
      } else if (data.type === 'chunk') {
        if (onChunk) onChunk(data.content);
      } else if (data.type === 'done') {
        eventSource.close();
        if (onDone) onDone();
      } else if (data.type === 'error') {
        eventSource.close();
        if (onError) onError(new Error(data.message));
      }
    } catch (err) {
      // JSON parse error or similar
    }
  };

  eventSource.onerror = () => {
    eventSource.close();
    if (onError) onError(new Error("Error de conexión al servidor de streaming"));
  };
}

export async function fetchProducts() {
  const res = await fetch(`${API_BASE}/products`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json(); // { count, products }
}

export async function checkHealth() {
  const res = await fetch(`${API_BASE}/health`);
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  return res.json();
}

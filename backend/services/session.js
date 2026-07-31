// ─── Session Manager ────────────────────────────────────────────────────────
// Stores conversation history per sessionId in memory.

const sessions = new Map();
const TTL_MS = (parseInt(process.env.SESSION_TTL_MINUTES) || 30) * 60 * 1000;

/** Get or create a session */
export function getSession(sessionId) {
  if (!sessions.has(sessionId)) {
    sessions.set(sessionId, { history: [], createdAt: Date.now(), lastActivity: Date.now() });
  }
  const session = sessions.get(sessionId);
  session.lastActivity = Date.now();
  return session;
}

/** Append a message to a session's history */
export function appendMessage(sessionId, role, content) {
  const session = getSession(sessionId);
  session.history.push({ role, content });
  // Keep only last 20 messages to avoid unbounded growth
  if (session.history.length > 20) {
    session.history = session.history.slice(-20);
  }
}

/** Clear a session */
export function clearSession(sessionId) {
  sessions.delete(sessionId);
}

// Cleanup expired sessions every 5 minutes
setInterval(() => {
  const now = Date.now();
  for (const [id, session] of sessions.entries()) {
    if (now - session.lastActivity > TTL_MS) {
      sessions.delete(id);
    }
  }
}, 5 * 60 * 1000);

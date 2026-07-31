import { Router } from 'express';
import { routeToModel }   from '../services/ai-router.js';
import { getSession, appendMessage } from '../services/session.js';

const router = Router();

/**
 * POST /api/chat
 * Body: { message: string, sessionId: string }
 * Returns: { reply: string, model: string, products: Array, sessionId: string }
 */
router.post('/', async (req, res) => {
  try {
    const { message, sessionId = `session_${Date.now()}` } = req.body;

    if (!message || typeof message !== 'string' || !message.trim()) {
      return res.status(400).json({ error: 'message is required' });
    }

    // Get conversation history for this session
    const session = getSession(sessionId);

    // Route to the best AI model
    const { text, model, products } = await routeToModel(message.trim(), session.history);

    // Persist the exchange to session history
    appendMessage(sessionId, 'user',      message.trim());
    appendMessage(sessionId, 'assistant', text);

    console.log(`   ✅ Responded with ${model} (${text.length} chars)\n`);

    return res.json({
      reply: text,
      model,
      products,
      sessionId,
    });
  } catch (err) {
    console.error('❌ /api/chat error:', err);
    return res.status(500).json({ error: 'Internal server error', details: err.message });
  }
});

export default router;

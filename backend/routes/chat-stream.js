import { Router } from 'express';
import { routeToModelStream } from '../services/ai-router-stream.js';
import { getSession, appendMessage } from '../services/session.js';

const router = Router();

/**
 * GET /api/chat/stream
 * Query: ?message=string&sessionId=string
 * Streams Server-Sent Events
 */
router.get('/', async (req, res) => {
  const { message, sessionId = `session_${Date.now()}`, userName } = req.query;

  if (!message || typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ error: 'message is required' });
    return;
  }

  const session = getSession(sessionId);

  await routeToModelStream(message.trim(), session.history, userName, res, (fullText, model) => {
    appendMessage(sessionId, 'user', message.trim());
    appendMessage(sessionId, 'assistant', fullText);
    console.log(`   ✅ Stream responded with ${model} (${fullText.length} chars)\n`);
  });
});

export default router;

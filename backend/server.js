import express from 'express';
import cors from 'cors';
import 'dotenv/config';

import chatRouter from './routes/chat.js';
import chatStreamRouter from './routes/chat-stream.js';
import productsRouter from './routes/products.js';
import { initShopifyCache } from './services/shopify.js';

const app = express();
const PORT = process.env.PORT || 3001;

// ─── Middleware ──────────────────────────────────────────────────────────────
app.use(cors());
app.use(express.json());

// ─── Routes ─────────────────────────────────────────────────────────────────
app.use('/api/chat/stream', chatStreamRouter);
app.use('/api/chat', chatRouter);
app.use('/api/products', productsRouter);

app.get('/api/health', (req, res) => {
  res.json({
    status: 'ok',
    timestamp: new Date().toISOString(),
    models: {
      primary: 'openai/gpt-4o',
      secondary: 'groq/llama-3.3-70b-versatile',
    },
  });
});

// ─── Start ───────────────────────────────────────────────────────────────────
async function start() {
  console.log('\n🤖 Chatbot IA para Shopify — Backend\n');

  // Pre-load Shopify product catalog into cache
  try {
    await initShopifyCache();
  } catch (err) {
    console.warn('⚠️  Shopify cache init failed (check .env). Running with mock data.\n', err.message);
  }

  app.listen(PORT, () => {
    console.log(`✅ Server running at http://localhost:${PORT}`);
    console.log(`   POST http://localhost:${PORT}/api/chat`);
    console.log(`   GET  http://localhost:${PORT}/api/health\n`);
  });
}

start();

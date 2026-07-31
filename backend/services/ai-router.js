import { buildContext }     from './context-builder.js';
import { classifyIntent }   from './intent-classifier.js';
import { callGPT4o }        from './model-one.js';
import { callGroqLlama }    from './model-two.js';

/**
 * Main AI orchestrator.
 * 1. Builds Shopify context
 * 2. Classifies intent
 * 3. Routes to the best model
 * 4. Falls back to Groq if GPT-4o fails
 *
 * @param {string} userMessage
 * @param {Array}  history  - [{ role: 'user'|'assistant', content: string }]
 * @returns {{ text: string, model: string, products: Array }}
 */
export async function routeToModel(userMessage, history = []) {
  // 1. Build context (Shopify products + system prompt)
  const { systemPrompt, products } = await buildContext(userMessage);

  // 2. Classify intent
  const intent = classifyIntent(userMessage);
  console.log(`\n💬 Message: "${userMessage}"`);
  console.log(`   Intent: ${intent}`);

  // 3. Prepare message history for the model
  const messages = [
    ...history.slice(-10), // last 10 messages for context window
    { role: 'user', content: userMessage },
  ];

  // 4. Route to model
  if (intent === 'QUICK') {
    console.log('   ⚡ Routing to: Groq LLaMA 3.1 (fast)');
    try {
      const text = await callGroqLlama(systemPrompt, messages);
      return { text, model: 'groq/llama-3.1-70b-versatile', products };
    } catch (err) {
      console.warn('   ⚠️  Groq failed, falling back to GPT-4o:', err.message);
    }
  }

  // COMPLEX intent (or Groq fallback)
  console.log('   🧠 Routing to: GPT-4o (deep reasoning)');
  try {
    const text = await callGPT4o(systemPrompt, messages);
    return { text, model: 'openai/gpt-4o', products };
  } catch (err) {
    console.warn('   ⚠️  GPT-4o failed, falling back to Groq:', err.message);
    const text = await callGroqLlama(systemPrompt, messages);
    return { text, model: 'groq/llama-3.1-70b-versatile (fallback)', products };
  }
}

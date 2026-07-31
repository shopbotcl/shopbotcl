import { buildContext } from './context-builder.js';
import { classifyIntent } from './intent-classifier.js';
import { streamGPT4o } from './model-one.js';
import { streamGroqLlama } from './model-two.js';
import { findAbandonedCart, trackOrder } from './shopify.js';

/**
 * Main AI orchestrator for streaming.
 * 1. Builds Shopify context
 * 2. Classifies intent
 * 3. Routes to the best model
 * 4. Streams response via SSE
 *
 * @param {string} userMessage
 * @param {Array}  history  - [{ role: 'user'|'assistant', content: string }]
 * @param {string} userName - Optional user name
 * @param {object} res      - Express response object
 * @param {function} onComplete - Callback with full string and model name when done
 */
export async function routeToModelStream(userMessage, history = [], userName, res, onComplete) {
  try {
    const { systemPrompt, products } = await buildContext(userMessage, userName);
    let intent = classifyIntent(userMessage);
    
    console.log(`\n💬 Stream Message: "${userMessage}"`);
    console.log(`   Intent: ${intent}`);

    const messages = [
      ...history.slice(-10),
      { role: 'user', content: userMessage },
    ];

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    let modelName = intent === 'QUICK' ? 'groq/llama-3.3-70b-versatile' : 'openai/gpt-4o';
    
    res.write('data: ' + JSON.stringify({ type: 'start', products, model: modelName }) + '\n\n');

    let fullText = '';
    
    // Define tools
    const tools = [
      {
        type: 'function',
        function: {
          name: 'findAbandonedCart',
          description: 'Busca un carrito abandonado o pendiente usando el correo electrónico del usuario. Úsalo SIEMPRE que el usuario te dé su correo para recuperar su compra o consultar su carrito.',
          parameters: {
            type: 'object',
            properties: {
              email: {
                type: 'string',
                description: 'El correo electrónico del usuario (ej: juan@ejemplo.com)'
              }
            },
            required: ['email']
          }
        }
      },
      {
        type: 'function',
        function: {
          name: 'trackOrder',
          description: 'Busca el estado de un pedido/orden de compra usando el número de orden y opcionalmente el correo. Úsalo cuando el usuario pregunte por el estado de su envío o pedido.',
          parameters: {
            type: 'object',
            properties: {
              orderNumber: {
                type: 'string',
                description: 'El número de orden (ej: 1234, #1234)'
              },
              email: {
                type: 'string',
                description: 'El correo electrónico del usuario (opcional pero recomendado)'
              }
            },
            required: ['orderNumber']
          }
        }
      }
    ];

    const handleToolCall = async (name, args) => {
      if (name === 'findAbandonedCart') {
        return await findAbandonedCart(args.email);
      }
      if (name === 'trackOrder') {
        return await trackOrder(args.orderNumber, args.email);
      }
      return "Función no encontrada.";
    };

    // If message contains email, 'carrito', 'orden', 'pedido', force GPT-4o for tool calling
    const isToolQuery = userMessage.toLowerCase().includes('carrito') || 
                        userMessage.toLowerCase().includes('orden') || 
                        userMessage.toLowerCase().includes('pedido') || 
                        userMessage.includes('@');
    if (isToolQuery && intent === 'QUICK') {
      intent = 'COMPLEX'; // Force GPT-4o
      modelName = 'openai/gpt-4o';
    }

    if (intent === 'QUICK') {
      try {
        fullText = await streamGroqLlama(systemPrompt, messages, res);
      } catch (err) {
        console.warn('   ⚠️  Groq stream failed, falling back to GPT-4o:', err.message);
        modelName = 'openai/gpt-4o (fallback)';
        res.write('data: ' + JSON.stringify({ type: 'start', products, model: modelName }) + '\n\n');
        fullText = await streamGPT4o(systemPrompt, messages, res, tools, handleToolCall);
      }
    } else {
      try {
        fullText = await streamGPT4o(systemPrompt, messages, res, tools, handleToolCall);
      } catch (err) {
        console.warn('   ⚠️  GPT-4o stream failed, falling back to Groq:', err.message);
        modelName = 'groq/llama-3.3-70b-versatile (fallback)';
        res.write('data: ' + JSON.stringify({ type: 'start', products, model: modelName }) + '\n\n');
        fullText = await streamGroqLlama(systemPrompt, messages, res);
      }
    }

    res.write('data: ' + JSON.stringify({ type: 'done' }) + '\n\n');
    res.end();
    
    if (onComplete) {
      onComplete(fullText, modelName);
    }
  } catch (err) {
    console.error('❌ Stream routing error:', err);
    res.write('data: ' + JSON.stringify({ type: 'error', message: err.message }) + '\n\n');
    res.end();
  }
}

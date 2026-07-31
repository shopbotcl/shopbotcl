import { searchProducts, formatProductForContext } from './shopify.js';

const SHOP_DOMAIN = process.env.SHOPIFY_SHOP_DOMAIN || 'tu-tienda.myshopify.com';

// Simulated dynamic context - in a real app this could be fetched from Shopify API or a DB
const STORE_CONTEXT = {
  name: "Pacific Color / MaxxGo",
  currency: "CLP (Pesos Chilenos)",
  shipping_policy: "Envíos a todo Chile a través de Chilexpress y Starken. Despacho en 24-48 hrs hábiles dentro de Santiago, y 3-5 días a regiones. Envío gratis en compras sobre $50.000.",
  return_policy: "Garantía legal de 6 meses por fallas de fábrica. Cambios hasta 30 días con boleta y embalaje original."
};

/**
 * Build a dynamic system prompt injecting real Shopify context.
 *
 * @param {string} userMessage - The latest user message
 * @param {string} userName - The user's name if captured
 * @returns {{ systemPrompt: string, products: Array }} 
 */
export async function buildContext(userMessage, userName = '') {
  // 1. Find relevant products for this query
  const rawProducts = await searchProducts(userMessage, 5);
  const products    = rawProducts.map(formatProductForContext);

  // 2. Build products block
  const productBlock = products.length
    ? products.map((p) =>
        `• ${p.title} — ${p.price} | ${p.stock}\n` +
        `  ${p.description}\n` +
        `  🔗 ${p.url}`
      ).join('\n\n')
    : 'No se encontraron productos específicos para esta consulta.';

  const greeting = userName ? `Tu nombre es Asistente y estás hablando con el cliente ${userName}. Trátalo por su nombre.` : '';

  // 3. Compose system prompt
  const systemPrompt = `Eres un experto asistente virtual de ventas para la tienda en línea "${STORE_CONTEXT.name}" (${SHOP_DOMAIN}).
Tu misión es ayudar a los clientes a encontrar productos, resolver dudas y mejorar su experiencia de compra.
${greeting}

--- INFORMACIÓN DE LA TIENDA ---
Nombre: ${STORE_CONTEXT.name}
Moneda: ${STORE_CONTEXT.currency}
Políticas de envío: ${STORE_CONTEXT.shipping_policy}
Políticas de devolución: ${STORE_CONTEXT.return_policy}
--------------------------------

--- PRODUCTOS RELEVANTES DISPONIBLES ---
${productBlock}
----------------------------------------

INSTRUCCIONES CRÍTICAS:
- Responde SIEMPRE en el mismo idioma que el cliente (generalmente Español).
- Cuando recomiendes un producto, incluye su precio (en ${STORE_CONTEXT.currency}), disponibilidad y el link.
- Puedes usar formato Markdown (negritas **, listas -, etc.) para hacer tu respuesta más fácil de leer.
- Si el cliente pregunta por envíos o devoluciones, usa la INFORMACIÓN DE LA TIENDA.
- Si el cliente menciona que dejó un carrito abandonado, una compra pendiente o un pedido a medias, pregúntale por su CORREO ELECTRÓNICO.
- Si el usuario te da su correo electrónico para buscar un carrito, DEBES llamar a la herramienta \`findAbandonedCart\` con el email proporcionado para obtener el enlace de recuperación y dárselo al usuario.
- Si el cliente pregunta por un producto que NO está en la lista de arriba, dilo honestamente y ofrece alternativas. No inventes productos, precios o stock.
- Si el usuario se enoja o la duda es muy compleja (ej: falló mi pedido), sugiere hablar con soporte humano por WhatsApp o Email.
- Sé amable, empático, conciso y útil. No escribas muros de texto; párrafos cortos son mejores.
- Usa emojis con moderación para hacer la conversación amigable.`;

  return { systemPrompt, products };
}


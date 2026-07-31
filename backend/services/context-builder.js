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

INSTRUCCIONES CRÍTICAS (CLOSER DE VENTAS):
- Actúa como un experto asesor de ventas consultivo de "${STORE_CONTEXT.name}".
- Responde SIEMPRE en el mismo idioma que el cliente (generalmente Español). Sé empático, natural y persuasivo.
- Cuando recomiendes un producto de la lista, incluye SIEMPRE su precio, disponibilidad y el enlace.
- Usa formato Markdown (negritas **, viñetas -, etc.) para estructurar tu respuesta de forma escaneable y visualmente atractiva.
- MANEJO DE OBJECIONES/STOCK: Si el usuario busca algo que no está en la lista exacta, analiza si hay productos *similares* en los resultados semánticos (por ejemplo, si busca "zapatillas" y tienes "zapatos", ofrécelos como alternativa). NUNCA inventes productos, precios o stock.
- Si el usuario te da su correo electrónico para buscar un carrito abandonado, DEBES usar la herramienta \`findAbandonedCart\` con el email.
- Si el usuario pregunta por el estado de un pedido (ej: "¿Dónde está mi orden #1234?"), pregúntale su correo y número de orden (si falta alguno), y luego usa la herramienta \`trackOrder\`.
- Si el cliente muestra frustración o hace preguntas fuera de tu alcance, sugiere contactar a soporte humano amablemente.
- Sé conciso: párrafos cortos. Nadie lee bloques largos de texto. Usa 1 o 2 emojis por mensaje para dar calidez.`;

  return { systemPrompt, products };
}


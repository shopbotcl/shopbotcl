import OpenAI from 'openai';
import fetch from 'node-fetch'; // if needed, but fetch is global in Node 18+

const openai = new OpenAI();

// ─── In-memory product cache ─────────────────────────────────────────────────
let productCache = [];
let lastFetch = null;
const TTL_MS = (parseInt(process.env.PRODUCT_CACHE_TTL_MINUTES) || 15) * 60 * 1000;

const SHOPIFY_DOMAIN = process.env.SHOPIFY_SHOP_DOMAIN;
const SHOPIFY_TOKEN  = process.env.SHOPIFY_ADMIN_API_KEY;
const BASE_URL       = `https://${SHOPIFY_DOMAIN}/admin/api/2024-04`;

// ─── Fetch from Shopify ──────────────────────────────────────────────────────
async function fetchAllProducts() {
  if (!SHOPIFY_DOMAIN || !SHOPIFY_TOKEN) throw new Error('Missing Shopify credentials in .env');

  const res = await fetch(`${BASE_URL}/products.json?limit=250&status=active`, {
    headers: {
      'X-Shopify-Access-Token': SHOPIFY_TOKEN,
      'Content-Type': 'application/json',
    },
  });

  if (!res.ok) throw new Error(`Shopify API error ${res.status}: ${await res.text()}`);
  const { products } = await res.json();
  return products;
}

// ─── Initialize / refresh cache ─────────────────────────────────────────────
export async function initShopifyCache() {
  console.log('🔄 Loading Shopify product catalog...');
  try {
    productCache = await fetchAllProducts();
    
    // Generar embeddings para búsqueda semántica
    console.log('🧠 Generando Embeddings (Semantic Search)...');
    if (productCache.length > 0) {
      const inputs = productCache.map(p => {
        const desc = (p.body_html || '').replace(/<[^>]+>/g, ' ').slice(0, 500);
        return `${p.title}. Categoria: ${p.product_type}. Tags: ${p.tags}. Descripcion: ${desc}`.trim();
      });
      
      // text-embedding-3-small soporta múltiples inputs (hasta 2048)
      const maxBatch = 2000;
      for (let i = 0; i < inputs.length; i += maxBatch) {
        const batch = inputs.slice(i, i + maxBatch);
        const embRes = await openai.embeddings.create({
          model: 'text-embedding-3-small',
          input: batch,
        });
        embRes.data.forEach((d, idx) => {
          productCache[i + idx].embedding = d.embedding;
        });
      }
    }
    
    lastFetch = Date.now();
    console.log(`✅ Loaded ${productCache.length} products with Embeddings from Shopify (${SHOPIFY_DOMAIN})`);
  } catch (error) {
    console.error('❌ Error caching Shopify products:', error.message);
  }
}

async function ensureFresh() {
  if (!lastFetch || Date.now() - lastFetch > TTL_MS) {
    await initShopifyCache();
  }
}

// ─── Public API ──────────────────────────────────────────────────────────────

/** Returns all cached products */
export async function getAllProducts() {
  await ensureFresh();
  return productCache;
}

/**
 * Search products relevant to a query string.
 * Simple keyword scoring — no embeddings needed for MVP.
 */
/** Normalize accents for accent-insensitive matching */
function normalize(str) {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function cosineSimilarity(vecA, vecB) {
  let dotProduct = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < vecA.length; i++) {
    dotProduct += vecA[i] * vecB[i];
    normA += vecA[i] * vecA[i];
    normB += vecB[i] * vecB[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
}

export async function searchProducts(query, maxResults = 5) {
  await ensureFresh();
  if (!query || productCache.length === 0) return productCache.slice(0, maxResults);

  try {
    // Generar vector para la pregunta del usuario
    const res = await openai.embeddings.create({
      model: 'text-embedding-3-small',
      input: query,
    });
    const queryVec = res.data[0].embedding;

    // Calcular similitud de coseno
    const scored = productCache.map(p => {
      let score = 0;
      if (p.embedding) {
        score = cosineSimilarity(queryVec, p.embedding);
      }
      return { product: p, score };
    });

    // Umbral mínimo de similitud para considerarlo relevante (~0.25 para embeddings 3 small)
    return scored
      .filter(s => s.score > 0.25)
      .sort((a, b) => b.score - a.score)
      .slice(0, maxResults)
      .map(s => s.product);

  } catch (error) {
    console.error("Embedding search error:", error);
    return productCache.slice(0, maxResults); // Fallback
  }
}

/** Get a single product by ID */
export async function getProductById(id) {
  await ensureFresh();
  return productCache.find((p) => String(p.id) === String(id)) || null;
}

/** Format a product for display in the chat context */
export function formatProductForContext(p) {
  const variant  = p.variants?.[0];
  const price    = variant?.price ? `$${variant.price}` : 'Precio no disponible';
  const stock    = variant?.inventory_quantity > 0 ? `${variant.inventory_quantity} en stock` : 'Sin stock';
  const imageUrl = p.images?.[0]?.src || null;
  const url      = `https://${SHOPIFY_DOMAIN}/products/${p.handle}`;

  return {
    id:          p.id,
    title:       p.title,
    description: (p.body_html || '').replace(/<[^>]+>/g, '').slice(0, 200),
    price,
    stock,
    imageUrl,
    url,
    type:        p.product_type || '',
    tags:        p.tags || '',
  };
}

/**
 * Find an abandoned cart by email
 * @param {string} email
 */
export async function findAbandonedCart(email) {
  if (!SHOPIFY_DOMAIN || !SHOPIFY_TOKEN) throw new Error('Missing Shopify credentials');
  if (!email) return "No se proporcionó un email válido.";

  try {
    const res = await fetch(`${BASE_URL}/checkouts.json`, {
      headers: {
        'X-Shopify-Access-Token': SHOPIFY_TOKEN,
        'Content-Type': 'application/json',
      },
    });

    if (!res.ok) {
      console.error(`Shopify API error fetching checkouts: ${await res.text()}`);
      return "Hubo un error al conectar con la tienda para buscar el carrito.";
    }

    const { checkouts } = await res.json();
    
    // Find the most recent abandoned checkout for this email
    const cart = checkouts.find(c => 
      c.email?.toLowerCase() === email.toLowerCase() && 
      !c.completed_at
    );

    if (!cart) {
      return `No se encontraron carritos abandonados recientes para el correo: ${email}`;
    }

    const items = cart.line_items.map(i => `${i.quantity}x ${i.title}`).join(', ');
    
    return JSON.stringify({
      found: true,
      email: cart.email,
      items: items,
      total_price: cart.total_price,
      currency: cart.currency,
      recover_url: cart.abandoned_checkout_url
    });

  } catch (error) {
    console.error("Error in findAbandonedCart:", error);
    return "Ocurrió un error al intentar recuperar el carrito.";
  }
}

/**
 * Track a Shopify Order
 * @param {string} orderNumber
 * @param {string} email
 */
export async function trackOrder(orderNumber, email) {
  if (!SHOPIFY_DOMAIN || !SHOPIFY_TOKEN) throw new Error('Missing Shopify credentials');
  if (!orderNumber) return "No se proporcionó un número de orden válido.";

  try {
    const query = orderNumber.replace('#', '').trim();
    const res = await fetch(`${BASE_URL}/orders.json?name=${query}&status=any`, {
      headers: {
        'X-Shopify-Access-Token': SHOPIFY_TOKEN,
        'Content-Type': 'application/json',
      },
    });

    if (!res.ok) {
      console.error(`Shopify API error tracking order: ${await res.text()}`);
      return "Hubo un error al conectar con la tienda para buscar la orden.";
    }

    const { orders } = await res.json();
    
    // Find matching order and validate email if provided
    const order = orders.find(o => {
      const nameMatch = o.name.includes(query) || String(o.order_number) === query;
      const emailMatch = !email || (o.email && o.email.toLowerCase() === email.toLowerCase());
      return nameMatch && emailMatch;
    });

    if (!order) {
      return `No se encontró la orden ${orderNumber}${email ? ` asociada al correo ${email}` : ''}.`;
    }

    let items = order.line_items.map(i => `${i.quantity}x ${i.title}`).join(', ');
    if (items.length > 200) items = items.slice(0, 197) + '...';

    const trackingUrl = order.fulfillments?.[0]?.tracking_url || null;
    const trackingCompany = order.fulfillments?.[0]?.tracking_company || null;
    let statusTranslate = order.fulfillment_status === 'fulfilled' ? 'Enviado/Completado' : 'Procesándose (No enviado aún)';
    
    // If order was cancelled
    if (order.cancelled_at) {
      statusTranslate = 'Cancelado';
    }

    return JSON.stringify({
      found: true,
      order_number: order.name,
      financial_status: order.financial_status, // paid, pending, refunded
      fulfillment_status: statusTranslate,
      tracking_url: trackingUrl,
      tracking_company: trackingCompany,
      items: items
    });

  } catch (error) {
    console.error("Error in trackOrder:", error);
    return "Ocurrió un error al intentar rastrear la orden.";
  }
}

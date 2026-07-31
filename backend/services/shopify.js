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
  productCache = await fetchAllProducts();
  lastFetch = Date.now();
  console.log(`✅ Loaded ${productCache.length} products from Shopify (${SHOPIFY_DOMAIN})`);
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

export async function searchProducts(query, maxResults = 5) {
  await ensureFresh();
  if (!query) return productCache.slice(0, maxResults);

  const words = normalize(query).split(/\s+/).filter(Boolean);

  const scored = productCache.map((p) => {
    const raw  = `${p.title} ${p.body_html || ''} ${(p.tags || '')} ${p.product_type || ''}`;
    const text = normalize(raw);
    const score = words.reduce((acc, w) => {
      const occurrences = (text.match(new RegExp(w, 'g')) || []).length;
      return acc + occurrences;
    }, 0);
    return { product: p, score };
  });

  return scored
    .filter((s) => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults)
    .map((s) => s.product);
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

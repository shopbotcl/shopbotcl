import { Router } from 'express';
import { getAllProducts, searchProducts, formatProductForContext } from '../services/shopify.js';

const router = Router();

/** GET /api/products — list all cached products */
router.get('/', async (req, res) => {
  try {
    const products = await getAllProducts();
    res.json({ count: products.length, products: products.map(formatProductForContext) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

/** GET /api/products/search?q=running+shoes — keyword search */
router.get('/search', async (req, res) => {
  try {
    const { q = '', limit = 5 } = req.query;
    const products = await searchProducts(q, parseInt(limit));
    res.json({ count: products.length, products: products.map(formatProductForContext) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

export default router;

require('dotenv').config();
const db = require('./db');
const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const path = require('path');
const multer = require('multer');
const fs = require('fs');
const { v4: uuidv4 } = require('uuid');
const bcrypt = require('bcrypt');

const app = express();
const PORT = process.env.PORT || 3000;

// Early middleware registration so all routes below can read JSON bodies and CORS
// (some routes are defined before the later middleware block near the bottom)
const corsOptions = {
  origin: (origin, cb) => cb(null, true), // allow all origins in dev
  credentials: false,
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization']
};
app.use(cors(corsOptions));
app.options('*', cors(corsOptions));
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static files from /public so /widget/* and /uploads/* are accessible
app.use(express.static(path.join(__dirname, 'public')));

// Helper function to format currency
function formatCurrency(amount) {
    return new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        minimumFractionDigits: 0
    }).format(amount);
}

// Normalize a stored image path to a web-accessible URL
function normalizeImagePath(p) {
  try {
    if (!p) return '';
    const str = String(p);
    // If already http(s), return as-is
    if (str.startsWith('http://') || str.startsWith('https://')) return str;
    // If contains 'uploads', cut from there and fix slashes
    const idx = str.toLowerCase().indexOf('uploads');
    if (idx !== -1) {
      let sub = '/' + str.substring(idx).replace(/\\/g, '/');
      sub = sub.replace(/ /g, '%20');
      return sub;
    }
    // If starts with '/', keep
    if (str.startsWith('/')) return str;
    // Fallback: prefix as uploads root
    return '/' + str.replace(/\\/g, '/');
  } catch (_) { return ''; }
}

// Helper function to handle database errors
function handleDbError(res, error, message = 'Database error') {
    console.error(message + ':', error);
    res.status(500).json({ success: false, message: message, error: error.message });
}

// ===== Featured (Top) Products =====
// Table to store selected featured products
app.post('/api/featured-products/ensure', requireAuth, requireRole(['best-sellers']), async (req, res) => {
  try {
    await db.query(`CREATE TABLE IF NOT EXISTS featured_products (
      product_id INT NOT NULL UNIQUE,
      created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    return res.json({ success: true });
  } catch (e) {
    return handleDbError(res, e, 'Failed to ensure featured table');
  }
});

// Admin: list featured product ids
app.get('/api/featured-products', requireAuth, requireRole(['best-sellers']), async (req, res) => {
  try {
    try { await db.query(`CREATE TABLE IF NOT EXISTS featured_products (product_id INT NOT NULL UNIQUE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`); } catch (_) {}
    const rows = await db.query(`SELECT product_id FROM featured_products ORDER BY created_at DESC`);
    return res.json({ success: true, data: rows.map(r => r.product_id) });
  } catch (e) {
    return handleDbError(res, e, 'Failed to list featured products');
  }
});

// Admin: add featured
app.post('/api/featured-products', requireAuth, requireRole(['best-sellers']), async (req, res) => {
  try {
    const pid = parseInt(req.body?.product_id, 10);
    if (!pid) return res.status(400).json({ success: false, message: 'product_id required' });
    try { await db.query(`CREATE TABLE IF NOT EXISTS featured_products (product_id INT NOT NULL UNIQUE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`); } catch (_) {}
    await db.query(`INSERT IGNORE INTO featured_products (product_id) VALUES (?)`, [pid]);
    return res.json({ success: true });
  } catch (e) {
    return handleDbError(res, e, 'Failed to add featured product');
  }
});

// Admin: remove featured
app.delete('/api/featured-products/:productId', requireAuth, requireRole(['best-sellers']), async (req, res) => {
  try {
    const pid = parseInt(req.params.productId, 10);
    if (!pid) return res.status(400).json({ success: false, message: 'Invalid product id' });
    await db.query(`DELETE FROM featured_products WHERE product_id = ?`, [pid]);
    return res.json({ success: true });
  } catch (e) {
    return handleDbError(res, e, 'Failed to remove featured product');
  }
});

// Public: list selected featured products to show in user app
app.get('/api/public/top-products', async (req, res) => {
  try {
    // Ensure table
    try { await db.query(`CREATE TABLE IF NOT EXISTS featured_products (product_id INT NOT NULL UNIQUE, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`); } catch (_) {}
    const idsRows = await db.query(`SELECT product_id FROM featured_products ORDER BY created_at DESC`);
    const ids = idsRows.map(r => r.product_id);
    if (!ids.length) return res.json({ success: true, data: [] });
    const placeholders = ids.map(()=>'?').join(',');
    const rows = await db.query(`SELECT * FROM products WHERE id IN (${placeholders})`, ids);
    const imagesRows = await db.query(`SELECT product_id, image_url FROM product_images WHERE product_id IN (${placeholders}) ORDER BY sort_order, id`, ids);
    const imgMap = new Map();
    imagesRows.forEach(r => { if (!imgMap.has(r.product_id)) imgMap.set(r.product_id, []); imgMap.get(r.product_id).push(r.image_url); });
    const data = rows.map(p => ({
      id: String(p.id),
      name: p.name,
      description: p.description || '',
      price: p.regular_price || 0,
      originalPrice: p.promo_price || null,
      imageUrl: (imgMap.get(p.id) && imgMap.get(p.id)[0]) || '',
      images: imgMap.get(p.id) || [],
      category: p.category || '',
      brand: p.brand || '',
      variants: [],
      rating: 0,
      reviewCount: 0,
      sold: p.sold || 0,
      stock: p.stock || 0,
      isFlashSale: false,
      discountPercentage: null,
      seller: 'Official',
      location: 'Jakarta'
    }));
    return res.json({ success: true, data });
  } catch (e) {
    console.error('GET /api/public/top-products error:', e);
    return res.json({ success: true, data: [] });
  }
});

// Public auth guard: require customer email exists in DB
async function requirePublicCustomer(req, res, next) {
  try {
    const body = req.body || {};
    const email = String(body.customerEmail || body.email || '').trim();
    if (!email) return res.status(401).json({ success: false, message: 'Silakan login terlebih dahulu sebelum checkout' });
    const rows = await db.query(`SELECT id FROM customer WHERE email = ? LIMIT 1`, [email]);
    if (!rows || rows.length === 0) {
      return res.status(401).json({ success: false, message: 'Silakan login terlebih dahulu sebelum checkout' });
    }
    next();
  } catch (e) {
    return res.status(500).json({ success: false, message: 'Server error' });
  }
}

// Public: create order from mobile app (no admin auth)
app.post('/api/public/orders', requirePublicCustomer, async (req, res) => {
  const conn = await db.getConnection();
  try {
    const body = req.body || {};
    const customerName = body.customerName || body.name;
    const customerEmail = body.customerEmail || body.email;
    const shippingAddress = body.shippingAddress || body.address;
    const trackingNumber = body.trackingNumber || null;
    const totalAmount = body.totalAmount;
    const items = body.items;

    if (!customerEmail || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }

    // requirePublicCustomer already validated login/registration

    // Force initial status to 'pending' regardless of client input
    const dbStatus = 'pending';

    await conn.beginTransaction();
    // Ensure optional column for storing item image exists (safe to ignore errors if already exists)
    try {
      await conn.query(`ALTER TABLE order_items ADD COLUMN product_image VARCHAR(1024) NULL`);
    } catch (_) { /* column may already exist */ }
    const [{ insertId }] = await conn.query(
      `INSERT INTO orders (customer_id, customer_name, customer_email, shipping_address, tracking_number, status, total_amount, created_at)
       VALUES (NULL, ?, ?, ?, ?, ?, ?, NOW())`,
      [customerName || customerEmail.split('@')[0], customerEmail || null, shippingAddress || null, trackingNumber || null, dbStatus, Math.round(Number(totalAmount) || 0)]
    );

    for (const it of items) {
      let pid = it.productId != null && it.productId !== '' ? it.productId : null;
      let pimg = (it.productImage && String(it.productImage).trim()) ? String(it.productImage).trim() : null;
      // Validate product id to avoid FK errors
      if (pid != null) {
        try {
          const [rows] = await conn.query(`SELECT id FROM products WHERE id = ? LIMIT 1`, [pid]);
          if (!rows || rows.length === 0) pid = null;
        } catch (_) {
          pid = null;
        }
      }
      // If no image provided, try resolve from catalog by product id or name
      if (!pimg) {
        try {
          if (pid != null) {
            const [imgRow] = await conn.query(
              `SELECT image_url FROM product_images WHERE product_id = ? ORDER BY sort_order, id LIMIT 1`, [pid]
            );
            if (Array.isArray(imgRow) && imgRow.length && imgRow[0]?.image_url) pimg = imgRow[0].image_url;
          }
          if (!pimg) {
            const [pidRow] = await conn.query(`SELECT id FROM products WHERE name = ? LIMIT 1`, [it.productName || '']);
            if (Array.isArray(pidRow) && pidRow.length) {
              const prodId = pidRow[0].id;
              const [imgRow2] = await conn.query(
                `SELECT image_url FROM product_images WHERE product_id = ? ORDER BY sort_order, id LIMIT 1`, [prodId]
              );
              if (Array.isArray(imgRow2) && imgRow2.length && imgRow2[0]?.image_url) pimg = imgRow2[0].image_url;
            }
          }
        } catch (_) { /* ignore image resolution errors */ }
      }
      await conn.query(
        `INSERT INTO order_items (order_id, product_id, product_name, product_image, quantity, price)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          insertId,
          pid,
          it.productName || 'Unknown',
          pimg,
          parseInt(it.quantity || 1, 10),
          Math.round(Number(it.price) || 0)
        ]
      );
    }

    await conn.commit();
    res.json({ success: true, id: insertId });
  } catch (e) {
    try { await conn.rollback(); } catch (_) {}
    return handleDbError(res, e, 'Failed to create public order');
  } finally {
    conn.release();
  }
});

// Public widgets (banners) endpoint for user app
app.get('/api/public/widgets', async (req, res) => {
  try {
    const rows = await db.query(
      `SELECT id, title, type, category_slug, url, is_active, created_at, updated_at
       FROM widgets
       WHERE is_active = 1
       ORDER BY id DESC`
    );
    const base = process.env.PUBLIC_BASE_URL || '';
    const data = rows.map(w => {
      let img = w.url || '';
      if (img && !(img.startsWith('http://') || img.startsWith('https://'))) {
        img = base ? `${base}${img}` : img;
      }
      return {
        id: w.id,
        title: w.title || '',
        type: w.type || 'banner',
        categorySlug: w.category_slug || '',
        imageUrl: img,
        isActive: !!w.is_active,
      };
    });
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    return res.json({ success: true, data });
  } catch (e) {
    console.error('GET /api/public/widgets error:', e);
    return res.json({ success: true, data: [] });
  }
});

// Public products endpoint for mobile app
app.get('/api/public/products', async (req, res) => {
  try {
    const { category, q, brand, limit } = req.query;
    // Ensure brand column exists (idempotent)
    try {
      await db.query("ALTER TABLE products ADD COLUMN IF NOT EXISTS brand VARCHAR(100) NULL AFTER category");
    } catch (_) { /* ignore */ }

    const where = [];
    const params = [];
    if (category) { where.push('category = ?'); params.push(String(category)); }
    if (brand) { where.push('brand = ?'); params.push(String(brand)); }
    if (q) { where.push('(name LIKE ? OR description LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
    const whereSql = where.length ? ('WHERE ' + where.join(' AND ')) : '';
    const lim = Math.min(parseInt(limit || '200', 10) || 200, 500);

    const rows = await db.query(`SELECT * FROM products ${whereSql} ORDER BY id DESC LIMIT ${lim}`, params);
    if (!rows.length) return res.json({ success: true, data: [] });

    const ids = rows.map(r => r.id);
    const placeholders = ids.map(() => '?').join(',');
    const imagesRows = await db.query(`SELECT product_id, image_url FROM product_images WHERE product_id IN (${placeholders}) ORDER BY sort_order, id`, ids);
    const imgMap = new Map();
    imagesRows.forEach(r => {
      if (!imgMap.has(r.product_id)) imgMap.set(r.product_id, []);
      imgMap.get(r.product_id).push(normalizeImagePath(r.image_url));
    });

    // Load variants
    let variantsMap = new Map();
    try {
      const vrows = await db.query(`SELECT product_id, type, name FROM product_variants WHERE product_id IN (${placeholders}) ORDER BY type, id`, ids);
      vrows.forEach(r => {
        if (!variantsMap.has(r.product_id)) variantsMap.set(r.product_id, []);
        variantsMap.get(r.product_id).push({ type: r.type || '', name: r.name || '' });
      });
    } catch (_) {
      // Fallback: parse variants_json from products table if available
      rows.forEach(p => {
        try {
          const arr = p.variants_json ? JSON.parse(p.variants_json) : [];
          if (Array.isArray(arr) && arr.length) variantsMap.set(p.id, arr.map(v => ({ type: v.type || '', name: v.name || '' })));
        } catch (_) {}
      });
    }

    const data = rows.map(p => ({
      id: String(p.id),
      name: p.name,
      description: p.description || '',
      price: p.regular_price || 0,
      originalPrice: p.promo_price || null,
      imageUrl: normalizeImagePath((imgMap.get(p.id) && imgMap.get(p.id)[0]) || ''),
      images: (imgMap.get(p.id) || []).map(normalizeImagePath),
      category: p.category || '',
      brand: p.brand || '',
      variants: variantsMap.get(p.id) || [],
      rating: 0,
      reviewCount: 0,
      sold: 0,
      stock: p.stock || 0,
      isFavorite: false,
      isFlashSale: false,
      discountPercentage: null,
      seller: 'Official',
      location: 'Jakarta',
    }));
    console.log(`📡 GET /api/public/products -> ${data.length} items`);
    return res.json({ success: true, data });
  } catch (err) {
    console.error('GET /api/public/products error:', err);
    return res.json({ success: true, data: [] });
  }
});

// Reset password for Super Admin by name + email (unauthenticated)
async function resetPasswordHandler(req, res) {
  try {
    const { name, email, password, confirmPassword } = req.body || {};
    if (!name || !email || !password || !confirmPassword) {
      return res.status(400).json({ success: false, message: 'Semua field wajib diisi' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ success: false, message: 'Password minimal 6 karakter' });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ success: false, message: 'Konfirmasi password tidak sama' });
    }

    const rows = await db.query('SELECT id, name, email, role_id FROM users WHERE email = ? LIMIT 1', [String(email).trim()]);
    if (!rows.length) {
      return res.status(404).json({ success: false, message: 'Pengguna tidak ditemukan' });
    }
    const u = rows[0];
    if (parseInt(u.role_id, 10) !== 1) {
      return res.status(403).json({ success: false, message: 'Akun ini bukan Super Admin' });
    }
    // Simple case-insensitive name match
    if (String(u.name || '').trim().toLowerCase() !== String(name || '').trim().toLowerCase()) {
      return res.status(400).json({ success: false, message: 'Nama lengkap tidak sesuai dengan data' });
    }

    const hash = await bcrypt.hash(String(password), 10);
    // Update only password to avoid dependency on optional columns
    await db.query('UPDATE users SET password = ? WHERE id = ?', [hash, u.id]);
    return res.json({ success: true, message: 'Password berhasil direset. Silakan login kembali.' });
  } catch (error) {
    console.error('Reset password error:', error);
    return res.status(500).json({ success: false, message: 'Terjadi kesalahan server' });
  }
}
app.post('/api/auth/reset-password', resetPasswordHandler);
app.post('/api/auth/reset_password', resetPasswordHandler);

// ===== Public Vouchers API (for mobile/user app) =====
// GET /api/public/vouchers?scope=belanja|produk
async function publicVouchersHandler(req, res) {
  try {
    const scopeRaw = String(req.query.scope || req.query.category || 'belanja').toLowerCase();
    const scope = (scopeRaw === 'produk' || scopeRaw === 'product') ? 'produk' : 'belanja';
    const nowCond = ` (start_date IS NULL OR start_date <= NOW()) AND (end_date IS NULL OR end_date >= NOW()) `;
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');

    if (scope === 'belanja') {
      const rows = await db.query(`SELECT id, code, name, description, type, value, min_purchase, max_discount, start_date, end_date, is_active
                                   FROM vouchers
                                   WHERE is_active = 1 AND ${nowCond}
                                   ORDER BY id DESC`);
      const data = rows.map(v => ({
        id: v.id,
        code: v.code,
        title: v.name,
        description: v.description || '',
        type: (String(v.type).toLowerCase() === 'fixed_amount') ? 'fixed' : String(v.type || '').toLowerCase(),
        value: Number(v.value || 0),
        minPurchase: Number(v.min_purchase || 0),
        maxDiscount: v.max_discount != null ? Number(v.max_discount) : null,
        startDate: v.start_date,
        endDate: v.end_date,
        scope: 'belanja'
      }));
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      return res.json({ success: true, data });
    } else {
      // produk: expose active product_vouchers to user app
      const rows = await db.query(`
        SELECT pv.id, pv.type, pv.value, pv.max_discount, pv.start_date, pv.end_date, pv.is_active,
               pv.target_type, pv.target_id,
               p.name AS product_name,
               c.name AS category_name
        FROM product_vouchers pv
        LEFT JOIN products p ON pv.target_type = 'product' AND p.id = pv.target_id
        LEFT JOIN categories c ON pv.target_type = 'category' AND c.id = pv.target_id
        WHERE pv.is_active = 1
          AND (pv.start_date IS NULL OR pv.start_date <= CURDATE())
          AND (pv.end_date IS NULL OR pv.end_date >= CURDATE())
        ORDER BY pv.id DESC
      `);
      const data = rows.map(r => ({
        id: r.id,
        productId: r.target_type === 'product' ? r.target_id : null,
        productName: r.product_name || (r.category_name ? `Kategori: ${r.category_name}` : 'Voucher Produk'),
        type: (String(r.type).toLowerCase() === 'fixed_amount') ? 'fixed' : String(r.type || '').toLowerCase(),
        value: Number(r.value || 0),
        maxDiscount: r.max_discount != null ? Number(r.max_discount) : null,
        startDate: r.start_date,
        endDate: r.end_date,
        scope: 'produk'
      }));
      res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
      return res.json({ success: true, data });
    }
  } catch (e) {
    console.error('GET /api/public/vouchers error:', e);
    return res.status(500).json({ success: false, message: 'Failed to list public vouchers' });
  }
}
app.get('/api/public/vouchers', publicVouchersHandler);
app.get('/public/vouchers', publicVouchersHandler);
app.get('/api/v1/public/vouchers', publicVouchersHandler);

// ===== Public Flash Sales API =====
// Returns active or scheduled flash sales for the user app
async function publicFlashSalesHandler(req, res) {
  try {
    const rows = await db.query(`
      SELECT id, name, description, discount_percentage, start_date, end_date, is_active
      FROM flash_sales
      WHERE (end_date IS NULL OR end_date >= NOW())
      ORDER BY start_date DESC, id DESC
    `);
    const data = rows.map(r => ({
      id: r.id,
      name: r.name,
      description: r.description || '',
      discountPercentage: Number(r.discount_percentage || 0),
      startDate: r.start_date,
      endDate: r.end_date,
      isActive: !!r.is_active
    }));
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    return res.json({ success: true, data });
  } catch (e) {
    console.error('GET /api/public/flash-sales error:', e);
    return res.status(500).json({ success: false, message: 'Failed to list public flash sales' });
  }
}
app.get('/api/public/flash-sales', publicFlashSalesHandler);
app.get('/public/flash-sales', publicFlashSalesHandler);
app.get('/api/v1/public/flash-sales', publicFlashSalesHandler);

// ===== Public Free Shipping API =====
async function publicFreeShippingHandler(req, res) {
  try {
    const rows = await db.query(`
      SELECT id, name, description, min_amount, max_discount, is_active, start_date, end_date
      FROM free_shipping_promotions
      WHERE is_active = 1
        AND (start_date IS NULL OR start_date <= NOW())
        AND (end_date IS NULL OR end_date >= NOW())
      ORDER BY id DESC
    `);
    const data = rows.map(r => ({
      id: r.id,
      name: r.name,
      description: r.description || '',
      minAmount: r.min_amount != null ? Number(r.min_amount) : 0,
      maxDiscount: r.max_discount != null ? Number(r.max_discount) : 0,
      isActive: !!r.is_active,
      startDate: r.start_date,
      endDate: r.end_date
    }));
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    return res.json({ success: true, data });
  } catch (e) {
    console.error('GET /api/public/free-shipping error:', e);
    return res.status(500).json({ success: false, message: 'Failed to list public free shipping' });
  }
}
app.get('/api/public/free-shipping', publicFreeShippingHandler);
app.get('/public/free-shipping', publicFreeShippingHandler);
app.get('/api/v1/public/free-shipping', publicFreeShippingHandler);

// Admin: POST handler on /api/reviews/:id with action in body (e.g., { action: 'delete' })
app.post('/api/reviews/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid review id' });
    const action = (req.body && req.body.action) ? String(req.body.action) : '';
    if (action.toLowerCase() === 'delete') {
      const result = await db.query(`DELETE FROM reviews WHERE id = ?`, [id]);
      if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Review not found' });
      return res.json({ success: true, message: 'Review deleted' });
    }
    return res.status(400).json({ success: false, message: 'Unsupported action' });
  } catch (e) {
    return handleDbError(res, e, 'Failed to handle review action');
  }
});

// Admin: delete review fallback via POST (for environments blocking DELETE)
app.post('/api/reviews/:id/delete', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid review id' });
    const result = await db.query(`DELETE FROM reviews WHERE id = ?`, [id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Review not found' });
    return res.json({ success: true, message: 'Review deleted' });
  } catch (e) {
    return handleDbError(res, e, 'Failed to delete review');
  }
});

// Admin: list reviews with optional filters (search/status)
app.get('/api/reviews', requireAuth, async (req, res) => {
  try {
    const q = (req.query.q || '').toString().trim();
    const status = (req.query.status || '').toString().trim(); // placeholder if you later add status column
    const limit = Math.min(parseInt(req.query.limit || '50', 10) || 50, 200);
    const page = Math.max(parseInt(req.query.page || '1', 10) || 1, 1);
    const offset = (page - 1) * limit;

    const where = [];
    const params = [];
    if (q) {
      where.push('(customer_email LIKE ? OR product_name LIKE ? OR comment LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    // status is synthetic for now; ignore filter unless you add real column
    const whereSql = where.length ? ('WHERE ' + where.join(' AND ')) : '';

    const rows = await db.query(
      `SELECT id, customer_email, order_id, product_id, rating, comment, product_name, product_image, created_at
       FROM reviews
       ${whereSql}
       ORDER BY id DESC
       LIMIT ${limit} OFFSET ${offset}`,
      params
    );

    // Map to admin-friendly shape
    const data = rows.map(r => ({
      id: r.id,
      customer: r.customer_email,
      product: r.product_name || r.product_id,
      rating: r.rating,
      review: r.comment,
      date: r.created_at,
      status: 'published',
      orderId: r.order_id,
      productId: r.product_id,
      productImage: r.product_image || null,
    }));

    res.json({ success: true, data, pagination: { page, limit } });
  } catch (e) {
    return handleDbError(res, e, 'Failed to list reviews (admin)');
  }
});

// Admin: delete a review by id
app.delete('/api/reviews/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid review id' });
    const result = await db.query(`DELETE FROM reviews WHERE id = ?`, [id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Review not found' });
    return res.json({ success: true, message: 'Review deleted' });
  } catch (e) {
    return handleDbError(res, e, 'Failed to delete review');
  }
});
// Public: upsert a review by (customer_email, order_id, product_id)
app.post('/api/public/reviews', async (req, res) => {
  try {
    const b = req.body || {};
    const email = String(b.email || '').trim();
    const orderId = parseInt(b.orderId, 10);
    const productId = String(b.productId || '').trim();
    const rating = parseInt(b.rating, 10);
    const comment = (b.comment != null) ? String(b.comment) : null;
    const productName = (b.productName != null) ? String(b.productName) : null;
    const productImage = (b.productImage != null) ? String(b.productImage) : null;
    if (!email || !orderId || !productId || !rating) {
      return res.status(400).json({ success: false, message: 'email, orderId, productId, rating wajib' });
    }
    await db.query(`CREATE TABLE IF NOT EXISTS reviews (
      id INT AUTO_INCREMENT PRIMARY KEY,
      customer_email VARCHAR(255) NOT NULL,
      order_id INT NOT NULL,
      product_id VARCHAR(64) NOT NULL,
      rating INT NOT NULL,
      comment TEXT NULL,
      product_name VARCHAR(255) NULL,
      product_image TEXT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NULL,
      UNIQUE KEY uniq_review (customer_email, order_id, product_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    const result = await db.query(
      `INSERT INTO reviews (customer_email, order_id, product_id, rating, comment, product_name, product_image, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP)
       ON DUPLICATE KEY UPDATE rating = VALUES(rating), comment = VALUES(comment), product_name = VALUES(product_name), product_image = VALUES(product_image), updated_at = CURRENT_TIMESTAMP`,
      [email, orderId, productId, rating, comment, productName, productImage]
    );
    return res.json({ success: true, message: 'Review saved' });
  } catch (e) {
    return handleDbError(res, e, 'Failed to save review');
  }
});

// Public: list reviews by customer email (optional orderId)
app.get('/api/public/reviews', async (req, res) => {
  try {
    const email = String(req.query.email || '').trim();
    const orderId = req.query.orderId ? parseInt(req.query.orderId, 10) : null;
    if (!email) return res.status(400).json({ success: false, message: 'email diperlukan' });
    await db.query(`CREATE TABLE IF NOT EXISTS reviews (
      id INT AUTO_INCREMENT PRIMARY KEY,
      customer_email VARCHAR(255) NOT NULL,
      order_id INT NOT NULL,
      product_id VARCHAR(64) NOT NULL,
      rating INT NOT NULL,
      comment TEXT NULL,
      product_name VARCHAR(255) NULL,
      product_image TEXT NULL,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NULL,
      UNIQUE KEY uniq_review (customer_email, order_id, product_id)
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    const where = ['customer_email = ?'];
    const params = [email];
    if (orderId) { where.push('order_id = ?'); params.push(orderId); }
    const rows = await db.query(`SELECT id, customer_email, order_id, product_id, rating, comment, product_name, product_image, created_at FROM reviews WHERE ${where.join(' AND ')} ORDER BY id DESC LIMIT 500`, params);
    return res.json({ success: true, data: rows });
  } catch (e) {
    return handleDbError(res, e, 'Failed to list reviews');
  }
});
// Public: customer confirms delivery -> set order to completed (locked)
app.post('/api/public/orders/:id/complete', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const email = String((req.body && req.body.email) || '').trim();
    if (!id || !email) return res.status(400).json({ success: false, message: 'Invalid id/email' });
    const rows = await db.query(`SELECT status, customer_email FROM orders WHERE id = ? LIMIT 1`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Order not found' });
    const row = rows[0];
    if ((row.customer_email || '').toLowerCase() !== email.toLowerCase()) {
      return res.status(403).json({ success: false, message: 'Forbidden' });
    }
    if (row.status === 'completed') {
      return res.json({ success: true, message: 'Order already completed' });
    }
    if (row.status !== 'shipped' && row.status !== 'processing') {
      return res.status(400).json({ success: false, message: 'Order is not in a completable state' });
    }
    const result = await db.query(`UPDATE orders SET status = 'completed', updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Order not found' });
    return res.json({ success: true, message: 'Order completed' });
  } catch (e) {
    return handleDbError(res, e, 'Failed to complete order');
  }
});
app.get('/api/public/orders', async (req, res) => {
  try {
    const email = String(req.query.email || '').trim();
    const name = String(req.query.name || '').trim();
    let rows = [];
    if (email) {
      rows = await db.query(
        `SELECT id, customer_name, customer_email, shipping_address, tracking_number, status, total_amount, created_at
         FROM orders WHERE customer_email = ? ORDER BY id DESC LIMIT 200`,
        [email]
      );
    }
    if ((!email || rows.length === 0) && name) {
      rows = await db.query(
        `SELECT id, customer_name, customer_email, shipping_address, tracking_number, status, total_amount, created_at
         FROM orders WHERE customer_name = ? ORDER BY id DESC LIMIT 200`,
        [name]
      );
    }
    if (!rows || rows.length === 0) return res.json({ success: true, data: [] });
    // Attach items
    const ids = rows.map(r => r.id);
    let items = [];
    if (ids.length) {
      items = await db.query(
        `SELECT oi.order_id,
                oi.product_id,
                oi.product_name,
                oi.quantity,
                oi.price,
                COALESCE(
                  oi.product_image,
                  (SELECT pi.image_url FROM product_images pi WHERE pi.product_id = oi.product_id ORDER BY pi.sort_order, pi.id LIMIT 1),
                  (SELECT pi2.image_url FROM product_images pi2 WHERE pi2.product_id = (SELECT p2.id FROM products p2 WHERE p2.name = oi.product_name LIMIT 1) ORDER BY pi2.sort_order, pi2.id LIMIT 1)
                ) AS product_image
         FROM order_items oi
         WHERE oi.order_id IN (${ids.map(()=>'?').join(',')})
         ORDER BY oi.id`,
        ids
      );
    }
    const grouped = new Map();
    for (const it of items) {
      if (!grouped.has(it.order_id)) grouped.set(it.order_id, []);
      grouped.get(it.order_id).push(it);
    }
    const data = rows.map(r => ({
      id: r.id,
      customer_name: r.customer_name,
      customer_email: r.customer_email,
      shipping_address: r.shipping_address,
      tracking_number: r.tracking_number,
      status: r.status,
      total_amount: r.total_amount,
      created_at: r.created_at,
      items: (grouped.get(r.id) || []).map(it => ({
        order_id: it.order_id,
        product_id: it.product_id,
        product_name: it.product_name,
        quantity: it.quantity,
        price: it.price,
        product_image: it.product_image || null
      }))
    }));
    return res.json({ success: true, data });
  } catch (e) {
    return handleDbError(res, e, 'Failed to list public orders');
  }
});

// Receipt data for an order
app.get('/api/orders/:id/receipt', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid order id' });

    const orderRows = await db.query(`SELECT * FROM orders WHERE id = ? LIMIT 1`, [id]);
    if (!orderRows || !orderRows.length) {
      return res.status(404).json({ success: false, message: 'Order not found' });
    }
    const order = orderRows[0];
    const items = await db.query(
      `SELECT id as item_id, product_id, product_name, quantity, price
       FROM order_items WHERE order_id = ? ORDER BY id`,
      [id]
    );

    // Compute totals
    const subtotal = items.reduce((sum, it) => sum + (Number(it.price) || 0) * (Number(it.quantity) || 0), 0);
    const tax = 0; // adjust if you want VAT
    const shipping = 0; // adjust if you store shipping fee
    const grandTotal = subtotal + tax + shipping;

    const data = {
      order: {
        id: order.id,
        customer_name: order.customer_name,
        customer_email: order.customer_email,
        shipping_address: order.shipping_address,
        tracking_number: order.tracking_number,
        status: order.status,
        created_at: order.created_at,
        items: items.map(it => ({
          id: it.item_id,
          product_id: it.product_id,
          product_name: it.product_name,
          quantity: it.quantity,
          price: it.price
        }))
      },
      store: {
        name: 'BismarShop',
        address: 'Jl. Admin Ecommerce, Indonesia',
        phone: '+62 812-0000-0000',
        email: 'admin@bismarshop.com',
        website: ''
      },
      receiptNumber: `INV-${String(order.id).padStart(6, '0')}`,
      printDate: new Date().toISOString(),
      subtotal,
      tax,
      shipping,
      grandTotal
    };

    return res.json({ success: true, data });
  } catch (e) {
    return handleDbError(res, e, 'Failed to generate receipt');
  }
});

// Multer instance for routes that accept no files (must be before routes using it)
const uploadNone = multer();

// Fallback: Update order status via POST (for clients that cannot PUT)
app.post('/api/orders/:id/status', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid order id' });
    const { status } = req.body || {};
    const allowed = ['pending', 'processing', 'shipped', 'completed', 'cancelled'];
    if (!allowed.includes(String(status))) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }
    const currRows = await db.query(`SELECT status FROM orders WHERE id = ? LIMIT 1`, [id]);
    if (!currRows.length) return res.status(404).json({ success: false, message: 'Order not found' });
    if (currRows[0].status === 'completed') {
      return res.status(400).json({ success: false, message: 'Completed orders cannot be modified' });
    }
    const result = await db.query(`UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [String(status), id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Order not found' });
    res.json({ success: true, message: 'Order status updated' });
  } catch (e) {
    return handleDbError(res, e, 'Failed to update order status');
  }
});

// ===== CATEGORIES MANAGEMENT =====
// List categories
app.get('/api/categories', requireAuth, requireRole(['categories']), async (req, res) => {
  try {
    const rows = await db.query('SELECT * FROM categories ORDER BY sort_order ASC, name ASC');
    res.json({ success: true, data: rows });
  } catch (e) {
    return handleDbError(res, e, 'Failed to list categories');
  }
});

// Helpers to normalize order status between admin and user views
function normalizeOrderStatusInput(input) {
  const s = String(input || '').toLowerCase();
  const map = {
    pending: 'pending',
    processed: 'processing',
    processing: 'processing',
    shipping: 'shipped',
    shipped: 'shipped',
    completed: 'completed',
    cancelled: 'cancelled',
    canceled: 'cancelled'
  };
  return map[s] || null;
}

function mapOrderStatusForUser(dbStatus) {
  const s = String(dbStatus || '').toLowerCase();
  const map = { processing: 'processed', shipped: 'shipping' };
  return map[s] || s;
}

// Normalize 4 main categories (label or slug -> normalized slug + label)
function normalizeMainCategory(inputNameOrSlug) {
  const s = String(inputNameOrSlug || '').trim().toLowerCase();
  const map = new Map([
    ['laptop', { slug: 'laptops', label: 'Laptop' }],
    ['laptops', { slug: 'laptops', label: 'Laptop' }],
    ['handphone', { slug: 'smartphones', label: 'Handphone' }],
    ['hp', { slug: 'smartphones', label: 'Handphone' }],
    ['smartphone', { slug: 'smartphones', label: 'Handphone' }],
    ['smartphones', { slug: 'smartphones', label: 'Handphone' }],
    ['tablet', { slug: 'tablets', label: 'Tablet' }],
    ['tablets', { slug: 'tablets', label: 'Tablet' }],
    ['accessory', { slug: 'accessories', label: 'Accessories' }],
    ['accessories', { slug: 'accessories', label: 'Accessories' }],
    ['aksesoris', { slug: 'accessories', label: 'Accessories' }]
  ]);
  return map.get(s) || null;
}

// Create/Upsert one of the 4 main categories only
app.post('/api/categories', requireAuth, requireRole(['categories']), async (req, res) => {
  try {
    const nameRaw = (req.body?.name || req.body?.label || '').toString().trim();
    const slugRaw = (req.body?.slug || '').toString().trim();
    const norm = normalizeMainCategory(slugRaw || nameRaw);
    if (!norm) return res.status(400).json({ success: false, message: 'Kategori harus salah satu: Laptop, Handphone, Tablet, Accessories' });

    const description = (req.body?.description || '').toString();
    const sort_order = Number.isFinite(parseInt(req.body?.sort_order, 10)) ? parseInt(req.body?.sort_order, 10) : 0;
    const is_active = (String(req.body?.is_active ?? req.body?.status).toLowerCase() === 'inactive') ? 0 : 1;
    const image_url = req.body?.image_url || null;
    const meta_title = req.body?.meta_title || null;
    const meta_description = req.body?.meta_description || null;

    // Upsert by slug to guarantee single record per main category
    await db.query(`
      INSERT INTO categories (name, slug, description, image_url, sort_order, is_active, meta_title, meta_description)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON DUPLICATE KEY UPDATE
        name = VALUES(name),
        description = VALUES(description),
        image_url = VALUES(image_url),
        sort_order = VALUES(sort_order),
        is_active = VALUES(is_active),
        meta_title = VALUES(meta_title),
        meta_description = VALUES(meta_description)
    `, [norm.label, norm.slug, description || null, image_url, sort_order, is_active, meta_title, meta_description]);

    const rows = await db.query('SELECT * FROM categories WHERE slug = ? LIMIT 1', [norm.slug]);
    return res.json({ success: true, message: 'Category saved', data: rows && rows[0] ? rows[0] : null });
  } catch (e) {
    return handleDbError(res, e, 'Failed to save category');
  }
});

// Public orders by email (for mobile app "Pesanan Saya")
app.get('/api/public/orders', async (req, res) => {
  try {
    const email = String(req.query.email || '').trim();
    const name = String(req.query.name || '').trim();
    let statusRaw = req.query.status ? String(req.query.status) : null;
    // Support Indonesian tab labels from user app
    if (statusRaw) {
      const idMap = {
        'menunggu': 'pending',
        'diproses': 'processing',
        'dikirim': 'shipped',
        'selesai': 'completed',
        'dibatalkan': 'cancelled'
      };
      const lower = statusRaw.toLowerCase();
      if (idMap[lower]) statusRaw = idMap[lower];
    }
    const status = statusRaw ? normalizeOrderStatusInput(statusRaw) : null; // allow 'processed'/'shipping' or Indonesian labels
    const limit = Math.min(parseInt(req.query.limit || '50', 10) || 50, 200);
    if (!email && !name) return res.status(400).json({ success: false, message: 'email atau name diperlukan' });

    const where = [];
    const params = [];
    if (email) { where.push('o.customer_email = ?'); params.push(email); }
    if (!email && name) { where.push('o.customer_name LIKE ?'); params.push(`%${name}%`); }
    if (status) { where.push('o.status = ?'); params.push(status); }
    const whereSql = 'WHERE ' + where.join(' AND ');

    const rows = await db.query(
      `SELECT 
         o.id as order_id, o.customer_name, o.customer_email, o.shipping_address, o.tracking_number, o.status, o.total_amount, o.created_at,
         oi.id as item_id, oi.product_id, oi.product_name, oi.quantity, oi.price
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       ${whereSql}
       ORDER BY o.id DESC, oi.id ASC
       LIMIT ${limit}`,
      params
    );

    const map = new Map();
    for (const r of rows) {
      const id = r.order_id;
      if (!map.has(id)) {
        map.set(id, {
          id,
          customerName: r.customer_name,
          customerEmail: r.customer_email,
          shippingAddress: r.shipping_address || null,
          trackingNumber: r.tracking_number || null,
          status: mapOrderStatusForUser(r.status),
          totalAmount: r.total_amount,
          createdAt: r.created_at,
          items: []
        });
      }
      if (r.item_id) {
        map.get(id).items.push({
          id: r.item_id,
          productId: r.product_id,
          productName: r.product_name,
          quantity: r.quantity,
          price: r.price,
        });
      }
    }
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    res.json({ success: true, data: Array.from(map.values()) });
  } catch (error) {
    console.error('GET /api/public/orders error:', error);
    res.json({ success: true, data: [] });
  }
});

// ===== PUBLIC ENDPOINTS for customer addresses (no auth; validate by email) =====
// GET addresses by email
app.get('/api/public/customer/address', async (req, res) => {
  try {
    const email = String(req.query.email || '').trim();
    if (!email) return res.status(400).json({ success: false, message: 'email diperlukan' });
    const cust = await db.query('SELECT id FROM customer WHERE email = ? LIMIT 1', [email]);
    if (!cust.length) return res.json({ success: true, addresses: [] });
    const userId = cust[0].id;
    const rows = await db.query('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id ASC', [userId]);
    return res.json({ success: true, addresses: rows });
  } catch (e) {
    return handleDbError(res, e, 'Failed to list addresses (public)');
  }
});

// POST create address by email
app.post('/api/public/customer/address', async (req, res) => {
  try {
    const b = req.body || {};
    let user_id = b.user_id ? parseInt(b.user_id, 10) : null;
    const email = (b.email || '').trim();
    if (!user_id && email) {
      const rowsCust = await db.query('SELECT id FROM customer WHERE email = ? LIMIT 1', [email]);
      if (rowsCust && rowsCust.length) user_id = rowsCust[0].id;
    }
    const address_line1 = (b.address_line1 || '').trim();
    if (!user_id || !address_line1) return res.status(400).json({ success: false, message: 'user_id/email dan address_line1 wajib' });
    const label = b.label || null;
    const recipient_name = b.recipient_name || null;
    const phone = b.phone || null;
    const province = b.province || null;
    const city = b.city || null;
    const district = b.district || null;
    const postal_code = b.postal_code || null;
    const address_line2 = b.address_line2 || null;
    const latitude = (b.latitude != null && b.latitude !== '') ? parseFloat(b.latitude) : null;
    const longitude = (b.longitude != null && b.longitude !== '') ? parseFloat(b.longitude) : null;
    const is_default = (String(b.is_default) === '1' || b.is_default === true) ? 1 : 0;
    if (is_default === 1) await db.query('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [user_id]);
    const result = await db.query(
      `INSERT INTO addresses (user_id, label, recipient_name, phone, province, city, district, postal_code, address_line1, address_line2, latitude, longitude, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [user_id, label, recipient_name, phone, province, city, district, postal_code, address_line1, address_line2, latitude, longitude, is_default]
    );
    if (is_default === 1) {
      const parts = [label, address_line1, address_line2, district, city, province, postal_code]
        .filter(Boolean).map(x => String(x).trim()).filter(x => x.length);
      const oneLine = parts.join(', ');
      await db.query('UPDATE customer SET address = ? WHERE id = ?', [oneLine || null, user_id]);
    }
    return res.json({ success: true, message: 'Address created', id: result.insertId });
  } catch (e) {
    return handleDbError(res, e, 'Failed to create address (public)');
  }
});

// POST set default (public)
app.post('/api/public/customer/address/:id/default', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid address id' });
    const rows = await db.query('SELECT user_id FROM addresses WHERE id = ? LIMIT 1', [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Address not found' });
    const userId = rows[0].user_id;
    await db.query('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [userId]);
    await db.query('UPDATE addresses SET is_default = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [id]);
    const adr = await db.query('SELECT * FROM addresses WHERE id = ? LIMIT 1', [id]);
    if (adr && adr[0]) {
      const a = adr[0];
      const parts = [a.label, a.address_line1, a.address_line2, a.district, a.city, a.province, a.postal_code]
        .filter(Boolean).map(x => String(x).trim()).filter(x => x.length);
      const oneLine = parts.join(', ');
      await db.query('UPDATE customer SET address = ? WHERE id = ?', [oneLine || null, userId]);
    }
    res.json({ success: true, message: 'Default address updated' });
  } catch (e) {
    return handleDbError(res, e, 'Failed to set default address (public)');
  }
});

// DELETE address (public)
app.delete('/api/public/customer/address/:id', async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid address id' });
    const result = await db.query('DELETE FROM addresses WHERE id = ?', [id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Address not found' });
    res.json({ success: true, message: 'Address deleted' });
  } catch (e) {
    return handleDbError(res, e, 'Failed to delete address (public)');
  }
});

// ===== CUSTOMER ADDRESSES =====
// List addresses by user_id
app.get('/api/customer/address', requireAuth, requireRole(['customers']), async (req, res) => {
  try {
    const userId = parseInt(req.query.user_id, 10);
    if (!userId) return res.status(400).json({ success: false, message: 'user_id is required' });
    const rows = await db.query('SELECT * FROM addresses WHERE user_id = ? ORDER BY is_default DESC, id ASC', [userId]);
    res.json({ success: true, addresses: rows });
  } catch (e) {
    return handleDbError(res, e, 'Failed to list addresses');
  }
});

// Create address (used by mobile/web app; admin panel remains view-only)
app.post('/api/customer/address', requireAuth, requireRole(['customers']), async (req, res) => {
  try {
    const b = req.body || {};
    let user_id = b.user_id ? parseInt(b.user_id, 10) : null;
    const email = (b.email || '').trim();
    if (!user_id && email) {
      // Prefer customers.id to align with admin UI table keys
      const rowsCust = await db.query('SELECT id FROM customers WHERE email = ? LIMIT 1', [email]);
      if (rowsCust && rowsCust.length) {
        user_id = rowsCust[0].id;
      } else {
        const rowsUser = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
        if (rowsUser && rowsUser.length) user_id = rowsUser[0].id;
      }
    }
    const address_line1 = (b.address_line1 || '').trim();
    if (!user_id || !address_line1) {
      return res.status(400).json({ success: false, message: 'user_id/email dan address_line1 wajib' });
    }
    const label = b.label || null;
    const recipient_name = b.recipient_name || null;
    const phone = b.phone || null;
    const province = b.province || null;
    const city = b.city || null;
    const district = b.district || null;
    const postal_code = b.postal_code || null;
    const address_line2 = b.address_line2 || null;
    const latitude = (b.latitude != null && b.latitude !== '') ? parseFloat(b.latitude) : null;
    const longitude = (b.longitude != null && b.longitude !== '') ? parseFloat(b.longitude) : null;
    const is_default = (String(b.is_default) === '1' || b.is_default === true) ? 1 : 0;

    // If setting as default, unset others first
    if (is_default === 1) {
      await db.query('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [user_id]);
    }

    const result = await db.query(
      `INSERT INTO addresses (user_id, label, recipient_name, phone, province, city, district, postal_code, address_line1, address_line2, latitude, longitude, is_default, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [user_id, label, recipient_name, phone, province, city, district, postal_code, address_line1, address_line2, latitude, longitude, is_default]
    );

    // Keep customer.address in sync for admin display (store only primary)
    if (is_default === 1) {
      const parts = [label, address_line1, address_line2, district, city, province, postal_code]
        .filter(Boolean).map(x => String(x).trim()).filter(x => x.length);
      const oneLine = parts.join(', ');
      await db.query('UPDATE customers SET address = ? WHERE id = ?', [oneLine || null, user_id]);
    }

    return res.json({ success: true, message: 'Address created', id: result.insertId });
  } catch (e) {
    return handleDbError(res, e, 'Failed to create address');
  }
});

// Set default address
app.post('/api/customer/address/:id/default', requireAuth, requireRole(['customers']), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid address id' });
    const rows = await db.query('SELECT user_id FROM addresses WHERE id = ? LIMIT 1', [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Address not found' });
    const userId = rows[0].user_id;
    await db.query('UPDATE addresses SET is_default = 0 WHERE user_id = ?', [userId]);
    await db.query('UPDATE addresses SET is_default = 1, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [id]);
    // Sync customer.address so admin shows the primary
    const adr = await db.query('SELECT * FROM addresses WHERE id = ? LIMIT 1', [id]);
    if (adr && adr[0]) {
      const a = adr[0];
      const parts = [a.label, a.address_line1, a.address_line2, a.district, a.city, a.province, a.postal_code]
        .filter(Boolean).map(x => String(x).trim()).filter(x => x.length);
      const oneLine = parts.join(', ');
      await db.query('UPDATE customers SET address = ? WHERE id = ?', [oneLine || null, userId]);
    }
    res.json({ success: true, message: 'Default address updated' });
  } catch (e) {
    return handleDbError(res, e, 'Failed to set default address');
  }
});

// Delete address
app.delete('/api/customer/address/:id', requireAuth, requireRole(['customers']), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid address id' });
    const result = await db.query('DELETE FROM addresses WHERE id = ?', [id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Address not found' });
    res.json({ success: true, message: 'Address deleted' });
  } catch (e) {
    return handleDbError(res, e, 'Failed to delete address');
  }
});

// (Removed legacy duplicate category CRUD routes to avoid overriding newer endpoints)

// Fetch orders with items by customer email/status for mobile sync
app.get('/api/orders/with-items', requireAuth, async (req, res) => {
  try {
    const { customer_email, status, limit } = req.query;
    const where = [];
    const params = [];
    if (customer_email) { where.push('o.customer_email = ?'); params.push(String(customer_email)); }
    if (status) { where.push('o.status = ?'); params.push(String(status)); }
    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const lim = Math.min(parseInt(limit || '50', 10) || 50, 200);

    const rows = await db.query(
      `SELECT 
         o.id as order_id, o.customer_name, o.customer_email, o.shipping_address, o.tracking_number, o.status, o.total_amount, o.created_at,
         oi.id as item_id, oi.product_id, oi.product_name, oi.quantity, oi.price
       FROM orders o
       LEFT JOIN order_items oi ON oi.order_id = o.id
       ${whereSql}
       ORDER BY o.id DESC, oi.id ASC
       LIMIT ${lim}`,
      params
    );

    // Group rows into orders with items
    const map = new Map();
    for (const r of rows) {
      const id = r.order_id;
      if (!map.has(id)) {
        map.set(id, {
          id,
          customerName: r.customer_name,
          customerEmail: r.customer_email,
          shippingAddress: r.shipping_address || null,
          trackingNumber: r.tracking_number || null,
          status: r.status,
          totalAmount: r.total_amount,
          createdAt: r.created_at,
          items: []
        });
      }
      if (r.item_id) {
        map.get(id).items.push({
          id: r.item_id,
          productId: r.product_id,
          productName: r.product_name,
          quantity: r.quantity,
          price: r.price,
        });
      }
    }
    res.json({ success: true, data: Array.from(map.values()) });
  } catch (error) {
    console.error('GET /api/orders/with-items error:', error);
    res.json({ success: true, data: [] });
  }
});

// ===== VOUCHERS MANAGEMENT =====
function mapVoucherRow(row) {
  return {
    id: row.id,
    code: row.code,
    name: row.name,
    description: row.description,
    type: row.type,
    value: row.value,
    minPurchase: row.min_purchase,
    maxDiscount: row.max_discount,
    usageLimit: row.usage_limit,
    usedCount: row.used_count,
    startDate: row.start_date,
    endDate: row.end_date,
    isActive: Boolean(row.is_active)
  };
}

function parseVoucherPayload(body) {
  return {
    code: body.code ?? null,
    name: body.name ?? null,
    description: (body.description !== undefined ? body.description : null),
    type: (body.type ?? body.voucher_type ?? null),
    value: (body.value !== undefined || body.voucher_value !== undefined) ? (parseInt(body.value ?? body.voucher_value, 10) || 0) : null,
    min_purchase: (body.minPurchase !== undefined || body.min_purchase !== undefined) ? (parseInt(body.minPurchase ?? body.min_purchase, 10) || 0) : null,
    max_discount: (body.maxDiscount !== undefined || body.max_discount !== undefined) ? (parseInt(body.maxDiscount ?? body.max_discount, 10) || 0) : null,
    usage_limit: (body.usageLimit !== undefined || body.usage_limit !== undefined) ? (parseInt(body.usageLimit ?? body.usage_limit, 10) || 0) : null,
    is_active: (body.isActive !== undefined || body.is_active !== undefined) ? ((body.isActive === true || body.is_active === true || parseInt(body.is_active) === 1) ? 1 : 0) : null,
    start_date: (body.startDate !== undefined || body.start_date !== undefined) ? (body.startDate ?? body.start_date) : null,
    end_date: (body.endDate !== undefined || body.end_date !== undefined) ? (body.endDate ?? body.end_date) : null
  };
}

function toSqlDateTime(input) {
  if (!input) return null;
  const pad = (n) => String(n).padStart(2, '0');
  function format(d) {
    return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }
  // Try native Date first
  let d = new Date(input);
  if (!isNaN(d.getTime())) return format(d);
  // Try patterns like DD/MM/YYYY hh:mm AM/PM or MM/DD/YYYY hh:mm AM/PM
  const re = /^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})\s+(\d{1,2}):(\d{2})\s*(AM|PM)?$/i;
  const m = String(input).trim().match(re);
  if (m) {
    const A = parseInt(m[1],10), B = parseInt(m[2],10), Y = parseInt(m[3],10);
    let hh = parseInt(m[4],10), mm = parseInt(m[5],10);
    const ampm = (m[6]||'').toUpperCase();
    if (ampm) {
      if (ampm === 'PM' && hh < 12) hh += 12;
      if (ampm === 'AM' && hh === 12) hh = 0;
    }
    // Try interpret as DD/MM first
    const tryBuild = (day, month) => {
      const dt = new Date(Y, month-1, day, hh, mm, 0);
      return isNaN(dt.getTime()) ? null : dt;
    };
    let cand = tryBuild(A, B) || tryBuild(B, A);
    if (cand) return format(cand);
  }
  // Fallback: return null to indicate invalid
  return null;
}

// List vouchers
app.get('/api/vouchers', requireAuth, requireRole(['vouchers']), async (req, res) => {
  try {
    const rows = await db.query('SELECT * FROM vouchers ORDER BY id DESC');
    res.json({ success: true, data: rows.map(mapVoucherRow) });
  } catch (e) {
    return handleDbError(res, e, 'Failed to list vouchers');
  }
});

// Get voucher by id
app.get('/api/vouchers/:id', requireAuth, requireRole(['vouchers']), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const rows = await db.query('SELECT * FROM vouchers WHERE id = ? LIMIT 1', [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Voucher not found' });
    res.json({ success: true, data: mapVoucherRow(rows[0]) });
  } catch (e) {
    return handleDbError(res, e, 'Failed to get voucher');
  }
});

// Create voucher
app.post('/api/vouchers', requireAuth, requireRole(['vouchers']), uploadNone.none(), async (req, res) => {
  try {
    const v = parseVoucherPayload(req.body || {});
    v.start_date = toSqlDateTime(v.start_date);
    v.end_date = toSqlDateTime(v.end_date);
    if (!v.code || !v.name || !v.start_date) {
      return res.status(400).json({ success: false, message: 'code, name, start_date wajib' });
    }
    const result = await db.query(
      `INSERT INTO vouchers (code, name, description, type, value, min_purchase, max_discount, usage_limit, used_count, start_date, end_date, is_active, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, NOW())`,
      [v.code, v.name, v.description, v.type, v.value, v.min_purchase, v.max_discount, v.usage_limit, v.start_date, v.end_date, v.is_active]
    );
    res.json({ success: true, message: 'Voucher created', id: result.insertId });
  } catch (e) {
    const code = String(e.code || '').toUpperCase();
    if (code === 'ER_DUP_ENTRY') return res.status(400).json({ success: false, message: 'Kode voucher sudah digunakan' });
    return handleDbError(res, e, 'Failed to create voucher');
  }
});

// Update voucher
app.put('/api/vouchers/:id', requireAuth, requireRole(['vouchers']), uploadNone.none(), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const raw = req.body || {};
    const v = parseVoucherPayload(raw);
    if (v.start_date !== null) v.start_date = toSqlDateTime(v.start_date);
    if (v.end_date !== null) v.end_date = toSqlDateTime(v.end_date);

    let params = [
      v.code,                    // null means keep
      v.name,
      v.description,             // may be null to set NULL or keep via COALESCE below
      v.type,
      v.value,                   // null => keep existing
      v.min_purchase,
      v.max_discount,
      v.usage_limit,
      v.is_active,
      v.start_date,
      v.end_date,
      id
    ];

    // Replace any undefined/NaN with null to satisfy mysql2
    params = params.map((x) => {
      if (typeof x === 'undefined') return null;
      if (typeof x === 'number' && Number.isNaN(x)) return null;
      return x;
    });

    // Debug in dev: log payload and params
    if (process.env.NODE_ENV !== 'production') {
      console.log('[PUT /api/vouchers/:id] raw:', raw);
      console.log('[PUT /api/vouchers/:id] parsed:', v);
      console.log('[PUT /api/vouchers/:id] params:', params);
    }

    // If all update params (except id) are null, short-circuit
    const updateValues = params.slice(0, params.length - 1);
    const hasAnyChange = updateValues.some(val => val !== null);
    if (!hasAnyChange) {
      return res.json({ success: true, message: 'No changes' });
    }

    const result = await db.query(
      `UPDATE vouchers SET 
         code = COALESCE(?, code),
         name = COALESCE(?, name),
         description = COALESCE(?, description),
         type = COALESCE(?, type),
         value = COALESCE(?, value),
         min_purchase = COALESCE(?, min_purchase),
         max_discount = COALESCE(?, max_discount),
         usage_limit = COALESCE(?, usage_limit),
         is_active = COALESCE(?, is_active),
         start_date = COALESCE(?, start_date),
         end_date = COALESCE(?, end_date)
       WHERE id = ?`,
      params
    );
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Voucher not found' });
    // Return the updated row for immediate UI refresh
    const rows = await db.query('SELECT * FROM vouchers WHERE id = ? LIMIT 1', [id]);
    const updated = rows && rows[0] ? mapVoucherRow(rows[0]) : null;
    res.json({ success: true, message: 'Voucher updated', data: updated });
  } catch (e) {
    return handleDbError(res, e, 'Failed to update voucher');
  }
});

// Delete voucher
app.delete('/api/vouchers/:id', requireAuth, requireRole(['vouchers']), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const result = await db.query('DELETE FROM vouchers WHERE id = ?', [id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Voucher not found' });
    res.json({ success: true, message: 'Voucher deleted' });
  } catch (e) {
    return handleDbError(res, e, 'Failed to delete voucher');
  }
});

// ===== FREE SHIPPING (GRATIS ONGKIR) MANAGEMENT (table: free_shipping_promotions) =====
function mapFreeShippingRow(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    type: row.type, // 'location' | 'amount'
    locations: row.locations,
    coverageArea: row.locations,
    minAmount: row.min_amount,
    maxDiscount: row.max_discount,
    categories: row.categories,
    usageLimit: row.usage_limit,
    usageCount: row.usage_count,
    isActive: Boolean(row.is_active),
    startDate: row.start_date,
    endDate: row.end_date,
    createdAt: row.created_at
  };
}

function parseFreeShippingPayload(body) {
  return {
    name: body.name ?? null,
    description: (body.description !== undefined ? body.description : null),
    type: body.type ?? null,
    // accept coverageArea alias for locations
    locations: (body.locations !== undefined ? body.locations : (body.coverageArea !== undefined ? body.coverageArea : null)),
    min_amount: (body.minAmount !== undefined || body.min_amount !== undefined)
      ? (parseInt(body.minAmount ?? body.min_amount, 10) || 0) : null,
    max_discount: (body.maxDiscount !== undefined || body.max_discount !== undefined)
      ? (parseInt(body.maxDiscount ?? body.max_discount, 10) || 0) : null,
    categories: (body.categories !== undefined ? body.categories : null),
    usage_limit: (body.usageLimit !== undefined || body.usage_limit !== undefined)
      ? (parseInt(body.usageLimit ?? body.usage_limit, 10) || 0) : null,
    is_active: (body.isActive !== undefined || body.is_active !== undefined)
      ? ((body.isActive === true || body.is_active === true || String(body.is_active) === '1') ? 1 : 0) : null,
    start_date: (body.startDate !== undefined || body.start_date !== undefined) ? (body.startDate ?? body.start_date) : null,
    end_date: (body.endDate !== undefined || body.end_date !== undefined) ? (body.endDate ?? body.end_date) : null,
  };
}

async function ensureFreeShippingPromotionsTable() {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS free_shipping_promotions (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        description TEXT NULL,
        type ENUM('location','amount') NOT NULL DEFAULT 'amount',
        locations TEXT NULL,
        min_amount INT NULL,
        max_discount INT NULL,
        categories TEXT NULL,
        usage_limit INT NULL,
        usage_count INT NOT NULL DEFAULT 0,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        start_date DATETIME NOT NULL,
        end_date DATETIME NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    console.log('✅ Free shipping promotions table ensured');
  } catch (e) {
    console.warn('⚠️ Failed ensuring free_shipping_promotions table:', e.message);
  }
}
ensureFreeShippingPromotionsTable();

// Ensure new columns exist for older databases
async function ensureFreeShippingPromotionColumns() {
  try {
    const cols = await db.query(`
      SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'free_shipping_promotions'`);
    const names = new Set(cols.map(r => r.COLUMN_NAME));
    if (!names.has('max_discount')) {
      await db.query(`ALTER TABLE free_shipping_promotions ADD COLUMN max_discount INT NULL AFTER min_amount`);
      console.log('🛠️ free_shipping_promotions.max_discount added');
    }
    if (!names.has('usage_limit')) {
      await db.query(`ALTER TABLE free_shipping_promotions ADD COLUMN usage_limit INT NULL AFTER categories`);
      console.log('🛠️ free_shipping_promotions.usage_limit added');
    }
    if (!names.has('usage_count')) {
      await db.query(`ALTER TABLE free_shipping_promotions ADD COLUMN usage_count INT NOT NULL DEFAULT 0 AFTER usage_limit`);
      console.log('🛠️ free_shipping_promotions.usage_count added');
    }
  } catch (e) {
    console.warn('⚠️ Failed ensuring free_shipping_promotions columns:', e.message);
  }
}
ensureFreeShippingPromotionColumns();

// List free shipping rules
app.get('/api/free-shipping', requireAuth, requireRole(['free-shipping']), async (req, res) => {
  try {
    const rows = await db.query('SELECT * FROM free_shipping_promotions ORDER BY id DESC');
    res.json({ success: true, data: rows.map(mapFreeShippingRow) });
  } catch (e) {
    return handleDbError(res, e, 'Failed to list free shipping');
  }
});

// Get free shipping by id
app.get('/api/free-shipping/:id', requireAuth, requireRole(['free-shipping']), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const rows = await db.query('SELECT * FROM free_shipping_promotions WHERE id = ? LIMIT 1', [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Free shipping not found' });
    res.json({ success: true, data: mapFreeShippingRow(rows[0]) });
  } catch (e) {
    return handleDbError(res, e, 'Failed to get free shipping');
  }
});

// Create free shipping
app.post('/api/free-shipping', requireAuth, requireRole(['free-shipping']), uploadNone.none(), async (req, res) => {
  try {
    const p = parseFreeShippingPayload(req.body || {});
    p.start_date = toSqlDateTime(p.start_date);
    p.end_date = toSqlDateTime(p.end_date);
    if (!p.name || !p.type || !p.start_date) {
      return res.status(400).json({ success: false, message: 'name, type, start_date wajib' });
    }
    const result = await db.query(
      `INSERT INTO free_shipping_promotions (name, description, type, locations, min_amount, max_discount, categories, usage_limit, is_active, start_date, end_date, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW())`,
      [p.name, p.description, p.type, p.locations, p.min_amount, p.max_discount, p.categories, p.usage_limit, (p.is_active ?? 1), p.start_date, p.end_date]
    );
    const rows = await db.query('SELECT * FROM free_shipping_promotions WHERE id = ? LIMIT 1', [result.insertId]);
    res.json({ success: true, message: 'Free shipping created', data: rows && rows[0] ? mapFreeShippingRow(rows[0]) : null });
  } catch (e) {
    return handleDbError(res, e, 'Failed to create free shipping');
  }
});

// Update free shipping
app.put('/api/free-shipping/:id', requireAuth, requireRole(['free-shipping']), uploadNone.none(), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const p = parseFreeShippingPayload(req.body || {});
    if (p.start_date !== null) p.start_date = toSqlDateTime(p.start_date);
    if (p.end_date !== null) p.end_date = toSqlDateTime(p.end_date);

    let params = [
      p.name,
      p.description,
      p.type,
      p.locations,
      p.min_amount,
      p.max_discount,
      p.categories,
      p.usage_limit,
      p.is_active,
      p.start_date,
      p.end_date,
      id
    ].map(v => (typeof v === 'undefined' || (typeof v === 'number' && Number.isNaN(v)) ? null : v));

    const result = await db.query(
      `UPDATE free_shipping_promotions SET
         name = COALESCE(?, name),
         description = COALESCE(?, description),
         type = COALESCE(?, type),
         locations = COALESCE(?, locations),
         min_amount = COALESCE(?, min_amount),
         max_discount = COALESCE(?, max_discount),
         categories = COALESCE(?, categories),
         usage_limit = COALESCE(?, usage_limit),
         is_active = COALESCE(?, is_active),
         start_date = COALESCE(?, start_date),
         end_date = COALESCE(?, end_date)
       WHERE id = ?`,
      params
    );
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Free shipping not found' });
    const rows = await db.query('SELECT * FROM free_shipping_promotions WHERE id = ? LIMIT 1', [id]);
    res.json({ success: true, message: 'Free shipping updated', data: rows && rows[0] ? mapFreeShippingRow(rows[0]) : null });
  } catch (e) {
    return handleDbError(res, e, 'Failed to update free shipping');
  }
});

// Delete free shipping
app.delete('/api/free-shipping/:id', requireAuth, requireRole(['free-shipping']), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const result = await db.query('DELETE FROM free_shipping_promotions WHERE id = ?', [id]);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Free shipping not found' });
    res.json({ success: true, message: 'Free shipping deleted' });
  } catch (e) {
    return handleDbError(res, e, 'Failed to delete free shipping');
  }
});

// Role-based access control middleware
function requireRole(allowedSections) {
    return async (req, res, next) => {
        if (!req.user) {
            return res.status(401).json({ success: false, message: 'Authentication required' });
        }
        try {
            // 1) Prefer permissions from the authenticated session (tempUsers path)
            if (Array.isArray(req.user.permissions) && req.user.permissions.length) {
                const hasAccess = allowedSections.some(section => req.user.permissions.includes(section));
                if (hasAccess) return next();
            }

            // 2) Fallback to DB roles table (when using DB users)
            const [roleRows] = await db.pool.query('SELECT permissions FROM roles WHERE id = ?', [req.user.role_id]);
            if (roleRows.length === 0) {
                return res.status(403).json({ success: false, message: 'Invalid role' });
            }
            const permissions = JSON.parse(roleRows[0].permissions || '[]');
            const hasAccessDb = allowedSections.some(section => permissions.includes(section));
            if (!hasAccessDb) {
                return res.status(403).json({
                    success: false,
                    message: 'Access denied. Insufficient permissions.',
                    userRole: req.user.role_name,
                    requiredSections: allowedSections
                });
            }
            next();
        } catch (error) {
            console.error('Role check error:', error);
            return res.status(500).json({ success: false, message: 'Server error' });
        }
    };
}

// Simple session storage (in production, use Redis or database)
const activeSessions = new Map();

// Create uploads directory if it doesn't exist
const uploadsDir = path.join(__dirname, 'public', 'uploads');
if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
}

// Ensure customers table exists
async function ensureCustomersTable() {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS customer (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        email VARCHAR(150) NOT NULL,
        phone VARCHAR(50) NULL,
        address VARCHAR(255) NULL,
        status ENUM('active','inactive','banned') NOT NULL DEFAULT 'inactive',
        total_orders INT NOT NULL DEFAULT 0,
        total_spent DECIMAL(12,2) NOT NULL DEFAULT 0,
        joined_date TIMESTAMP NULL DEFAULT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY unique_email (email)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    // Defensive: in case table exists without new columns (older schema)
    await db.query(`ALTER TABLE customer ADD COLUMN IF NOT EXISTS address VARCHAR(255) NULL`);
    await db.query(`ALTER TABLE customer ADD COLUMN IF NOT EXISTS total_orders INT NOT NULL DEFAULT 0`);
    await db.query(`ALTER TABLE customer ADD COLUMN IF NOT EXISTS total_spent DECIMAL(12,2) NOT NULL DEFAULT 0`);
    await db.query(`ALTER TABLE customer ADD COLUMN IF NOT EXISTS joined_date TIMESTAMP NULL DEFAULT NULL`);
    await db.query(`ALTER TABLE customer ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`);
    await db.query(`ALTER TABLE customer ADD UNIQUE INDEX IF NOT EXISTS unique_email (email)`);
    // Ensure compatibility view so existing queries using 'customers' still work
    try { await db.query('DROP TABLE IF EXISTS customers'); } catch (_) {}
    await db.query(`CREATE OR REPLACE VIEW customers AS SELECT * FROM customer`);
    console.log('✅ Customers table ensured');
  } catch (e) {
    console.warn('⚠️ Failed ensuring customers table:', e.message);
  }
}

// Ensure users table exists
async function ensureUsersTable() {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        email VARCHAR(150) NOT NULL,
        password VARCHAR(255) NOT NULL,
        role_id INT NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY unique_user_email (email)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    console.log('✅ Users table ensured');
  } catch (e) {
    console.warn('⚠️ Failed ensuring users table:', e.message);
  }
}

// Ensure vouchers table exists
async function ensureVouchersTable() {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS vouchers (
        id INT AUTO_INCREMENT PRIMARY KEY,
        code VARCHAR(50) NOT NULL,
        name VARCHAR(150) NOT NULL,
        description TEXT NULL,
        type ENUM('percentage','fixed_amount') NOT NULL DEFAULT 'percentage',
        value INT NOT NULL DEFAULT 0,
        min_purchase INT NOT NULL DEFAULT 0,
        max_discount INT NOT NULL DEFAULT 0,
        usage_limit INT NOT NULL DEFAULT 0,
        used_count INT NOT NULL DEFAULT 0,
        start_date DATETIME NOT NULL,
        end_date DATETIME NULL,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY unique_code (code)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    console.log('✅ Vouchers table ensured');
  } catch (e) {
    console.warn('⚠️ Failed ensuring vouchers table:', e.message);
  }
}

// Ensure roles table exists and seed super admin
async function ensureRolesTable() {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS roles (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(50) NOT NULL UNIQUE,
        display_name VARCHAR(100) NOT NULL,
        permissions JSON NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    // seed super_admin with full permissions if missing
    const fullPerms = JSON.stringify(["dashboard","products","customers","orders","vouchers","flash-sales","free-shipping","product-vouchers","reviews","analytics","categories","settings","widgets","best-sellers","admin-management"]);
    await db.query(`INSERT IGNORE INTO roles (id, name, display_name, permissions) VALUES (1, 'super_admin', 'Super Admin', ?)`, [fullPerms]);
    // if role exists but permissions empty/null, update to full perms
    await db.query(`UPDATE roles SET permissions = ? WHERE name = 'super_admin' AND (permissions IS NULL OR permissions = '[]' OR JSON_LENGTH(permissions) = 0)`, [fullPerms]);

    // seed manager role (id=2) with required permissions
    const managerPerms = JSON.stringify(["dashboard","products","customers","vouchers","flash-sales","free-shipping","product-vouchers","reviews","widgets","categories","best-sellers"]);
    await db.query(`INSERT IGNORE INTO roles (id, name, display_name, permissions) VALUES (2, 'manager', 'Manager', ?)`, [managerPerms]);
    await db.query(`UPDATE roles SET permissions = ? WHERE name = 'manager' AND (permissions IS NULL OR permissions = '[]' OR JSON_LENGTH(permissions) = 0)`, [managerPerms]);

    // seed staff role (id=3) with required permissions
    const staffPerms = JSON.stringify(["dashboard","products","customers","reviews","categories","best-sellers"]);
    await db.query(`INSERT IGNORE INTO roles (id, name, display_name, permissions) VALUES (3, 'staff', 'Staff', ?)`, [staffPerms]);
    await db.query(`UPDATE roles SET permissions = ? WHERE name = 'staff' AND (permissions IS NULL OR permissions = '[]' OR JSON_LENGTH(permissions) = 0)`, [staffPerms]);
  } catch (e) {
    console.warn('⚠️ Failed ensuring roles table:', e.message);
  }
}

async function ensureSuperAdminUser() {
  try {
    const email = 'admin@bismarshop.com';
    const name = 'Admin BismarShop';
    const password = 'admin123';
    const existing = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (existing && existing.length) return;
    const hash = await bcrypt.hash(password, 10);
    // make sure super_admin role exists and get its id
    const rows = await db.query(`SELECT id FROM roles WHERE name = 'super_admin' LIMIT 1`);
    const rid = rows && rows.length ? rows[0].id : 1;
    await db.query('INSERT INTO users (name, email, password, role_id, is_active) VALUES (?, ?, ?, ?, 1)', [name, email, hash, rid]);
  } catch (e) {
    console.warn('⚠️ Failed seeding super admin user:', e.message);
  }
}

// Call ensure on startup
ensureCustomersTable();
ensureUsersTable();
ensureRolesTable();
ensureSuperAdminUser();
ensureVouchersTable();
// Ensure vouchers columns exist (for older databases)
async function ensureVouchersColumns() {
  try {
    const cols = await db.query(`
      SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'vouchers'
    `);
    const names = new Set(cols.map(r => r.COLUMN_NAME));
    if (!names.has('updated_at')) {
      await db.query(`ALTER TABLE vouchers ADD COLUMN updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`);
      console.log('🛠️ vouchers.updated_at column added');
    }
    // Make sure start_date and end_date exist (safety)
    if (!names.has('start_date')) {
      await db.query(`ALTER TABLE vouchers ADD COLUMN start_date DATETIME NOT NULL AFTER used_count`);
      console.log('🛠️ vouchers.start_date column added');
    }
    if (!names.has('end_date')) {
      await db.query(`ALTER TABLE vouchers ADD COLUMN end_date DATETIME NULL AFTER start_date`);
      console.log('🛠️ vouchers.end_date column added');
    }
  } catch (e) {
    console.warn('⚠️ Failed ensuring vouchers columns:', e.message);
  }
}
ensureVouchersColumns();
// Ensure flash_sales columns exist (for older databases)
async function ensureFlashSalesColumns() {
  try {
    const cols = await db.query(`
      SELECT COLUMN_NAME FROM information_schema.COLUMNS
      WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'flash_sales'
    `);
    const names = new Set(cols.map(r => r.COLUMN_NAME));
    const exec = async (sql) => { try { await db.query(sql); } catch (_) {} };
    if (!names.has('total_stock')) {
      await exec(`ALTER TABLE flash_sales ADD COLUMN total_stock INT NOT NULL DEFAULT 0 AFTER end_time`);
    }
    if (!names.has('remaining_stock')) {
      await exec(`ALTER TABLE flash_sales ADD COLUMN remaining_stock INT NOT NULL DEFAULT 0 AFTER total_stock`);
    }
    if (!names.has('max_quantity_per_user')) {
      await exec(`ALTER TABLE flash_sales ADD COLUMN max_quantity_per_user INT NOT NULL DEFAULT 1 AFTER remaining_stock`);
    }
    if (!names.has('start_time')) {
      await exec(`ALTER TABLE flash_sales ADD COLUMN start_time TIME NOT NULL DEFAULT '00:00:00' AFTER end_date`);
    }
    if (!names.has('end_time')) {
      await exec(`ALTER TABLE flash_sales ADD COLUMN end_time TIME NOT NULL DEFAULT '23:59:59' AFTER start_time`);
    }
    if (!names.has('auto_apply')) {
      await exec(`ALTER TABLE flash_sales ADD COLUMN auto_apply TINYINT(1) NOT NULL DEFAULT 1 AFTER is_active`);
    }
    console.log('✅ flash_sales columns ensured');
  } catch (e) {
    console.warn('⚠️ Failed ensuring flash_sales columns:', e.message);
  }
}
ensureFlashSalesColumns();
// Ensure categories table exists
async function ensureCategoriesTable() {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        slug VARCHAR(180) NULL,
        description TEXT NULL,
        image_url VARCHAR(500) NULL,
        parent_id INT NULL,
        sort_order INT NOT NULL DEFAULT 0,
        is_active TINYINT(1) NOT NULL DEFAULT 1,
        meta_title VARCHAR(200) NULL,
        meta_description TEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    // Ensure unique slug for upsert
    try { await db.query(`ALTER TABLE categories ADD UNIQUE INDEX IF NOT EXISTS idx_categories_slug (slug)`); } catch (_) {}
    console.log('✅ Categories table ensured');
  } catch (e) {
    console.warn('⚠️ Failed ensuring categories table:', e.message);
  }
}
ensureCategoriesTable();

// Seed four main categories so Admin modal has parent options available
async function ensureMainCategories() {
  try {
    const mains = [
      { name: 'Laptop', slug: 'laptops', sort: 1 },
      { name: 'Handphone', slug: 'smartphones', sort: 2 },
      { name: 'Tablet', slug: 'tablets', sort: 3 },
      { name: 'Accessories', slug: 'accessories', sort: 4 },
    ];
    for (const m of mains) {
      await db.query(`
        INSERT INTO categories (name, slug, description, image_url, parent_id, sort_order, is_active, meta_title, meta_description)
        VALUES (?, ?, NULL, NULL, NULL, ?, 1, NULL, NULL)
        ON DUPLICATE KEY UPDATE name = VALUES(name), sort_order = VALUES(sort_order), is_active = 1
      `, [m.name, m.slug, m.sort]);
    }
  } catch (e) {
    console.warn('⚠️ Failed ensuring main categories:', e.message);
  }
}
ensureMainCategories();

// Ensure addresses table exists
async function ensureAddressesTable() {
  try {
    await db.query(`
      CREATE TABLE IF NOT EXISTS addresses (
        id INT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        label VARCHAR(100) NULL,
        recipient_name VARCHAR(150) NULL,
        phone VARCHAR(50) NULL,
        province VARCHAR(100) NULL,
        city VARCHAR(100) NULL,
        district VARCHAR(100) NULL,
        postal_code VARCHAR(20) NULL,
        address_line1 VARCHAR(255) NOT NULL,
        address_line2 VARCHAR(255) NULL,
        latitude DECIMAL(10,7) NULL,
        longitude DECIMAL(10,7) NULL,
        is_default TINYINT(1) NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        INDEX idx_user_id (user_id),
        INDEX idx_is_default (is_default)
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
    `);
    console.log('✅ Addresses table ensured');
  } catch (e) {
    console.warn('⚠️ Failed ensuring addresses table:', e.message);
  }
}
ensureAddressesTable();

// Multer configuration for file uploads
const storage = multer.diskStorage({
    destination: function (req, file, cb) {
        cb(null, uploadsDir);
    },
    filename: function (req, file, cb) {
        const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1E9);
        cb(null, 'product-' + uniqueSuffix + path.extname(file.originalname));
    }
});

// Public: check customer approval status by email
app.get('/api/public/customer-status', async (req, res) => {
  try {
    const email = String(req.query.email || '').trim();
    if (!email) return res.status(400).json({ success: false, message: 'Email diperlukan' });
    const rows = await db.query('SELECT status FROM customers WHERE email = ? LIMIT 1', [email]);
    if (!rows.length) return res.json({ success: true, found: false, status: null });
    return res.json({ success: true, found: true, status: rows[0].status });
  } catch (e) {
    return res.status(500).json({ success: false, message: e.message });
  }
});

// ===== HEALTH CHECKS =====
app.get('/api/health/db', async (req, res) => {
  try {
    const dbNameRows = await db.query('SELECT DATABASE() AS db');
    const hostRows = await db.query('SELECT @@hostname AS host');
    const countRows = await db.query('SELECT COUNT(*) AS cnt FROM customers');
    return res.json({
      success: true,
      database: dbNameRows[0]?.db || null,
      host: hostRows[0]?.host || null,
      customers: countRows[0]?.cnt || 0
    });
  } catch (e) {
    return res.status(500).json({ success: false, message: e.message });
  }
});

// ===== DEV ONLY: quick seed a customer (disabled in production)
if (process.env.NODE_ENV !== 'production') {
  app.post('/api/dev/customers/seed-one', async (req, res) => {
    try {
      const name = req.body?.name || 'Sample User';
      const email = req.body?.email || `sample_${Date.now()}@example.com`;
      const phone = req.body?.phone || '+6200000000';
      await db.query(
        `INSERT INTO customer (name, email, phone, address, status, total_orders, total_spent, joined_date, created_at, updated_at)
         VALUES (?, ?, ?, NULL, 'inactive', 0, 0, NOW(), NOW(), NOW())`,
        [name, email, phone]
      );
      return res.json({ success: true, message: 'Seeded one customer', email });
    } catch (e) {
      const code = String(e.code || '').toUpperCase();
      if (code === 'ER_DUP_ENTRY') return res.status(409).json({ success: false, message: 'Duplicate' });
      return res.status(500).json({ success: false, message: e.message });
    }
  });
}

// ===== Admin Management (Super Admin only) =====
// List users from DB with filtering (q, role_id, status)
app.get('/api/admin/users', requireAuth, requireRole(['admin-management']), async (req, res) => {
  try {
    const { q, role_id, status } = req.query;
    const where = [];
    const params = [];
    if (q) { where.push('(u.name LIKE ? OR u.email LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
    if (role_id) { where.push('u.role_id = ?'); params.push(parseInt(role_id, 10)); }
    if (typeof status !== 'undefined' && status !== '') { where.push('u.is_active = ?'); params.push(parseInt(status, 10) ? 1 : 0); }
    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const sql = `SELECT u.id, u.name, u.email, u.role_id, u.is_active, r.name AS role_name, r.display_name AS role_display_name
                 FROM users u
                 LEFT JOIN roles r ON r.id = u.role_id
                 ${whereSql}
                 ORDER BY u.id DESC`;
    const rows = await db.query(sql, params);
    res.json({ success: true, data: rows });
  } catch (e) {
    console.error('List users error', e);
    res.status(500).json({ success: false, message: 'Failed to list users' });
  }
});

// Create staff/manager user in DB
app.post('/api/admin/users', requireAuth, requireRole(['admin-management']), async (req, res) => {
  try {
    const { name, email, password, role_id } = req.body;
    if (!name || !email || !password || !role_id) {
      return res.status(400).json({ success: false, message: 'Semua field harus diisi' });
    }
    const rid = parseInt(role_id, 10);
    if (![2, 3].includes(rid)) {
      return res.status(400).json({ success: false, message: 'Role harus Manager (2) atau Staff (3)' });
    }
    const exists = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (exists.length) {
      return res.status(400).json({ success: false, message: 'Email sudah terdaftar' });
    }
    const hash = await bcrypt.hash(password, 10);
    const result = await db.query(
      'INSERT INTO users (name, email, password, role_id) VALUES (?, ?, ?, ?)',
      [name, email, hash, rid]
    );
    res.json({ success: true, message: 'Pengguna berhasil dibuat', id: result.insertId });
  } catch (e) {
    console.error('Create user error', e);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan server' });
  }
});

// Update user (name, email, role_id, password reset)
app.put('/api/admin/users/:id', requireAuth, requireRole(['admin-management']), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { name, email, role_id, password } = req.body;
    if (!id) return res.status(400).json({ success: false, message: 'ID tidak valid' });

    // Unique email check if email provided
    if (email) {
      const exists = await db.query('SELECT id FROM users WHERE email = ? AND id <> ? LIMIT 1', [email, id]);
      if (exists.length) return res.status(400).json({ success: false, message: 'Email sudah digunakan' });
    }

    // Build parts dynamically
    const fields = [];
    const params = [];
    if (name != null) { fields.push('name = ?'); params.push(name); }
    if (email != null) { fields.push('email = ?'); params.push(email); }
    if (role_id != null) { fields.push('role_id = ?'); params.push(parseInt(role_id, 10)); }
    if (password) {
      const hash = await bcrypt.hash(password, 10);
      fields.push('password = ?');
      params.push(hash);
    }
    if (fields.length === 0) return res.json({ success: true, message: 'Tidak ada perubahan' });
    params.push(id);

    await db.query(`UPDATE users SET ${fields.join(', ')}, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, params);
    res.json({ success: true, message: 'Pengguna diperbarui' });
  } catch (e) {
    console.error('Update user error', e);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan server' });
  }
});

// Toggle user active status
app.patch('/api/admin/users/:id/status', requireAuth, requireRole(['admin-management']), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const { is_active } = req.body;
    if (!id || typeof is_active === 'undefined') {
      return res.status(400).json({ success: false, message: 'Parameter tidak valid' });
    }
    const val = parseInt(is_active, 10) ? 1 : 0;
    await db.query('UPDATE users SET is_active = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?', [val, id]);
    res.json({ success: true, message: `Pengguna ${val ? 'diaktifkan' : 'dinonaktifkan'}` });
  } catch (e) {
    console.error('Toggle user status error', e);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan server' });
  }
});

// Delete user (cannot delete self)
app.delete('/api/admin/users/:id', requireAuth, requireRole(['admin-management']), async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'ID tidak valid' });
    if (req.user?.id === id) return res.status(400).json({ success: false, message: 'Tidak dapat menghapus akun sendiri' });
    await db.query('DELETE FROM users WHERE id = ?', [id]);
    res.json({ success: true, message: 'Pengguna dihapus' });
  } catch (e) {
    console.error('Delete user error', e);
    res.status(500).json({ success: false, message: 'Terjadi kesalahan server' });
  }
});

// Separate storage config for banner/widget uploads (must be defined before usage)
const widgetsDir = path.join(__dirname, 'public', 'widget');
try { fs.mkdirSync(widgetsDir, { recursive: true }); } catch (_) {}

const bannerStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, uploadsDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'banner-' + uniqueSuffix + path.extname(file.originalname));
  }
});

// Multer instance for banner upload (used by /api/widgets/banner)
const uploadBanner = multer({
  storage: bannerStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: function (req, file, cb) {
    const allowed = /jpeg|jpg|png|gif|webp/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype);
    if (ext && mime) return cb(null, true);
    cb(new Error('Only image files are allowed'));
  }
});

// List all widgets/banners
app.get('/api/widgets', requireAuth, requireRole(['widgets']), async (req, res) => {
  try {
    console.log('📡 GET /api/widgets called by user:', req.user?.email);
    
    // Check if widgets table exists
    const tableCheck = await db.query(`
      SELECT COUNT(*) as count 
      FROM information_schema.tables 
      WHERE table_schema = DATABASE() AND table_name = 'widgets'
    `);
    
    if (tableCheck[0].count === 0) {
      console.log('⚠️ Widgets table does not exist, creating...');
      await db.query(`
        CREATE TABLE widgets (
          id INT AUTO_INCREMENT PRIMARY KEY,
          title VARCHAR(150) NOT NULL,
          type ENUM('banner','widget','promotion','category') NOT NULL DEFAULT 'banner',
          category_slug VARCHAR(50) NULL,
          file_path VARCHAR(500) NOT NULL,
          url VARCHAR(500) NOT NULL,
          is_active TINYINT(1) NOT NULL DEFAULT 1,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
      `);
      console.log('✅ Widgets table created');
    } else {
      // Ensure new columns exist on older schemas
      try {
        await db.query("ALTER TABLE widgets ADD COLUMN IF NOT EXISTS category_slug VARCHAR(50) NULL AFTER type");
      } catch (_) {}
      try {
        await db.query("ALTER TABLE widgets MODIFY COLUMN type ENUM('banner','widget','promotion','category') NOT NULL DEFAULT 'banner'");
      } catch (_) {}
    }
    
    const rows = await db.query(`SELECT * FROM widgets ORDER BY created_at DESC`);
    console.log('📊 Widgets from database:', rows.length, 'items');
    
    // Ensure proper data structure
    const processedRows = rows.map(widget => ({
      id: widget.id,
      title: widget.title || 'Untitled Widget',
      type: widget.type || 'banner',
      category_slug: widget.category_slug || '',
      file_path: widget.file_path || '',
      url: widget.url || '',
      is_active: Boolean(widget.is_active),
      created_at: widget.created_at,
      updated_at: widget.updated_at
    }));
    
    res.json({ success: true, data: processedRows });
  } catch (error) {
    console.error('❌ Error fetching widgets:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to fetch widgets',
      error: error.message 
    });
  }
});

// Upload and create a new widget/banner (store under /public/widget)
const widgetStorage = multer.diskStorage({
  destination: function (req, file, cb) {
    cb(null, widgetsDir);
  },
  filename: function (req, file, cb) {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, 'widget-' + uniqueSuffix + path.extname(file.originalname));
  }
});

const uploadWidget = multer({
  storage: widgetStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
});

app.post('/api/widgets', requireAuth, requireRole(['widgets']), uploadWidget.single('file'), async (req, res) => {
try {
console.log('📤 POST /api/widgets - Upload widget');
console.log('📋 Request body:', req.body);
console.log('📁 Uploaded file:', req.file ? req.file.filename : 'No file');

const { title = 'New Widget', type = 'banner', is_active = 1, category_slug = '' } = req.body;

if (!req.file) {
return res.status(400).json({ 
success: false, 
message: 'No file uploaded. Please select an image file.' 
});
}

// Validate file type
const allowedTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/gif'];
if (!allowedTypes.includes(req.file.mimetype)) {
return res.status(400).json({
success: false,
message: 'Invalid file type. Only JPG, PNG, WebP, and GIF are allowed.'
});
}

const filePath = path.join('public', 'widget', req.file.filename);
const url = `/widget/${req.file.filename}`;

console.log('💾 Saving widget to database...');
const result = await db.query(
`INSERT INTO widgets (title, type, category_slug, file_path, url, is_active, created_at) VALUES (?, ?, ?, ?, ?, ?, NOW())`,
[title, type, category_slug || null, filePath, url, parseInt(is_active) ? 1 : 0]
);

console.log('✅ Widget saved with ID:', result.insertId);

res.json({ 
success: true, 
message: 'Widget uploaded successfully',
data: {
id: result.insertId,
title,
type,
category_slug,
url,
is_active: parseInt(is_active) ? 1 : 0
}
});
} catch (error) {
console.error('❌ Error uploading widget:', error);
res.status(500).json({ 
success: false, 
message: 'Failed to upload widget',
error: error.message 
});
}
});

// Update widget metadata (title/status)
app.put('/api/widgets/:id', requireAuth, requireRole(['widgets']), async (req, res) => {
  try {
    console.log('🔄 PUT /api/widgets/:id - Update widget');
    const { id } = req.params;
    const { title, is_active } = req.body;
    
    console.log('📋 Update data:', { id, title, is_active });
    
    const result = await db.query(
      `UPDATE widgets SET title = COALESCE(?, title), is_active = COALESCE(?, is_active), updated_at = CURRENT_TIMESTAMP WHERE id = ?`,
      [title || null, is_active != null ? (parseInt(is_active) ? 1 : 0) : null, id]
    );
    
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Widget not found' });
    }
    
    console.log('✅ Widget updated successfully');
    res.json({ success: true, message: 'Widget updated successfully' });
  } catch (error) {
    console.error('❌ Error updating widget:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to update widget',
      error: error.message 
    });
  }
});

// Delete widget and remove file
app.delete('/api/widgets/:id', requireAuth, requireRole(['widgets']), async (req, res) => {
  try {
    console.log('🗑️ DELETE /api/widgets/:id - Delete widget');
    const { id } = req.params;
    
    // Get widget info before deletion
    const rows = await db.query(`SELECT file_path, title FROM widgets WHERE id = ?`, [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Widget not found' });
    }
    
    const { file_path: filePath, title } = rows[0];
    console.log('🗂️ Deleting widget:', { id, title, filePath });
    
    // Delete from database
    await db.query(`DELETE FROM widgets WHERE id = ?`, [id]);
    
    // Remove file from filesystem
    if (filePath) {
      const absPath = path.join(__dirname, filePath);
      fs.unlink(absPath, (err) => {
        if (err) {
          console.warn('⚠️ Failed to remove file:', absPath, err.message);
        } else {
          console.log('✅ File removed:', absPath);
        }
      });
    }
    
    console.log('✅ Widget deleted successfully');
    res.json({ success: true, message: 'Widget deleted successfully' });
  } catch (error) {
    console.error('❌ Error deleting widget:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Failed to delete widget',
      error: error.message 
    });
  }
});

// ===== REPORTS: BEST SELLERS =====
app.get('/api/reports/best-sellers', requireAuth, requireRole(['categories','products','analytics']), async (req, res) => {
  try {
    const rows = await db.query(
      `SELECT 
         p.id,
         p.name,
         p.category AS category,
         COALESCE(SUM(oi.quantity),0) AS sold_count,
         COALESCE(SUM(oi.quantity * oi.price),0) AS revenue,
         COALESCE(
           (SELECT pi.image_url
              FROM product_images pi
             WHERE pi.product_id = p.id
             ORDER BY pi.sort_order, pi.id
             LIMIT 1),
           ''
         ) AS image
       FROM order_items oi
       INNER JOIN orders o ON o.id = oi.order_id AND o.status = 'completed'
       LEFT JOIN products p ON p.id = oi.product_id
       GROUP BY p.id, p.name, p.category
       ORDER BY sold_count DESC, revenue DESC
       LIMIT 100`
    );
    res.json({ success: true, data: rows });
  } catch (error) {
    handleDbError(res, error, 'Failed to compute best sellers');
  }
});

const upload = multer({ 
    storage: storage,
    limits: {
        fileSize: 5 * 1024 * 1024 // 5MB limit
    },
    fileFilter: function (req, file, cb) {
        const allowedTypes = /jpeg|jpg|png|gif|webp/;
        const extname = allowedTypes.test(path.extname(file.originalname).toLowerCase());
        const mimetype = allowedTypes.test(file.mimetype);
        
        if (mimetype && extname) {
            return cb(null, true);
        } else {
            cb(new Error('Only image files are allowed'));
        }
    }
});

// (duplicate middleware removed; see early middleware near top of file)

// ===== PUBLIC AUTH/REGISTRATION (for Flutter app) =====
// Create user account (basic) and corresponding customer row
// NOTE: Public endpoint, add rate limiting in production
app.post('/api/public/register', async (req, res) => {
  try {
    console.log('📨 Incoming public register:', {
      name: req.body?.name,
      email: req.body?.email,
      hasPassword: Boolean(req.body?.password),
      phone: req.body?.phone ? 'present' : 'null'
    });
    const { name, email, password, phone } = req.body || {};
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Nama, email, dan password wajib diisi' });
    }
    // Basic email format check
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Format email tidak valid' });
    }

    // Check duplicate email in users or customers
    try {
      const dupUser = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
      if (dupUser.length) {
        return res.status(409).json({ success: false, message: 'Email sudah terdaftar (users)' });
      }
    } catch (e) {
      // Table users might not exist or schema mismatch – ignore at this stage
      console.warn('⚠️ Users duplicate check skipped:', e.code || e.message);
    }
    const dupCust = await db.query('SELECT id FROM customers WHERE email = ? LIMIT 1', [email]);
    if (dupCust.length) {
      return res.status(409).json({ success: false, message: 'Email sudah terdaftar (customers)' });
    }

    const conn = await db.getConnection();
    try {
      await conn.beginTransaction();

      // Insert hanya ke tabel customers supaya pasti tampil di halaman Customers
      const result = await conn.query(
        `INSERT INTO customer (name, email, phone, address, status, total_orders, total_spent, joined_date, created_at, updated_at)
         VALUES (?, ?, ?, NULL, 'inactive', 0, 0, NOW(), NOW(), NOW())`,
        [name, email, phone || null]
      );
      const insertedId = result?.insertId;
      console.log('🆕 Customer registered:', email, 'id=', insertedId);

      await conn.commit();
      return res.json({ success: true, message: 'Registrasi berhasil. Menunggu persetujuan admin.', data: { id: insertedId, name, email, phone: phone || null } });
    } catch (txErr) {
      await conn.rollback();
      console.error('❌ Register transaction error:', txErr);
      const code = String(txErr.code || '').toUpperCase();
      if (code === 'ER_DUP_ENTRY') {
        return res.status(409).json({ success: false, message: 'Email sudah terdaftar (customers)' });
      }
      return res.status(500).json({ success: false, message: 'Gagal melakukan registrasi', error: txErr.message });
    } finally {
      conn.release();
    }
  } catch (error) {
    return handleDbError(res, error, 'Gagal registrasi');
  }
});

// TEMP: Debug endpoint to view latest customers (limit 10)
app.get('/api/debug/customers/latest', async (req, res) => {
  try {
    const rows = await db.query('SELECT id, name, email, phone, status, created_at FROM customers ORDER BY id DESC LIMIT 10');
    res.json({ success: true, data: rows });
  } catch (e) {
    res.status(500).json({ success: false, message: e.message });
  }
});

// Set Content Security Policy headers
app.use((req, res, next) => {
    // Relaxed CSP for development: allow CDNs and source maps
    res.setHeader('Content-Security-Policy', [
        "default-src 'self'",
        "script-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com",
        "style-src 'self' 'unsafe-inline' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com",
        "font-src 'self' data: https://cdnjs.cloudflare.com https://cdn.jsdelivr.net",
        "img-src 'self' data: https: blob:",
        // Allow fetch/XHR to CDNs for source maps and any dev calls
        "connect-src 'self' https://cdn.jsdelivr.net https://cdnjs.cloudflare.com data: blob:",
        // Allow workers used by some libraries
        "worker-src 'self' blob:",
        // Allow media if any
        "media-src 'self' data:"
    ].join('; '));
    next();
});

// Serve static files with proper URL decoding
app.use(express.static('public'));

// ===== CUSTOMERS MANAGEMENT =====
// List customers with optional filters: q, status, page, limit
app.get('/api/customers', requireAuth, requireRole(['customers']), async (req, res) => {
  try {
    const { q, status, page = 1, limit = 10 } = req.query;
    const where = [];
    const params = [];
    if (q) {
      where.push('(name LIKE ? OR email LIKE ? OR phone LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (status && ['active','inactive','banned'].includes(String(status))) {
      where.push('status = ?');
      params.push(String(status));
    }
    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';

    const pageNum = Math.max(parseInt(page, 10) || 1, 1);
    const limitNum = Math.min(Math.max(parseInt(limit, 10) || 10, 1), 100);
    const offset = (pageNum - 1) * limitNum;

    const totalRows = await db.query(`SELECT COUNT(*) AS cnt FROM customer ${whereSql}`, params);
    const total = totalRows[0]?.cnt || 0;

    const rows = await db.query(
      `SELECT id, name, email, phone, address, status, total_orders, total_spent, joined_date, created_at, updated_at
       FROM customer ${whereSql} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, limitNum, offset]
    );

    return res.json({ success: true, data: rows, meta: { page: pageNum, limit: limitNum, total } });
  } catch (error) {
    return handleDbError(res, error, 'Failed to list customers');
  }
});

// Pending (inactive) customers count banner
app.get('/api/customers/pending/count', requireAuth, requireRole(['customers']), async (req, res) => {
  try {
    const rows = await db.query(`SELECT COUNT(*) AS cnt FROM customer WHERE status = 'inactive'`);
    return res.json({ success: true, count: rows[0]?.cnt || 0 });
  } catch (error) {
    return handleDbError(res, error, 'Failed to count pending customers');
  }
});

// Shared handler for updating order status
async function updateOrderStatusHandler(req, res) {
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid order id' });
    const { status } = req.body || {};
    const normalized = normalizeOrderStatusInput(status);
    const allowed = ['pending','processing','shipped','completed','cancelled'];
    if (!normalized || !allowed.includes(normalized)) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }
    // Best effort: ensure updated_at exists
    try { await db.query(`ALTER TABLE orders ADD COLUMN updated_at TIMESTAMP NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP`); } catch (_) {}
    let result;
    try {
      result = await db.query(`UPDATE orders SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?`, [normalized, id]);
    } catch (e) {
      // Fallback for schemas without updated_at
      result = await db.query(`UPDATE orders SET status = ? WHERE id = ?`, [normalized, id]);
    }
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Order not found' });

    // Notify SSE subscribers for this customer's email (if any)
    try {
      const row = await db.query('SELECT customer_email FROM orders WHERE id = ? LIMIT 1', [id]);
      const customerEmail = row && row[0] && row[0].customer_email ? String(row[0].customer_email) : null;
      if (customerEmail && orderStreamSubscribers.has(customerEmail)) {
        const payload = JSON.stringify({ orderId: id, status: mapOrderStatusForUser(normalized) });
        for (const resp of orderStreamSubscribers.get(customerEmail)) {
          try { resp.write(`event: order\n`); resp.write(`data: ${payload}\n\n`); } catch (_) {}
        }
      }
    } catch (_) { /* ignore stream notify errors */ }
    res.json({ success: true, message: 'Order status updated', data: { id, status: mapOrderStatusForUser(normalized) } });
  } catch (e) {
    return handleDbError(res, e, 'Failed to update order status');
  }
}

// Compatibility routes used by frontend
// 1) Original route
app.put('/api/orders/:id/status', requireAuth, updateOrderStatusHandler);
// 2) Fallback route (frontend may POST)
app.post('/api/orders/:id/status', requireAuth, updateOrderStatusHandler);
// 3) Some UI uses PUT /api/orders/:id with {status}
app.put('/api/orders/:id', requireAuth, updateOrderStatusHandler);

// ===== Simple Server-Sent Events channel to push order updates per customer email =====
const orderStreamSubscribers = new Map(); // email -> Set<res>
app.get('/api/public/orders/stream', (req, res) => {
  const email = String(req.query.email || '').trim();
  if (!email) return res.status(400).json({ success: false, message: 'email diperlukan' });

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders && res.flushHeaders();
  // Send a ping so the client knows we're connected
  res.write('event: ping\n'); res.write('data: ok\n\n');

  if (!orderStreamSubscribers.has(email)) orderStreamSubscribers.set(email, new Set());
  const set = orderStreamSubscribers.get(email);
  set.add(res);

  req.on('close', () => {
    set.delete(res);
    if (set.size === 0) orderStreamSubscribers.delete(email);
    try { res.end(); } catch (_) {}
  });
});

// Additional route to handle files with spaces in names
app.get('/uploads/:filename(*)', (req, res) => {
  let filename = req.params.filename;
  
  // Try original filename first
  let filePath = path.join(__dirname, 'public', 'uploads', filename);
  
  if (require('fs').existsSync(filePath)) {
    return res.sendFile(filePath);
  }
  
  // Try decoded filename
  const decodedFilename = decodeURIComponent(filename);
  filePath = path.join(__dirname, 'public', 'uploads', decodedFilename);
  
  if (require('fs').existsSync(filePath)) {
    return res.sendFile(filePath);
  }
  
  // Try with spaces encoded as %20
  const encodedFilename = filename.replace(/%20/g, ' ');
  filePath = path.join(__dirname, 'public', 'uploads', encodedFilename);
  
  if (require('fs').existsSync(filePath)) {
    return res.sendFile(filePath);
  }
  
  console.log('File not found:', filename, 'tried paths:', [
    path.join('uploads', filename),
    path.join('uploads', decodedFilename),
    path.join('uploads', encodedFilename)
  ]);
  
  // Send placeholder if file not found
  const placeholderPath = path.join(__dirname, 'public', 'uploads', 'placeholder.svg');
  if (require('fs').existsSync(placeholderPath)) {
    res.sendFile(placeholderPath);
  } else {
    res.status(404).send('File not found');
  }
});

// ===== WIDGETS / BANNER MANAGEMENT (Super Admin only) =====
// Get current banner
app.get('/api/widgets/banner', requireAuth, requireRole(['widgets']), async (req, res) => {
  try {
    const bannerUrl = storeSettings?.profile?.banner || null;
    res.json({ success: true, banner: bannerUrl });
  } catch (error) {
    handleDbError(res, error, 'Failed to get banner');
  }
});

// Upload new banner
app.post('/api/widgets/banner', requireAuth, requireRole(['widgets']), uploadBanner.single('banner'), async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ success: false, message: 'No file uploaded' });
    }
    const url = `/uploads/${req.file.filename}`;
    if (storeSettings && storeSettings.profile) {
      storeSettings.profile.banner = url;
      storeSettings.updatedAt = new Date().toISOString();
    }
    res.json({ success: true, url });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
});

// Authentication middleware
function requireAuth(req, res, next) {
    // Try multiple locations for token: Authorization bearer, X-Auth-Token, Cookie: token
    let token = null;
    const authHeader = req.headers.authorization || req.headers.Authorization;
    if (authHeader && typeof authHeader === 'string' && authHeader.toLowerCase().startsWith('bearer ')) {
        token = authHeader.split(' ')[1];
    }
    if (!token && req.headers['x-auth-token']) {
        token = String(req.headers['x-auth-token']);
    }
    if (!token && req.headers.cookie) {
        try {
            const cookies = Object.fromEntries(req.headers.cookie.split(';').map(c => c.trim().split('=')));
            if (cookies.token) token = cookies.token;
        } catch (_) { /* ignore cookie parse errors */ }
    }

    // Normalize invalid token string values
    if (token && (token === 'null' || token === 'undefined' || token.trim() === '')) {
        token = null;
    }

    if (!token) {
        console.log('❌ Auth failed: No token provided');
        return res.status(401).json({ success: false, message: 'No token provided' });
    }

    const session = activeSessions.get(token);
    if (!session) {
        const shortTok = typeof token === 'string' && token.length >= 8 ? token.substring(0, 8) + '...' : String(token);
        console.log('❌ Auth failed: Invalid token', shortTok);
        return res.status(401).json({ success: false, message: 'Invalid token' });
    }
    
    if (session.expiresAt < Date.now()) {
        console.log('❌ Auth failed: Expired token for', session.user?.email);
        activeSessions.delete(token);
        return res.status(401).json({ success: false, message: 'Expired token' });
    }
    
    req.user = session.user;
    console.log('✅ Auth success for:', req.user.email);
    next();
}

// Mock data storage (DEPRECATED - now using MySQL via ./db)
// NOTE: Data below is kept for reference only and is not used by the API handlers anymore.
let products = [
  {
    id: '1',
    name: 'Smartphone Samsung Galaxy S23',
    category: 'Electronics',
    regular_price: 12000000,
    promo_price: null,
    stock: 50,
    status: 'active',
    images: [
      'https://via.placeholder.com/400x400?text=Samsung+S23+Front',
      'https://via.placeholder.com/400x400?text=Samsung+S23+Back'
    ],
    description: 'Latest Samsung smartphone with advanced features',
    variants: [
      { type: 'color', name: 'Phantom Black', stock: 20 },
      { type: 'color', name: 'Cream', stock: 15 },
      { type: 'color', name: 'Green', stock: 15 },
      { type: 'storage', name: '128GB', price_modifier: 0 },
      { type: 'storage', name: '256GB', price_modifier: 2000000 }
    ],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    sold_count: 25
  },
  {
    id: '2',
    name: 'Nike Air Max Shoes',
    category: 'Fashion',
    regular_price: 1500000,
    promo_price: 1200000,
    stock: 30,
    status: 'active',
    images: [
      'https://via.placeholder.com/400x400?text=Nike+Air+Max',
      'https://via.placeholder.com/400x400?text=Nike+Side+View'
    ],
    description: 'Comfortable running shoes for daily activities',
    variants: [
      { type: 'color', name: 'Black/White', stock: 10 },
      { type: 'color', name: 'Red/Black', stock: 8 },
      { type: 'color', name: 'Blue/White', stock: 12 },
      { type: 'size', name: '40', stock: 5 },
      { type: 'size', name: '41', stock: 8 },
      { type: 'size', name: '42', stock: 10 },
      { type: 'size', name: '43', stock: 7 }
    ],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    sold_count: 15
  },
  {
    id: '3',
    name: 'MacBook Pro M3',
    category: 'Electronics',
    regular_price: 25000000,
    promo_price: 23000000,
    stock: 5,
    status: 'active',
    images: [
      'https://via.placeholder.com/400x400?text=MacBook+Pro+M3',
      'https://via.placeholder.com/400x400?text=MacBook+Open'
    ],
    description: 'Latest MacBook Pro with M3 chip',
    variants: [
      { type: 'color', name: 'Space Gray', stock: 2 },
      { type: 'color', name: 'Silver', stock: 3 },
      { type: 'memory', name: '8GB RAM', price_modifier: 0 },
      { type: 'memory', name: '16GB RAM', price_modifier: 5000000 }
    ],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    sold_count: 8
  },
  {
    id: '4',
    name: 'Adidas Ultraboost',
    category: 'Fashion',
    regular_price: 2200000,
    promo_price: null,
    stock: 2,
    status: 'low_stock',
    images: [
      'https://via.placeholder.com/400x400?text=Adidas+Ultraboost',
      'https://via.placeholder.com/400x400?text=Ultraboost+Side'
    ],
    description: 'Premium running shoes with boost technology',
    variants: [
      { type: 'color', name: 'Core Black', stock: 1 },
      { type: 'color', name: 'Cloud White', stock: 1 },
      { type: 'size', name: '41', stock: 1 },
      { type: 'size', name: '42', stock: 1 }
    ],
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
    sold_count: 12
  }
];

let orders = [
  {
    id: '1001',
    customer_name: 'John Doe',
    customer_email: 'john@email.com',
    total_amount: 12000000,
    status: 'pending',
    items: [
      { product_id: '1', product_name: 'Smartphone Samsung Galaxy S23', quantity: 1, price: 12000000 }
    ],
    created_at: new Date().toISOString()
  },
  {
    id: '1002',
    customer_name: 'Jane Smith',
    customer_email: 'jane@email.com',
    total_amount: 3000000,
    status: 'completed',
    items: [
      { product_id: '2', product_name: 'Nike Air Max Shoes', quantity: 2, price: 1500000 }
    ],
    created_at: new Date().toISOString()
  },
  {
    id: '1003',
    customer_name: 'Ahmad Rahman',
    customer_email: 'ahmad@email.com',
    total_amount: 25000000,
    status: 'completed',
    items: [
      { product_id: '3', product_name: 'MacBook Pro M3', quantity: 1, price: 25000000 }
    ],
    created_at: new Date(Date.now() - 86400000).toISOString() // Yesterday
  },
  {
    id: '1004',
    customer_name: 'Siti Nurhaliza',
    customer_email: 'siti@email.com',
    total_amount: 4400000,
    status: 'shipped',
    items: [
      { product_id: '4', product_name: 'Adidas Ultraboost', quantity: 2, price: 2200000 }
    ],
    created_at: new Date(Date.now() - 3600000).toISOString() // 1 hour ago
  },
  {
    id: '1005',
    customer_name: 'Budi Santoso',
    customer_email: 'budi@email.com',
    total_amount: 1500000,
    status: 'cancelled',
    items: [
      { product_id: '2', product_name: 'Nike Air Max Shoes', quantity: 1, price: 1500000 }
    ],
    created_at: new Date(Date.now() - 7200000).toISOString() // 2 hours ago
  }
];

let customers = [
  {
    id: '1',
    name: 'John Doe',
    email: 'john@email.com',
    phone: '+62812345678',
    address: 'Jakarta, Indonesia',
    total_orders: 5,
    total_spent: 25000000,
    status: 'active',
    joined_date: '2023-01-15'
  },
  {
    id: '2',
    name: 'Jane Smith',
    email: 'jane@email.com',
    phone: '+62887654321',
    address: 'Surabaya, Indonesia',
    total_orders: 3,
    total_spent: 15000000,
    status: 'active',
    joined_date: '2023-03-20'
  }
];

// Store Settings Data
let storeSettings = {
  profile: {
    name: 'BismarShop',
    logo: '/uploads/logo-default.png',
    banner: '/uploads/banner-default.jpg',
    description: 'Toko online terpercaya dengan berbagai produk berkualitas tinggi',
    tagline: 'Belanja Mudah, Kualitas Terjamin',
    phone: '+62 21 1234 5678',
    email: 'info@bismarshop.com',
    website: 'https://bismarshop.com'
  },
  operatingHours: {
    monday: { open: '08:00', close: '22:00', isOpen: true },
    tuesday: { open: '08:00', close: '22:00', isOpen: true },
    wednesday: { open: '08:00', close: '22:00', isOpen: true },
    thursday: { open: '08:00', close: '22:00', isOpen: true },
    friday: { open: '08:00', close: '22:00', isOpen: true },
    saturday: { open: '09:00', close: '23:00', isOpen: true },
    sunday: { open: '10:00', close: '21:00', isOpen: true }
  },
  address: {
    street: 'Jl. Sudirman No. 123',
    city: 'Jakarta',
    province: 'DKI Jakarta',
    postalCode: '12190',
    country: 'Indonesia',
    latitude: -6.2088,
    longitude: 106.8456,
    shippingZones: [
      { name: 'Jakarta & Sekitarnya', cost: 15000, estimatedDays: '1-2' },
      { name: 'Jawa Barat', cost: 25000, estimatedDays: '2-3' },
      { name: 'Jawa Tengah & Jawa Timur', cost: 35000, estimatedDays: '3-4' },
      { name: 'Sumatera', cost: 45000, estimatedDays: '4-5' },
      { name: 'Kalimantan', cost: 50000, estimatedDays: '5-6' },
      { name: 'Sulawesi', cost: 55000, estimatedDays: '5-7' },
      { name: 'Papua & Maluku', cost: 75000, estimatedDays: '7-10' }
    ]
  },
  paymentMethods: [
    { id: 'bank_transfer', name: 'Transfer Bank', enabled: true, description: 'BCA, Mandiri, BNI, BRI' },
    { id: 'credit_card', name: 'Kartu Kredit', enabled: true, description: 'Visa, Mastercard, JCB' },
    { id: 'e_wallet', name: 'E-Wallet', enabled: true, description: 'GoPay, OVO, DANA, LinkAja' },
    { id: 'cod', name: 'Bayar di Tempat (COD)', enabled: true, description: 'Pembayaran saat barang diterima' },
    { id: 'installment', name: 'Cicilan 0%', enabled: false, description: 'Cicilan tanpa bunga 3, 6, 12 bulan' },
    { id: 'crypto', name: 'Cryptocurrency', enabled: false, description: 'Bitcoin, Ethereum' }
  ],
  shippingMethods: [
    { id: 'regular', name: 'Pengiriman Reguler', enabled: true, description: 'JNE, TIKI, Pos Indonesia', estimatedDays: '3-5' },
    { id: 'express', name: 'Pengiriman Express', enabled: true, description: 'Same day & next day delivery', estimatedDays: '1-2' },
    { id: 'cargo', name: 'Kargo', enabled: true, description: 'Untuk barang besar dan berat', estimatedDays: '5-7' },
    { id: 'pickup', name: 'Ambil di Toko', enabled: true, description: 'Gratis pengambilan di toko', estimatedDays: '0' },
    { id: 'drone', name: 'Drone Delivery', enabled: false, description: 'Pengiriman dengan drone (area terbatas)', estimatedDays: '0-1' }
  ],
  notifications: {
    emailNotifications: true,
    smsNotifications: false,
    pushNotifications: true,
    orderUpdates: true,
    promotionalEmails: true,
    lowStockAlerts: true
  },
  socialMedia: {
    facebook: 'https://facebook.com/bismarshop',
    instagram: 'https://instagram.com/bismarshop',
    twitter: 'https://twitter.com/bismarshop',
    youtube: 'https://youtube.com/bismarshop',
    tiktok: '',
    whatsapp: '+6281234567890'
  },
  updatedAt: new Date().toISOString()
};

// Promotions and Discounts Data
let vouchers = [
  {
    id: '1',
    code: 'WELCOME10',
    name: 'Welcome Discount',
    description: 'Diskon 10% untuk pelanggan baru',
    type: 'percentage', // percentage, fixed_amount
    value: 10,
    minPurchase: 100000,
    maxDiscount: 50000,
    usageLimit: 100,
    usedCount: 15,
    startDate: new Date().toISOString(),
    endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    isActive: true,
    applicableProducts: [], // empty means all products
    applicableCategories: [],
    createdAt: new Date().toISOString()
  },
  {
    id: '2',
    code: 'FLASH50',
    name: 'Flash Sale 50K',
    description: 'Potongan Rp 50.000 untuk pembelian minimal Rp 500.000',
    type: 'fixed_amount',
    value: 50000,
    minPurchase: 500000,
    maxDiscount: 50000,
    usageLimit: 50,
    usedCount: 8,
    startDate: new Date().toISOString(),
    endDate: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString(),
    isActive: true,
    applicableProducts: [],
    applicableCategories: ['Electronics'],
    createdAt: new Date().toISOString()
  }
];

let flashSales = [
  {
    id: '1',
    name: 'Weekend Flash Sale',
    description: 'Diskon besar-besaran akhir pekan',
    discountPercentage: 25,
    startDate: new Date().toISOString(),
    endDate: new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString(),
    isActive: true,
    products: [
      { productId: '1', originalPrice: 12000000, flashPrice: 9000000 },
      { productId: '2', originalPrice: 1500000, flashPrice: 1125000 }
    ],
    createdAt: new Date().toISOString()
  }
];

let freeShippingPromotions = [
  {
    id: '1',
    name: 'Free Shipping Jakarta',
    description: 'Gratis ongkir untuk wilayah Jakarta',
    type: 'location', // location, amount, category
    conditions: {
      locations: ['Jakarta', 'DKI Jakarta'],
      minAmount: 0,
      categories: []
    },
    isActive: true,
    startDate: new Date().toISOString(),
    endDate: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date().toISOString()
  },
  {
    id: '2',
    name: 'Free Shipping 200K+',
    description: 'Gratis ongkir untuk pembelian di atas Rp 200.000',
    type: 'amount',
    conditions: {
      locations: [],
      minAmount: 200000,
      categories: []
    },
    isActive: true,
    startDate: new Date().toISOString(),
    endDate: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000).toISOString(),
    createdAt: new Date().toISOString()
  }
];

let productDiscounts = [
  {
    id: '1',
    productId: '3',
    productName: 'MacBook Pro M3',
    discountType: 'percentage',
    discountValue: 8,
    originalPrice: 25000000,
    discountedPrice: 23000000,
    startDate: new Date().toISOString(),
    endDate: new Date(Date.now() + 14 * 24 * 60 * 60 * 1000).toISOString(),
    isActive: true,
    reason: 'End of Year Sale',
    createdAt: new Date().toISOString()
  }
];

// Duplicate requireAuth removed - using the one defined earlier

// Routes
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/login', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.get('/register', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'register.html'));
});

// Temporary user storage (for testing when database is not available)
let tempUsers = [
  {
    id: 1,
    name: 'Admin BismarShop',
    email: 'admin@bismarshop.com',
    password: 'admin123',
    role_id: 1,
    role_name: 'super_admin',
    role_display_name: 'Super Admin',
    permissions: ["dashboard", "products", "customers", "orders", "vouchers", "flash-sales", "free-shipping", "product-vouchers", "reviews", "analytics", "categories", "settings", "widgets", "best-sellers", "admin-management"]
  },
  {
    id: 2,
    name: 'Manager BismarShop',
    email: 'manager@bismarshop.com',
    password: 'manager123',
    role_id: 2,
    role_name: 'manager',
    role_display_name: 'Manager',
    permissions: ["dashboard", "products", "customers", "orders", "vouchers", "flash-sales", "free-shipping", "product-vouchers", "reviews", "best-sellers"]
  },
  {
    id: 3,
    name: 'Staff BismarShop',
    email: 'staff@bismarshop.com',
    password: 'staff123',
    role_id: 3,
    role_name: 'staff',
    role_display_name: 'Staff',
    permissions: ["dashboard", "products", "customers", "orders", "reviews"]
  }
];

// Role definitions
const roleDefinitions = {
  1: { name: 'super_admin', display_name: 'Super Admin', permissions: ["dashboard", "products", "customers", "orders", "vouchers", "flash-sales", "free-shipping", "product-vouchers", "reviews", "analytics", "categories", "settings", "widgets", "best-sellers", "admin-management"] },
  2: { name: 'manager', display_name: 'Manager', permissions: ["dashboard", "products", "customers", "orders", "vouchers", "flash-sales", "free-shipping", "product-vouchers", "reviews", "best-sellers"] },
  3: { name: 'staff', display_name: 'Staff', permissions: ["dashboard", "products", "customers", "orders", "reviews"] }
};

// Authentication routes
app.post('/api/auth/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;
    
    // Validation
    if (!name || !email || !password) {
      return res.status(400).json({ 
        success: false, 
        message: 'Semua field harus diisi' 
      });
    }
    
    if (password.length < 6) {
      return res.status(400).json({ 
        success: false, 
        message: 'Password minimal 6 karakter' 
      });
    }
    
    // Check if email already exists (DB)
    const existingDb = await db.query('SELECT id FROM users WHERE email = ? LIMIT 1', [email]);
    if (existingDb.length) {
      return res.status(400).json({ success: false, message: 'Email sudah terdaftar' });
    }

    // Create new user in DB as regular app user (no admin role) and mark inactive until approved
    const hash = await bcrypt.hash(password, 10);
    const result = await db.query(
      'INSERT INTO users (name, email, password, role_id, is_active) VALUES (?, ?, ?, NULL, 0)',
      [name, email, hash]
    );

    // Ensure customer record exists for Super Admin review list (upsert by email)
    try {
      const upsertSql = `
        INSERT INTO customer (name, email, status, total_orders, total_spent, joined_date, created_at, updated_at)
        VALUES (?, ?, 'inactive', 0, 0, NOW(), NOW(), NOW())
        ON DUPLICATE KEY UPDATE
          name = VALUES(name),
          status = IF(status = 'banned', status, 'inactive'),
          updated_at = CURRENT_TIMESTAMP
      `;
      const upsertRes = await db.query(upsertSql, [name, email]);
      console.log('👤 Customers upsert:', { email, affectedRows: upsertRes.affectedRows });
    } catch (e) {
      // If table/columns differ, log expanded error so registration still succeeds
      console.warn('Customers insert skipped:', e.message, { email });
    }

    res.json({ success: true, message: 'Registrasi berhasil. Akun menunggu persetujuan admin.', user_id: result.insertId });
  
  } catch (error) {
    console.error('Registration error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Terjadi kesalahan server' 
    });
  }
});

app.post('/api/auth/login', async (req, res) => {
  try {
    console.log('🔐 Login attempt:', req.body);
    const { username, email, password, rememberMe } = req.body;
    const loginField = username || email;

    // Helper: detect if string is bcrypt hash
    const isBcryptHash = (str) => typeof str === 'string' && str.startsWith('$2');

    // Try DB first
    const dbUsers = await db.query(
      'SELECT u.id, u.name, u.email, u.password, u.role_id, u.is_active, r.name AS role_name, r.display_name AS role_display_name, r.permissions as role_permissions FROM users u LEFT JOIN roles r ON r.id = u.role_id WHERE u.email = ? OR u.name = ? LIMIT 1',
      [loginField, loginField]
    );
    let userPayload = null;
    if (dbUsers.length) {
      const u = dbUsers[0];
      let ok = false;
      if (isBcryptHash(u.password)) {
        ok = await bcrypt.compare(password, u.password);
      } else {
        // fallback for seeded/plaintext passwords
        ok = (password === u.password);
      }
      if (ok) {
        if (u.is_active === 0) {
          return res.status(403).json({ success: false, message: 'Akun dinonaktifkan' });
        }
        let perms = [];
        try { perms = JSON.parse(u.role_permissions || '[]'); } catch { perms = []; }
        userPayload = {
          id: u.id,
          email: u.email,
          name: u.name,
          role_id: u.role_id,
          role_name: u.role_name,
          role_display_name: u.role_display_name,
          permissions: perms
        };
      }
    }

    // Fallback to tempUsers (demo accounts)
    if (!userPayload) {
      const tu = tempUsers.find(u => (u.email === loginField || u.name === loginField));
      if (tu) {
        // tempUsers store plaintext passwords
        if (tu.password === password) {
          userPayload = {
            id: tu.id,
            email: tu.email,
            name: tu.name,
            role_id: tu.role_id,
            role_name: tu.role_name,
            role_display_name: tu.role_display_name,
            permissions: tu.permissions
          };
        }
      }
    }

    if (!userPayload) {
      console.log('❌ Login failed: Invalid credentials for', loginField);
      return res.status(401).json({ success: false, message: 'Email/username atau password salah' });
    }

    // Generate session token
    const token = uuidv4();
    const expiresAt = Date.now() + (rememberMe ? 7 * 24 * 60 * 60 * 1000 : 24 * 60 * 60 * 1000);

    // Store session
    activeSessions.set(token, { user: userPayload, expiresAt });
    
    console.log('✅ Login successful for:', userPayload.email);
    console.log('🎫 Token generated:', token.substring(0, 8) + '...');
    console.log('👤 User permissions:', userPayload.permissions);

    res.json({ success: true, message: 'Login berhasil', token, user: userPayload });
  
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ 
      success: false, 
      message: 'Terjadi kesalahan server' 
    });
  }
});

app.post('/api/auth/logout', requireAuth, (req, res) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];
  
  if (token) {
    activeSessions.delete(token);
  }
  
  res.json({ success: true, message: 'Logout berhasil' });
});

app.get('/api/auth/me', requireAuth, (req, res) => {
  res.json({ 
    success: true, 
    user: req.user,
    permissions: req.user.permissions
  });
});

// Public categories endpoint for mobile/user app
app.get('/api/public/categories', async (req, res) => {
  try {
    const rows = await db.query(
      `SELECT id, name, slug, description, image_url, meta_title, meta_description, parent_id, sort_order, is_active
       FROM categories
       WHERE is_active = 1
       ORDER BY sort_order ASC, name ASC`
    );
    const data = rows.map(c => ({
      id: String(c.id),
      name: c.name || '',
      slug: (c.slug || (c.name || '').toLowerCase()),
      description: c.description || '',
      image_url: c.image_url || '',
      meta_title: c.meta_title || null,
      meta_description: c.meta_description || null,
      parent_id: c.parent_id != null ? String(c.parent_id) : null,
      sort_order: Number(c.sort_order || 0),
      is_active: !!c.is_active,
      products_count: 0,
      isPopular: false,
    }));
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    return res.json({ success: true, data });
  } catch (e) {
    console.error('GET /api/public/categories error:', e);
    return res.json({ success: true, data: [] });
  }
});

// Products API (Protected)
app.get('/api/products', requireAuth, async (req, res) => {
  try {
    const noImages = String(req.query.noimages || '').trim() === '1';
    // Step 1: Fetch all products
    const products = await db.query(`SELECT * FROM products ORDER BY id DESC`);

    if (products.length === 0) return res.json({ success: true, count: 0, data: [] });

    // Fetch variants for all products
    const ids = products.map(p => p.id);
    let variantsMap = new Map();
    if (ids.length) {
      const placeholders = ids.map(() => '?').join(',');
      const vrows = await db.query(`SELECT product_id, type, name, stock FROM product_variants WHERE product_id IN (${placeholders}) ORDER BY id`, ids);
      variantsMap = vrows.reduce((map, r) => {
        if (!map.has(r.product_id)) map.set(r.product_id, []);
        map.get(r.product_id).push({ type: r.type, name: r.name, stock: r.stock });
        return map;
      }, new Map());
    }

    if (noImages) {
      const quick = products.map(p => ({ 
        ...p, 
        images: [], 
        variants: (variantsMap.get(p.id) || (() => { try { return p.variants_json ? JSON.parse(p.variants_json) : []; } catch { return []; } })())
      }));
      return res.json({ success: true, count: quick.length, data: quick });
    }

    // Step 2: Fetch all images for these products and map in JS (compat with older MySQL)
    const placeholders2 = ids.map(() => '?').join(',');
    const imagesRows = await db.query(
      `SELECT product_id, image_url FROM product_images WHERE product_id IN (${placeholders2}) ORDER BY sort_order, id`,
      ids
    );

    const imagesMap = new Map();
    imagesRows.forEach(r => {
      if (!imagesMap.has(r.product_id)) imagesMap.set(r.product_id, []);
      imagesMap.get(r.product_id).push(r.image_url);
    });

    const result = products.map(p => ({
      ...p,
      images: imagesMap.get(p.id) || [],
      variants: variantsMap.get(p.id) || (() => { try { return p.variants_json ? JSON.parse(p.variants_json) : []; } catch { return []; } })()
    }));

    res.json({ success: true, count: result.length, data: result });
  } catch (err) {
    console.error('GET /api/products error:', err);
    res.status(500).json({ success: false, error: 'Failed to fetch products' });
  }
});

// GET product by id
app.get('/api/products/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const rows = await db.query(`SELECT * FROM products WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Product not found' });
    const images = await db.query(
      `SELECT image_url FROM product_images WHERE product_id = ? ORDER BY sort_order, id`,
      [id]
    );
    let variants = await db.query(`SELECT type, name, stock FROM product_variants WHERE product_id = ? ORDER BY id`, [id]);
    variants = variants.map(v => ({ type: v.type, name: v.name, stock: v.stock }));
    if (!variants.length) {
      try { variants = rows[0].variants_json ? JSON.parse(rows[0].variants_json) : []; } catch { variants = []; }
    }
    const data = { ...rows[0], images: images.map(i => i.image_url), variants };
    return res.json({ success: true, data });
  } catch (err) {
    console.error('GET /api/products/:id error:', err);
    res.status(500).json({ success: false, error: 'Failed to fetch product' });
  }
});

// File upload endpoint
app.post('/api/upload', requireAuth, upload.array('images', 5), (req, res) => {
  try {
    const uploadedFiles = req.files.map(file => ({
      filename: file.filename,
      originalname: file.originalname,
      url: `/uploads/${file.filename}`,
      size: file.size
    }));
    
    res.json({
      success: true,
      files: uploadedFiles
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
});

// Fixed categories for product creation UI (Admin)
app.get('/api/categories/fixed', requireAuth, async (req, res) => {
  // label is display text; slug is what we persist in products.category
  const items = [
    { label: 'Laptop', slug: 'laptops' },
    { label: 'Handphone', slug: 'smartphones' },
    { label: 'Tablet', slug: 'tablets' },
    { label: 'Accessories', slug: 'accessories' },
  ];
  res.json({ success: true, data: items });
});

function normalizeCategory(input) {
  if (!input) return null;
  const s = String(input).trim().toLowerCase();
  const map = new Map([
    ['laptop', 'laptops'], ['laptops', 'laptops'],
    ['handphone', 'smartphones'], ['hp', 'smartphones'], ['smartphone', 'smartphones'], ['smartphones', 'smartphones'],
    ['tablet', 'tablets'], ['tablets', 'tablets'],
    ['accessory', 'accessories'], ['accessories', 'accessories']
  ]);
  if (map.has(s)) return map.get(s);
  return s; // fallback: keep as provided
}

app.post('/api/products', requireAuth, async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const {
      name, category, regular_price, promo_price, stock, status = 'active', description, images = [], variants = [], brand
    } = req.body;

    // Basic validation untuk mencegah error 500 karena data wajib kosong
    if (!name || !category || typeof regular_price === 'undefined' || typeof stock === 'undefined') {
      await conn.rollback();
      return res.status(400).json({
        success: false,
        message: 'Name, category, regular_price, dan stock wajib diisi'
      });
    }

    // allow category to be label or slug; also support category_slug input
    const categorySlug = normalizeCategory(req.body.category_slug || category);

    // Pastikan kolom-kolom produk yang dibutuhkan sudah ada (idempotent)
    try {
      await conn.query("ALTER TABLE products ADD COLUMN IF NOT EXISTS category VARCHAR(255) NULL");
    } catch (_) {}
    try {
      await conn.query("ALTER TABLE products ADD COLUMN IF NOT EXISTS brand VARCHAR(100) NULL AFTER category");
    } catch (_) {}
    try {
      await conn.query("ALTER TABLE products ADD COLUMN IF NOT EXISTS regular_price BIGINT NULL");
    } catch (_) {}
    try {
      await conn.query("ALTER TABLE products ADD COLUMN IF NOT EXISTS promo_price BIGINT NULL");
    } catch (_) {}
    try {
      await conn.query("ALTER TABLE products ADD COLUMN IF NOT EXISTS stock INT NULL DEFAULT 0");
    } catch (_) {}
    try {
      await conn.query("ALTER TABLE products ADD COLUMN IF NOT EXISTS status VARCHAR(50) NULL DEFAULT 'active'");
    } catch (_) {}
    try {
      await conn.query("ALTER TABLE products ADD COLUMN IF NOT EXISTS description TEXT NULL");
    } catch (_) {}
    try {
      await conn.query("ALTER TABLE products ADD COLUMN IF NOT EXISTS variants_json JSON NULL");
    } catch (_) {}

    const [result] = await conn.execute(
      `INSERT INTO products (name, category, brand, regular_price, promo_price, stock, status, description, variants_json)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name,
        categorySlug,
        (brand || null),
        parseInt(regular_price, 10),
        promo_price ? parseInt(promo_price, 10) : null,
        parseInt(stock, 10),
        status,
        description || null,
        JSON.stringify(Array.isArray(variants) ? variants : [])
      ]
    );
    const productId = result.insertId;

    // Pastikan tabel product_images & product_variants ada (idempotent)
    try {
      await conn.query(`CREATE TABLE IF NOT EXISTS product_images (
        id INT AUTO_INCREMENT PRIMARY KEY,
        product_id INT NOT NULL,
        image_url VARCHAR(500) NOT NULL,
        sort_order INT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    } catch (e) {
      console.error('Ensure product_images table error:', e);
    }

    try {
      await conn.query(`CREATE TABLE IF NOT EXISTS product_variants (
        id INT AUTO_INCREMENT PRIMARY KEY,
        product_id INT NOT NULL,
        type VARCHAR(100) DEFAULT NULL,
        name VARCHAR(255) DEFAULT NULL,
        stock INT DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    } catch (e) {
      console.error('Ensure product_variants table error:', e);
    }

    // Simpan images (jika gagal, log saja, jangan batalkan produk)
    try {
      if (images && images.length) {
        const values = images.map((url, i) => [productId, url, i]);
        await conn.query(`INSERT INTO product_images (product_id, image_url, sort_order) VALUES ?`, [values]);
      }
    } catch (e) {
      console.error('Insert product_images error:', e);
    }

    // Simpan variants (jika gagal, log saja, jangan batalkan produk)
    try {
      if (Array.isArray(variants) && variants.length) {
        const vvalues = variants
          .filter(v => v && (v.type || v.name))
          .map(v => [
            productId,
            String(v.type || ''),
            String(v.name || ''),
            Number.isFinite(+v.stock) ? parseInt(v.stock, 10) : 0
          ]);
        if (vvalues.length) {
          await conn.query(`INSERT INTO product_variants (product_id, type, name, stock) VALUES ?`, [vvalues]);
        }
      }
    } catch (e) {
      console.error('Insert product_variants error:', e);
    }

    await conn.commit();
    const [rows] = await conn.execute(`SELECT * FROM products WHERE id = ?`, [productId]);
    res.status(201).json({ success: true, data: { ...rows[0], images, variants } });
  } catch (err) {
    await conn.rollback();
    console.error('POST /api/products error:', err);
    res.status(500).json({ success: false, error: 'Failed to create product', details: String(err && err.message || err) });
  } finally {
    conn.release();
  }
});

// Update order status (and optionally address/tracking)
app.put('/api/orders/:id', requireAuth, async (req, res) => {
  // ...
  try {
    const id = parseInt(req.params.id, 10);
    if (!id) return res.status(400).json({ success: false, message: 'Invalid order id' });

    const { status, shippingAddress = undefined, trackingNumber = undefined } = req.body || {};

    const allowed = ['pending', 'processing', 'shipped', 'completed', 'cancelled'];
    if (status && !allowed.includes(String(status))) {
      return res.status(400).json({ success: false, message: 'Invalid status' });
    }

    const fields = [];
    const params = [];
    if (typeof status !== 'undefined') { fields.push('status = ?'); params.push(String(status)); }
    if (typeof shippingAddress !== 'undefined') { fields.push('shipping_address = ?'); params.push(shippingAddress || null); }
    if (typeof trackingNumber !== 'undefined') { fields.push('tracking_number = ?'); params.push(trackingNumber || null); }
    if (!fields.length) return res.status(400).json({ success: false, message: 'No fields to update' });
    fields.push('updated_at = CURRENT_TIMESTAMP');

    const sql = `UPDATE orders SET ${fields.join(', ')} WHERE id = ?`;
    params.push(id);
    const result = await db.query(sql, params);
    if (!result.affectedRows) return res.status(404).json({ success: false, message: 'Order not found' });
    res.json({ success: true, message: 'Order updated' });
  } catch (e) {
    return handleDbError(res, e, 'Failed to update order');
  }
});

app.put('/api/products/:id', requireAuth, async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const id = parseInt(req.params.id);
    const { name, category, category_slug, regular_price, promo_price, stock, status, description, images, variants, brand } = req.body;
    const categoryValue = (typeof category_slug !== 'undefined') ? category_slug : category;
    const categoryNormalized = typeof categoryValue === 'undefined' ? undefined : normalizeCategory(categoryValue);
    // Ensure brand column exists
    try {
      await conn.query("ALTER TABLE products ADD COLUMN IF NOT EXISTS brand VARCHAR(100) NULL AFTER category");
    } catch (_) { /* ignore */ }

    await conn.execute(
      `UPDATE products
         SET name = COALESCE(?, name),
             category = COALESCE(?, category),
             brand = COALESCE(?, brand),
             regular_price = COALESCE(?, regular_price),
             promo_price = ?,
             stock = COALESCE(?, stock),
             status = COALESCE(?, status),
             description = COALESCE(?, description),
             variants_json = COALESCE(?, variants_json),
             updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        name || null,
        (typeof categoryNormalized === 'undefined' ? null : categoryNormalized) || null,
        (typeof brand === 'undefined' ? null : (brand || null)),
        regular_price != null ? parseInt(regular_price) : null,
        promo_price != null ? parseInt(promo_price) : null,
        stock != null ? parseInt(stock) : null,
        status || null,
        description || null,
        Array.isArray(variants) ? JSON.stringify(variants) : null,
        id
      ]
    );

    if (Array.isArray(images)) {
      await conn.execute(`DELETE FROM product_images WHERE product_id = ?`, [id]);
      if (images.length) {
        const values = images.map((url, i) => [id, url, i]);
        await conn.query(`INSERT INTO product_images (product_id, image_url, sort_order) VALUES ?`, [values]);
      }
    }

    // Replace variants in product_variants if provided
    if (Array.isArray(variants)) {
      await conn.execute(`DELETE FROM product_variants WHERE product_id = ?`, [id]);
      if (variants.length) {
        const vvalues = variants
          .filter(v => v && (v.type || v.name))
          .map(v => [id, String(v.type || ''), String(v.name || ''), Number.isFinite(+v.stock) ? parseInt(v.stock) : 0]);
        if (vvalues.length) await conn.query(`INSERT INTO product_variants (product_id, type, name, stock) VALUES ?`, [vvalues]);
      }
    }

    await conn.commit();

    const [rows] = await conn.execute(`SELECT p.*, COALESCE(JSON_ARRAYAGG(pi.image_url), JSON_ARRAY()) AS images
                                       FROM products p
                                       LEFT JOIN product_images pi ON pi.product_id = p.id
                                       WHERE p.id = ?
                                       GROUP BY p.id`, [id]);
    const product = rows[0] || null;
    if (!product) return res.status(404).json({ success: false, message: 'Product not found' });
    product.images = typeof product.images === 'string' ? JSON.parse(product.images || '[]') : (product.images || []);
    let pv = await conn.query(`SELECT type, name, stock FROM product_variants WHERE product_id = ? ORDER BY id`, [id]);
    product.variants = pv.map(v => ({ type: v.type, name: v.name, stock: v.stock }));
    if (!product.variants.length) {
      try { product.variants = product.variants_json ? JSON.parse(product.variants_json) : []; } catch { product.variants = []; }
    }
    res.json({ success: true, data: product });
  } catch (err) {
    await conn.rollback();
    console.error('PUT /api/products/:id error:', err);
    res.status(500).json({ success: false, error: 'Failed to update product' });
  } finally {
    conn.release();
  }
});

// DELETE product
app.delete('/api/products/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id, 10);
    const result = await db.query('DELETE FROM products WHERE id = ?', [id]);
    if (!result.affectedRows) {
      return res.status(404).json({ success: false, message: 'Product not found' });
    }
    await db.query('DELETE FROM product_images WHERE product_id = ?', [id]);
    return res.json({ success: true, message: 'Product deleted' });
  } catch (err) {
    console.error('DELETE /api/products/:id error:', err);
    res.status(500).json({ success: false, error: 'Failed to delete product' });
  }
});

// Dashboard stats API (Protected)
app.get('/api/dashboard/stats', requireAuth, async (req, res) => {
  try {
    const [[{ cnt: totalProducts }]] = await Promise.all([
      db.pool.query('SELECT COUNT(*) AS cnt FROM products')
    ]);
    const [[{ cnt: totalOrders }]] = await Promise.all([
      db.pool.query('SELECT COUNT(*) AS cnt FROM orders')
    ]);
    const [[{ cnt: totalCustomers }]] = await Promise.all([
      db.pool.query('SELECT COUNT(*) AS cnt FROM customers')
    ]);
    const [[{ total: totalRevenue }]] = await Promise.all([
      db.pool.query('SELECT COALESCE(SUM(total_amount),0) AS total FROM orders WHERE status = "completed"')
    ]);
    const [[{ cnt: pendingOrders }]] = await Promise.all([
      db.pool.query("SELECT COUNT(*) AS cnt FROM orders WHERE status = 'pending'")
    ]);

    res.json({ totalProducts, totalOrders, totalCustomers, totalRevenue, pendingOrders });
  } catch (err) {
    console.error('GET /api/dashboard/stats error:', err);
    res.status(500).json({ error: 'Failed to fetch stats' });
  }
});

// Promotion Analytics API
app.get('/api/promotions/analytics', requireAuth, async (req, res) => {
  try {
    const [voucherCounts, activeCounts, usageSum, pdTotalRows, pdActiveRows] = await Promise.all([
      db.query(`SELECT COUNT(*) AS total FROM vouchers`),
      db.query(`SELECT COUNT(*) AS active FROM vouchers WHERE is_active = 1`),
      db.query(`SELECT COALESCE(SUM(used_count), 0) AS totalUsage FROM vouchers`),
      db.query(`SELECT COUNT(*) AS total FROM product_discounts`),
      db.query(`SELECT COUNT(*) AS active FROM product_discounts WHERE is_active = 1 AND (end_date IS NULL OR end_date >= NOW())`)
    ]);

    const totalVouchers = voucherCounts[0]?.total || 0;
    const activeVouchers = activeCounts[0]?.active || 0;
    const totalVoucherUsage = usageSum[0]?.totalUsage || 0;

    // Legacy placeholders for flash sales and free shipping arrays in memory
    const totalFlashSales = (Array.isArray(flashSales) ? flashSales.length : 0);
    const activeFlashSales = (Array.isArray(flashSales) ? flashSales.filter(fs => fs.isActive).length : 0);
    const totalFlashSaleProducts = (Array.isArray(flashSales) ? flashSales.reduce((sum, fs) => sum + (fs.products ? fs.products.length : 0), 0) : 0);
    const totalFreeShipping = (Array.isArray(freeShippingPromotions) ? freeShippingPromotions.length : 0);
    const activeFreeShipping = (Array.isArray(freeShippingPromotions) ? freeShippingPromotions.filter(fs => fs.isActive).length : 0);

    // Approximate voucher savings
    const vouchersRows = await db.query(`SELECT type, value, max_discount, used_count FROM vouchers`);
    const voucherSavings = vouchersRows.reduce((sum, v) => {
      if (v.type === 'percentage') {
        return sum + (v.used_count * (v.max_discount || 0));
      } else {
        return sum + (v.used_count * (v.value || 0));
      }
    }, 0);

    res.json({
      success: true,
      data: {
        vouchers: {
          total: totalVouchers,
          active: activeVouchers,
          totalUsage: totalVoucherUsage,
          totalSavings: voucherSavings
        },
        productDiscounts: {
          total: (pdTotalRows[0]?.total || 0),
          active: (pdActiveRows[0]?.active || 0)
        },
        flashSales: {
          total: totalFlashSales,
          active: activeFlashSales,
          totalProducts: totalFlashSaleProducts
        },
        freeShipping: {
          total: totalFreeShipping,
          active: activeFreeShipping
        }
      }
    });
  } catch (error) {
    console.error('/api/promotions/analytics error:', error);
    res.status(500).json({ success: false, message: 'Error generating promotion analytics', error: error.message });
  }
});

// Enhanced Dashboard API with sales summary
app.get('/api/dashboard/enhanced', requireAuth, async (req, res) => {
  try {
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const weekStart = new Date(todayStart.getTime() - (todayStart.getDay() * 86400000));
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);

    const [todayRows, weekRows, monthRows, statusRows, bestRows, lowStockRows, recentOrderRows] = await Promise.all([
      db.query(`SELECT COUNT(*) AS orders, COALESCE(SUM(total_amount),0) AS revenue FROM orders WHERE status='completed' AND created_at >= ?`, [todayStart]),
      db.query(`SELECT COUNT(*) AS orders, COALESCE(SUM(total_amount),0) AS revenue FROM orders WHERE status='completed' AND created_at >= ?`, [weekStart]),
      db.query(`SELECT COUNT(*) AS orders, COALESCE(SUM(total_amount),0) AS revenue FROM orders WHERE status='completed' AND created_at >= ?`, [monthStart]),
      db.query(`SELECT status, COUNT(*) AS cnt FROM orders GROUP BY status`),
      db.query(`SELECT p.id, p.name, p.sold_count, (p.sold_count * p.regular_price) AS revenue,
                       (SELECT image_url FROM product_images WHERE product_id = p.id ORDER BY sort_order, id LIMIT 1) AS image
                FROM products p ORDER BY p.sold_count DESC LIMIT 5`),
      db.query(`SELECT id, name, stock FROM products WHERE stock <= 5 ORDER BY stock ASC`),
      db.query(`SELECT id, customer_name, total_amount, created_at FROM orders WHERE created_at >= (NOW() - INTERVAL 1 DAY) ORDER BY created_at DESC`)
    ]);

    const salesSummary = {
      today: todayRows[0] || { orders: 0, revenue: 0 },
      week: weekRows[0] || { orders: 0, revenue: 0 },
      month: monthRows[0] || { orders: 0, revenue: 0 }
    };

    const orderStats = { pending: 0, processing: 0, shipped: 0, completed: 0, cancelled: 0 };
    statusRows.forEach(r => { orderStats[r.status] = r.cnt; });

    const bestSellers = bestRows;
    const lowStockProducts = lowStockRows;

    const notifications = [];
    recentOrderRows.forEach(o => {
      notifications.push({
        id: `order_${o.id}`,
        type: 'order',
        title: 'Pesanan Baru',
        message: `Pesanan #${o.id} dari ${o.customer_name}`,
        amount: o.total_amount,
        time: o.created_at,
        read: false
      });
    });
    lowStockProducts.forEach(p => {
      notifications.push({
        id: `stock_${p.id}`,
        type: 'stock',
        title: 'Stok Menipis',
        message: `${p.name} tersisa ${p.stock} unit`,
        time: new Date().toISOString(),
        read: false
      });
    });

    notifications.sort((a, b) => new Date(b.time) - new Date(a.time));

    res.json({
      salesSummary,
      orderStats,
      bestSellers,
      lowStockProducts,
      notifications: notifications.slice(0, 10)
    });
  } catch (err) {
    console.error('GET /api/dashboard/enhanced error:', err);
    res.status(500).json({ error: 'Failed to fetch dashboard data' });
  }
});

// Analytics API endpoints (use real order & product data)

// Product Sales Chart API (top products by quantity sold in period)
app.get('/api/analytics/product-sales', requireAuth, async (req, res) => {
  try {
    const { period = '7days', limit = 10 } = req.query;
    const now = new Date();
    let startDate;
    switch (period) {
      case '30days':
        startDate = new Date(now.getTime() - 30 * 86400000);
        break;
      case '90days':
        startDate = new Date(now.getTime() - 90 * 86400000);
        break;
      case '365days':
        startDate = new Date(now.getTime() - 365 * 86400000);
        break;
      default:
        startDate = new Date(now.getTime() - 7 * 86400000);
    }

    const rows = await db.query(
      `SELECT 
         p.id,
         p.name,
         p.category,
         COALESCE(SUM(oi.quantity),0)      AS sold,
         COALESCE(SUM(oi.quantity * oi.price),0) AS revenue
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       LEFT JOIN products p ON p.id = oi.product_id
       WHERE o.status = 'completed' AND o.created_at >= ?
       GROUP BY p.id, p.name, p.category
       ORDER BY sold DESC
       LIMIT ?`,
      [startDate, parseInt(limit, 10) || 10]
    );

    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('/api/analytics/product-sales error:', err);
    res.status(500).json({ success: false, message: 'Failed to compute product sales analytics' });
  }
});

// Category Sales Chart API (aggregated by product category from real orders)
app.get('/api/analytics/category-sales', requireAuth, async (req, res) => {
  try {
    const rows = await db.query(
      `SELECT 
         COALESCE(p.category, 'Uncategorized') AS name,
         COUNT(DISTINCT p.id)                  AS totalProducts,
         COALESCE(SUM(oi.quantity),0)          AS totalSold,
         COALESCE(SUM(oi.quantity * oi.price),0) AS totalRevenue
       FROM products p
       LEFT JOIN order_items oi ON oi.product_id = p.id
       LEFT JOIN orders o ON o.id = oi.order_id AND o.status = 'completed'
       GROUP BY COALESCE(p.category, 'Uncategorized')
       ORDER BY totalRevenue DESC`
    );

    res.json({ success: true, data: rows });
  } catch (err) {
    console.error('/api/analytics/category-sales error:', err);
    res.status(500).json({ success: false, message: 'Failed to compute category sales analytics' });
  }
});

// Sales Trend Chart API (daily revenue & orders for a period)
app.get('/api/analytics/sales-trend', requireAuth, async (req, res) => {
  try {
    const { period = '7days' } = req.query;
    const now = new Date();
    let startDate;
    switch (period) {
      case '30days':
        startDate = new Date(now.getTime() - 30 * 86400000);
        break;
      case '90days':
        startDate = new Date(now.getTime() - 90 * 86400000);
        break;
      case '365days':
        startDate = new Date(now.getTime() - 365 * 86400000);
        break;
      default:
        startDate = new Date(now.getTime() - 7 * 86400000);
    }

    const rows = await db.query(
      `SELECT 
         DATE(o.created_at)                             AS date,
         COUNT(DISTINCT o.id)                           AS orders,
         COALESCE(SUM(oi.quantity * oi.price),0)        AS revenue
       FROM orders o
       JOIN order_items oi ON oi.order_id = o.id
       WHERE o.status = 'completed' AND o.created_at >= ?
       GROUP BY DATE(o.created_at)
       ORDER BY DATE(o.created_at)`,
      [startDate]
    );

    // Add a simple visitors approximation so existing UI can stay the same
    const trendData = rows.map(r => ({
      date: r.date,
      orders: r.orders,
      revenue: r.revenue,
      visitors: r.orders * 10
    }));

    res.json({ success: true, data: trendData });
  } catch (err) {
    console.error('/api/analytics/sales-trend error:', err);
    res.status(500).json({ success: false, message: 'Failed to compute sales trend' });
  }
});

// Comprehensive Analytics API backed by real orders & products
app.get('/api/analytics', requireAuth, async (req, res) => {
  try {
    const { period = '7days' } = req.query;
    const now = new Date();

    let startDate;
    switch (period) {
      case '30days':
        startDate = new Date(now.getTime() - 30 * 86400000);
        break;
      case '90days':
        startDate = new Date(now.getTime() - 90 * 86400000);
        break;
      default:
        startDate = new Date(now.getTime() - 7 * 86400000);
    }

    const [productRows, trendRows] = await Promise.all([
      db.query(
        `SELECT 
           p.id,
           p.name,
           p.category,
           p.stock,
           COALESCE(SUM(oi.quantity),0)           AS sold,
           COALESCE(SUM(oi.quantity * oi.price),0) AS revenue
         FROM products p
         LEFT JOIN order_items oi ON oi.product_id = p.id
         LEFT JOIN orders o ON o.id = oi.order_id AND o.status = 'completed' AND o.created_at >= ?
         GROUP BY p.id, p.name, p.category, p.stock`,
        [startDate]
      ),
      db.query(
        `SELECT 
           DATE(o.created_at)                      AS date,
           COUNT(DISTINCT o.id)                    AS orders,
           COALESCE(SUM(oi.quantity * oi.price),0) AS revenue
         FROM orders o
         JOIN order_items oi ON oi.order_id = o.id
         WHERE o.status = 'completed' AND o.created_at >= ?
         GROUP BY DATE(o.created_at)
         ORDER BY DATE(o.created_at)`,
        [startDate]
      )
    ]);

    const productStats = productRows
      .map(r => ({
        id: r.id,
        name: r.name,
        sold: r.sold || 0,
        revenue: r.revenue || 0,
        stock: r.stock,
        category: r.category || 'Uncategorized'
      }))
      .sort((a, b) => (b.sold || 0) - (a.sold || 0));

    const totalSalesCount = productStats.reduce((sum, p) => sum + (p.sold || 0), 0);
    const totalRevenue = productStats.reduce((sum, p) => sum + (p.revenue || 0), 0);

    productStats.forEach(p => {
      p.percentage = totalSalesCount > 0 ? ((p.sold / totalSalesCount) * 100).toFixed(1) : 0;
    });

    const topProducts = productStats.slice(0, 10);

    const revenueTrend = trendRows.map(r => ({
      date: r.date,
      revenue: r.revenue || 0,
      orders: r.orders || 0,
      visitors: (r.orders || 0) * 10
    }));

    const totalVisitors = revenueTrend.reduce((sum, d) => sum + d.visitors, 0);
    const totalOrders = revenueTrend.reduce((sum, d) => sum + d.orders, 0);

    const visitorStats = {
      today: revenueTrend.length ? revenueTrend[revenueTrend.length - 1].visitors : 0,
      week: totalVisitors,
      month: totalVisitors, // for now reuse the same window
      average: revenueTrend.length ? Math.round(totalVisitors / revenueTrend.length) : 0,
      peakHour: '14:00 - 15:00'
    };

    const conversionRate = totalVisitors > 0 ? ((totalOrders / totalVisitors) * 100).toFixed(1) : 0;

    const summary = {
      totalSales: {
        amount: totalRevenue,
        count: totalSalesCount
      },
      totalVisitors,
      topProduct: topProducts[0] || { name: '-', sold: 0 },
      conversionRate
    };

    res.json({
      summary,
      productStats,
      topProducts,
      visitorStats,
      revenueTrend,
      visitorData: revenueTrend
    });
  } catch (err) {
    console.error('/api/analytics error:', err);
    res.status(500).json({ success: false, message: 'Failed to compute analytics' });
  }
});

// Store Settings API endpoints
app.get('/api/settings', requireAuth, (req, res) => {
  res.json({
    success: true,
    data: storeSettings
  });
});

app.put('/api/settings/profile', requireAuth, (req, res) => {
  try {
    const { name, logo, banner, description, tagline, phone, email, website } = req.body;
    
    storeSettings.profile = {
      ...storeSettings.profile,
      name: name || storeSettings.profile.name,
      logo: logo || storeSettings.profile.logo,
      banner: banner || storeSettings.profile.banner,
      description: description || storeSettings.profile.description,
      tagline: tagline || storeSettings.profile.tagline,
      phone: phone || storeSettings.profile.phone,
      email: email || storeSettings.profile.email,
      website: website || storeSettings.profile.website
    };
    
    storeSettings.updatedAt = new Date().toISOString();
    
    res.json({
      success: true,
      message: 'Store profile updated successfully',
      data: storeSettings.profile
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating store profile',
      error: error.message
    });
  }
});

app.put('/api/settings/operating-hours', requireAuth, (req, res) => {
  try {
    const operatingHours = req.body;
    
    // Validate operating hours format
    const validDays = ['monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday'];
    
    for (const day of validDays) {
      if (operatingHours[day]) {
        storeSettings.operatingHours[day] = {
          open: operatingHours[day].open || storeSettings.operatingHours[day].open,
          close: operatingHours[day].close || storeSettings.operatingHours[day].close,
          isOpen: operatingHours[day].isOpen !== undefined ? operatingHours[day].isOpen : storeSettings.operatingHours[day].isOpen
        };
      }
    }
    
    storeSettings.updatedAt = new Date().toISOString();
    
    res.json({
      success: true,
      message: 'Operating hours updated successfully',
      data: storeSettings.operatingHours
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating operating hours',
      error: error.message
    });
  }
});

app.put('/api/settings/address', requireAuth, (req, res) => {
  try {
    const { street, city, province, postalCode, country, latitude, longitude, shippingZones } = req.body;
    
    storeSettings.address = {
      ...storeSettings.address,
      street: street || storeSettings.address.street,
      city: city || storeSettings.address.city,
      province: province || storeSettings.address.province,
      postalCode: postalCode || storeSettings.address.postalCode,
      country: country || storeSettings.address.country,
      latitude: latitude !== undefined ? latitude : storeSettings.address.latitude,
      longitude: longitude !== undefined ? longitude : storeSettings.address.longitude,
      shippingZones: shippingZones || storeSettings.address.shippingZones
    };
    
    storeSettings.updatedAt = new Date().toISOString();
    
    res.json({
      success: true,
      message: 'Store address updated successfully',
      data: storeSettings.address
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating store address',
      error: error.message
    });
  }
});

app.put('/api/settings/payment-methods', requireAuth, (req, res) => {
  try {
    const paymentMethods = req.body;
    
    if (Array.isArray(paymentMethods)) {
      storeSettings.paymentMethods = paymentMethods;
    } else {
      // Update individual payment method
      const { id, enabled } = paymentMethods;
      const methodIndex = storeSettings.paymentMethods.findIndex(method => method.id === id);
      
      if (methodIndex !== -1) {
        storeSettings.paymentMethods[methodIndex].enabled = enabled;
      }
    }
    
    storeSettings.updatedAt = new Date().toISOString();
    
    res.json({
      success: true,
      message: 'Payment methods updated successfully',
      data: storeSettings.paymentMethods
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating payment methods',
      error: error.message
    });
  }
});

app.put('/api/settings/shipping-methods', requireAuth, (req, res) => {
  try {
    const shippingMethods = req.body;
    
    if (Array.isArray(shippingMethods)) {
      storeSettings.shippingMethods = shippingMethods;
    } else {
      // Update individual shipping method
      const { id, enabled } = shippingMethods;
      const methodIndex = storeSettings.shippingMethods.findIndex(method => method.id === id);
      
      if (methodIndex !== -1) {
        storeSettings.shippingMethods[methodIndex].enabled = enabled;
      }
    }
    
    storeSettings.updatedAt = new Date().toISOString();
    
    res.json({
      success: true,
      message: 'Shipping methods updated successfully',
      data: storeSettings.shippingMethods
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating shipping methods',
      error: error.message
    });
  }
});

app.put('/api/settings/notifications', requireAuth, (req, res) => {
  try {
    const notifications = req.body;
    
    storeSettings.notifications = {
      ...storeSettings.notifications,
      ...notifications
    };
    
    storeSettings.updatedAt = new Date().toISOString();
    
    res.json({
      success: true,
      message: 'Notification settings updated successfully',
      data: storeSettings.notifications
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating notification settings',
      error: error.message
    });
  }
});

app.put('/api/settings/social-media', requireAuth, (req, res) => {
  try {
    const socialMedia = req.body;
    
    storeSettings.socialMedia = {
      ...storeSettings.socialMedia,
      ...socialMedia
    };
    
    storeSettings.updatedAt = new Date().toISOString();
    
    res.json({
      success: true,
      message: 'Social media settings updated successfully',
      data: storeSettings.socialMedia
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating social media settings',
      error: error.message
    });
  }
});

// Bulk update all settings
app.put('/api/settings', requireAuth, (req, res) => {
  try {
    const { profile, operatingHours, address, paymentMethods, shippingMethods, notifications, socialMedia } = req.body;
    
    if (profile) storeSettings.profile = { ...storeSettings.profile, ...profile };
    if (operatingHours) storeSettings.operatingHours = { ...storeSettings.operatingHours, ...operatingHours };
    if (address) storeSettings.address = { ...storeSettings.address, ...address };
    if (paymentMethods) storeSettings.paymentMethods = paymentMethods;
    if (shippingMethods) storeSettings.shippingMethods = shippingMethods;
    if (notifications) storeSettings.notifications = { ...storeSettings.notifications, ...notifications };
    if (socialMedia) storeSettings.socialMedia = { ...storeSettings.socialMedia, ...socialMedia };
    
    storeSettings.updatedAt = new Date().toISOString();
    
    res.json({
      success: true,
      message: 'Store settings updated successfully',
      data: storeSettings
    });
  } catch (error) {
    res.status(500).json({
      success: false,
      message: 'Error updating store settings',
      error: error.message
    });
  }
});

// Promotions and Discounts API endpoints

// Vouchers API (MySQL-backed)
function mapVoucherRow(r) {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    description: r.description,
    type: r.type,
    value: r.value,
    minPurchase: r.min_purchase,
    maxDiscount: r.max_discount,
    usageLimit: r.usage_limit,
    usedCount: r.used_count,
    startDate: r.start_date,
    endDate: r.end_date,
    isActive: !!r.is_active,
    createdAt: r.created_at
  };
}

app.get('/api/vouchers', requireAuth, async (req, res) => {
  try {
    // Filters & pagination
    const {
      q, // search in code/name/description
      type, // percentage | fixed_amount
      active, // '1' | '0' | 'true' | 'false'
      startDate, // ISO datetime
      endDate,   // ISO datetime
      sortBy = 'id', // id|code|name|value|used_count|start_date|end_date|is_active
      sortDir = 'desc', // asc|desc
      page,
      pageSize
    } = req.query;

    const where = [];
    const params = [];

    if (q) {
      where.push('(code LIKE ? OR name LIKE ? OR description LIKE ?)');
      params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    }
    if (type) {
      where.push('type = ?');
      params.push(type);
    }
    if (active !== undefined) {
      const val = (active === '1' || active === 'true') ? 1 : 0;
      where.push('is_active = ?');
      params.push(val);
    }
    if (startDate) {
      where.push('start_date >= ?');
      params.push(new Date(startDate));
    }
    if (endDate) {
      where.push('end_date <= ?');
      params.push(new Date(endDate));
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

    const allowedSort = new Set(['id','code','name','value','used_count','start_date','end_date','is_active']);
    const sortCol = allowedSort.has(String(sortBy)) ? sortBy : 'id';
    const sortDirection = (String(sortDir).toLowerCase() === 'asc') ? 'ASC' : 'DESC';

    // Pagination (optional)
    let limitSql = '';
    const meta = {};
    if (page && pageSize) {
      const p = Math.max(parseInt(page), 1);
      const ps = Math.min(Math.max(parseInt(pageSize), 1), 100);
      const offset = (p - 1) * ps;
      limitSql = `LIMIT ${ps} OFFSET ${offset}`;

      const countRows = await db.query(`SELECT COUNT(*) AS total FROM vouchers ${whereSql}`, params);
      const total = countRows[0]?.total || 0;
      meta.page = p;
      meta.pageSize = ps;
      meta.total = total;
      meta.totalPages = Math.max(Math.ceil(total / ps), 1);
    }

    const rows = await db.query(
      `SELECT * FROM vouchers ${whereSql} ORDER BY ${sortCol} ${sortDirection} ${limitSql}`,
      params
    );

    const data = rows.map(mapVoucherRow);
    res.json({ success: true, data, ...(meta.page ? { meta } : {}) });
  } catch (error) {
    console.error('GET /api/vouchers error:', error);
    res.status(500).json({ success: false, message: 'Error fetching vouchers', error: error.message });
  }
});

app.get('/api/vouchers/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const rows = await db.query(`SELECT * FROM vouchers WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Voucher not found' });
    res.json({ success: true, data: mapVoucherRow(rows[0]) });
  } catch (error) {
    console.error('GET /api/vouchers/:id error:', error);
    res.status(500).json({ success: false, message: 'Error fetching voucher', error: error.message });
  }
});

app.post('/api/vouchers', requireAuth, async (req, res) => {
  const conn = await db.getConnection();
  try {
    const { 
      code, name, description, type, value,
      minPurchase, maxDiscount, usageLimit,
      startDate, endDate, isActive
    } = req.body;

    // Duplicate code validation
    if (code) {
      const [dup] = await conn.execute(`SELECT id FROM vouchers WHERE code = ?`, [code]);
      if (dup[0]) {
        return res.status(400).json({ success: false, message: 'Voucher code already exists' });
      }
    }

    const [result] = await conn.execute(
      `INSERT INTO vouchers (code, name, description, type, value, min_purchase, max_discount, usage_limit, used_count, start_date, end_date, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?)`,
      [code, name, description || null, type, parseInt(value) || 0,
       minPurchase != null ? parseInt(minPurchase) : 0,
       maxDiscount != null ? parseInt(maxDiscount) : null,
       usageLimit != null ? parseInt(usageLimit) : null,
       startDate ? new Date(startDate) : new Date(),
       endDate ? new Date(endDate) : null,
       isActive !== undefined ? (isActive ? 1 : 0) : 1]
    );

    const insertedId = result.insertId;
    const rows = await conn.execute(`SELECT * FROM vouchers WHERE id = ?`, [insertedId]);
    const voucherRow = rows[0][0];
    res.json({ success: true, message: 'Voucher created successfully', data: mapVoucherRow(voucherRow) });
  } catch (error) {
    console.error('POST /api/vouchers error:', error);
    res.status(500).json({ success: false, message: 'Error creating voucher', error: error.message });
  } finally {
    conn.release();
  }
});

app.put('/api/vouchers/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const {
      code, name, description, type, value,
      minPurchase, maxDiscount, usageLimit, usedCount,
      startDate, endDate, isActive
    } = req.body;

    // Duplicate code validation on update
    if (code) {
      const rowsCode = await db.query(`SELECT id FROM vouchers WHERE code = ? AND id <> ?`, [code, id]);
      if (rowsCode.length) {
        return res.status(400).json({ success: false, message: 'Voucher code already exists' });
      }
    }

    await db.query(
      `UPDATE vouchers SET
         code = COALESCE(?, code),
         name = COALESCE(?, name),
         description = COALESCE(?, description),
         type = COALESCE(?, type),
         value = COALESCE(?, value),
         min_purchase = COALESCE(?, min_purchase),
         max_discount = COALESCE(?, max_discount),
         usage_limit = COALESCE(?, usage_limit),
         used_count = COALESCE(?, used_count),
         start_date = COALESCE(?, start_date),
         end_date = COALESCE(?, end_date),
         is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [
        code || null,
        name || null,
        description || null,
        type || null,
        value != null ? parseInt(value) : null,
        minPurchase != null ? parseInt(minPurchase) : null,
        maxDiscount != null ? parseInt(maxDiscount) : null,
        usageLimit != null ? parseInt(usageLimit) : null,
        usedCount != null ? parseInt(usedCount) : null,
        startDate ? new Date(startDate) : null,
        endDate ? new Date(endDate) : null,
        isActive != null ? (isActive ? 1 : 0) : null,
        id
      ]
    );

    const rows = await db.query(`SELECT * FROM vouchers WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Voucher not found' });
    res.json({ success: true, message: 'Voucher updated successfully', data: mapVoucherRow(rows[0]) });
  } catch (error) {
    console.error('PUT /api/vouchers/:id error:', error);
    res.status(500).json({ success: false, message: 'Error updating voucher', error: error.message });
  }
});

// ===== Product Discounts API =====
function mapProductDiscountRow(r) {
  return {
    id: r.id,
    productId: r.product_id,
    productName: r.product_name,
    discountType: r.discount_type,
    discountValue: r.discount_value,
    startDate: r.start_date,
    endDate: r.end_date,
    isActive: !!r.is_active,
    reason: r.reason,
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

app.get('/api/product-discounts', requireAuth, async (req, res) => {
  try {
    const rows = await db.query(`SELECT * FROM product_discounts ORDER BY id DESC`);
    res.json({ success: true, data: rows.map(mapProductDiscountRow) });
  } catch (error) {
    console.error('GET /api/product-discounts error:', error);
    res.status(500).json({ success: false, message: 'Error fetching product discounts', error: error.message });
  }
});

app.get('/api/product-discounts/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const rows = await db.query(`SELECT * FROM product_discounts WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Product discount not found' });
    res.json({ success: true, data: mapProductDiscountRow(rows[0]) });
  } catch (error) {
    console.error('GET /api/product-discounts/:id error:', error);
    res.status(500).json({ success: false, message: 'Error fetching product discount', error: error.message });
  }
});

app.post('/api/product-discounts', requireAuth, async (req, res) => {
  try {
    const { productId, discountType, discountValue, startDate, endDate = null, isActive = true, reason = null } = req.body;
    
    // Get product name
    const productRows = await db.query(`SELECT name FROM products WHERE id = ?`, [productId]);
    if (!productRows.length) {
      return res.status(400).json({ success: false, message: 'Product not found' });
    }
    const productName = productRows[0].name;
    
    const result = await db.query(
      `INSERT INTO product_discounts (product_id, product_name, discount_type, discount_value, start_date, end_date, is_active, reason)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [productId, productName, discountType, parseInt(discountValue), startDate, endDate, isActive ? 1 : 0, reason]
    );
    
    const insertedId = result.insertId;
    const rows = await db.query(`SELECT * FROM product_discounts WHERE id = ?`, [insertedId]);
    res.status(201).json({ success: true, message: 'Product discount created successfully', data: mapProductDiscountRow(rows[0]) });
  } catch (error) {
    console.error('POST /api/product-discounts error:', error);
    res.status(500).json({ success: false, message: 'Error creating product discount', error: error.message });
  }
});

app.put('/api/product-discounts/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { productId, discountType, discountValue, startDate, endDate = null, isActive, reason = null } = req.body;
    
    // Get product name if productId is provided
    let productName = null;
    if (productId) {
      const productRows = await db.query(`SELECT name FROM products WHERE id = ?`, [productId]);
      if (!productRows.length) {
        return res.status(400).json({ success: false, message: 'Product not found' });
      }
      productName = productRows[0].name;
    }
    
    await db.query(
      `UPDATE product_discounts SET
         product_id = COALESCE(?, product_id),
         product_name = COALESCE(?, product_name),
         discount_type = COALESCE(?, discount_type),
         discount_value = COALESCE(?, discount_value),
         start_date = COALESCE(?, start_date),
         end_date = ?,
         is_active = COALESCE(?, is_active),
         reason = COALESCE(?, reason),
         updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        productId || null,
        productName || null,
        discountType || null,
        discountValue != null ? parseInt(discountValue) : null,
        startDate || null,
        endDate,
        isActive != null ? (isActive ? 1 : 0) : null,
        reason || null,
        id
      ]
    );
    
    const rows = await db.query(`SELECT * FROM product_discounts WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Product discount not found' });
    res.json({ success: true, message: 'Product discount updated successfully', data: mapProductDiscountRow(rows[0]) });
  } catch (error) {
    console.error('PUT /api/product-discounts/:id error:', error);
    res.status(500).json({ success: false, message: 'Error updating product discount', error: error.message });
  }
});

app.delete('/api/product-discounts/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const rows = await db.query(`SELECT id FROM product_discounts WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Product discount not found' });
    await db.query(`DELETE FROM product_discounts WHERE id = ?`, [id]);
    res.json({ success: true, message: 'Product discount deleted successfully' });
  } catch (error) {
    console.error('DELETE /api/product-discounts/:id error:', error);
    res.status(500).json({ success: false, message: 'Error deleting product discount', error: error.message });
  }
});

// Test DB connection at startup (non-blocking) and ensure schema
(async () => {
  try {
    await db.query('SELECT 1');

    // Ensure all required tables exist (idempotent)
    async function ensureSchema() {
      // products
      await db.query(`
        CREATE TABLE IF NOT EXISTS products (
          id INT AUTO_INCREMENT PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          category VARCHAR(100) NOT NULL,
          regular_price INT NOT NULL,
          promo_price INT NULL,
          stock INT NOT NULL DEFAULT 0,
          status VARCHAR(50) NOT NULL DEFAULT 'active',
          description TEXT NULL,
          variants_json TEXT NULL,
          sold_count INT NOT NULL DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_category (category),
          INDEX idx_status (status)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // Ensure variants_json exists for older schemas
      try {
        const col = await db.query(`
          SELECT 1 FROM information_schema.columns 
          WHERE table_schema = DATABASE() AND table_name = 'products' AND column_name = 'variants_json'
        `);
        if (!col.length) {
          await db.query(`ALTER TABLE products ADD COLUMN variants_json TEXT NULL AFTER description`);
        }
      } catch (e) {
        console.warn('⚠️ Unable to ensure variants_json column:', e.message);
      }

      // product_images
      await db.query(`
        CREATE TABLE IF NOT EXISTS product_images (
          id INT AUTO_INCREMENT PRIMARY KEY,
          product_id INT NOT NULL,
          image_url VARCHAR(500) NOT NULL,
          sort_order INT DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          INDEX idx_pi_product (product_id),
          CONSTRAINT fk_pi_product FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // Normalize legacy schemas where PRIMARY KEY might be on product_id or id is not AUTO_INCREMENT
      try {
        // Pastikan kolom product_id bukan AUTO_INCREMENT
        await db.query('ALTER TABLE product_images MODIFY COLUMN product_id INT NOT NULL');
      } catch (e) {
        console.warn('⚠️ product_images MODIFY product_id (drop AUTO_INCREMENT if any):', e.message);
      }
      try {
        await db.query('ALTER TABLE product_images MODIFY COLUMN id INT NOT NULL');
      } catch (e) {
        console.warn('⚠️ product_images MODIFY id to INT NOT NULL (may already be INT):', e.message);
      }
      try {
        // Remove existing primary key if not on id
        await db.query('ALTER TABLE product_images DROP PRIMARY KEY');
      } catch (e) {
        console.warn('⚠️ product_images DROP PRIMARY KEY (may already be dropped):', e.message);
      }
      try {
        await db.query('ALTER TABLE product_images MODIFY COLUMN id INT NOT NULL AUTO_INCREMENT');
      } catch (e) {
        console.warn('⚠️ product_images MODIFY id AUTO_INCREMENT:', e.message);
      }
      try {
        await db.query('ALTER TABLE product_images ADD PRIMARY KEY (id)');
      } catch (e) {
        console.warn('⚠️ product_images ADD PRIMARY KEY(id) (may already exist):', e.message);
      }

      // Optional migration: move data from variants_json to product_variants if table empty for that product
      // Catatan: untuk menghindari warning yang membingungkan di startup,
      // jika terjadi error migrasi kita cukup diam (tidak menampilkan pesan di log).
      try {
        const rows = await db.query(`SELECT id, variants_json FROM products WHERE variants_json IS NOT NULL AND variants_json <> ''`);
        for (const r of rows) {
          const count = await db.query(`SELECT COUNT(*) AS c FROM product_variants WHERE product_id = ?`, [r.id]);
          if (count[0]?.c === 0) {
            let arr = [];
            try { arr = JSON.parse(r.variants_json || '[]'); } catch { arr = []; }
            if (Array.isArray(arr) && arr.length) {
              const values = arr
                .filter(v => v && (v.type || v.name))
                .map(v => [r.id, String(v.type || ''), String(v.name || ''), Number.isFinite(+v.stock) ? parseInt(v.stock) : 0]);
              if (values.length) {
                await db.query(`INSERT INTO product_variants (product_id, type, name, stock) VALUES ?`, [values]);
              }
            }
          }
        }
      } catch (_ignoreMigErr) {
        // sengaja di-silent, tidak mengganggu startup
      }

      // customers
      await db.query(`
        CREATE TABLE IF NOT EXISTS customers (
          id INT AUTO_INCREMENT PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          email VARCHAR(255) NOT NULL,
          phone VARCHAR(50) NULL,
          address VARCHAR(255) NULL,
          total_orders INT NOT NULL DEFAULT 0,
          total_spent BIGINT NOT NULL DEFAULT 0,
          status VARCHAR(50) NOT NULL DEFAULT 'active',
          joined_date DATE NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // orders
      await db.query(`
        CREATE TABLE IF NOT EXISTS orders (
          id INT AUTO_INCREMENT PRIMARY KEY,
          customer_name VARCHAR(255) NOT NULL,
          customer_email VARCHAR(255) NULL,
          shipping_address VARCHAR(255) NULL,
          tracking_number VARCHAR(100) NULL,
          total_amount INT NOT NULL DEFAULT 0,
          status VARCHAR(50) NOT NULL DEFAULT 'pending',
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_status (status),
          INDEX idx_created_at (created_at)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // Defensive columns for orders
      await db.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS shipping_address VARCHAR(255) NULL`);
      await db.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS tracking_number VARCHAR(100) NULL`);

      // order_items
      await db.query(`
        CREATE TABLE IF NOT EXISTS order_items (
          id INT AUTO_INCREMENT PRIMARY KEY,
          order_id INT NOT NULL,
          product_id INT NULL,
          product_name VARCHAR(255) NOT NULL,
          quantity INT NOT NULL DEFAULT 1,
          price INT NOT NULL DEFAULT 0,
          FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
          INDEX idx_order (order_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // vouchers
      await db.query(`
        CREATE TABLE IF NOT EXISTS vouchers (
          id INT AUTO_INCREMENT PRIMARY KEY,
          code VARCHAR(100) UNIQUE,
          name VARCHAR(255) NOT NULL,
          description TEXT NULL,
          type ENUM('percentage','fixed_amount') NOT NULL,
          value INT NOT NULL DEFAULT 0,
          min_purchase INT NOT NULL DEFAULT 0,
          max_discount INT NULL,
          usage_limit INT NULL,
          used_count INT NOT NULL DEFAULT 0,
          start_date DATETIME NOT NULL,
          end_date DATETIME NULL,
          is_active TINYINT(1) NOT NULL DEFAULT 1,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_active (is_active),
          INDEX idx_start_end (start_date, end_date)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // product_discounts
      await db.query(`
        CREATE TABLE IF NOT EXISTS product_discounts (
          id INT AUTO_INCREMENT PRIMARY KEY,
          product_id INT NOT NULL,
          product_name VARCHAR(255) NOT NULL,
          discount_type ENUM('percentage','fixed_amount') NOT NULL,
          discount_value INT NOT NULL DEFAULT 0,
          start_date DATETIME NOT NULL,
          end_date DATETIME NULL,
          is_active TINYINT(1) NOT NULL DEFAULT 1,
          reason VARCHAR(255) NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_pd_product (product_id),
          INDEX idx_pd_active (is_active)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // flash_sales - Enhanced for time-based sales with limited stock
      await db.query(`
        CREATE TABLE IF NOT EXISTS flash_sales (
          id INT AUTO_INCREMENT PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          description TEXT NULL,
          discount_percentage INT NOT NULL DEFAULT 0,
          start_date DATE NOT NULL,
          end_date DATE NULL,
          start_time TIME NOT NULL DEFAULT '00:00:00',
          end_time TIME NOT NULL DEFAULT '23:59:59',
          total_stock INT NOT NULL DEFAULT 0,
          remaining_stock INT NOT NULL DEFAULT 0,
          max_quantity_per_user INT NOT NULL DEFAULT 1,
          is_active TINYINT(1) NOT NULL DEFAULT 1,
          auto_apply TINYINT(1) NOT NULL DEFAULT 1,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_flash_active (is_active),
          INDEX idx_flash_dates (start_date, end_date),
          INDEX idx_flash_times (start_time, end_time)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // flash_sale_products (relation table) - Enhanced with original and flash prices
      await db.query(`
        CREATE TABLE IF NOT EXISTS flash_sale_products (
          id INT AUTO_INCREMENT PRIMARY KEY,
          flash_sale_id INT NOT NULL,
          product_id INT NOT NULL,
          original_price DECIMAL(15,2) NOT NULL,
          flash_price DECIMAL(15,2) NOT NULL,
          stock_allocated INT NOT NULL DEFAULT 0,
          stock_sold INT NOT NULL DEFAULT 0,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (flash_sale_id) REFERENCES flash_sales(id) ON DELETE CASCADE,
          FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
          INDEX idx_fsp_fs (flash_sale_id),
          INDEX idx_fsp_product (product_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // flash_sale_purchases - Track user purchases to enforce limits
      await db.query(`
        CREATE TABLE IF NOT EXISTS flash_sale_purchases (
          id INT AUTO_INCREMENT PRIMARY KEY,
          flash_sale_id INT NOT NULL,
          user_id VARCHAR(100) NOT NULL,
          product_id INT NOT NULL,
          quantity INT NOT NULL DEFAULT 1,
          purchase_price DECIMAL(15,2) NOT NULL,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (flash_sale_id) REFERENCES flash_sales(id) ON DELETE CASCADE,
          FOREIGN KEY (product_id) REFERENCES products(id) ON DELETE CASCADE,
          INDEX idx_fsp_user (user_id),
          INDEX idx_fsp_flash (flash_sale_id),
          INDEX idx_fsp_product (product_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // free_shipping_promotions - Enhanced for gratis ongkir
      await db.query(`
        CREATE TABLE IF NOT EXISTS free_shipping_promotions (
          id INT AUTO_INCREMENT PRIMARY KEY,
          name VARCHAR(255) NOT NULL,
          description TEXT NULL,
          min_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
          max_discount DECIMAL(15,2) NOT NULL DEFAULT 0,
          coverage_area VARCHAR(100) NOT NULL DEFAULT 'all',
          usage_limit INT NULL,
          usage_count INT NOT NULL DEFAULT 0,
          start_date DATE NOT NULL,
          end_date DATE NULL,
          is_active TINYINT(1) NOT NULL DEFAULT 1,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_fsf_active (is_active),
          INDEX idx_fsf_dates (start_date, end_date)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // product_vouchers - Voucher khusus untuk produk/kategori tertentu
      await db.query(`
        CREATE TABLE IF NOT EXISTS product_vouchers (
          id INT AUTO_INCREMENT PRIMARY KEY,
          code VARCHAR(50) NOT NULL UNIQUE,
          name VARCHAR(255) NOT NULL,
          description TEXT NULL,
          type ENUM('percentage', 'fixed_amount') NOT NULL,
          value DECIMAL(15,2) NOT NULL,
          max_discount DECIMAL(15,2) NULL,
          target_type ENUM('category', 'product') NOT NULL,
          target_id INT NOT NULL,
          min_purchase DECIMAL(15,2) NOT NULL DEFAULT 0,
          usage_limit INT NULL,
          usage_count INT NOT NULL DEFAULT 0,
          user_limit INT NOT NULL DEFAULT 1,
          start_date DATE NOT NULL,
          end_date DATE NULL,
          is_active TINYINT(1) NOT NULL DEFAULT 1,
          created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
          INDEX idx_pv_code (code),
          INDEX idx_pv_active (is_active),
          INDEX idx_pv_target (target_type, target_id),
          INDEX idx_pv_dates (start_date, end_date)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);

      // product_voucher_usage - Track penggunaan voucher per user
      await db.query(`
        CREATE TABLE IF NOT EXISTS product_voucher_usage (
          id INT AUTO_INCREMENT PRIMARY KEY,
          voucher_id INT NOT NULL,
          user_id VARCHAR(100) NOT NULL,
          order_id VARCHAR(100) NULL,
          discount_amount DECIMAL(15,2) NOT NULL,
          used_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
          FOREIGN KEY (voucher_id) REFERENCES product_vouchers(id) ON DELETE CASCADE,
          INDEX idx_pvu_voucher (voucher_id),
          INDEX idx_pvu_user (user_id)
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4;
      `);
    }

    await ensureSchema();
    console.log('✅ MySQL connection OK (schema ensured)');
  } catch (err) {
    console.error('❌ MySQL connection FAILED:', err.message);
  }
})();

// ===== Promotions: Flash Sales & Free Shipping (MySQL-backed) =====
function mapFlashSaleRow(r) {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    discountPercentage: r.discount_percentage,
    startDate: r.start_date,
    endDate: r.end_date,
    startTime: r.start_time,
    endTime: r.end_time,
    totalStock: r.total_stock,
    remainingStock: r.remaining_stock,
    maxQuantityPerUser: r.max_quantity_per_user,
    isActive: Boolean(r.is_active),
    autoApply: Boolean(r.auto_apply),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

function mapFreeShippingRow(r) {
  return {
    id: r.id,
    name: r.name,
    description: r.description,
    minAmount: r.min_amount,
    maxDiscount: r.max_discount,
    coverageArea: r.coverage_area,
    usageLimit: r.usage_limit,
    usageCount: r.usage_count,
    startDate: r.start_date,
    endDate: r.end_date,
    isActive: Boolean(r.is_active),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

function mapProductVoucherRow(r) {
  return {
    id: r.id,
    code: r.code,
    name: r.name,
    description: r.description,
    type: r.type,
    value: r.value,
    maxDiscount: r.max_discount,
    targetType: r.target_type,
    targetId: r.target_id,
    minPurchase: r.min_purchase,
    usageLimit: r.usage_limit,
    usageCount: r.usage_count,
    userLimit: r.user_limit,
    startDate: r.start_date,
    endDate: r.end_date,
    isActive: Boolean(r.is_active),
    createdAt: r.created_at,
    updatedAt: r.updated_at
  };
}

// Flash Sales
app.get('/api/flash-sales', requireAuth, async (req, res) => {
  try {
    const rows = await db.query(`SELECT * FROM flash_sales ORDER BY id DESC`);
    res.json(rows.map(mapFlashSaleRow));
  } catch (err) {
    console.error('GET /api/flash-sales error:', err);
    res.status(500).json({ success: false, message: 'Error fetching flash sales', error: err.message });
  }
});

app.get('/api/flash-sales/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const rows = await db.query(`SELECT * FROM flash_sales WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Flash sale not found' });
    res.json({ success: true, data: mapFlashSaleRow(rows[0]) });
  } catch (err) {
    console.error('GET /api/flash-sales/:id error:', err);
    res.status(500).json({ success: false, message: 'Error fetching flash sale', error: err.message });
  }
});

app.post('/api/flash-sales', requireAuth, async (req, res) => {
  try {
    const { 
      name, 
      description, 
      discountPercentage, 
      startDate, 
      endDate = null, 
      startTime = '00:00:00',
      endTime = '23:59:59',
      totalStock = 0,
      maxQuantityPerUser = 1,
      isActive = true,
      autoApply = true
    } = req.body || {};

    // Normalize helpers
    const toSqlDate = (v) => {
      if (!v) return null;
      const s = String(v).trim();
      if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
      if (/^\d{1,2}\/\d{1,2}\/\d{4}$/.test(s)) {
        const [a,b,c] = s.split('/');
        // Assume locale input: if first > 12 then it's DD/MM/YYYY else MM/DD/YYYY
        const mm = parseInt(a,10) > 12 ? b.padStart(2,'0') : a.padStart(2,'0');
        const dd = parseInt(a,10) > 12 ? a.padStart(2,'0') : b.padStart(2,'0');
        return `${c}-${mm}-${dd}`;
      }
      try { return new Date(s).toISOString().slice(0,10); } catch (_) { return null; }
    };
    const toSqlTime = (v, fallback) => {
      if (!v) return fallback || '00:00:00';
      let s = String(v).trim();
      const ampm = s.match(/(am|pm)$/i);
      if (ampm) {
        s = s.replace(/\s?(am|pm)/ig, '');
        let [h,m] = s.split(':').map(x=>parseInt(x,10));
        if (/pm/i.test(ampm[0]) && h < 12) h += 12;
        if (/am/i.test(ampm[0]) && h === 12) h = 0;
        return `${String(h).padStart(2,'0')}:${String(m||0).padStart(2,'0')}:00`;
      }
      if (/^\d{2}:\d{2}:\d{2}$/.test(s)) return s;
      if (/^\d{2}:\d{2}$/.test(s)) return `${s}:00`;
      return fallback || '00:00:00';
    };

    const sqlStartDate = toSqlDate(startDate);
    const sqlEndDate = endDate ? toSqlDate(endDate) : null;
    const sqlStartTime = toSqlTime(startTime, '00:00:00');
    const sqlEndTime = toSqlTime(endTime, '23:59:59');
    const pct = parseInt(discountPercentage || 0, 10) || 0;
    const stock = parseInt(totalStock || 0, 10) || 0;
    const perUser = parseInt(maxQuantityPerUser || 1, 10) || 1;
    const active = (isActive === false || String(isActive) === '0') ? 0 : 1;
    const auto = (autoApply === false || String(autoApply) === '0') ? 0 : 1;

    if (!name || !sqlStartDate) {
      return res.status(400).json({ success: false, message: 'Name dan Start Date wajib diisi' });
    }

    const result = await db.query(
      `INSERT INTO flash_sales (name, description, discount_percentage, start_date, end_date, start_time, end_time, total_stock, remaining_stock, max_quantity_per_user, is_active, auto_apply)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, description || null, pct, sqlStartDate, sqlEndDate, sqlStartTime, sqlEndTime, stock, stock, perUser, active, auto]
    );
    const id = result.insertId;
    const row = await db.query(`SELECT * FROM flash_sales WHERE id = ?`, [id]);
    res.status(201).json({ success: true, message: 'Flash sale created', data: mapFlashSaleRow(row[0]) });
  } catch (err) {
    console.error('POST /api/flash-sales error:', err, ' body:', req.body);
    res.status(500).json({ success: false, message: 'Error creating flash sale', error: err.message });
  }
});

// Get active flash sales (for automatic price application)
app.get('/api/flash-sales/active', async (req, res) => {
  try {
    const now = new Date();
    const currentDate = now.toISOString().split('T')[0]; // YYYY-MM-DD
    const currentTime = now.toTimeString().split(' ')[0]; // HH:MM:SS
    
    const activeFlashSales = await db.query(`
      SELECT fs.*, 
             fsp.product_id, 
             fsp.original_price, 
             fsp.flash_price,
             fsp.stock_allocated,
             fsp.stock_sold
      FROM flash_sales fs
      JOIN flash_sale_products fsp ON fs.id = fsp.flash_sale_id
      WHERE fs.is_active = 1 
        AND fs.auto_apply = 1
        AND fs.remaining_stock > 0
        AND (fs.start_date <= ? AND (fs.end_date IS NULL OR fs.end_date >= ?))
        AND (fs.start_time <= ? AND fs.end_time >= ?)
    `, [currentDate, currentDate, currentTime, currentTime]);
    
    res.json({ 
      success: true, 
      data: activeFlashSales,
      currentTime: now.toISOString()
    });
  } catch (err) {
    console.error('GET /api/flash-sales/active error:', err);
    res.status(500).json({ success: false, message: 'Error fetching active flash sales', error: err.message });
  }
});

// Add products to flash sale
app.post('/api/flash-sales/:id/products', requireAuth, async (req, res) => {
  try {
    const flashSaleId = parseInt(req.params.id);
    const { products } = req.body; // Array of {productId, originalPrice, flashPrice, stockAllocated}
    
    // Check if flash sale exists
    const flashSale = await db.query(`SELECT * FROM flash_sales WHERE id = ?`, [flashSaleId]);
    if (!flashSale.length) {
      return res.status(404).json({ success: false, message: 'Flash sale not found' });
    }
    
    // Insert products
    const insertPromises = products.map(product => 
      db.query(
        `INSERT INTO flash_sale_products (flash_sale_id, product_id, original_price, flash_price, stock_allocated) 
         VALUES (?, ?, ?, ?, ?)`,
        [flashSaleId, product.productId, product.originalPrice, product.flashPrice, product.stockAllocated || 0]
      )
    );
    
    await Promise.all(insertPromises);
    
    res.json({ success: true, message: 'Products added to flash sale' });
  } catch (err) {
    console.error('POST /api/flash-sales/:id/products error:', err);
    res.status(500).json({ success: false, message: 'Error adding products to flash sale', error: err.message });
  }
});

app.put('/api/flash-sales/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { name, description, discountPercentage, startDate, endDate = null, isActive } = req.body;
    await db.query(
      `UPDATE flash_sales SET 
          name = COALESCE(?, name),
          description = COALESCE(?, description),
          discount_percentage = COALESCE(?, discount_percentage),
          start_date = COALESCE(?, start_date),
          end_date = ?,
          is_active = COALESCE(?, is_active),
          updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [name || null, description || null, discountPercentage != null ? parseInt(discountPercentage) : null,
       startDate || null, endDate, (isActive === undefined ? null : (isActive ? 1 : 0)), id]
    );
    const rows = await db.query(`SELECT * FROM flash_sales WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Flash sale not found' });
    res.json({ success: true, message: 'Flash sale updated', data: mapFlashSaleRow(rows[0]) });
  } catch (err) {
    console.error('PUT /api/flash-sales/:id error:', err);
    res.status(500).json({ success: false, message: 'Error updating flash sale', error: err.message });
  }
});

app.delete('/api/flash-sales/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const rows = await db.query(`SELECT id FROM flash_sales WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Flash sale not found' });
    await db.query(`DELETE FROM flash_sales WHERE id = ?`, [id]);
    res.json({ success: true, message: 'Flash sale deleted' });
  } catch (err) {
    console.error('DELETE /api/flash-sales/:id error:', err);
    res.status(500).json({ success: false, message: 'Error deleting flash sale', error: err.message });
  }
});

// Free Shipping Promotions
app.get('/api/free-shipping', requireAuth, async (req, res) => {
  try {
    const rows = await db.query(`SELECT * FROM free_shipping_promotions ORDER BY id DESC`);
    res.json(rows.map(mapFreeShippingRow));
  } catch (err) {
    console.error('GET /api/free-shipping error:', err);
    res.status(500).json({ success: false, message: 'Error fetching free shipping', error: err.message });
  }
});

app.get('/api/free-shipping/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const rows = await db.query(`SELECT * FROM free_shipping_promotions WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Free shipping promo not found' });
    res.json({ success: true, data: mapFreeShippingRow(rows[0]) });
  } catch (err) {
    console.error('GET /api/free-shipping/:id error:', err);
    res.status(500).json({ success: false, message: 'Error fetching free shipping promo', error: err.message });
  }
});

app.post('/api/free-shipping', requireAuth, async (req, res) => {
  try {
    const { 
      name, 
      description, 
      minAmount, 
      maxDiscount, 
      coverageArea = 'all', 
      usageLimit = null, 
      startDate, 
      endDate = null, 
      isActive = true 
    } = req.body;
    
    const result = await db.query(
      `INSERT INTO free_shipping_promotions (name, description, min_amount, max_discount, coverage_area, usage_limit, start_date, end_date, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [name, description || null, parseFloat(minAmount), parseFloat(maxDiscount), coverageArea, usageLimit, startDate, endDate, isActive ? 1 : 0]
    );
    const id = result.insertId;
    const row = await db.query(`SELECT * FROM free_shipping_promotions WHERE id = ?`, [id]);
    res.status(201).json({ success: true, message: 'Free shipping promo created', data: mapFreeShippingRow(row[0]) });
  } catch (err) {
    console.error('POST /api/free-shipping error:', err);
    res.status(500).json({ success: false, message: 'Error creating free shipping promo', error: err.message });
  }
});

app.put('/api/free-shipping/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { name, description, minAmount = null, startDate, endDate = null, isActive } = req.body;
    await db.query(
      `UPDATE free_shipping_promotions SET 
          name = COALESCE(?, name),
          description = COALESCE(?, description),
          min_amount = ?,
          start_date = COALESCE(?, start_date),
          end_date = ?,
          is_active = COALESCE(?, is_active),
          updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [name || null, description || null, (minAmount !== null && minAmount !== undefined) ? parseInt(minAmount) : null,
       startDate || null, endDate, (isActive === undefined ? null : (isActive ? 1 : 0)), id]
    );
    const rows = await db.query(`SELECT * FROM free_shipping_promotions WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Free shipping promo not found' });
    res.json({ success: true, message: 'Free shipping promo updated', data: mapFreeShippingRow(rows[0]) });
  } catch (err) {
    console.error('PUT /api/free-shipping/:id error:', err);
    res.status(500).json({ success: false, message: 'Error updating free shipping promo', error: err.message });
  }
});

app.delete('/api/free-shipping/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const rows = await db.query(`SELECT id FROM free_shipping_promotions WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Free shipping promo not found' });
    await db.query(`DELETE FROM free_shipping_promotions WHERE id = ?`, [id]);
    res.json({ success: true, message: 'Free shipping promo deleted' });
  } catch (err) {
    console.error('DELETE /api/free-shipping/:id error:', err);
    res.status(500).json({ success: false, message: 'Error deleting free shipping promo', error: err.message });
  }
});

// ===== PRODUCT VOUCHERS API ENDPOINTS =====

// Get all product vouchers
app.get('/api/product-vouchers', requireAuth, async (req, res) => {
  try {
    const rows = await db.query(`
      SELECT pv.*, 
             CASE 
               WHEN pv.target_type = 'category' THEN c.name
               WHEN pv.target_type = 'product' THEN p.name
               ELSE 'Unknown'
             END as target_name
      FROM product_vouchers pv
      LEFT JOIN categories c ON pv.target_type = 'category' AND pv.target_id = c.id
      LEFT JOIN products p ON pv.target_type = 'product' AND pv.target_id = p.id
      ORDER BY pv.id DESC
    `);
    
    const vouchers = rows.map(row => ({
      ...mapProductVoucherRow(row),
      targetName: row.target_name
    }));
    
    res.json({ success: true, data: vouchers });
  } catch (err) {
    console.error('GET /api/product-vouchers error:', err);
    res.status(500).json({ success: false, message: 'Error fetching product vouchers', error: err.message });
  }
});

// Get single product voucher
app.get('/api/product-vouchers/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const rows = await db.query(`SELECT * FROM product_vouchers WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Product voucher not found' });
    res.json({ success: true, data: mapProductVoucherRow(rows[0]) });
  } catch (err) {
    console.error('GET /api/product-vouchers/:id error:', err);
    res.status(500).json({ success: false, message: 'Error fetching product voucher', error: err.message });
  }
});

// Create product voucher
app.post('/api/product-vouchers', requireAuth, async (req, res) => {
  try {
    const { 
      code, 
      name, 
      description, 
      type, 
      value, 
      maxDiscount = null, 
      targetType, 
      targetId, 
      minPurchase = 0, 
      usageLimit = null, 
      userLimit = 1, 
      startDate, 
      endDate = null, 
      isActive = true 
    } = req.body;
    
    // Check if code already exists
    const existingCode = await db.query(`SELECT id FROM product_vouchers WHERE code = ?`, [code.toUpperCase()]);
    if (existingCode.length > 0) {
      return res.status(400).json({ success: false, message: 'Voucher code already exists' });
    }
    
    const result = await db.query(
      `INSERT INTO product_vouchers (code, name, description, type, value, max_discount, target_type, target_id, min_purchase, usage_limit, user_limit, start_date, end_date, is_active)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [code.toUpperCase(), name, description || null, type, parseFloat(value), maxDiscount ? parseFloat(maxDiscount) : null, targetType, parseInt(targetId), parseFloat(minPurchase), usageLimit, parseInt(userLimit), startDate, endDate, isActive ? 1 : 0]
    );
    
    const id = result.insertId;
    const row = await db.query(`SELECT * FROM product_vouchers WHERE id = ?`, [id]);
    res.status(201).json({ success: true, message: 'Product voucher created', data: mapProductVoucherRow(row[0]) });
  } catch (err) {
    console.error('POST /api/product-vouchers error:', err);
    res.status(500).json({ success: false, message: 'Error creating product voucher', error: err.message });
  }
});

// Update product voucher
app.put('/api/product-vouchers/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const { 
      code, 
      name, 
      description, 
      type, 
      value, 
      maxDiscount, 
      targetType, 
      targetId, 
      minPurchase, 
      usageLimit, 
      userLimit, 
      startDate, 
      endDate, 
      isActive 
    } = req.body;
    
    // Check if code already exists for other vouchers
    if (code) {
      const existingCode = await db.query(`SELECT id FROM product_vouchers WHERE code = ? AND id != ?`, [code.toUpperCase(), id]);
      if (existingCode.length > 0) {
        return res.status(400).json({ success: false, message: 'Voucher code already exists' });
      }
    }
    
    await db.query(
      `UPDATE product_vouchers SET 
          code = COALESCE(?, code),
          name = COALESCE(?, name),
          description = COALESCE(?, description),
          type = COALESCE(?, type),
          value = COALESCE(?, value),
          max_discount = ?,
          target_type = COALESCE(?, target_type),
          target_id = COALESCE(?, target_id),
          min_purchase = COALESCE(?, min_purchase),
          usage_limit = ?,
          user_limit = COALESCE(?, user_limit),
          start_date = COALESCE(?, start_date),
          end_date = ?,
          is_active = COALESCE(?, is_active),
          updated_at = CURRENT_TIMESTAMP
       WHERE id = ?`,
      [
        code ? code.toUpperCase() : null, name || null, description, type || null, 
        value ? parseFloat(value) : null, maxDiscount ? parseFloat(maxDiscount) : null, 
        targetType || null, targetId ? parseInt(targetId) : null, 
        minPurchase ? parseFloat(minPurchase) : null, usageLimit, 
        userLimit ? parseInt(userLimit) : null, startDate || null, endDate, 
        isActive !== undefined ? (isActive ? 1 : 0) : null, id
      ]
    );
    
    const rows = await db.query(`SELECT * FROM product_vouchers WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Product voucher not found' });
    res.json({ success: true, message: 'Product voucher updated', data: mapProductVoucherRow(rows[0]) });
  } catch (err) {
    console.error('PUT /api/product-vouchers/:id error:', err);
    res.status(500).json({ success: false, message: 'Error updating product voucher', error: err.message });
  }
});

// Delete product voucher
app.delete('/api/product-vouchers/:id', requireAuth, async (req, res) => {
  try {
    const id = parseInt(req.params.id);
    const rows = await db.query(`SELECT id FROM product_vouchers WHERE id = ?`, [id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Product voucher not found' });
    await db.query(`DELETE FROM product_vouchers WHERE id = ?`, [id]);
    res.json({ success: true, message: 'Product voucher deleted' });
  } catch (err) {
    console.error('DELETE /api/product-vouchers/:id error:', err);
    res.status(500).json({ success: false, message: 'Error deleting product voucher', error: err.message });
  }
});

// Validate product voucher (for frontend use)
app.post('/api/product-vouchers/validate', async (req, res) => {
  try {
    const { code, targetType, targetId, orderAmount } = req.body;
    
    const rows = await db.query(`
      SELECT * FROM product_vouchers 
      WHERE code = ? AND is_active = 1 
      AND (start_date <= CURDATE() AND (end_date IS NULL OR end_date >= CURDATE()))
    `, [code.toUpperCase()]);
    
    if (!rows.length) {
      return res.json({ success: false, message: 'Invalid or expired voucher code' });
    }
    
    const voucher = rows[0];
    
    // Check target match
    if (voucher.target_type !== targetType || voucher.target_id !== parseInt(targetId)) {
      return res.json({ success: false, message: 'Voucher not applicable for this item' });
    }
    
    // Check minimum purchase
    if (orderAmount < voucher.min_purchase) {
      return res.json({ 
        success: false, 
        message: `Minimum purchase Rp ${voucher.min_purchase.toLocaleString()} required` 
      });
    }
    
    // Calculate discount
    let discountAmount = 0;
    if (voucher.type === 'percentage') {
      discountAmount = (orderAmount * voucher.value) / 100;
      if (voucher.max_discount && discountAmount > voucher.max_discount) {
        discountAmount = voucher.max_discount;
      }
    } else {
      discountAmount = voucher.value;
    }
    
    res.json({ 
      success: true, 
      voucher: mapProductVoucherRow(voucher),
      discountAmount: discountAmount
    });
  } catch (err) {
    console.error('POST /api/product-vouchers/validate error:', err);
    res.status(500).json({ success: false, message: 'Error validating voucher', error: err.message });
  }
});

// Basic endpoints to prevent 404 errors
app.get('/api/orders', requireAuth, async (req, res) => {
  try {
    const { customer_email, status, limit } = req.query;
    const where = [];
    const params = [];
    if (customer_email) { where.push('customer_email = ?'); params.push(String(customer_email)); }
    if (status) { where.push('status = ?'); params.push(String(status)); }
    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const lim = Math.min(parseInt(limit || '50', 10) || 50, 200);
    const rows = await db.query(`SELECT * FROM orders ${whereSql} ORDER BY id DESC LIMIT ${lim}`, params);
    res.json({ success: true, data: rows });
  } catch (error) {
    console.error('GET /api/orders error:', error);
    res.json({ success: true, data: [] }); // Return empty array instead of error
  }
});

// Create order with items
app.post('/api/orders', requireAuth, async (req, res) => {
  const conn = await db.getConnection();
  try {
    const {
      customerName,
      customerEmail,
      shippingAddress,
      trackingNumber,
      totalAmount,
      status,
      items
    } = req.body || {};

    if (!customerName || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({ success: false, message: 'Invalid payload' });
    }

    // Map mobile statuses to admin DB enum
    const statusMap = { delivered: 'completed' };
    const dbStatus = statusMap[status] || status || 'pending';

    await conn.beginTransaction();
    const [{ insertId }] = await conn.query(
      `INSERT INTO orders (customer_id, customer_name, customer_email, shipping_address, tracking_number, status, total_amount, created_at)
       VALUES (NULL, ?, ?, ?, ?, ?, ?, NOW())`,
      [customerName, customerEmail || null, shippingAddress || null, trackingNumber || null, dbStatus, Math.round(Number(totalAmount) || 0)]
    );

    for (const it of items) {
      await conn.query(
        `INSERT INTO order_items (order_id, product_id, product_name, quantity, price)
         VALUES (?, ?, ?, ?, ?)`,
        [
          insertId,
          it.productId || null,
          it.productName || 'Unknown',
          parseInt(it.quantity || 1, 10),
          Math.round(Number(it.price) || 0)
        ]
      );
    }

    await conn.commit();
    res.json({ success: true, id: insertId });
  } catch (error) {
    try { await conn.rollback(); } catch (_) {}
    console.error('POST /api/orders error:', error);
    res.status(500).json({ success: false, message: 'Failed to create order' });
  } finally {
    conn.release();
  }
});

app.get('/api/customers', requireAuth, async (req, res) => {
  try {
    const { status, q } = req.query;
    const where = [];
    const params = [];
    if (status) { where.push('status = ?'); params.push(status); }
    if (q) { where.push('(name LIKE ? OR email LIKE ?)'); params.push(`%${q}%`, `%${q}%`); }
    const whereSql = where.length ? 'WHERE ' + where.join(' AND ') : '';
    let rows = await db.query(`SELECT * FROM customers ${whereSql} ORDER BY id DESC LIMIT 200`, params);

    // Fallback: if no customers rows, synthesize from users table so admin can still see and approve
    if (!rows || rows.length === 0) {
      try {
        let synth = await db.query(`
          SELECT 
            NULL AS id,
            u.name AS name,
            u.email AS email,
            NULL AS phone,
            NULL AS address,
            CASE WHEN COALESCE(u.is_active,0)=1 THEN 'active' ELSE 'inactive' END AS status,
            COALESCE(u.created_at, NOW()) AS created_at,
            COALESCE(u.updated_at, NOW()) AS updated_at
          FROM users u
          LEFT JOIN customers c ON c.email = u.email
          WHERE c.email IS NULL AND (u.role_id IS NULL OR u.role_id = 0)
          ORDER BY u.id DESC
          LIMIT 200
        `);
        // Apply filters in-memory if provided
        if (Array.isArray(synth)) {
          if (status) synth = synth.filter(r => r.status === status);
          if (q) {
            const ql = String(q).toLowerCase();
            synth = synth.filter(r => (r.name||'').toLowerCase().includes(ql) || (r.email||'').toLowerCase().includes(ql));
          }
          rows = synth;
        }
        console.log('📒 Synthesized customers from users:', rows.length);
      } catch (e) {
        console.warn('⚠️ Synth customers fallback failed:', e.message);
      }
    }

    console.log('📒 /api/customers result count:', rows?.length || 0, 'filters:', { status, q });
    res.json({ success: true, data: rows || [] });
  } catch (error) {
    console.error('GET /api/customers error:', error);
    res.json({ success: true, data: [] }); // Return empty array instead of error
  }
});

// Pending customers count (inactive)
app.get('/api/customers/pending/count', requireAuth, async (req, res) => {
  try {
    const rows = await db.query(`SELECT COUNT(*) AS cnt FROM customers WHERE status = 'inactive'`);
    res.json({ success: true, count: rows?.[0]?.cnt ?? 0 });
  } catch (error) {
    console.error('GET /api/customers/pending/count error:', error);
    res.json({ success: true, count: 0 });
  }
});

// Update customer status
app.put('/api/customers/:id/status', requireAuth, async (req, res) => {
  try {
    const customerId = parseInt(req.params.id);
    const { status } = req.body;
    
    // Validate status
    const validStatuses = ['active', 'inactive', 'banned'];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status. Must be one of: active, inactive, banned'
      });
    }
    
    // Update customer status
    const result = await db.query(
      'UPDATE customers SET status = ? WHERE id = ?',
      [status, customerId]
    );

    // Sync users.is_active based on customer status (link by email)
    try {
      const custRows = await db.query('SELECT email FROM customers WHERE id = ? LIMIT 1', [customerId]);
      if (custRows.length && custRows[0].email) {
        const activeVal = status === 'active' ? 1 : 0;
        await db.query('UPDATE users SET is_active = ? WHERE email = ?', [activeVal, custRows[0].email]);
      }
    } catch (e) {
      console.warn('User activation sync skipped:', e.message);
    }
    
    if (result.affectedRows === 0) {
      return res.status(404).json({
        success: false,
        message: 'Customer not found'
      });
    }
    
    res.json({
      success: true,
      message: `Customer status updated to ${status}`,
      data: { id: customerId, status }
    });
    
  } catch (error) {
    console.error('PUT /api/customers/:id/status error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating customer status',
      error: error.message
    });
  }
});

// ===== CATEGORIES API ENDPOINTS =====

// Test endpoint for categories (no auth required for testing)
app.get('/api/categories/test', (req, res) => {
    console.log('Categories test endpoint called');
    res.json({ 
        success: true, 
        message: 'Categories API is working',
        timestamp: new Date().toISOString()
    });
});

// Check auth status for debugging
app.get('/api/auth/status', (req, res) => {
    const authHeader = req.headers['authorization'];
    const token = authHeader && authHeader.split(' ')[1];
    
    if (!token) {
        return res.json({ 
            success: false, 
            message: 'No token provided',
            authenticated: false
        });
    }
    
    const session = activeSessions.get(token);
    if (!session || session.expires < Date.now()) {
        return res.json({ 
            success: false, 
            message: 'Invalid or expired token',
            authenticated: false
        });
    }
    
    res.json({ 
        success: true, 
        message: 'User is authenticated',
        authenticated: true,
        user: session.user
    });
});

// Initialize categories table if not exists (MUST be before general /api/categories routes)
app.post('/api/categories/init', requireAuth, async (req, res) => {
    try {
        console.log('Initializing categories table...');
        
        // Create categories table without foreign key first
        await db.query(`
            CREATE TABLE IF NOT EXISTS categories (
                id INT AUTO_INCREMENT PRIMARY KEY,
                name VARCHAR(100) NOT NULL UNIQUE,
                description TEXT NULL,
                slug VARCHAR(100) NOT NULL UNIQUE,
                parent_id INT NULL,
                sort_order INT NOT NULL DEFAULT 0,
                is_active TINYINT(1) NOT NULL DEFAULT 1,
                image_url VARCHAR(500) NULL,
                meta_title VARCHAR(200) NULL,
                meta_description TEXT NULL,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
                updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
                
                INDEX idx_categories_slug (slug),
                INDEX idx_categories_parent (parent_id),
                INDEX idx_categories_active (is_active),
                INDEX idx_categories_sort (sort_order)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        `);
        
        console.log('Categories table created successfully');

        // Ensure meta_title and meta_description columns exist (for existing installations)
        try {
            const columns = await db.query(`
                SELECT COLUMN_NAME FROM information_schema.COLUMNS
                WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'categories'
            `);
            const colSet = new Set((columns || []).map(c => c.COLUMN_NAME || c.column_name));

            if (!colSet.has('meta_title')) {
                console.log('Adding missing column categories.meta_title...');
                await db.query(`ALTER TABLE categories ADD COLUMN meta_title VARCHAR(200) NULL AFTER image_url`);
            }
            if (!colSet.has('meta_description')) {
                console.log('Adding missing column categories.meta_description...');
                await db.query(`ALTER TABLE categories ADD COLUMN meta_description TEXT NULL AFTER meta_title`);
            }
        } catch (e) {
            console.warn('Column ensure step skipped or failed:', e.message);
        }
        
        // Insert sample data if table is empty
        const countResult = await db.query('SELECT COUNT(*) as count FROM categories');
        const count = countResult[0] || countResult;
        console.log('Current categories count:', count);
        
        if (count.count === 0) {
            console.log('Inserting sample categories...');
            
            // Insert main categories first
            await db.query(`
                INSERT INTO categories (name, description, slug, parent_id, sort_order, is_active, image_url) VALUES
                ('Electronics', 'Electronic devices and gadgets', 'electronics', NULL, 1, 1, '/images/categories/electronics.jpg'),
                ('Fashion', 'Clothing, shoes, and accessories', 'fashion', NULL, 2, 1, '/images/categories/fashion.jpg'),
                ('Home & Living', 'Home decor, furniture, and appliances', 'home-living', NULL, 3, 1, '/images/categories/home.jpg'),
                ('Sports & Outdoor', 'Sports equipment and outdoor gear', 'sports-outdoor', NULL, 4, 1, '/images/categories/sports.jpg'),
                ('Books & Media', 'Books, movies, music, and games', 'books-media', NULL, 5, 1, '/images/categories/books.jpg'),
                ('Health & Beauty', 'Health products and beauty items', 'health-beauty', NULL, 6, 1, '/images/categories/health.jpg')
            `);
            
            console.log('Main categories inserted successfully');
            
            // Get main categories for subcategories
            const electronics = await db.query('SELECT id FROM categories WHERE slug = ?', ['electronics']);
            const fashion = await db.query('SELECT id FROM categories WHERE slug = ?', ['fashion']);
            
            if (electronics.length > 0) {
                console.log('Inserting electronics subcategories...');
                await db.query(`
                    INSERT INTO categories (name, description, slug, parent_id, sort_order, is_active) VALUES
                    ('Smartphones', 'Mobile phones and accessories', 'smartphones', ?, 1, 1),
                    ('Laptops', 'Laptops and computer accessories', 'laptops', ?, 2, 1),
                    ('Tablets', 'Tablets and e-readers', 'tablets', ?, 3, 1),
                    ('Audio', 'Headphones, speakers, and audio equipment', 'audio', ?, 4, 1)
                `, [electronics[0].id, electronics[0].id, electronics[0].id, electronics[0].id]);
            }
            
            if (fashion.length > 0) {
                console.log('Inserting fashion subcategories...');
                await db.query(`
                    INSERT INTO categories (name, description, slug, parent_id, sort_order, is_active) VALUES
                    ('Men Clothing', 'Clothing for men', 'men-clothing', ?, 1, 1),
                    ('Women Clothing', 'Clothing for women', 'women-clothing', ?, 2, 1),
                    ('Shoes', 'Footwear for all ages', 'shoes', ?, 3, 1)
                `, [fashion[0].id, fashion[0].id, fashion[0].id]);
            }
            
            console.log('All sample data inserted successfully');
        } else {
            console.log('Categories table already has data, skipping sample data insertion');
        }
        
        res.json({
            success: true,
            message: 'Categories table initialized successfully'
        });
    } catch (error) {
        console.error('Error initializing categories:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to initialize categories',
            error: error.message
        });
    }
});

// Get all categories (supports filters: parent_id, parent_slug, active_only, slugs)
app.get('/api/categories', requireAuth, async (req, res) => {
    try {
        // First check if categories table exists
        const tableExists = await db.query(`
            SELECT COUNT(*) as count 
            FROM information_schema.tables 
            WHERE table_schema = DATABASE() 
            AND table_name = 'categories'
        `);
        
        if (!tableExists[0] || tableExists[0].count === 0) {
            // Table doesn't exist, return empty array
            return res.json({
                success: true,
                data: [],
                message: 'Categories table not found'
            });
        }
        
        const { parent_id, parent_slug, include_children, active_only, slugs } = req.query;
        
        let query = `
            SELECT 
                c.*,
                pc.name as parent_name,
                (SELECT COUNT(*) FROM categories WHERE parent_id = c.id) as children_count,
                0 as products_count
            FROM categories c
            LEFT JOIN categories pc ON c.parent_id = pc.id
        `;
        
        const conditions = [];
        const params = [];
        
        if (parent_id !== undefined) {
            if (parent_id === 'null' || parent_id === '') {
                conditions.push('c.parent_id IS NULL');
            } else {
                conditions.push('c.parent_id = ?');
                params.push(parseInt(parent_id));
            }
        }

        // Resolve parent by slug if provided
        if (parent_slug !== undefined && parent_slug !== '') {
            const [p] = await db.query('SELECT id FROM categories WHERE slug = ? LIMIT 1', [String(parent_slug)]);
            if (p && p.id) {
                conditions.push('c.parent_id = ?');
                params.push(p.id);
            } else {
                // If parent not found, return empty result directly
                return res.json({ success: true, data: [] });
            }
        }
        
        if (active_only === 'true') {
            conditions.push('c.is_active = 1');
        }
        
        if (conditions.length > 0) {
            query += ' WHERE ' + conditions.join(' AND ');
        }

        // Optional filter by list of slugs: slugs=laptops,tablets
        let postFilter = null;
        if (slugs) {
            const arr = String(slugs).split(',').map(s => s.trim().toLowerCase()).filter(Boolean);
            if (arr.length) {
                postFilter = new Set(arr);
            }
        }

        query += ' ORDER BY c.sort_order ASC, c.name ASC';

        let categories = await db.query(query, params);
        if (postFilter) {
            categories = categories.filter(r => postFilter.has(String(r.slug || '').toLowerCase()));
        }
        
        res.json({
            success: true,
            data: categories || []
        });
    } catch (error) {
        console.error('Error fetching categories:', error);
    }
});

// Public: list categories for user app (no auth)
app.get('/api/public/categories', async (req, res) => {
    try {
        const tableExists = await db.query(`
            SELECT COUNT(*) as count 
            FROM information_schema.tables 
            WHERE table_schema = DATABASE() 
              AND table_name = 'categories'
        `);
        if (!tableExists[0] || tableExists[0].count === 0) {
            return res.json({ success: true, data: [] });
        }

        const { parent_id, active_only } = req.query;
        let q = `
            SELECT 
              c.id, c.name, c.slug, c.description, c.parent_id, c.sort_order,
              c.is_active, c.image_url, c.meta_title, c.meta_description,
              c.created_at, c.updated_at
            FROM categories c
        `;
        const cond = [];
        const params = [];
        if (active_only === 'false') {
            // include all
        } else {
            cond.push('c.is_active = 1');
        }
        if (parent_id !== undefined) {
            if (parent_id === 'null' || parent_id === '') {
                cond.push('c.parent_id IS NULL');
            } else {
                cond.push('c.parent_id = ?');
                params.push(parseInt(parent_id));
            }
        }
        if (cond.length) q += ' WHERE ' + cond.join(' AND ');
        q += ' ORDER BY c.sort_order ASC, c.name ASC';

        const rows = await db.query(q, params);
        res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
        return res.json({ success: true, data: rows || [] });
    } catch (e) {
        console.error('GET /api/public/categories error:', e);
        return res.json({ success: true, data: [] });
    }
});

// Multer instance for category images (reuse bannerStorage dir)
const uploadCategoryImage = multer({
  storage: bannerStorage,
  limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: function (req, file, cb) {
    const allowed = /jpeg|jpg|png|gif|webp/;
    const ext = allowed.test(path.extname(file.originalname).toLowerCase());
    const mime = allowed.test(file.mimetype);
    if (ext && mime) return cb(null, true);
    cb(new Error('Only image files are allowed'));
  }
});

// Create new category (supports multipart with image file or JSON without file)
app.post('/api/categories', requireAuth, uploadCategoryImage.single('image'), async (req, res) => {
    try {
        // Ensure table exists to avoid save failed
        await db.query(`
          CREATE TABLE IF NOT EXISTS categories (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(100) NOT NULL UNIQUE,
            description TEXT NULL,
            slug VARCHAR(100) NOT NULL UNIQUE,
            parent_id INT NULL,
            sort_order INT NOT NULL DEFAULT 0,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            image_url VARCHAR(500) NULL,
            meta_title VARCHAR(200) NULL,
            meta_description TEXT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_categories_slug (slug),
            INDEX idx_categories_parent (parent_id),
            INDEX idx_categories_active (is_active),
            INDEX idx_categories_sort (sort_order)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        `);

        const {
            name,
            description,
            slug,
            parent_id,
            sort_order,
            is_active,
            meta_title,
            meta_description
        } = req.body;

        // Validate required fields
        if (!name) {
            return res.status(400).json({
                success: false,
                message: 'Category name is required'
            });
        }

        // Generate slug if not provided
        let categorySlug = slug;
        if (!categorySlug) {
            categorySlug = name.toLowerCase()
                .replace(/[^a-z0-9\s-]/g, '')
                .replace(/\s+/g, '-')
                .replace(/-+/g, '-')
                .replace(/^-+|-+$/g, '');
        }

        // Check if slug already exists
        const [existingSlug] = await db.query('SELECT id FROM categories WHERE slug = ?', [categorySlug]);
        if (existingSlug) {
            return res.status(400).json({
                success: false,
                message: 'Category slug already exists'
            });
        }

        // Check if name already exists
        const [existingName] = await db.query('SELECT id FROM categories WHERE name = ?', [name]);
        if (existingName) {
            return res.status(400).json({
                success: false,
                message: 'Category name already exists'
            });
        }

        // If file uploaded, override image_url from file
        let image_url = req.file ? (`/uploads/${req.file.filename}`) : (req.body.image_url || null);

        const result = await db.query(`
            INSERT INTO categories (
                name, description, slug, parent_id, sort_order, 
                is_active, image_url, meta_title, meta_description
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
        `, [
            name,
            description || null,
            categorySlug,
            parent_id || null,
            sort_order || 0,
            is_active !== undefined ? is_active : 1,
            image_url,
            meta_title || null,
            meta_description || null
        ]);

        // Get the created category
        const [newCategory] = await db.query(`
            SELECT 
                c.*,
                pc.name as parent_name
            FROM categories c
            LEFT JOIN categories pc ON c.parent_id = pc.id
            WHERE c.id = ?
        `, [result.insertId]);

        res.status(201).json({
            success: true,
            message: 'Category created successfully',
            data: newCategory
        });
    } catch (error) {
        if (error && (error.code === 'ER_NO_SUCH_TABLE' || String(error.message||'').includes('doesn\'t exist'))) {
            return res.status(500).json({ success: false, message: 'Categories table missing. Please retry and ensure DB initialized.' });
        }
        if (error && error.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ success: false, message: 'Category name or slug already exists' });
        }
        console.error('Error creating category:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to create category',
            error: error.message
        });
    }
});

// Update category (supports multipart with image)
app.put('/api/categories/:id', requireAuth, uploadCategoryImage.single('image'), async (req, res) => {
    try {
        const { id } = req.params;

        // Ensure table exists to avoid save failed
        await db.query(`
          CREATE TABLE IF NOT EXISTS categories (
            id INT AUTO_INCREMENT PRIMARY KEY,
            name VARCHAR(100) NOT NULL UNIQUE,
            description TEXT NULL,
            slug VARCHAR(100) NOT NULL UNIQUE,
            parent_id INT NULL,
            sort_order INT NOT NULL DEFAULT 0,
            is_active TINYINT(1) NOT NULL DEFAULT 1,
            image_url VARCHAR(500) NULL,
            meta_title VARCHAR(200) NULL,
            meta_description TEXT NULL,
            created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
            updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
            INDEX idx_categories_slug (slug),
            INDEX idx_categories_parent (parent_id),
            INDEX idx_categories_active (is_active),
            INDEX idx_categories_sort (sort_order)
          ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4
        `);

        const {
            name,
            description,
            slug,
            parent_id,
            sort_order,
            is_active,
            meta_title,
            meta_description
        } = req.body;

        // Validate required fields
        if (!name) {
            return res.status(400).json({
                success: false,
                message: 'Category name is required'
            });
        }

        // Generate slug if not provided
        let categorySlug = slug || name.toLowerCase()
            .replace(/[^a-z0-9\s-]/g, '')
            .replace(/\s+/g, '-')
            .replace(/-+/g, '-')
            .replace(/^-+|-+$/g, '');

        // Check if slug already exists
        const [existingSlug] = await db.query('SELECT id FROM categories WHERE slug = ? AND id != ?', [categorySlug, id]);
        if (existingSlug) {
            return res.status(400).json({
                success: false,
                message: 'Category slug already exists'
            });
        }

        // Check if name already exists
        const [existingName] = await db.query('SELECT id FROM categories WHERE name = ? AND id != ?', [name, id]);
        if (existingName) {
            return res.status(400).json({
                success: false,
                message: 'Category name already exists'
            });
        }

        // If file uploaded, set new image_url, else keep provided or existing
        const newImageUrl = req.file ? (`/uploads/${req.file.filename}`) : (req.body.image_url || null);

        await db.query(`
            UPDATE categories SET
                name = ?,
                description = ?,
                slug = ?,
                parent_id = ?,
                sort_order = ?,
                is_active = ?,
                image_url = ?,
                meta_title = ?,
                meta_description = ?,
                updated_at = CURRENT_TIMESTAMP
            WHERE id = ?
        `, [
            name,
            description || null,
            categorySlug,
            parent_id || null,
            sort_order || 0,
            is_active !== undefined ? is_active : 1,
            newImageUrl,
            meta_title || null,
            meta_description || null,
            id
        ]);

        // Get the updated category
        const [updatedCategory] = await db.query(`
            SELECT 
                c.*,
                pc.name as parent_name
            FROM categories c
            LEFT JOIN categories pc ON c.parent_id = pc.id
            WHERE c.id = ?
        `, [id]);

        res.json({
            success: true,
            message: 'Category updated successfully',
            data: updatedCategory
        });
    } catch (error) {
        if (error && error.code === 'ER_DUP_ENTRY') {
            return res.status(400).json({ success: false, message: 'Category name or slug already exists' });
        }
        console.error('Error updating category:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to update category',
            error: error.message
        });
    }
});

// Delete category
app.delete('/api/categories/:id', requireAuth, async (req, res) => {
    try {
        const { id } = req.params;

        // Check if category exists
        const [category] = await db.query('SELECT * FROM categories WHERE id = ?', [id]);
        if (!category) {
            return res.status(404).json({
                success: false,
                message: 'Category not found'
            });
        }
        
        // Check if category has children
        const [children] = await db.query('SELECT COUNT(*) as count FROM categories WHERE parent_id = ?', [id]);
        if (children.count > 0) {
            return res.status(400).json({
                success: false,
                message: 'Cannot delete category that has subcategories. Please delete or move subcategories first.'
            });
        }
        
        // Check if category has products (skip for now since products table may not have category_id column)
        // const [products] = await db.query('SELECT COUNT(*) as count FROM products WHERE category_id = ?', [id]);
        // if (products.count > 0) {
        //     return res.status(400).json({
        //         success: false,
        //         message: `Cannot delete category that has ${products.count} products. Please move or delete products first.`
        //     });
        // }
        
        await db.query('DELETE FROM categories WHERE id = ?', [id]);
        
        res.json({
            success: true,
            message: 'Category deleted successfully'
        });
    } catch (error) {
        console.error('Error deleting category:', error);
        res.status(500).json({
            success: false,
            message: 'Failed to delete category',
            error: error.message
        });
    }
});

// ===== ANALYTICS (minimal, berdasarkan data orders) =====
function parsePeriodDays(p) {
  switch (String(p || '7days')) {
    case '30days': return 30;
    case '90days': return 90;
    case '365days': return 365;
    default: return 7;
  }
}

// Sales trend: per hari, jumlah pesanan dan total revenue
app.get('/api/analytics/sales-trend', requireAuth, async (req, res) => {
  try {
    const days = parsePeriodDays(req.query.period);
    await db.query(`CREATE TABLE IF NOT EXISTS orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      customer_id INT NULL,
      customer_name VARCHAR(255) NULL,
      customer_email VARCHAR(255) NULL,
      shipping_address TEXT NULL,
      tracking_number VARCHAR(255) NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'pending',
      total_amount INT NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

    const rows = await db.query(
      `SELECT DATE(created_at) as d, SUM(total_amount) as revenue, COUNT(*) as orders
       FROM orders
       WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY DATE(created_at)
       ORDER BY d ASC`,
      [days]
    );

    const data = rows.map(r => ({ date: r.d, revenue: Number(r.revenue)||0, orders: Number(r.orders)||0 }));
    res.json({ success: true, data });
  } catch (e) {
    handleDbError(res, e, 'Failed to build sales trend');
  }
});

// Product sales: agregasi dari order_items dalam periode
app.get('/api/analytics/product-sales', requireAuth, async (req, res) => {
  try {
    const days = parsePeriodDays(req.query.period);
    const limit = Math.min(parseInt(req.query.limit || '10', 10) || 10, 50);
    await db.query(`CREATE TABLE IF NOT EXISTS order_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      order_id INT NOT NULL,
      product_id VARCHAR(64) NULL,
      product_name VARCHAR(255) NOT NULL,
      quantity INT NOT NULL DEFAULT 1,
      price INT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

    const rows = await db.query(
      `SELECT oi.product_name as name,
              SUM(oi.quantity) as sold,
              SUM(oi.quantity * oi.price) as revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       WHERE o.created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY oi.product_name
       ORDER BY revenue DESC
       LIMIT ?`,
      [days, limit]
    );

    res.json({ success: true, data: rows.map(r => ({ name: r.name || 'Produk', sold: Number(r.sold)||0, revenue: Number(r.revenue)||0 })) });
  } catch (e) {
    handleDbError(res, e, 'Failed to build product sales');
  }
});

// Category sales: agregasi berdasarkan kategori produk nyata dari tabel products
app.get('/api/analytics/category-sales', requireAuth, async (req, res) => {
  try {
    const days = parsePeriodDays(req.query.period);

    // Pastikan tables exist (orders & order_items & products)
    await db.query(`CREATE TABLE IF NOT EXISTS order_items (
      id INT AUTO_INCREMENT PRIMARY KEY,
      order_id INT NOT NULL,
      product_id VARCHAR(64) NULL,
      product_name VARCHAR(255) NOT NULL,
      quantity INT NOT NULL DEFAULT 1,
      price INT NOT NULL DEFAULT 0
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

    const rows = await db.query(
      `SELECT COALESCE(p.category, 'Lainnya') AS category,
              SUM(oi.quantity) AS sold,
              SUM(oi.quantity * oi.price) AS totalRevenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id
       LEFT JOIN products p ON p.id = oi.product_id
       WHERE o.created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY COALESCE(p.category, 'Lainnya')
       ORDER BY totalRevenue DESC
       LIMIT 6`,
      [days]
    );

    res.json({
      success: true,
      data: rows.map(r => ({
        name: r.category || 'Lainnya',
        sold: Number(r.sold) || 0,
        totalRevenue: Number(r.totalRevenue) || 0
      }))
    });
  } catch (e) {
    handleDbError(res, e, 'Failed to build category sales');
  }
});

// Monthly Profit & Loss analytics based on orders table
app.get('/api/analytics/monthly-profit-loss', requireAuth, async (req, res) => {
  try {
    const year = parseInt(req.query.year || new Date().getFullYear(), 10) || new Date().getFullYear();

    // Ensure orders table exists
    await db.query(`CREATE TABLE IF NOT EXISTS orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      customer_id INT NULL,
      customer_name VARCHAR(255) NULL,
      customer_email VARCHAR(255) NULL,
      shipping_address TEXT NULL,
      tracking_number VARCHAR(255) NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'pending',
      total_amount INT NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

    // Aggregate revenue per month for the selected year
    const rows = await db.query(
      `SELECT MONTH(created_at) AS m, COALESCE(SUM(total_amount),0) AS revenue
       FROM orders
       WHERE YEAR(created_at) = ?
       GROUP BY MONTH(created_at)
       ORDER BY m`,
      [year]
    );

    const monthNames = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];

    const byMonth = new Map();
    rows.forEach(r => {
      const idx = (Number(r.m) || 0) - 1;
      if (idx >= 0 && idx < 12) {
        byMonth.set(idx, Number(r.revenue) || 0);
      }
    });

    // Build monthly array with simple cost & profit estimate
    const monthly = monthNames.map((name, idx) => {
      const revenue = byMonth.get(idx) || 0;
      // NOTE: We don't have real COGS, so we estimate costs as 70% of revenue
      const costs = Math.round(revenue * 0.7);
      const profit = revenue - costs;
      const profitMargin = revenue > 0 ? Math.round((profit / revenue) * 1000) / 10 : 0; // one decimal
      return {
        monthName: name,
        revenue,
        costs,
        profit,
        profitMargin
      };
    });

    // Determine best month by profit
    const bestMonth = monthly.reduce((best, cur) => (cur.profit > (best?.profit || 0) ? cur : best), monthly[0] || { monthName: monthNames[0], profit: 0 });

    const totalProfit = monthly.reduce((sum, m) => sum + (m.profit || 0), 0);
    const totalRevenue = monthly.reduce((sum, m) => sum + (m.revenue || 0), 0);
    const yearly = {
      profit: totalProfit,
      profitMargin: totalRevenue > 0 ? Math.round((totalProfit / totalRevenue) * 1000) / 10 : 0
    };

    return res.json({
      success: true,
      data: {
        year,
        monthly,
        summary: { bestMonth },
        yearly
      }
    });
  } catch (e) {
    return handleDbError(res, e, 'Failed to build monthly profit/loss analytics');
  }
});

// Monthly best-selling products analytics
app.get('/api/analytics/monthly-bestsellers', requireAuth, async (req, res) => {
  try {
    const now = new Date();
    const month = parseInt(req.query.month || (now.getMonth() + 1), 10) || (now.getMonth() + 1);
    const year = parseInt(req.query.year || now.getFullYear(), 10) || now.getFullYear();

    // Ensure required tables exist (idempotent safety)
    try {
      await db.query(`CREATE TABLE IF NOT EXISTS orders (
        id INT AUTO_INCREMENT PRIMARY KEY,
        customer_id INT NULL,
        customer_name VARCHAR(255) NULL,
        customer_email VARCHAR(255) NULL,
        shipping_address TEXT NULL,
        tracking_number VARCHAR(255) NULL,
        status VARCHAR(50) NOT NULL DEFAULT 'pending',
        total_amount INT NOT NULL DEFAULT 0,
        created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
        updated_at DATETIME NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    } catch (_) {}

    try {
      await db.query(`CREATE TABLE IF NOT EXISTS order_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        order_id INT NOT NULL,
        product_id INT NOT NULL,
        quantity INT NOT NULL DEFAULT 1,
        price INT NOT NULL DEFAULT 0
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    } catch (_) {}

    // Aggregate best sellers for the selected month/year based on completed orders
    const rows = await db.query(
      `SELECT 
         p.name AS name,
         COALESCE(SUM(oi.quantity),0) AS totalSold,
         COALESCE(SUM(oi.quantity * oi.price),0) AS revenue
       FROM order_items oi
       JOIN orders o ON o.id = oi.order_id AND o.status = 'completed'
       LEFT JOIN products p ON p.id = oi.product_id
       WHERE YEAR(o.created_at) = ? AND MONTH(o.created_at) = ?
       GROUP BY p.id, p.name
       HAVING totalSold > 0
       ORDER BY totalSold DESC, revenue DESC
       LIMIT 20`,
      [year, month]
    );

    const monthNames = ['Jan','Feb','Mar','Apr','Mei','Jun','Jul','Agu','Sep','Okt','Nov','Des'];
    const periodLabel = `${monthNames[month - 1] || month}/${year}`;

    const products = rows.map(r => ({
      name: r.name || 'Produk Tanpa Nama',
      totalSold: Number(r.totalSold) || 0,
      revenue: Number(r.revenue) || 0,
      profit: Math.round((Number(r.revenue) || 0) * 0.3) // estimate 30% profit
    }));

    return res.json({
      success: true,
      data: {
        period: periodLabel,
        products
      }
    });
  } catch (e) {
    return handleDbError(res, e, 'Failed to build monthly bestsellers analytics');
  }
});

// Ringkasan analytics sederhana (sinkron dengan data dashboard)
app.get('/api/analytics', requireAuth, async (req, res) => {
  try {
    const days = parsePeriodDays(req.query.period);

    // Pastikan tabel orders ada
    await db.query(`CREATE TABLE IF NOT EXISTS orders (
      id INT AUTO_INCREMENT PRIMARY KEY,
      customer_id INT NULL,
      customer_name VARCHAR(255) NULL,
      customer_email VARCHAR(255) NULL,
      shipping_address TEXT NULL,
      tracking_number VARCHAR(255) NULL,
      status VARCHAR(50) NOT NULL DEFAULT 'pending',
      total_amount INT NOT NULL DEFAULT 0,
      created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
      updated_at DATETIME NULL
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

    // Aggregasi penjualan harian/mingguan/bulanan + status count + total periode
    const [rows] = await db.pool.query(`
      SELECT
        COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() THEN total_amount ELSE 0 END),0) AS today_amount,
        COALESCE(SUM(CASE WHEN YEARWEEK(created_at,1) = YEARWEEK(CURDATE(),1) THEN total_amount ELSE 0 END),0) AS week_amount,
        COALESCE(SUM(CASE WHEN YEAR(created_at) = YEAR(CURDATE()) AND MONTH(created_at) = MONTH(CURDATE()) THEN total_amount ELSE 0 END),0) AS month_amount,
        COALESCE(SUM(CASE WHEN DATE(created_at) = CURDATE() THEN 1 ELSE 0 END),0) AS today_orders,
        COALESCE(SUM(CASE WHEN YEARWEEK(created_at,1) = YEARWEEK(CURDATE(),1) THEN 1 ELSE 0 END),0) AS week_orders,
        COALESCE(SUM(CASE WHEN YEAR(created_at) = YEAR(CURDATE()) AND MONTH(created_at) = MONTH(CURDATE()) THEN 1 ELSE 0 END),0) AS month_orders,
        COALESCE(SUM(CASE WHEN status = 'pending' THEN 1 ELSE 0 END),0) AS status_pending,
        COALESCE(SUM(CASE WHEN status = 'processing' THEN 1 ELSE 0 END),0) AS status_processing,
        COALESCE(SUM(CASE WHEN status = 'shipped' THEN 1 ELSE 0 END),0) AS status_shipped,
        COALESCE(SUM(CASE WHEN status = 'completed' THEN 1 ELSE 0 END),0) AS status_completed,
        COALESCE(SUM(CASE WHEN status = 'cancelled' THEN 1 ELSE 0 END),0) AS status_cancelled,
        COALESCE(SUM(CASE WHEN created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) THEN total_amount ELSE 0 END),0) AS period_amount,
        COALESCE(SUM(CASE WHEN created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY) THEN 1 ELSE 0 END),0) AS period_orders
      FROM orders`, [days, days]);

    const r = rows || {};

    // Visitor stats ringan: gunakan jumlah pesanan per hari sebagai dasar estimasi visitor
    const trendRows = await db.query(
      `SELECT DATE(created_at) AS d, COUNT(*) AS orders
       FROM orders
       WHERE created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
       GROUP BY DATE(created_at)
       ORDER BY d`,
      [Math.min(days, 14)]
    );

    const visitorData = trendRows.map(row => {
      const orders = Number(row.orders) || 0;
      // Asumsi kasar: ~10% visitor melakukan order
      const visitors = orders > 0 ? Math.max(orders * 10, orders + 5) : 0;
      return {
        date: row.d.toISOString().slice(0, 10),
        visitors,
        orders
      };
    });

    const totalVisitors = visitorData.reduce((sum, v) => sum + (Number(v.visitors) || 0), 0);
    const todayVisitors = visitorData.length ? (visitorData[visitorData.length - 1].visitors || 0) : 0;
    const last7 = visitorData.slice(-7);
    const last30 = visitorData.slice(-30);
    const weekVisitors = last7.reduce((s, v) => s + (Number(v.visitors) || 0), 0);
    const monthVisitors = last30.reduce((s, v) => s + (Number(v.visitors) || 0), 0);
    const avgVisitors = visitorData.length ? Math.round(totalVisitors / visitorData.length) : 0;
    const visitorStats = {
      today: todayVisitors,
      week: weekVisitors,
      month: monthVisitors,
      average: avgVisitors,
      peakHour: 'N/A'
    };

    // Product performance stats (real data from order_items & products)
    let topProduct = null;
    let productStats = [];
    let topProducts = [];
    try {
      await db.query(`CREATE TABLE IF NOT EXISTS order_items (
        id INT AUTO_INCREMENT PRIMARY KEY,
        order_id INT NOT NULL,
        product_id INT NULL,
        product_name VARCHAR(255) NOT NULL,
        product_image TEXT NULL,
        quantity INT NOT NULL,
        price INT NOT NULL
      ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);

      const prodRows = await db.query(
        `SELECT 
           COALESCE(p.name, oi.product_name)       AS name,
           COALESCE(p.category, 'Lainnya')         AS category,
           SUM(oi.quantity)                        AS sold,
           SUM(oi.quantity * oi.price)             AS revenue
         FROM order_items oi
         JOIN orders o   ON o.id = oi.order_id
         LEFT JOIN products p ON p.id = oi.product_id
         WHERE o.created_at >= DATE_SUB(CURDATE(), INTERVAL ? DAY)
         GROUP BY COALESCE(p.name, oi.product_name), COALESCE(p.category, 'Lainnya')
         ORDER BY revenue DESC
         LIMIT 20`,
        [days]
      );

      const totalRevenueAll = prodRows.reduce((s, r) => s + (Number(r.revenue) || 0), 0) || 1;
      productStats = prodRows.map(r => ({
        name: r.name || 'Produk',
        category: r.category || 'Lainnya',
        sold: Number(r.sold) || 0,
        revenue: Number(r.revenue) || 0,
        percentage: Math.round(((Number(r.revenue) || 0) / totalRevenueAll) * 100)
      }));

      if (productStats.length) {
        topProduct = { name: productStats[0].name, sold: productStats[0].sold };
        topProducts = productStats.slice(0, 5);
      }
    } catch (_) {
      // Abaikan error detail produk, tidak kritis untuk ringkasan utama
    }

    res.json({
      success: true,
      summary: {
        today: {
          amount: Number(r.today_amount) || 0,
          orders: Number(r.today_orders) || 0
        },
        week: {
          amount: Number(r.week_amount) || 0,
          orders: Number(r.week_orders) || 0
        },
        month: {
          amount: Number(r.month_amount) || 0,
          orders: Number(r.month_orders) || 0
        },
        statusCounts: {
          pending: Number(r.status_pending) || 0,
          processing: Number(r.status_processing) || 0,
          shipped: Number(r.status_shipped) || 0,
          completed: Number(r.status_completed) || 0,
          cancelled: Number(r.status_cancelled) || 0
        },
        totalSales: {
          amount: Number(r.period_amount) || 0,
          count: Number(r.period_orders) || 0,
          periodDays: days
        },
        totalVisitors,
        topProduct,
        conversionRate: totalVisitors > 0 ? Math.round(((Number(r.period_orders) || 0) / totalVisitors) * 1000) / 10 : 0
      },
      visitorData,
      visitorStats,
      productStats,
      topProducts
    });
  } catch (e) {
    handleDbError(res, e, 'Failed to build analytics summary');
  }
});

const os = require('os');
function getLocalIp() {
  const ifaces = os.networkInterfaces();
  for (const name of Object.keys(ifaces)) {
    for (const iface of ifaces[name] || []) {
      if (iface.family === 'IPv4' && !iface.internal) return iface.address;
    }
  }
  return 'localhost';
}
app.listen(PORT, '0.0.0.0', () => {
  const ip = getLocalIp();
  console.log(`BismarShop Admin Server running on:`);
  console.log(`  • Local:   http://localhost:${PORT}`);
  console.log(`  • Network: http://${ip}:${PORT}`);
});

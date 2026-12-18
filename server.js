const path = require('path');
const crypto = require('crypto');
const express = require('express');
const {
  initDatabase,
  queryAll,
  queryOne,
  execute,
  runTransaction
} = require('./database/db');
const {
  SESSION_COOKIE_NAME,
  SESSION_TTL_DAYS,
  hashPassword,
  verifyPassword,
  generateSessionToken,
  hashSessionToken,
  parseCookies,
  normalizeRollNumber,
  sanitizeStudent,
  validateSignupInput,
  validateLoginInput,
  generateOrderCode
} = require('./utils/security');

const PORT = Number(process.env.PORT) || 3000;
const ALLOWED_PAYMENT_METHODS = ['Google Pay', 'PhonePe', 'Paytm', 'Other UPI'];

function setSessionCookie(res, token) {
  const maxAgeSeconds = SESSION_TTL_DAYS * 24 * 60 * 60;
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=${encodeURIComponent(token)}; HttpOnly; Path=/; SameSite=Lax; Max-Age=${maxAgeSeconds}`
  );
}

function clearSessionCookie(res) {
  res.setHeader(
    'Set-Cookie',
    `${SESSION_COOKIE_NAME}=; HttpOnly; Path=/; SameSite=Lax; Max-Age=0`
  );
}

function createStudentSession(res, studentId) {
  const rawToken = generateSessionToken();
  const tokenHash = hashSessionToken(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_DAYS * 24 * 60 * 60 * 1000);

  execute(
    `INSERT INTO sessions (token_hash, student_id, created_at, expires_at)
     VALUES (?, ?, ?, ?)`,
    [tokenHash, studentId, now.toISOString(), expires.toISOString()]
  );

  setSessionCookie(res, rawToken);
}

function getAuthenticatedStudent(req) {
  const cookies = parseCookies(req.headers.cookie);
  const rawToken = cookies[SESSION_COOKIE_NAME];
  if (!rawToken) return null;

  const tokenHash = hashSessionToken(rawToken);
  const session = queryOne(
    `SELECT s.token_hash, s.expires_at, st.*
     FROM sessions s
     JOIN students st ON st.id = s.student_id
     WHERE s.token_hash = ?`,
    [tokenHash]
  );

  if (!session) return null;

  if (new Date(session.expires_at).getTime() <= Date.now()) {
    execute('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
    return null;
  }

  return {
    tokenHash,
    student: sanitizeStudent(session)
  };
}

function requireAuth(req, res, next) {
  const auth = getAuthenticatedStudent(req);
  if (!auth) {
    return res.status(401).json({ error: 'Authentication required. Please log in.' });
  }
  req.student = auth.student;
  req.sessionTokenHash = auth.tokenHash;
  return next();
}

function buildCartResponse(studentId) {
  const rows = queryAll(
    `SELECT
       c.menu_item_id AS menuItemId,
       c.quantity,
       m.name,
       m.slug,
       m.price,
       m.category,
       m.image_url AS imageUrl,
       m.prep_time AS prepTime
     FROM cart_items c
     JOIN menu_items m ON m.id = c.menu_item_id
     WHERE c.student_id = ?
     ORDER BY m.id ASC`,
    [studentId]
  );

  let grandTotal = 0;
  let totalCount = 0;

  const items = rows.map((row) => {
    const price = Number(row.price);
    const quantity = Number(row.quantity);
    const itemTotal = price * quantity;
    grandTotal += itemTotal;
    totalCount += quantity;
    return {
      menuItemId: Number(row.menuItemId),
      name: row.name,
      slug: row.slug,
      price,
      category: row.category,
      imageUrl: row.imageUrl,
      prepTime: row.prepTime,
      quantity,
      itemTotal
    };
  });

  return {
    items,
    totalCount,
    grandTotal
  };
}

function formatOrderRow(orderRow) {
  const items = queryAll(
    `SELECT
       oi.menu_item_id AS menuItemId,
       oi.item_name AS itemName,
       oi.unit_price AS unitPrice,
       oi.quantity,
       oi.item_total AS itemTotal,
       m.image_url AS imageUrl,
       m.category
     FROM order_items oi
     LEFT JOIN menu_items m ON m.id = oi.menu_item_id
     WHERE oi.order_id = ?
     ORDER BY oi.id ASC`,
    [orderRow.id]
  );

  return {
    id: orderRow.id,
    orderCode: orderRow.order_code,
    studentName: orderRow.student_name,
    rollNumber: orderRow.roll_number,
    grandTotal: Number(orderRow.grand_total),
    paymentMethod: orderRow.payment_method,
    paymentReference: orderRow.payment_reference,
    paymentStatus: orderRow.payment_status,
    orderStatus: orderRow.order_status,
    notes: orderRow.notes || '',
    createdAt: orderRow.created_at,
    items: items.map((item) => ({
      menuItemId: Number(item.menuItemId),
      itemName: item.itemName,
      unitPrice: Number(item.unitPrice),
      quantity: Number(item.quantity),
      itemTotal: Number(item.itemTotal),
      imageUrl: item.imageUrl || '/images/food/fallback-dish.svg',
      category: item.category || ''
    }))
  };
}

function createApp() {
  const app = express();

  app.disable('x-powered-by');
  app.use(express.json({ limit: '256kb' }));

  // Basic security headers
  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.static(path.join(__dirname, 'public')));

  app.get('/api/health', (req, res) => {
    res.json({ status: 'ok', app: 'Campus Bites' });
  });

  // --- Auth Routes ---
  app.post('/api/auth/signup', (req, res) => {
    const { error, data } = validateSignupInput(req.body || {});
    if (error) {
      return res.status(400).json({ error });
    }

    const existing = queryOne('SELECT id FROM students WHERE roll_number = ?', [data.rollNumber]);
    if (existing) {
      return res.status(409).json({
        error: `An account with Roll Number ${data.rollNumber} already exists. Please log in.`
      });
    }

    const passwordHash = hashPassword(data.password);
    const now = new Date().toISOString();

    const result = execute(
      `INSERT INTO students (student_name, roll_number, department, year_of_study, mobile_number, password_hash, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [
        data.studentName,
        data.rollNumber,
        data.department,
        data.yearOfStudy,
        data.mobileNumber,
        passwordHash,
        now
      ]
    );

    const createdStudent = queryOne('SELECT * FROM students WHERE id = ?', [result.lastInsertRowid]);
    createStudentSession(res, createdStudent.id);

    return res.status(201).json({
      message: 'Account created successfully! Welcome to Campus Bites.',
      student: sanitizeStudent(createdStudent)
    });
  });

  app.post('/api/auth/login', (req, res) => {
    const { error, data } = validateLoginInput(req.body || {});
    if (error) {
      return res.status(400).json({ error });
    }

    const studentRow = queryOne('SELECT * FROM students WHERE roll_number = ?', [data.rollNumber]);
    if (!studentRow || !verifyPassword(data.password, studentRow.password_hash)) {
      return res.status(401).json({
        error: 'Invalid Roll Number or Password. Please check your credentials and try again.'
      });
    }

    if (studentRow.student_name.trim().toLowerCase() !== data.studentName.trim().toLowerCase()) {
      return res.status(401).json({
        error: 'Student Name does not match the registered College ID / Roll Number.'
      });
    }

    createStudentSession(res, studentRow.id);

    return res.json({
      message: 'Login successful!',
      student: sanitizeStudent(studentRow)
    });
  });

  app.post('/api/auth/forgot-password', (req, res) => {
    const rollNumber = normalizeRollNumber(req.body?.rollNumber);
    const mobileNumber = String(req.body?.mobileNumber || '').trim().replace(/\s+/g, '');
    const newPassword = String(req.body?.newPassword || '');
    const confirmPassword = String(req.body?.confirmPassword || '');

    if (!rollNumber || !mobileNumber) {
      return res.status(400).json({ error: 'Please enter both Roll Number and registered Mobile Number.' });
    }
    if (newPassword.length < 6 || newPassword.length > 72) {
      return res.status(400).json({ error: 'New password must be between 6 and 72 characters.' });
    }
    if (newPassword !== confirmPassword) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }

    const studentRow = queryOne('SELECT * FROM students WHERE roll_number = ?', [rollNumber]);
    if (!studentRow || studentRow.mobile_number !== mobileNumber) {
      return res.status(400).json({
        error: 'Roll Number and registered Mobile Number do not match our records.'
      });
    }

    const updatedHash = hashPassword(newPassword);
    runTransaction(() => {
      execute('UPDATE students SET password_hash = ? WHERE id = ?', [updatedHash, studentRow.id], {
        persist: false
      });
      execute('DELETE FROM sessions WHERE student_id = ?', [studentRow.id], { persist: false });
    });

    clearSessionCookie(res);
    return res.json({
      message: 'Password reset successful! You can now log in with your new password.'
    });
  });

  app.post('/api/auth/logout', (req, res) => {
    const auth = getAuthenticatedStudent(req);
    if (auth) {
      execute('DELETE FROM sessions WHERE token_hash = ?', [auth.tokenHash]);
    }
    clearSessionCookie(res);
    return res.json({ message: 'Logged out successfully.' });
  });

  app.get('/api/auth/me', (req, res) => {
    const auth = getAuthenticatedStudent(req);
    if (!auth) {
      return res.status(401).json({ error: 'Not authenticated' });
    }
    return res.json({ student: auth.student });
  });

  // --- Menu Route ---
  app.get('/api/menu', requireAuth, (req, res) => {
    const category = String(req.query.category || 'All Items').trim();
    const search = String(req.query.search || '').trim().toLowerCase();

    let items = queryAll(
      `SELECT id, slug, name, price, category, description, image_url AS imageUrl, prep_time AS prepTime
       FROM menu_items
       WHERE is_available = 1
       ORDER BY id ASC`
    );

    if (category && category !== 'All Items') {
      items = items.filter((item) => item.category.toLowerCase() === category.toLowerCase());
    }

    if (search) {
      items = items.filter(
        (item) =>
          item.name.toLowerCase().includes(search) ||
          item.description.toLowerCase().includes(search) ||
          item.category.toLowerCase().includes(search)
      );
    }

    return res.json({ items });
  });

  // --- Cart Routes ---
  app.get('/api/cart', requireAuth, (req, res) => {
    return res.json(buildCartResponse(req.student.id));
  });

  app.put('/api/cart', requireAuth, (req, res) => {
    const menuItemId = Number(req.body?.menuItemId);
    const quantity = Number(req.body?.quantity);

    if (!Number.isInteger(menuItemId) || menuItemId <= 0) {
      return res.status(400).json({ error: 'Invalid food item selected.' });
    }
    if (!Number.isInteger(quantity) || quantity < 0 || quantity > 50) {
      return res.status(400).json({ error: 'Quantity must be between 0 and 50.' });
    }

    const menuItem = queryOne('SELECT id FROM menu_items WHERE id = ? AND is_available = 1', [menuItemId]);
    if (!menuItem) {
      return res.status(404).json({ error: 'Food item not found.' });
    }

    if (quantity === 0) {
      execute('DELETE FROM cart_items WHERE student_id = ? AND menu_item_id = ?', [
        req.student.id,
        menuItemId
      ]);
    } else {
      execute(
        `INSERT INTO cart_items (student_id, menu_item_id, quantity)
         VALUES (?, ?, ?)
         ON CONFLICT(student_id, menu_item_id) DO UPDATE SET quantity = excluded.quantity`,
        [req.student.id, menuItemId, quantity]
      );
    }

    return res.json(buildCartResponse(req.student.id));
  });

  app.delete('/api/cart', requireAuth, (req, res) => {
    execute('DELETE FROM cart_items WHERE student_id = ?', [req.student.id]);
    return res.json(buildCartResponse(req.student.id));
  });

  // --- Orders Routes ---
  app.post('/api/orders', requireAuth, (req, res) => {
    const paymentMethod = String(req.body?.paymentMethod || '').trim();
    const notes = String(req.body?.notes || '').trim().slice(0, 160);
    const requestedItems = Array.isArray(req.body?.items) ? req.body.items : null;

    if (!ALLOWED_PAYMENT_METHODS.includes(paymentMethod)) {
      return res.status(400).json({
        error: 'Please choose a valid Demo UPI payment method (Google Pay, PhonePe, Paytm, or Other UPI).'
      });
    }

    let sourceItems = [];
    if (requestedItems && requestedItems.length > 0) {
      sourceItems = requestedItems.map((item) => ({
        menuItemId: Number(item.menuItemId),
        quantity: Number(item.quantity)
      }));
    } else {
      sourceItems = queryAll(
        'SELECT menu_item_id AS menuItemId, quantity FROM cart_items WHERE student_id = ?',
        [req.student.id]
      );
    }

    if (!sourceItems.length) {
      return res.status(400).json({ error: 'Your cart is empty. Add food items before placing an order.' });
    }

    // Consolidate duplicate menuItemIds and validate quantities & server-side menu prices
    const qtyByItemId = new Map();
    for (const entry of sourceItems) {
      const id = Number(entry.menuItemId);
      const qty = Number(entry.quantity);
      if (!Number.isInteger(id) || id <= 0 || !Number.isInteger(qty) || qty <= 0 || qty > 50) {
        return res.status(400).json({ error: 'Invalid item quantity in order.' });
      }
      qtyByItemId.set(id, (qtyByItemId.get(id) || 0) + qty);
    }

    const validatedLines = [];
    let grandTotal = 0;

    for (const [menuItemId, quantity] of qtyByItemId.entries()) {
      if (quantity > 50) {
        return res.status(400).json({ error: 'Maximum quantity per item is 50.' });
      }
      const menuItem = queryOne(
        'SELECT id, name, price FROM menu_items WHERE id = ? AND is_available = 1',
        [menuItemId]
      );
      if (!menuItem) {
        return res.status(400).json({ error: 'One or more ordered items are unavailable.' });
      }
      // Server-side fixed price calculation ONLY (never trust client-sent prices)
      const unitPrice = Number(menuItem.price);
      const itemTotal = unitPrice * quantity;
      grandTotal += itemTotal;
      validatedLines.push({
        menuItemId: menuItem.id,
        itemName: menuItem.name,
        unitPrice,
        quantity,
        itemTotal
      });
    }

    const orderCode = generateOrderCode();
    const paymentReference = `DEMO-UPI-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    const createdAt = new Date().toISOString();

    const orderId = runTransaction(() => {
      const orderInsert = execute(
        `INSERT INTO orders (
           order_code, student_id, student_name, roll_number, grand_total,
           payment_method, payment_reference, payment_status, order_status, notes, created_at
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          orderCode,
          req.student.id,
          req.student.studentName,
          req.student.rollNumber,
          grandTotal,
          paymentMethod,
          paymentReference,
          'Demo Payment Successful',
          'Placed',
          notes,
          createdAt
        ],
        { persist: false }
      );

      const newOrderId = orderInsert.lastInsertRowid;

      for (const line of validatedLines) {
        execute(
          `INSERT INTO order_items (order_id, menu_item_id, item_name, unit_price, quantity, item_total)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            newOrderId,
            line.menuItemId,
            line.itemName,
            line.unitPrice,
            line.quantity,
            line.itemTotal
          ],
          { persist: false }
        );
      }

      execute('DELETE FROM cart_items WHERE student_id = ?', [req.student.id], { persist: false });
      return newOrderId;
    });

    const createdOrder = queryOne('SELECT * FROM orders WHERE id = ?', [orderId]);
    return res.status(201).json({
      message: 'ORDER SUCCESSFULLY PLACED!',
      order: formatOrderRow(createdOrder)
    });
  });

  app.get('/api/orders', requireAuth, (req, res) => {
    const orderRows = queryAll(
      'SELECT * FROM orders WHERE student_id = ? ORDER BY id DESC',
      [req.student.id]
    );
    const orders = orderRows.map(formatOrderRow);
    return res.json({ orders });
  });

  app.get('/api/orders/:orderCode', requireAuth, (req, res) => {
    const orderCode = String(req.params.orderCode || '').trim();
    const orderRow = queryOne(
      'SELECT * FROM orders WHERE order_code = ? AND student_id = ?',
      [orderCode, req.student.id]
    );
    if (!orderRow) {
      return res.status(404).json({ error: 'Order not found.' });
    }
    return res.json({ order: formatOrderRow(orderRow) });
  });

  // Fallback to index.html for unknown non-API GET routes
  app.get('*', (req, res) => {
    if (req.path.startsWith('/api/')) {
      return res.status(404).json({ error: 'API endpoint not found.' });
    }
    return res.sendFile(path.join(__dirname, 'public', 'index.html'));
  });

  // Global error handler
  app.use((err, req, res, _next) => {
    console.error('Server error:', err);
    res.status(500).json({ error: 'An unexpected server error occurred. Please try again.' });
  });

  return app;
}

async function startServer() {
  await initDatabase();
  const app = createApp();
  const server = app.listen(PORT, () => {
    console.log(`Campus Bites server running at http://localhost:${PORT}`);
  });
  return server;
}

if (require.main === module) {
  startServer().catch((err) => {
    console.error('Failed to start Campus Bites server:', err);
    process.exit(1);
  });
}

module.exports = { createApp, startServer };

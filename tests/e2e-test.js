const assert = require('assert');
const http = require('http');
const { initDatabase, queryOne, execute } = require('../database/db');
const { createApp } = require('../server');

const EXPECTED_MENU = [
  { name: 'Veg Noodles', price: 70, category: 'Vegetarian' },
  { name: 'Chicken Noodles', price: 90, category: 'Non-Vegetarian' },
  { name: 'Egg Noodles', price: 80, category: 'Non-Vegetarian' },
  { name: 'Veg Manchuria', price: 70, category: 'Vegetarian' },
  { name: 'Veg Fried Rice', price: 75, category: 'Vegetarian' },
  { name: 'Chicken Fried Rice', price: 85, category: 'Non-Vegetarian' },
  { name: 'Egg Fried Rice', price: 80, category: 'Non-Vegetarian' },
  { name: 'Biriyani', price: 120, category: 'Non-Vegetarian' },
  { name: 'Chapathi', price: 50, category: 'Vegetarian' },
  { name: 'Cool Drinks', price: 20, category: 'Beverages' },
  { name: 'Butter Milk', price: 10, category: 'Beverages' },
  { name: 'Lassi', price: 12, category: 'Beverages' },
  { name: 'Tea', price: 10, category: 'Beverages' },
  { name: 'Coffee', price: 15, category: 'Beverages' },
  { name: 'Meals', price: 90, category: 'Vegetarian' }
];

function request(baseUrl, path, { method = 'GET', body = null, cookie = '' } = {}) {
  return new Promise((resolve, reject) => {
    const url = new URL(path, baseUrl);
    const data = body ? JSON.stringify(body) : null;
    const headers = {};
    if (data) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(data);
    }
    if (cookie) {
      headers.Cookie = cookie;
    }

    const req = http.request(
      {
        hostname: url.hostname,
        port: url.port,
        path: url.pathname + url.search,
        method,
        headers
      },
      (res) => {
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const raw = Buffer.concat(chunks);
          let json = null;
          if ((res.headers['content-type'] || '').includes('application/json')) {
            json = JSON.parse(raw.toString('utf8'));
          }
          resolve({
            status: res.statusCode,
            headers: res.headers,
            raw,
            json
          });
        });
      }
    );

    req.on('error', reject);
    if (data) req.write(data);
    req.end();
  });
}

function extractCookie(headers) {
  const setCookie = headers['set-cookie'];
  if (!setCookie || !setCookie.length) return '';
  return setCookie[0].split(';')[0];
}

async function runTests() {
  await initDatabase();
  // Clean up any leftover test users
  execute("DELETE FROM students WHERE roll_number IN ('TEST26CS01', 'TEST26EC02')");

  const app = createApp();
  const server = await new Promise((resolve) => {
    const s = app.listen(0, '127.0.0.1', () => resolve(s));
  });

  const { port } = server.address();
  const baseUrl = `http://127.0.0.1:${port}`;
  let passed = 0;

  function check(label, fn) {
    return fn().then(() => {
      passed += 1;
      console.log(`PASS: ${label}`);
    });
  }

  try {
    await check('1. Unauthenticated requests are blocked', async () => {
      const menuRes = await request(baseUrl, '/api/menu');
      assert.strictEqual(menuRes.status, 401);
      const ordersRes = await request(baseUrl, '/api/orders');
      assert.strictEqual(ordersRes.status, 401);
    });

    let cookie1 = '';

    await check('2. Student registration hashes password and creates session', async () => {
      const res = await request(baseUrl, '/api/auth/signup', {
        method: 'POST',
        body: {
          studentName: 'Aarav Sharma',
          rollNumber: 'TEST26CS01',
          department: 'CSE',
          yearOfStudy: '3rd Year',
          mobileNumber: '9876543210',
          password: 'Password123',
          confirmPassword: 'Password123'
        }
      });
      assert.strictEqual(res.status, 201);
      assert.strictEqual(res.json.student.rollNumber, 'TEST26CS01');
      assert.strictEqual(res.json.student.password_hash, undefined);
      cookie1 = extractCookie(res.headers);
      assert.ok(cookie1.startsWith('cb_session='));

      const dbRow = queryOne("SELECT password_hash FROM students WHERE roll_number = 'TEST26CS01'");
      assert.ok(dbRow && dbRow.password_hash.includes(':'));
      assert.notStrictEqual(dbRow.password_hash, 'Password123');
    });

    await check('3. Duplicate Roll Number signup is rejected with 409', async () => {
      const res = await request(baseUrl, '/api/auth/signup', {
        method: 'POST',
        body: {
          studentName: 'Aarav Sharma',
          rollNumber: 'TEST26CS01',
          department: 'CSE',
          yearOfStudy: '3rd Year',
          mobileNumber: '9876543210',
          password: 'Password123',
          confirmPassword: 'Password123'
        }
      });
      assert.strictEqual(res.status, 409);
    });

    await check('4. Logout & Login validation (invalid & valid credentials)', async () => {
      const outRes = await request(baseUrl, '/api/auth/logout', { method: 'POST', cookie: cookie1 });
      assert.strictEqual(outRes.status, 200);

      const badPass = await request(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { studentName: 'Aarav Sharma', rollNumber: 'TEST26CS01', password: 'WrongPassword' }
      });
      assert.strictEqual(badPass.status, 401);

      const badName = await request(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { studentName: 'Wrong Student', rollNumber: 'TEST26CS01', password: 'Password123' }
      });
      assert.strictEqual(badName.status, 401);

      const goodLogin = await request(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { studentName: 'Aarav Sharma', rollNumber: 'TEST26CS01', password: 'Password123' }
      });
      assert.strictEqual(goodLogin.status, 200);
      cookie1 = extractCookie(goodLogin.headers);
    });

    await check('5. Forgot password updates password and allows login', async () => {
      const resetRes = await request(baseUrl, '/api/auth/forgot-password', {
        method: 'POST',
        body: {
          rollNumber: 'TEST26CS01',
          mobileNumber: '9876543210',
          newPassword: 'NewPassword456',
          confirmPassword: 'NewPassword456'
        }
      });
      assert.strictEqual(resetRes.status, 200);

      const loginNew = await request(baseUrl, '/api/auth/login', {
        method: 'POST',
        body: { studentName: 'Aarav Sharma', rollNumber: 'TEST26CS01', password: 'NewPassword456' }
      });
      assert.strictEqual(loginNew.status, 200);
      cookie1 = extractCookie(loginNew.headers);
    });

    let menuItems = [];
    await check('6. Menu contains all 15 exact dishes, fixed prices, and unique images', async () => {
      const res = await request(baseUrl, '/api/menu', { cookie: cookie1 });
      assert.strictEqual(res.status, 200);
      menuItems = res.json.items;
      assert.strictEqual(menuItems.length, 15);

      const imageSet = new Set();
      for (const expected of EXPECTED_MENU) {
        const found = menuItems.find((i) => i.name === expected.name);
        assert.ok(found, `Missing menu item: ${expected.name}`);
        assert.strictEqual(found.price, expected.price, `Price mismatch for ${expected.name}`);
        assert.strictEqual(found.category, expected.category, `Category mismatch for ${expected.name}`);
        assert.ok(!imageSet.has(found.imageUrl), `Duplicate image URL: ${found.imageUrl}`);
        imageSet.add(found.imageUrl);

        const imgRes = await request(baseUrl, found.imageUrl);
        assert.strictEqual(imgRes.status, 200, `Image failed to load: ${found.imageUrl}`);
        assert.ok(imgRes.raw.length > 5000, `Image unexpectedly small: ${found.imageUrl}`);
      }

      const heroImg = await request(baseUrl, '/images/backgrounds/login-hero-dish.jpg');
      const bgImg = await request(baseUrl, '/images/backgrounds/menu-background.jpg');
      assert.strictEqual(heroImg.status, 200);
      assert.strictEqual(bgImg.status, 200);
    });

    await check('7. Search and category filtering work accurately', async () => {
      const vegRes = await request(baseUrl, '/api/menu?category=Vegetarian', { cookie: cookie1 });
      assert.strictEqual(vegRes.json.items.length, 5);
      const nonVegRes = await request(baseUrl, '/api/menu?category=Non-Vegetarian', { cookie: cookie1 });
      assert.strictEqual(nonVegRes.json.items.length, 5);
      const bevRes = await request(baseUrl, '/api/menu?category=Beverages', { cookie: cookie1 });
      assert.strictEqual(bevRes.json.items.length, 5);
      const searchRes = await request(baseUrl, '/api/menu?search=biriyani', { cookie: cookie1 });
      assert.strictEqual(searchRes.json.items.length, 1);
      assert.strictEqual(searchRes.json.items[0].name, 'Biriyani');
    });

    await check('8. Cart operations, negative qty rejection, and accurate totals', async () => {
      const negRes = await request(baseUrl, '/api/cart', {
        method: 'PUT',
        cookie: cookie1,
        body: { menuItemId: 8, quantity: -2 }
      });
      assert.strictEqual(negRes.status, 400);

      // Add 2x Biriyani (₹120 * 2 = ₹240)
      let cart = await request(baseUrl, '/api/cart', {
        method: 'PUT',
        cookie: cookie1,
        body: { menuItemId: 8, quantity: 2 }
      });
      assert.strictEqual(cart.status, 200);
      assert.strictEqual(cart.json.grandTotal, 240);

      // Add 3x Tea (₹10 * 3 = ₹30) -> Grand Total = ₹270
      cart = await request(baseUrl, '/api/cart', {
        method: 'PUT',
        cookie: cookie1,
        body: { menuItemId: 13, quantity: 3 }
      });
      assert.strictEqual(cart.json.totalCount, 5);
      assert.strictEqual(cart.json.grandTotal, 270);

      // Add Veg Noodles (₹70 * 1) then remove it
      await request(baseUrl, '/api/cart', {
        method: 'PUT',
        cookie: cookie1,
        body: { menuItemId: 1, quantity: 1 }
      });
      cart = await request(baseUrl, '/api/cart', {
        method: 'PUT',
        cookie: cookie1,
        body: { menuItemId: 1, quantity: 0 }
      });
      assert.strictEqual(cart.json.items.length, 2);
      assert.strictEqual(cart.json.grandTotal, 270);
    });

    let createdOrderCode = '';
    await check('9. Demo UPI checkout validates server prices & saves order', async () => {
      // Send a bogus client price to ensure server ignores it and computes from DB
      const orderRes = await request(baseUrl, '/api/orders', {
        method: 'POST',
        cookie: cookie1,
        body: {
          paymentMethod: 'Google Pay',
          upiId: 'test26cs01@campusdemo',
          notes: 'Extra raita please',
          items: [
            { menuItemId: 8, quantity: 2, price: 1 },
            { menuItemId: 13, quantity: 3, price: 1 }
          ]
        }
      });
      assert.strictEqual(orderRes.status, 201);
      const order = orderRes.json.order;
      assert.ok(order.orderCode.startsWith('CB-'));
      assert.strictEqual(order.grandTotal, 270);
      assert.strictEqual(order.paymentStatus, 'Demo Payment Successful');
      assert.strictEqual(order.paymentMethod, 'Google Pay');
      createdOrderCode = order.orderCode;

      // Verify cart was cleared automatically
      const cartAfter = await request(baseUrl, '/api/cart', { cookie: cookie1 });
      assert.strictEqual(cartAfter.json.items.length, 0);
    });

    await check('10. Order history returns order and isolates across students', async () => {
      const historyRes = await request(baseUrl, '/api/orders', { cookie: cookie1 });
      assert.strictEqual(historyRes.status, 200);
      assert.strictEqual(historyRes.json.orders.length, 1);
      assert.strictEqual(historyRes.json.orders[0].orderCode, createdOrderCode);

      // Register second student and ensure they cannot see Student 1's order
      const s2Res = await request(baseUrl, '/api/auth/signup', {
        method: 'POST',
        body: {
          studentName: 'Priya Nair',
          rollNumber: 'TEST26EC02',
          department: 'ECE',
          yearOfStudy: '2nd Year',
          mobileNumber: '9876501234',
          password: 'Password123',
          confirmPassword: 'Password123'
        }
      });
      const cookie2 = extractCookie(s2Res.headers);
      const s2Orders = await request(baseUrl, '/api/orders', { cookie: cookie2 });
      assert.strictEqual(s2Orders.json.orders.length, 0);

      const s2Peek = await request(baseUrl, `/api/orders/${createdOrderCode}`, { cookie: cookie2 });
      assert.strictEqual(s2Peek.status, 404);
    });

    console.log(`\nALL ${passed} END-TO-END TESTS PASSED!`);
  } finally {
    execute("DELETE FROM students WHERE roll_number IN ('TEST26CS01', 'TEST26EC02')");
    await new Promise((resolve) => server.close(resolve));
  }
}

runTests().catch((err) => {
  console.error('TEST FAILED:', err);
  process.exit(1);
});

const fs = require('fs');
const path = require('path');
const initSqlJs = require('sql.js');

const DB_PATH = path.join(__dirname, 'campus_bites.sqlite');

const MENU_SEED = [
  {
    id: 1,
    slug: 'veg-noodles',
    name: 'Veg Noodles',
    price: 70,
    category: 'Vegetarian',
    description: 'Wok-tossed Hakka noodles with crisp cabbage, carrots, bell peppers, and spring onions.',
    image_url: '/images/food/veg-noodles.jpg',
    prep_time: '8-10 mins'
  },
  {
    id: 2,
    slug: 'chicken-noodles',
    name: 'Chicken Noodles',
    price: 90,
    category: 'Non-Vegetarian',
    description: 'Steaming street-style noodles tossed with tender spiced chicken strips and fresh veggies.',
    image_url: '/images/food/chicken-noodles.jpg',
    prep_time: '10-12 mins'
  },
  {
    id: 3,
    slug: 'egg-noodles',
    name: 'Egg Noodles',
    price: 80,
    category: 'Non-Vegetarian',
    description: 'Savory stir-fried noodles folded with fluffy scrambled eggs, garlic, and soy glaze.',
    image_url: '/images/food/egg-noodles.jpg',
    prep_time: '8-10 mins'
  },
  {
    id: 4,
    slug: 'veg-manchuria',
    name: 'Veg Manchuria',
    price: 70,
    category: 'Vegetarian',
    description: 'Crispy vegetable dumplings glazed in tangy Indo-Chinese garlic-chili soy sauce.',
    image_url: '/images/food/veg-manchuria.jpg',
    prep_time: '10-12 mins'
  },
  {
    id: 5,
    slug: 'veg-fried-rice',
    name: 'Veg Fried Rice',
    price: 75,
    category: 'Vegetarian',
    description: 'Fragrant basmati rice stir-fried with finely diced garden vegetables and aromatic spices.',
    image_url: '/images/food/veg-fried-rice.jpg',
    prep_time: '8-10 mins'
  },
  {
    id: 6,
    slug: 'chicken-fried-rice',
    name: 'Chicken Fried Rice',
    price: 85,
    category: 'Non-Vegetarian',
    description: 'Classic canteen favorite fried rice loaded with juicy marinated chicken bites and herbs.',
    image_url: '/images/food/chicken-fried-rice.jpg',
    prep_time: '10-12 mins'
  },
  {
    id: 7,
    slug: 'egg-fried-rice',
    name: 'Egg Fried Rice',
    price: 80,
    category: 'Non-Vegetarian',
    description: 'Fluffy wok-seared rice tossed with golden egg ribbons, black pepper, and scallions.',
    image_url: '/images/food/egg-fried-rice.jpg',
    prep_time: '8-10 mins'
  },
  {
    id: 8,
    slug: 'biriyani',
    name: 'Biriyani',
    price: 120,
    category: 'Non-Vegetarian',
    description: 'Aromatic dum-cooked spiced chicken biriyani served with cooling raita and salan.',
    image_url: '/images/food/biriyani.jpg',
    prep_time: '10-15 mins'
  },
  {
    id: 9,
    slug: 'chapathi',
    name: 'Chapathi',
    price: 50,
    category: 'Vegetarian',
    description: 'Soft whole-wheat phulka chapathis served hot with flavorful mixed vegetable kurma.',
    image_url: '/images/food/chapathi.jpg',
    prep_time: '6-8 mins'
  },
  {
    id: 10,
    slug: 'cool-drinks',
    name: 'Cool Drinks',
    price: 20,
    category: 'Beverages',
    description: 'Chilled carbonated soft drink served ice-cold straight from the canteen cooler.',
    image_url: '/images/food/cool-drinks.jpg',
    prep_time: '2 mins'
  },
  {
    id: 11,
    slug: 'butter-milk',
    name: 'Butter Milk',
    price: 10,
    category: 'Beverages',
    description: 'Refreshing spiced chaas churned with fresh curd, roasted cumin, curry leaves, and ginger.',
    image_url: '/images/food/butter-milk.jpg',
    prep_time: '2 mins'
  },
  {
    id: 12,
    slug: 'lassi',
    name: 'Lassi',
    price: 12,
    category: 'Beverages',
    description: 'Thick, creamy sweet Punjabi yogurt lassi topped with a hint of cardamom.',
    image_url: '/images/food/lassi.jpg',
    prep_time: '3 mins'
  },
  {
    id: 13,
    slug: 'tea',
    name: 'Tea',
    price: 10,
    category: 'Beverages',
    description: 'Hot brewed Indian masala chai simmered with milk, ginger, and crushed cardamom.',
    image_url: '/images/food/tea.jpg',
    prep_time: '3 mins'
  },
  {
    id: 14,
    slug: 'coffee',
    name: 'Coffee',
    price: 15,
    category: 'Beverages',
    description: 'Rich frothy filter coffee brewed strong with steamed milk for instant campus energy.',
    image_url: '/images/food/coffee.jpg',
    prep_time: '3 mins'
  },
  {
    id: 15,
    slug: 'meals',
    name: 'Meals',
    price: 90,
    category: 'Vegetarian',
    description: 'Wholesome South Indian thali with steamed rice, sambar, rasam, poriyal, curd, and papad.',
    image_url: '/images/food/meals.jpg',
    prep_time: '5-8 mins'
  }
];

let dbInstance = null;

function persistDatabase() {
  if (!dbInstance) return;
  const data = dbInstance.export();
  fs.writeFileSync(DB_PATH, Buffer.from(data));
}

function queryAll(sql, params = []) {
  const stmt = dbInstance.prepare(sql);
  stmt.bind(params);
  const rows = [];
  while (stmt.step()) {
    rows.push(stmt.getAsObject());
  }
  stmt.free();
  return rows;
}

function queryOne(sql, params = []) {
  const rows = queryAll(sql, params);
  return rows.length > 0 ? rows[0] : null;
}

function execute(sql, params = [], { persist = true } = {}) {
  const stmt = dbInstance.prepare(sql);
  stmt.run(params);
  stmt.free();
  const lastInsertRowid = queryOne('SELECT last_insert_rowid() AS id')?.id ?? null;
  const changes = dbInstance.getRowsModified();
  if (persist) {
    persistDatabase();
  }
  return { lastInsertRowid, changes };
}

function runTransaction(fn) {
  dbInstance.run('BEGIN TRANSACTION');
  try {
    const result = fn();
    dbInstance.run('COMMIT');
    persistDatabase();
    return result;
  } catch (err) {
    try {
      dbInstance.run('ROLLBACK');
    } catch (_) {
      // Ignore rollback failure if transaction was already closed
    }
    throw err;
  }
}

async function initDatabase() {
  if (dbInstance) return dbInstance;

  const SQL = await initSqlJs();
  if (fs.existsSync(DB_PATH)) {
    const buffer = fs.readFileSync(DB_PATH);
    dbInstance = new SQL.Database(buffer);
  } else {
    dbInstance = new SQL.Database();
  }

  dbInstance.run('PRAGMA foreign_keys = ON;');

  dbInstance.run(`
    CREATE TABLE IF NOT EXISTS students (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      student_name TEXT NOT NULL,
      roll_number TEXT NOT NULL UNIQUE,
      department TEXT NOT NULL,
      year_of_study TEXT NOT NULL,
      mobile_number TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      student_id INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS menu_items (
      id INTEGER PRIMARY KEY,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      price INTEGER NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      image_url TEXT NOT NULL,
      prep_time TEXT NOT NULL,
      is_available INTEGER NOT NULL DEFAULT 1
    );

    CREATE TABLE IF NOT EXISTS cart_items (
      student_id INTEGER NOT NULL,
      menu_item_id INTEGER NOT NULL,
      quantity INTEGER NOT NULL CHECK(quantity > 0),
      PRIMARY KEY (student_id, menu_item_id),
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
      FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_code TEXT NOT NULL UNIQUE,
      student_id INTEGER NOT NULL,
      student_name TEXT NOT NULL,
      roll_number TEXT NOT NULL,
      grand_total INTEGER NOT NULL,
      payment_method TEXT NOT NULL,
      payment_reference TEXT NOT NULL,
      payment_status TEXT NOT NULL,
      order_status TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL,
      FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS order_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      order_id INTEGER NOT NULL,
      menu_item_id INTEGER NOT NULL,
      item_name TEXT NOT NULL,
      unit_price INTEGER NOT NULL,
      quantity INTEGER NOT NULL,
      item_total INTEGER NOT NULL,
      FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
      FOREIGN KEY (menu_item_id) REFERENCES menu_items(id)
    );
  `);

  runTransaction(() => {
    for (const item of MENU_SEED) {
      execute(
        `INSERT INTO menu_items (id, slug, name, price, category, description, image_url, prep_time, is_available)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1)
         ON CONFLICT(id) DO UPDATE SET
           slug = excluded.slug,
           name = excluded.name,
           price = excluded.price,
           category = excluded.category,
           description = excluded.description,
           image_url = excluded.image_url,
           prep_time = excluded.prep_time,
           is_available = 1`,
        [
          item.id,
          item.slug,
          item.name,
          item.price,
          item.category,
          item.description,
          item.image_url,
          item.prep_time
        ],
        { persist: false }
      );
    }
  });

  return dbInstance;
}

module.exports = {
  initDatabase,
  queryAll,
  queryOne,
  execute,
  runTransaction,
  MENU_SEED
};

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const dataDir = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'krishi_mitra.db');
export const db = new Database(dbPath);

db.pragma('foreign_keys = ON');
db.pragma('journal_mode = WAL');

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      full_name TEXT NOT NULL,
      contact TEXT NOT NULL UNIQUE,
      password_hash TEXT NOT NULL,
      role TEXT NOT NULL DEFAULT 'farmer' CHECK(role IN ('farmer', 'admin')),
      preferred_language TEXT NOT NULL DEFAULT 'en' CHECK(preferred_language IN ('en', 'kn', 'hi')),
      state TEXT NOT NULL DEFAULT 'Karnataka',
      district TEXT NOT NULL DEFAULT 'Bengaluru Rural',
      village TEXT NOT NULL DEFAULT '',
      pin_code TEXT NOT NULL DEFAULT '',
      primary_crops TEXT NOT NULL DEFAULT '[]',
      farm_size REAL,
      latitude REAL,
      longitude REAL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token TEXT PRIMARY KEY,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      expires_at TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS password_resets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      code_hash TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      used INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS crops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      category TEXT NOT NULL,
      perishability TEXT NOT NULL CHECK(perishability IN ('high', 'medium', 'low')),
      ideal_temp_min REAL NOT NULL,
      ideal_temp_max REAL NOT NULL,
      ideal_humidity_max REAL NOT NULL,
      typical_days_to_harvest INTEGER NOT NULL,
      monitoring_notes TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS farmer_crops (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      crop_id INTEGER REFERENCES crops(id) ON DELETE SET NULL,
      crop_name TEXT NOT NULL,
      variety TEXT NOT NULL DEFAULT '',
      sowing_date TEXT NOT NULL,
      expected_harvest_date TEXT NOT NULL,
      cultivated_area REAL NOT NULL DEFAULT 1,
      area_unit TEXT NOT NULL DEFAULT 'acres',
      location TEXT NOT NULL DEFAULT '',
      crop_stage TEXT NOT NULL DEFAULT 'Vegetative',
      notes TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS markets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      apmc_code TEXT NOT NULL,
      state TEXT NOT NULL,
      district TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      market_type TEXT NOT NULL DEFAULT 'APMC'
    );

    CREATE TABLE IF NOT EXISTS mandi_prices (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      commodity TEXT NOT NULL,
      market_id INTEGER REFERENCES markets(id) ON DELETE SET NULL,
      market_name TEXT NOT NULL,
      state TEXT NOT NULL,
      district TEXT NOT NULL,
      min_price REAL NOT NULL,
      max_price REAL NOT NULL,
      modal_price REAL NOT NULL,
      unit TEXT NOT NULL DEFAULT '₹/Quintal',
      arrival_date TEXT NOT NULL,
      source TEXT NOT NULL,
      is_sample INTEGER NOT NULL DEFAULT 0,
      fetched_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS weather_records (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      location_key TEXT NOT NULL UNIQUE,
      location_label TEXT NOT NULL,
      latitude REAL NOT NULL,
      longitude REAL NOT NULL,
      current_json TEXT NOT NULL,
      forecast_json TEXT NOT NULL,
      fetched_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS equipment_listings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      rental_price REAL NOT NULL,
      pricing_unit TEXT NOT NULL DEFAULT 'day',
      village TEXT NOT NULL,
      district TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'Karnataka',
      latitude REAL,
      longitude REAL,
      availability TEXT NOT NULL DEFAULT 'available' CHECK(availability IN ('available', 'booked', 'unavailable')),
      owner_contact TEXT NOT NULL,
      is_moderated INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS storage_listings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      image_url TEXT NOT NULL DEFAULT '',
      rental_price REAL NOT NULL,
      pricing_unit TEXT NOT NULL DEFAULT 'quintal/month',
      capacity_quintals REAL NOT NULL DEFAULT 100,
      village TEXT NOT NULL,
      district TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'Karnataka',
      latitude REAL,
      longitude REAL,
      availability TEXT NOT NULL DEFAULT 'available' CHECK(availability IN ('available', 'full', 'unavailable')),
      owner_contact TEXT NOT NULL,
      is_moderated INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS bookings (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      listing_type TEXT NOT NULL CHECK(listing_type IN ('equipment', 'storage')),
      listing_id INTEGER NOT NULL,
      requester_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      owner_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      start_date TEXT NOT NULL,
      end_date TEXT NOT NULL,
      duration_units INTEGER NOT NULL DEFAULT 1,
      total_estimate REAL NOT NULL DEFAULT 0,
      notes TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL DEFAULT 'pending' CHECK(status IN ('pending', 'accepted', 'rejected', 'cancelled', 'completed')),
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS advisor_history (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      language TEXT NOT NULL DEFAULT 'en',
      question TEXT NOT NULL,
      intent TEXT NOT NULL DEFAULT 'general',
      crops_detected TEXT NOT NULL DEFAULT '[]',
      location_used TEXT NOT NULL DEFAULT '',
      answer_json TEXT NOT NULL,
      sources_json TEXT NOT NULL DEFAULT '[]',
      data_freshness TEXT NOT NULL DEFAULT 'live',
      model_used TEXT NOT NULL DEFAULT 'gemini-4-hydrogen',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS alerts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      alert_type TEXT NOT NULL,
      severity TEXT NOT NULL CHECK(severity IN ('low', 'moderate', 'high')),
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      expected_date TEXT NOT NULL,
      recommended_action TEXT NOT NULL,
      target_page TEXT NOT NULL DEFAULT 'weather',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS harvest_reminders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      farmer_crop_id INTEGER NOT NULL REFERENCES farmer_crops(id) ON DELETE CASCADE,
      reminder_date TEXT NOT NULL,
      note TEXT NOT NULL DEFAULT '',
      is_completed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS saved_markets (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      market_id INTEGER REFERENCES markets(id) ON DELETE CASCADE,
      market_name TEXT NOT NULL,
      district TEXT NOT NULL,
      state TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(user_id, market_name)
    );

    CREATE TABLE IF NOT EXISTS notifications (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      category TEXT NOT NULL,
      title TEXT NOT NULL,
      message TEXT NOT NULL,
      severity TEXT NOT NULL DEFAULT 'info',
      target_page TEXT NOT NULL DEFAULT 'dashboard',
      is_read INTEGER NOT NULL DEFAULT 0,
      is_dismissed INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS api_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      service TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      status_code INTEGER NOT NULL,
      latency_ms INTEGER NOT NULL,
      error_message TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS app_settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conversations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      title TEXT NOT NULL DEFAULT 'New Conversation',
      summary TEXT NOT NULL DEFAULT '',
      active_crop TEXT DEFAULT NULL,
      active_location TEXT DEFAULT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS conversation_messages (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      conversation_id INTEGER NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
      role TEXT NOT NULL CHECK(role IN ('user', 'assistant')),
      content TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'en',
      intent TEXT DEFAULT NULL,
      cards_json TEXT DEFAULT NULL,
      sources_json TEXT DEFAULT NULL,
      model_used TEXT DEFAULT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_mandi_commodity ON mandi_prices(commodity);
    CREATE INDEX IF NOT EXISTS idx_mandi_market ON mandi_prices(market_name);
    CREATE INDEX IF NOT EXISTS idx_mandi_date ON mandi_prices(arrival_date);
    CREATE INDEX IF NOT EXISTS idx_farmer_crops_user ON farmer_crops(user_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_requester ON bookings(requester_id);
    CREATE INDEX IF NOT EXISTS idx_bookings_owner ON bookings(owner_id);
    CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
    CREATE INDEX IF NOT EXISTS idx_conversations_user ON conversations(user_id, updated_at);
    CREATE INDEX IF NOT EXISTS idx_conv_messages_conv ON conversation_messages(conversation_id, created_at);
  `);

  seedInitialData();
}

function seedInitialData() {
  const cropCount = (db.prepare('SELECT COUNT(*) as c FROM crops').get() as { c: number }).c;
  if (cropCount === 0) {
    const insertCrop = db.prepare(`
      INSERT INTO crops (name, category, perishability, ideal_temp_min, ideal_temp_max, ideal_humidity_max, typical_days_to_harvest, monitoring_notes)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `);
    const cropsData = [
      ['Tomato', 'Vegetable', 'high', 18, 30, 75, 75, 'Monitor fruit firmness, rain cracking risk, and morning harvesting windows to preserve shelf life.'],
      ['Onion', 'Vegetable', 'medium', 15, 32, 65, 110, 'Watch neck-fall maturity and avoid harvesting during wet soil or high-humidity days to protect bulb curing.'],
      ['Potato', 'Vegetable', 'medium', 14, 26, 75, 95, 'Check tuber skin set before lifting; avoid prolonged wet storage to prevent soft rot.'],
      ['Ragi', 'Millet', 'low', 20, 34, 70, 115, 'Monitor earhead maturity and dry threshing conditions; ensure moisture drops below 12% before grain storage.'],
      ['Maize', 'Cereal', 'low', 18, 34, 70, 105, 'Inspect cob husk drying and kernel dent stage; protect harvested cobs from unseasonal showers.'],
      ['Paddy', 'Cereal', 'low', 22, 35, 80, 125, 'Track grain yellowing (80-85% panicle maturity) and schedule combine harvesting during dry windows.'],
      ['Groundnut', 'Oilseed', 'low', 22, 34, 65, 110, 'Check pod shell darkening inside; cure pods thoroughly under shade/sun to avoid moisture buildup.'],
      ['Chilli', 'Spice', 'medium', 20, 33, 70, 130, 'Pick mature red pods in dry weather and dry evenly on clean tarpaulins to keep colour and grade high.'],
      ['Cotton', 'Fiber', 'low', 21, 35, 65, 150, 'Pick open bolls after morning dew dries; store clean lint away from damp surfaces.'],
      ['Tur Dal', 'Pulse', 'low', 20, 34, 68, 160, 'Monitor pod browning and harvest before shattering; dry pulse grains well before bagging.'],
    ];
    for (const c of cropsData) {
      insertCrop.run(...c);
    }
  }

  const marketCount = (db.prepare('SELECT COUNT(*) as c FROM markets').get() as { c: number }).c;
  if (marketCount === 0) {
    const insertMarket = db.prepare(`
      INSERT INTO markets (name, apmc_code, state, district, latitude, longitude, market_type)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const marketsData = [
      ['Kolar APMC', 'KA-KLR-01', 'Karnataka', 'Kolar', 13.1367, 78.1292, 'APMC'],
      ['Yeshwanthpur APMC', 'KA-BLR-01', 'Karnataka', 'Bengaluru Urban', 13.0250, 77.5478, 'APMC'],
      ['Chikkaballapur APMC', 'KA-CKB-01', 'Karnataka', 'Chikkaballapur', 13.4355, 77.7315, 'APMC'],
      ['Mysuru Bandipalya APMC', 'KA-MYS-01', 'Karnataka', 'Mysuru', 12.2562, 76.6525, 'APMC'],
      ['Hubballi Amargol APMC', 'KA-HBL-01', 'Karnataka', 'Dharwad', 15.3941, 75.0837, 'APMC'],
      ['Belagavi APMC', 'KA-BGM-01', 'Karnataka', 'Belagavi', 15.8626, 74.5180, 'APMC'],
      ['Mandya APMC', 'KA-MND-01', 'Karnataka', 'Mandya', 12.5218, 76.8951, 'APMC'],
      ['Hassan APMC', 'KA-HSN-01', 'Karnataka', 'Hassan', 13.0068, 76.0996, 'APMC'],
      ['Davangere APMC', 'KA-DVG-01', 'Karnataka', 'Davangere', 14.4644, 75.9218, 'APMC'],
      ['Lasalgaon APMC', 'MH-NSK-01', 'Maharashtra', 'Nashik', 20.1456, 74.2286, 'APMC'],
      ['Pune Gultekdi Market Yard', 'MH-PUN-01', 'Maharashtra', 'Pune', 18.4876, 73.8705, 'APMC'],
      ['Guntur Chilli Yard', 'AP-GNT-01', 'Andhra Pradesh', 'Guntur', 16.2908, 80.4316, 'APMC'],
      ['Indore Devi Ahilyabai Mandi', 'MP-IND-01', 'Madhya Pradesh', 'Indore', 22.6952, 75.8548, 'APMC'],
      ['Azadpur Mandi', 'DL-AZD-01', 'Delhi', 'North Delhi', 28.7077, 77.1732, 'APMC'],
    ];
    for (const m of marketsData) {
      insertMarket.run(...m);
    }
  }

  const priceCount = (db.prepare('SELECT COUNT(*) as c FROM mandi_prices').get() as { c: number }).c;
  if (priceCount === 0) {
    const markets = db.prepare('SELECT * FROM markets').all() as Array<{
      id: number; name: string; state: string; district: string;
    }>;
    const marketMap = new Map(markets.map((m) => [m.name, m]));
    const insertPrice = db.prepare(`
      INSERT INTO mandi_prices (commodity, market_id, market_name, state, district, min_price, max_price, modal_price, unit, arrival_date, source, is_sample, fetched_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, '₹/Quintal', ?, 'Agmarknet Reference Dataset (Demo Snapshot)', 1, datetime('now'))
    `);

    const today = new Date();
    const dayStr = (offsetDays: number) => {
      const d = new Date(today);
      d.setDate(d.getDate() - offsetDays);
      return d.toISOString().slice(0, 10);
    };

    const seedRows: Array<[string, string, number, number, number, number]> = [
      // Commodity, Market, offsetDays, min, max, modal
      ['Tomato', 'Kolar APMC', 4, 1500, 2100, 1850],
      ['Tomato', 'Kolar APMC', 3, 1600, 2250, 1950],
      ['Tomato', 'Kolar APMC', 2, 1650, 2350, 2050],
      ['Tomato', 'Kolar APMC', 1, 1750, 2450, 2150],
      ['Tomato', 'Kolar APMC', 0, 1800, 2600, 2250],
      ['Tomato', 'Yeshwanthpur APMC', 2, 1800, 2400, 2100],
      ['Tomato', 'Yeshwanthpur APMC', 1, 1900, 2500, 2220],
      ['Tomato', 'Yeshwanthpur APMC', 0, 1950, 2700, 2380],
      ['Tomato', 'Chikkaballapur APMC', 1, 1650, 2300, 1980],
      ['Tomato', 'Chikkaballapur APMC', 0, 1700, 2400, 2100],
      ['Tomato', 'Mysuru Bandipalya APMC', 0, 1600, 2300, 2000],

      ['Onion', 'Yeshwanthpur APMC', 4, 2100, 2700, 2400],
      ['Onion', 'Yeshwanthpur APMC', 3, 2150, 2750, 2480],
      ['Onion', 'Yeshwanthpur APMC', 2, 2200, 2850, 2550],
      ['Onion', 'Yeshwanthpur APMC', 1, 2250, 2900, 2600],
      ['Onion', 'Yeshwanthpur APMC', 0, 2300, 3050, 2720],
      ['Onion', 'Hubballi Amargol APMC', 2, 2050, 2650, 2380],
      ['Onion', 'Hubballi Amargol APMC', 1, 2100, 2700, 2440],
      ['Onion', 'Hubballi Amargol APMC', 0, 2150, 2800, 2520],
      ['Onion', 'Lasalgaon APMC', 1, 2200, 2950, 2620],
      ['Onion', 'Lasalgaon APMC', 0, 2250, 3100, 2780],
      ['Onion', 'Pune Gultekdi Market Yard', 0, 2200, 2900, 2640],

      ['Potato', 'Hassan APMC', 3, 1700, 2100, 1920],
      ['Potato', 'Hassan APMC', 2, 1680, 2080, 1900],
      ['Potato', 'Hassan APMC', 1, 1700, 2120, 1910],
      ['Potato', 'Hassan APMC', 0, 1720, 2150, 1940],
      ['Potato', 'Yeshwanthpur APMC', 0, 1850, 2350, 2120],
      ['Potato', 'Indore Devi Ahilyabai Mandi', 0, 1550, 2000, 1790],

      ['Ragi', 'Mandya APMC', 2, 3100, 3550, 3340],
      ['Ragi', 'Mandya APMC', 1, 3150, 3600, 3380],
      ['Ragi', 'Mandya APMC', 0, 3200, 3650, 3420],
      ['Ragi', 'Yeshwanthpur APMC', 0, 3300, 3800, 3550],

      ['Maize', 'Davangere APMC', 2, 2050, 2350, 2210],
      ['Maize', 'Davangere APMC', 1, 2020, 2320, 2180],
      ['Maize', 'Davangere APMC', 0, 2000, 2300, 2160],
      ['Maize', 'Belagavi APMC', 0, 2050, 2360, 2220],

      ['Paddy', 'Mandya APMC', 1, 2280, 2550, 2410],
      ['Paddy', 'Mandya APMC', 0, 2300, 2600, 2450],
      ['Paddy', 'Davangere APMC', 0, 2260, 2540, 2390],

      ['Groundnut', 'Kolar APMC', 0, 5600, 6500, 6100],
      ['Groundnut', 'Davangere APMC', 0, 5700, 6600, 6220],

      ['Chilli', 'Guntur Chilli Yard', 1, 13800, 17200, 15600],
      ['Chilli', 'Guntur Chilli Yard', 0, 14000, 17600, 15900],
      ['Chilli', 'Hubballi Amargol APMC', 0, 13200, 16500, 14900],

      ['Cotton', 'Hubballi Amargol APMC', 0, 6700, 7450, 7120],
      ['Cotton', 'Belagavi APMC', 0, 6650, 7400, 7050],
    ];

    for (const [commodity, mName, offset, minP, maxP, modP] of seedRows) {
      const m = marketMap.get(mName);
      if (m) {
        insertPrice.run(commodity, m.id, m.name, m.state, m.district, minP, maxP, modP, dayStr(offset));
      }
    }
  }

  // Seed Cooperative Owner (non-loginable seed account) for initial Equipment & Storage listings
  const coopUser = db.prepare('SELECT id FROM users WHERE contact = ?').get('coop@krishimitra.local') as { id: number } | undefined;
  let coopId: number;
  if (!coopUser) {
    const info = db.prepare(`
      INSERT INTO users (full_name, contact, password_hash, role, preferred_language, state, district, village, pin_code, primary_crops, latitude, longitude)
      VALUES (?, ?, '!DISABLED_COOP_SEED!', 'farmer', 'en', 'Karnataka', 'Kolar', 'Malur', '563130', '["Tomato","Ragi"]', 13.0044, 77.9383)
    `).run('Sahakari Krishi Seva Kendra', 'coop@krishimitra.local');
    coopId = Number(info.lastInsertRowid);
  } else {
    coopId = coopUser.id;
  }

  const equipCount = (db.prepare('SELECT COUNT(*) as c FROM equipment_listings').get() as { c: number }).c;
  if (equipCount === 0) {
    const insertEquip = db.prepare(`
      INSERT INTO equipment_listings (owner_id, title, category, description, image_url, rental_price, pricing_unit, village, district, state, latitude, longitude, availability, owner_contact)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?)
    `);
    insertEquip.run(
      coopId,
      'Mahindra 575 DI Tractor + Disc Plough',
      'Tractors',
      '45 HP well-maintained tractor available with 3-bottom disc plough and driver support for deep tillage and field preparation.',
      '/src/assets/images/equip_tractor_field_1796970375207.jpg',
      650,
      'hour',
      'Malur',
      'Kolar',
      'Karnataka',
      13.0044,
      77.9383,
      '+91 98450 11223'
    );
    insertEquip.run(
      coopId,
      'Multi-Crop Combine Harvester',
      'Harvesters',
      'High-efficiency paddy and maize combine harvester with trained operator. Minimizes grain shattering during dry harvest windows.',
      '/src/assets/images/equip_harvester_grain_1796970375316.jpg',
      2200,
      'hour',
      'Mandya Rural',
      'Mandya',
      'Karnataka',
      12.5218,
      76.8951,
      '+91 98450 44556'
    );
    insertEquip.run(
      coopId,
      'Power Tiller & 600L Boom Sprayer Set',
      'Power tillers',
      'Compact 13 HP Kirloskar power tiller paired with motorized 600L tank sprayer, ideal for inter-cultivation in vegetable rows.',
      '/src/assets/images/equip_sprayer_tiller_1796970377060.jpg',
      1400,
      'day',
      'Doddaballapur',
      'Bengaluru Rural',
      'Karnataka',
      13.2927,
      77.5432,
      '+91 98450 77889'
    );
  }

  const storageCount = (db.prepare('SELECT COUNT(*) as c FROM storage_listings').get() as { c: number }).c;
  if (storageCount === 0) {
    const insertStorage = db.prepare(`
      INSERT INTO storage_listings (owner_id, title, category, description, image_url, rental_price, pricing_unit, capacity_quintals, village, district, state, latitude, longitude, availability, owner_contact)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?)
    `);
    insertStorage.run(
      coopId,
      'Kolar Agro Cold Storage Bay 3',
      'Cold storage',
      'Temperature-controlled bay (4°C to 12°C) suited for tomatoes, potatoes, and fresh horticultural produce with digital humidity logs.',
      '/src/assets/images/storage_cold_warehouse_1796970376953.jpg',
      120,
      'quintal/month',
      850,
      'Vemagal',
      'Kolar',
      'Karnataka',
      13.1895,
      78.0190,
      '+91 98450 33221'
    );
    insertStorage.run(
      coopId,
      'Mandya Ventilated Grain & Pulse Godown',
      'Grain storage',
      'Dry, rodent-proof, palletized warehouse space for ragi, paddy, maize, and tur dal with moisture check at intake.',
      '/src/assets/images/storage_cold_warehouse_1796970376953.jpg',
      55,
      'quintal/month',
      1500,
      'Maddur',
      'Mandya',
      'Karnataka',
      12.5842,
      77.0439,
      '+91 98450 66778'
    );
  }

  // Default app settings
  const upsertSetting = db.prepare(`INSERT OR IGNORE INTO app_settings (key, value) VALUES (?, ?)`);
  upsertSetting.run('ai_provider', 'google-gemini');
  upsertSetting.run('active_model', 'gemini-4-hydrogen');
  upsertSetting.run('market_source_mode', process.env.DATA_GOV_API_KEY ? 'live-and-reference' : 'reference-snapshot');
}

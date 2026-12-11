import 'dotenv/config';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import { createServer as createViteServer } from 'vite';
import { db, initDatabase } from './src/server/db.ts';
import {
  attachUserOptional,
  clearSessionCookie,
  createSession,
  deleteSession,
  hashPassword,
  parseUserRow,
  requireAdmin,
  requireAuth,
  setSessionCookie,
  verifyPassword,
  type AuthedRequest,
} from './src/server/auth.ts';
import { geocodeLocation, getWeatherForLocation } from './src/server/services/weatherService.ts';
import {
  compareMarketsForCommodity,
  getPriceTrends,
  haversineKm,
  searchMandiPrices,
  syncLiveDataGovPrices,
} from './src/server/services/mandiService.ts';
import { askKrishiAdvisor, processConversationalMessage } from './src/server/services/advisorService.ts';

initDatabase();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '4mb' }));

// Ensure uploads directory exists
const uploadsDir = path.resolve(process.cwd(), 'uploads');
if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
app.use('/uploads', express.static(uploadsDir));

// Simple rate limiter
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
function rateLimit(maxRequests: number, windowMs: number) {
  return (req: Request, res: Response, next: NextFunction) => {
    const key = `${req.ip || 'unknown'}:${req.baseUrl}`;
    const now = Date.now();
    let bucket = rateBuckets.get(key);
    if (!bucket || now > bucket.resetAt) {
      bucket = { count: 0, resetAt: now + windowMs };
      rateBuckets.set(key, bucket);
    }
    bucket.count++;
    if (bucket.count > maxRequests) {
      res.status(429).json({ error: 'Too many requests. Please pause briefly and try again.' });
      return;
    }
    next();
  };
}

app.use('/api', rateLimit(160, 60_000));
app.use('/api/auth', rateLimit(30, 60_000));

// Helper to save validated base64 image uploads safely
function saveValidatedBase64Image(dataUrl: string): string | null {
  if (!dataUrl || typeof dataUrl !== 'string') return null;
  if (dataUrl.startsWith('/src/assets/') || dataUrl.startsWith('/uploads/')) {
    return dataUrl;
  }
  const match = dataUrl.match(/^data:(image\/(jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error('Only JPEG, PNG, or WebP images are permitted.');
  }
  const mime = match[1];
  const ext = match[2] === 'jpeg' ? 'jpg' : match[2];
  const buffer = Buffer.from(match[3], 'base64');
  if (buffer.length > 2 * 1024 * 1024) {
    throw new Error('Image size must not exceed 2 MB.');
  }
  // Magic byte verification
  const isJpg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isWebp = buffer.slice(0, 4).toString('ascii') === 'RIFF' && buffer.slice(8, 12).toString('ascii') === 'WEBP';
  if ((mime === 'image/jpeg' && !isJpg) || (mime === 'image/png' && !isPng) || (mime === 'image/webp' && !isWebp)) {
    throw new Error('Uploaded file signature does not match declared image format.');
  }
  const fileName = `km_${crypto.randomUUID()}.${ext}`;
  const resolved = path.resolve(uploadsDir, fileName);
  if (!resolved.startsWith(uploadsDir + path.sep)) {
    throw new Error('Invalid file path.');
  }
  fs.writeFileSync(resolved, buffer);
  return `/uploads/${fileName}`;
}

function createNotification(params: {
  userId: number;
  category: string;
  title: string;
  message: string;
  severity?: string;
  targetPage?: string;
}) {
  db.prepare(
    `INSERT INTO notifications (user_id, category, title, message, severity, target_page)
     VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    params.userId,
    params.category,
    params.title,
    params.message,
    params.severity || 'info',
    params.targetPage || 'dashboard'
  );
}

// ======================= AUTHENTICATION =======================

app.post('/api/auth/register', async (req: Request, res: Response) => {
  try {
    const {
      full_name,
      contact,
      password,
      preferred_language = 'en',
      state = 'Karnataka',
      district = 'Bengaluru Rural',
      village = '',
      pin_code = '',
      primary_crops = [],
      farm_size = null,
    } = req.body || {};

    if (!full_name || String(full_name).trim().length < 2) {
      res.status(400).json({ error: 'Please enter your full name.' });
      return;
    }
    if (!contact || String(contact).trim().length < 4) {
      res.status(400).json({ error: 'Please provide a valid mobile number or email address.' });
      return;
    }
    if (!password || String(password).length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters long.' });
      return;
    }
    if (!['en', 'kn', 'hi'].includes(preferred_language)) {
      res.status(400).json({ error: 'Preferred language must be English, Kannada, or Hindi.' });
      return;
    }

    const cleanContact = String(contact).trim().toLowerCase();
    const existing = db.prepare('SELECT id FROM users WHERE contact = ?').get(cleanContact);
    if (existing) {
      res.status(409).json({ error: 'An account with this mobile number or email already exists.' });
      return;
    }

    const geo = await geocodeLocation(pin_code || `${village} ${district} ${state}`);
    const passwordHash = hashPassword(String(password));
    const cropsJson = JSON.stringify(Array.isArray(primary_crops) ? primary_crops : []);

    const info = db
      .prepare(
        `INSERT INTO users (full_name, contact, password_hash, role, preferred_language, state, district, village, pin_code, primary_crops, farm_size, latitude, longitude)
         VALUES (?, ?, ?, 'farmer', ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        String(full_name).trim(),
        cleanContact,
        passwordHash,
        preferred_language,
        String(state).trim(),
        String(district).trim(),
        String(village).trim(),
        String(pin_code).trim(),
        cropsJson,
        farm_size ? Number(farm_size) : null,
        geo?.latitude ?? 13.1367,
        geo?.longitude ?? 78.1292
      );

    const userId = Number(info.lastInsertRowid);
    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const user = parseUserRow(userRow);
    const session = createSession(userId);
    setSessionCookie(res, session.token);

    createNotification({
      userId,
      category: 'system',
      title: 'Welcome to Krishi Mitra',
      message: `Your farmer workspace is configured for ${user.village || user.district}, ${user.state}. Add your active crops in My Farm to receive harvest and weather alerts.`,
      severity: 'info',
      targetPage: 'my-farm',
    });

    res.status(201).json({ user, token: session.token });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Registration failed.' });
  }
});

app.post('/api/auth/login', (req: Request, res: Response) => {
  const { contact, password } = req.body || {};
  if (!contact || !password) {
    res.status(400).json({ error: 'Mobile/email and password are required.' });
    return;
  }
  const cleanContact = String(contact).trim().toLowerCase();
  const row = db.prepare('SELECT * FROM users WHERE contact = ?').get(cleanContact) as any;
  if (!row || !verifyPassword(String(password), row.password_hash)) {
    res.status(401).json({ error: 'Invalid mobile/email or password.' });
    return;
  }

  const user = parseUserRow(row);
  const session = createSession(user.id);
  setSessionCookie(res, session.token);
  res.json({ user, token: session.token });
});

app.post('/api/auth/logout', attachUserOptional, (req: AuthedRequest, res: Response) => {
  if (req.sessionToken) {
    deleteSession(req.sessionToken);
  }
  clearSessionCookie(res);
  res.json({ ok: true });
});

app.get('/api/auth/me', attachUserOptional, (req: AuthedRequest, res: Response) => {
  if (!req.user) {
    res.json({ user: null });
    return;
  }
  res.json({ user: req.user, token: req.sessionToken });
});

app.post('/api/auth/forgot-password', (req: Request, res: Response) => {
  const { contact } = req.body || {};
  if (!contact) {
    res.status(400).json({ error: 'Please enter your registered mobile number or email.' });
    return;
  }
  const cleanContact = String(contact).trim().toLowerCase();
  const row = db.prepare('SELECT id FROM users WHERE contact = ?').get(cleanContact) as { id: number } | undefined;
  if (!row) {
    res.json({
      requested: true,
      message: 'If an account matches this contact, a 6-digit verification code has been issued.',
    });
    return;
  }
  const code = String(crypto.randomInt(100000, 999999));
  const codeHash = hashPassword(code);
  const expiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();
  db.prepare('INSERT INTO password_resets (user_id, code_hash, expires_at) VALUES (?, ?, ?)').run(
    row.id,
    codeHash,
    expiresAt
  );
  // Since external SMS/email gateway isn't configured, we explicitly state this is an in-app recovery code preview
  res.json({
    requested: true,
    inAppResetNotice:
      'External SMS/Email delivery is not configured in this environment. Use the verification code shown below within 15 minutes to reset your password.',
    verificationCode: code,
  });
});

app.post('/api/auth/reset-password', (req: Request, res: Response) => {
  const { contact, code, new_password } = req.body || {};
  if (!contact || !code || !new_password || String(new_password).length < 6) {
    res.status(400).json({ error: 'Valid contact, verification code, and password (6+ chars) are required.' });
    return;
  }
  const cleanContact = String(contact).trim().toLowerCase();
  const userRow = db.prepare('SELECT id FROM users WHERE contact = ?').get(cleanContact) as { id: number } | undefined;
  if (!userRow) {
    res.status(400).json({ error: 'Invalid reset request.' });
    return;
  }
  const resetRow = db
    .prepare(
      `SELECT * FROM password_resets
       WHERE user_id = ? AND used = 0 AND expires_at > ?
       ORDER BY id DESC LIMIT 1`
    )
    .get(userRow.id, new Date().toISOString()) as any;
  if (!resetRow || !verifyPassword(String(code).trim(), resetRow.code_hash)) {
    res.status(400).json({ error: 'Invalid or expired verification code.' });
    return;
  }
  const newHash = hashPassword(String(new_password));
  db.prepare("UPDATE users SET password_hash = ?, updated_at = datetime('now') WHERE id = ?").run(newHash, userRow.id);
  db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(resetRow.id);
  res.json({ ok: true, message: 'Password updated successfully. You can now log in.' });
});

// Admin setup / claim / elevate flow (no hardcoded boot passwords)
app.get('/api/admin/access-status', attachUserOptional, (req: AuthedRequest, res: Response) => {
  const adminCount = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'").get() as { c: number }).c;
  const hasEnvPasscode = Boolean(process.env.ADMIN_PASSCODE && process.env.ADMIN_PASSCODE.trim().length > 0);
  const storedHash = db.prepare("SELECT value FROM app_settings WHERE key = 'admin_hash'").get() as
    | { value: string }
    | undefined;
  res.json({
    hasAdmin: adminCount > 0 || hasEnvPasscode || Boolean(storedHash?.value),
    isCurrentUserAdmin: req.user?.role === 'admin',
    canClaimFirstAdmin: !hasEnvPasscode && !storedHash?.value && adminCount === 0,
    usingEnvPasscode: hasEnvPasscode,
  });
});

app.post('/api/admin/claim', requireAuth, (req: AuthedRequest, res: Response) => {
  const { passcode } = req.body || {};
  const cleanPasscode = String(passcode || '').trim();
  if (!cleanPasscode || cleanPasscode.length < 6) {
    res.status(400).json({ error: 'Please provide an admin passcode of at least 6 characters.' });
    return;
  }
  const envPass = process.env.ADMIN_PASSCODE?.trim();
  const storedHashRow = db.prepare("SELECT value FROM app_settings WHERE key = 'admin_hash'").get() as
    | { value: string }
    | undefined;
  const adminCount = (db.prepare("SELECT COUNT(*) as c FROM users WHERE role = 'admin'").get() as { c: number }).c;

  if (envPass) {
    if (cleanPasscode !== envPass) {
      res.status(401).json({ error: 'Invalid administrator passcode. Verify the ADMIN_PASSCODE secret configured on the server.' });
      return;
    }
  } else if (storedHashRow?.value) {
    if (!verifyPassword(cleanPasscode, storedHashRow.value)) {
      res.status(401).json({ error: 'Invalid administrator passcode. Please enter the passcode set during first-run admin setup.' });
      return;
    }
  } else if (adminCount === 0) {
    // First-run setup: claim & store hashed admin passcode atomically
    const hash = hashPassword(cleanPasscode);
    db.prepare(
      `INSERT INTO app_settings (key, value, updated_at) VALUES ('admin_hash', ?, datetime('now'))
       ON CONFLICT(key) DO NOTHING`
    ).run(hash);
  } else {
    res.status(409).json({ error: 'Administrator access has already been claimed by another account.' });
    return;
  }

  db.prepare("UPDATE users SET role = 'admin', updated_at = datetime('now') WHERE id = ?").run(req.user!.id);
  const updated = parseUserRow(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id));
  res.json({ user: updated });
});

// ======================= FARMER PROFILE & CROPS =======================

app.put('/api/farmer/profile', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const {
      full_name,
      preferred_language,
      state,
      district,
      village,
      pin_code,
      primary_crops,
      farm_size,
    } = req.body || {};

    const nextLang = ['en', 'kn', 'hi'].includes(preferred_language)
      ? preferred_language
      : req.user!.preferred_language;
    const nextState = state !== undefined ? String(state).trim() : req.user!.state;
    const nextDistrict = district !== undefined ? String(district).trim() : req.user!.district;
    const nextVillage = village !== undefined ? String(village).trim() : req.user!.village;
    const nextPin = pin_code !== undefined ? String(pin_code).trim() : req.user!.pin_code;

    const geo = await geocodeLocation(nextPin || `${nextVillage} ${nextDistrict} ${nextState}`);

    db.prepare(
      `UPDATE users SET
        full_name = ?,
        preferred_language = ?,
        state = ?,
        district = ?,
        village = ?,
        pin_code = ?,
        primary_crops = ?,
        farm_size = ?,
        latitude = COALESCE(?, latitude),
        longitude = COALESCE(?, longitude),
        updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      full_name ? String(full_name).trim() : req.user!.full_name,
      nextLang,
      nextState,
      nextDistrict,
      nextVillage,
      nextPin,
      JSON.stringify(Array.isArray(primary_crops) ? primary_crops : req.user!.primary_crops),
      farm_size !== undefined && farm_size !== '' && farm_size !== null ? Number(farm_size) : req.user!.farm_size,
      geo?.latitude ?? null,
      geo?.longitude ?? null,
      req.user!.id
    );

    const updated = parseUserRow(db.prepare('SELECT * FROM users WHERE id = ?').get(req.user!.id));
    res.json({ user: updated });
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Could not update profile.' });
  }
});

app.get('/api/crops/catalog', (_req: Request, res: Response) => {
  const crops = db.prepare('SELECT * FROM crops ORDER BY name ASC').all();
  res.json({ crops });
});

app.get('/api/farmer/crops', requireAuth, (req: AuthedRequest, res: Response) => {
  const crops = db
    .prepare(
      `SELECT fc.*, c.perishability, c.ideal_temp_min, c.ideal_temp_max, c.ideal_humidity_max, c.monitoring_notes
       FROM farmer_crops fc
       LEFT JOIN crops c ON fc.crop_id = c.id
       WHERE fc.user_id = ?
       ORDER BY fc.expected_harvest_date ASC`
    )
    .all(req.user!.id);
  res.json({ crops });
});

app.post('/api/farmer/crops', requireAuth, (req: AuthedRequest, res: Response) => {
  const { crop_name, variety = '', sowing_date, expected_harvest_date, cultivated_area = 1, area_unit = 'acres', location = '', crop_stage = 'Vegetative', notes = '' } =
    req.body || {};
  if (!crop_name || !sowing_date || !expected_harvest_date) {
    res.status(400).json({ error: 'Crop name, sowing date, and expected harvest date are required.' });
    return;
  }
  const cat = db.prepare('SELECT id FROM crops WHERE LOWER(name) = LOWER(?)').get(String(crop_name).trim()) as
    | { id: number }
    | undefined;
  const info = db
    .prepare(
      `INSERT INTO farmer_crops (user_id, crop_id, crop_name, variety, sowing_date, expected_harvest_date, cultivated_area, area_unit, location, crop_stage, notes)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      req.user!.id,
      cat?.id ?? null,
      String(crop_name).trim(),
      String(variety).trim(),
      sowing_date,
      expected_harvest_date,
      Number(cultivated_area) || 1,
      String(area_unit),
      String(location || req.user!.village || req.user!.district),
      String(crop_stage),
      String(notes)
    );
  const created = db.prepare('SELECT * FROM farmer_crops WHERE id = ?').get(Number(info.lastInsertRowid));
  res.status(201).json({ crop: created });
});

app.put('/api/farmer/crops/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const existing = db.prepare('SELECT * FROM farmer_crops WHERE id = ?').get(Number(req.params.id)) as any;
  if (!existing || existing.user_id !== req.user!.id) {
    res.status(404).json({ error: 'Crop record not found.' });
    return;
  }
  const { variety, expected_harvest_date, cultivated_area, crop_stage, notes } = req.body || {};
  db.prepare(
    `UPDATE farmer_crops SET
      variety = COALESCE(?, variety),
      expected_harvest_date = COALESCE(?, expected_harvest_date),
      cultivated_area = COALESCE(?, cultivated_area),
      crop_stage = COALESCE(?, crop_stage),
      notes = COALESCE(?, notes)
     WHERE id = ? AND user_id = ?`
  ).run(
    variety ?? null,
    expected_harvest_date ?? null,
    cultivated_area !== undefined ? Number(cultivated_area) : null,
    crop_stage ?? null,
    notes ?? null,
    existing.id,
    req.user!.id
  );
  const updated = db.prepare('SELECT * FROM farmer_crops WHERE id = ?').get(existing.id);
  res.json({ crop: updated });
});

app.delete('/api/farmer/crops/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const info = db
    .prepare('DELETE FROM farmer_crops WHERE id = ? AND user_id = ?')
    .run(Number(req.params.id), req.user!.id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Crop record not found.' });
    return;
  }
  res.json({ ok: true });
});

// Harvest reminders
app.get('/api/farmer/reminders', requireAuth, (req: AuthedRequest, res: Response) => {
  const reminders = db
    .prepare(
      `SELECT hr.*, fc.crop_name, fc.variety, fc.expected_harvest_date
       FROM harvest_reminders hr
       JOIN farmer_crops fc ON hr.farmer_crop_id = fc.id
       WHERE hr.user_id = ?
       ORDER BY hr.reminder_date ASC`
    )
    .all(req.user!.id);
  res.json({ reminders });
});

app.post('/api/farmer/reminders', requireAuth, (req: AuthedRequest, res: Response) => {
  const { farmer_crop_id, reminder_date, note = '' } = req.body || {};
  const crop = db
    .prepare('SELECT id, crop_name FROM farmer_crops WHERE id = ? AND user_id = ?')
    .get(Number(farmer_crop_id), req.user!.id) as { id: number; crop_name: string } | undefined;
  if (!crop || !reminder_date) {
    res.status(400).json({ error: 'Valid crop and reminder date required.' });
    return;
  }
  const info = db
    .prepare('INSERT INTO harvest_reminders (user_id, farmer_crop_id, reminder_date, note) VALUES (?, ?, ?, ?)')
    .run(req.user!.id, crop.id, reminder_date, String(note));
  createNotification({
    userId: req.user!.id,
    category: 'harvest',
    title: `Harvest Reminder Scheduled: ${crop.crop_name}`,
    message: `Reminder set for ${reminder_date}${note ? ` — ${note}` : ''}.`,
    severity: 'info',
    targetPage: 'crops',
  });
  res.status(201).json({ reminder: db.prepare('SELECT * FROM harvest_reminders WHERE id = ?').get(Number(info.lastInsertRowid)) });
});

app.patch('/api/farmer/reminders/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const info = db
    .prepare('UPDATE harvest_reminders SET is_completed = ? WHERE id = ? AND user_id = ?')
    .run(req.body?.is_completed ? 1 : 0, Number(req.params.id), req.user!.id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Reminder not found.' });
    return;
  }
  res.json({ ok: true });
});

app.delete('/api/farmer/reminders/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare('DELETE FROM harvest_reminders WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user!.id);
  res.json({ ok: true });
});

// Saved Markets
app.get('/api/farmer/saved-markets', requireAuth, (req: AuthedRequest, res: Response) => {
  const saved = db
    .prepare('SELECT * FROM saved_markets WHERE user_id = ? ORDER BY created_at DESC')
    .all(req.user!.id);
  res.json({ savedMarkets: saved });
});

app.post('/api/farmer/saved-markets', requireAuth, (req: AuthedRequest, res: Response) => {
  const { market_id = null, market_name, district = '', state = '' } = req.body || {};
  if (!market_name) {
    res.status(400).json({ error: 'Market name is required.' });
    return;
  }
  db.prepare(
    `INSERT OR IGNORE INTO saved_markets (user_id, market_id, market_name, district, state) VALUES (?, ?, ?, ?, ?)`
  ).run(req.user!.id, market_id, String(market_name), String(district), String(state));
  res.status(201).json({ savedMarkets: db.prepare('SELECT * FROM saved_markets WHERE user_id = ?').all(req.user!.id) });
});

app.delete('/api/farmer/saved-markets/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare('DELETE FROM saved_markets WHERE id = ? AND user_id = ?').run(Number(req.params.id), req.user!.id);
  res.json({ ok: true });
});

// ======================= WEATHER INTELLIGENCE =======================

app.get('/api/weather/geocode', async (req: Request, res: Response) => {
  const q = String(req.query.q || '').trim();
  if (!q) {
    res.status(400).json({ error: 'Location search query is required.' });
    return;
  }
  const geo = await geocodeLocation(q);
  if (!geo) {
    res.status(404).json({ error: 'Could not find coordinates for that village, district, or PIN code.' });
    return;
  }
  res.json({ location: geo });
});

app.get('/api/weather', attachUserOptional, async (req: AuthedRequest, res: Response) => {
  const lat = req.query.lat ? Number(req.query.lat) : req.user?.latitude ?? 13.1367;
  const lon = req.query.lon ? Number(req.query.lon) : req.user?.longitude ?? 78.1292;
  const label =
    String(req.query.label || '').trim() ||
    [req.user?.village, req.user?.district, req.user?.state].filter(Boolean).join(', ') ||
    'Kolar, Karnataka';
  const cropName = String(req.query.crop || req.user?.primary_crops?.[0] || 'Tomato');

  let cropStage = req.query.stage ? String(req.query.stage).trim() : undefined;
  if (!cropStage && req.user) {
    const matchedCrop = db
      .prepare('SELECT crop_stage FROM farmer_crops WHERE user_id = ? AND LOWER(crop_name) = LOWER(?) ORDER BY id DESC LIMIT 1')
      .get(req.user.id, cropName.trim()) as { crop_stage?: string } | undefined;
    if (matchedCrop?.crop_stage) {
      cropStage = matchedCrop.crop_stage;
    }
  }

  const rawHarvest = String(req.query.harvestStatus || '').trim();
  const harvestingStatus =
    rawHarvest === 'pre_harvest' || rawHarvest === 'ready_to_harvest' || rawHarvest === 'harvested'
      ? rawHarvest
      : undefined;

  const rawStorage = String(req.query.storage || '').trim();
  const storageCondition =
    rawStorage === 'ambient' || rawStorage === 'ventilated' || rawStorage === 'cold_storage'
      ? rawStorage
      : undefined;

  const weather = await getWeatherForLocation({
    latitude: lat,
    longitude: lon,
    label,
    cropName,
    cropStage,
    harvestingStatus,
    storageCondition,
  });

  // Create weather notification once per day for high alerts if authenticated
  if (req.user && weather.available && weather.alerts.some((a) => a.severity === 'high')) {
    const highAlert = weather.alerts.find((a) => a.severity === 'high')!;
    const existsToday = db
      .prepare(
        `SELECT id FROM notifications WHERE user_id = ? AND category = 'weather' AND title = ? AND date(created_at) = date('now')`
      )
      .get(req.user.id, highAlert.alertType);
    if (!existsToday) {
      createNotification({
        userId: req.user.id,
        category: 'weather',
        title: highAlert.alertType,
        message: `${highAlert.reason} ${highAlert.recommendedAction}`,
        severity: 'high',
        targetPage: 'weather',
      });
    }
  }

  res.json(weather);
});

// ======================= MANDI PRICE INTELLIGENCE =======================

app.get('/api/mandi/prices', attachUserOptional, (req: AuthedRequest, res: Response) => {
  const commoditiesParam = req.query.commodities ? String(req.query.commodities) : '';
  const commodities = commoditiesParam
    ? commoditiesParam.split(',').map((c) => c.trim()).filter(Boolean)
    : undefined;
  const prioritizeLocation =
    req.query.prioritizeLocation === '1' || req.query.prioritizeLocation === 'true';

  const result = searchMandiPrices({
    commodity: req.query.commodity ? String(req.query.commodity) : undefined,
    commodities,
    state: req.query.state ? String(req.query.state) : undefined,
    district: req.query.district ? String(req.query.district) : undefined,
    market: req.query.market ? String(req.query.market) : undefined,
    date: req.query.date ? String(req.query.date) : undefined,
    preferredState: req.query.preferredState ? String(req.query.preferredState) : req.user?.state,
    userLat: req.query.lat ? Number(req.query.lat) : req.user?.latitude ?? null,
    userLon: req.query.lon ? Number(req.query.lon) : req.user?.longitude ?? null,
    prioritizeLocation,
    page: req.query.page ? Number(req.query.page) : 1,
    limit: req.query.limit ? Number(req.query.limit) : 25,
  });
  res.json(result);
});

app.get('/api/mandi/markets', (_req: Request, res: Response) => {
  const markets = db.prepare('SELECT * FROM markets ORDER BY state ASC, name ASC').all();
  res.json({ markets });
});

app.get('/api/mandi/compare', attachUserOptional, (req: AuthedRequest, res: Response) => {
  const commodity = String(req.query.commodity || 'Tomato');
  const quantityQuintals = Number(req.query.quantity || 10);
  const transportRatePerKm = Number(req.query.transportRate || 28);
  const userLat = req.query.lat ? Number(req.query.lat) : req.user?.latitude ?? null;
  const userLon = req.query.lon ? Number(req.query.lon) : req.user?.longitude ?? null;
  const preferredState = req.query.state ? String(req.query.state) : req.user?.state;
  const preferredLocationLabel =
    (req.query.locationLabel ? String(req.query.locationLabel).trim() : '') ||
    [req.user?.village, req.user?.district, req.user?.state].filter(Boolean).join(', ') ||
    undefined;

  const comparison = compareMarketsForCommodity({
    commodity,
    quantityQuintals,
    userLat,
    userLon,
    transportRatePerKm,
    preferredState,
    preferredLocationLabel,
  });
  res.json(comparison);
});

app.get('/api/mandi/trends', (req: Request, res: Response) => {
  const commodity = String(req.query.commodity || 'Tomato');
  const market = req.query.market ? String(req.query.market) : undefined;
  const trends = getPriceTrends({ commodity, market });
  res.json(trends);
});

app.post('/api/mandi/sync', async (req: Request, res: Response) => {
  const { commodity, state } = req.body || {};
  const result = await syncLiveDataGovPrices({ commodity, state });
  res.json(result);
});

app.post('/api/mandi/calculate-profit', (req: Request, res: Response) => {
  const { cropName = 'Tomato', quantityQuintals = 10, options = [] } = req.body || {};
  const qty = Math.max(0.1, Number(quantityQuintals) || 1);
  if (!Array.isArray(options) || options.length === 0) {
    res.status(400).json({ error: 'Provide at least one market option to calculate net profit.' });
    return;
  }

  const calculated = options.map((opt: any, idx: number) => {
    const price = Math.max(0, Number(opt.sellingPrice) || 0);
    const transport = Math.max(0, Number(opt.transportCost) || 0);
    const loading = Math.max(0, Number(opt.loadingCost) || 0);
    const packaging = Math.max(0, Number(opt.packagingCost) || 0);
    const other = Math.max(0, Number(opt.otherCost) || 0);

    const grossRevenue = Math.round(qty * price);
    const totalExpenses = Math.round(transport + loading + packaging + other);
    const netRevenue = grossRevenue - totalExpenses;
    return {
      marketName: String(opt.marketName || `Market ${String.fromCharCode(65 + idx)}`),
      sellingPrice: price,
      grossRevenue,
      totalExpenses,
      netRevenue,
      breakdown: { transport, loading, packaging, other },
    };
  });

  const sorted = [...calculated].sort((a, b) => b.netRevenue - a.netRevenue);
  const best = sorted[0];
  const worst = sorted[sorted.length - 1];
  res.json({
    cropName,
    quantityQuintals: qty,
    results: calculated,
    bestOption: best,
    netDifference: calculated.length > 1 ? best.netRevenue - worst.netRevenue : 0,
  });
});

// ======================= AI KRISHI ADVISOR (CONVERSATIONAL) =======================

app.get('/api/advisor/conversations', requireAuth, (req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT c.*,
        (SELECT content FROM conversation_messages m WHERE m.conversation_id = c.id ORDER BY m.id DESC LIMIT 1) as last_message_preview,
        (SELECT COUNT(*) FROM conversation_messages m WHERE m.conversation_id = c.id) as message_count
       FROM conversations c
       WHERE c.user_id = ?
       ORDER BY c.updated_at DESC, c.id DESC
       LIMIT 40`
    )
    .all(req.user!.id);
  res.json({ conversations: rows });
});

app.post('/api/advisor/conversations', requireAuth, (req: AuthedRequest, res: Response) => {
  const { title = 'New Conversation', language } = req.body || {};
  const lang = ['en', 'kn', 'hi'].includes(language) ? language : req.user!.preferred_language || 'en';
  const info = db
    .prepare(`INSERT INTO conversations (user_id, title, language) VALUES (?, ?, ?)`)
    .run(req.user!.id, String(title).trim() || 'New Conversation', lang);
  const conv = db.prepare('SELECT * FROM conversations WHERE id = ?').get(Number(info.lastInsertRowid));
  res.status(201).json({ conversation: conv });
});

app.get('/api/advisor/conversations/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const convId = Number(req.params.id);
  const conv = db
    .prepare('SELECT * FROM conversations WHERE id = ? AND user_id = ?')
    .get(convId, req.user!.id);
  if (!conv) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  const rawMsgs = db
    .prepare('SELECT * FROM conversation_messages WHERE conversation_id = ? ORDER BY id ASC')
    .all(convId) as any[];
  const messages = rawMsgs.map((m) => ({
    id: m.id,
    conversationId: m.conversation_id,
    role: m.role,
    content: m.content,
    language: m.language,
    intent: m.intent,
    cards: m.cards_json ? JSON.parse(m.cards_json) : [],
    sources: m.sources_json ? JSON.parse(m.sources_json) : [],
    modelUsed: m.model_used,
    createdAt: m.created_at,
  }));
  res.json({ conversation: conv, messages });
});

app.delete('/api/advisor/conversations/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const convId = Number(req.params.id);
  const info = db
    .prepare('DELETE FROM conversations WHERE id = ? AND user_id = ?')
    .run(convId, req.user!.id);
  if (info.changes === 0) {
    res.status(404).json({ error: 'Conversation not found.' });
    return;
  }
  res.json({ ok: true });
});

app.post('/api/advisor/ask', attachUserOptional, async (req: AuthedRequest, res: Response) => {
  try {
    const { message, question, conversationId, language, locationQuery, history, activeCrop, activeLocation } =
      req.body || {};
    const text = String(message ?? question ?? '').trim();
    if (!text) {
      res.status(400).json({ error: 'Please enter a message.' });
      return;
    }
    const result = await processConversationalMessage({
      userId: req.user?.id ?? null,
      conversationId: conversationId ? Number(conversationId) : null,
      message: text,
      preferredLanguage: ['en', 'kn', 'hi'].includes(language) ? language : req.user?.preferred_language || 'en',
      locationQuery: locationQuery ? String(locationQuery) : undefined,
      clientHistory: Array.isArray(history) ? history : undefined,
      clientActiveCrop: activeCrop ? String(activeCrop) : null,
      clientActiveLocation: activeLocation ? String(activeLocation) : null,
    });
    res.json(result);
  } catch (err: any) {
    res.status(500).json({ error: err?.message || 'Unable to process advisor request.' });
  }
});

app.get('/api/advisor/history', requireAuth, (req: AuthedRequest, res: Response) => {
  const convRows = db
    .prepare(
      `SELECT m.id, m.conversation_id, m.language, m.content as question, m.intent, m.created_at
       FROM conversation_messages m
       JOIN conversations c ON m.conversation_id = c.id
       WHERE c.user_id = ? AND m.role = 'user'
       ORDER BY m.id DESC LIMIT 20`
    )
    .all(req.user!.id) as any[];

  if (convRows.length > 0) {
    res.json({ history: convRows });
    return;
  }

  const legacyRows = db
    .prepare('SELECT id, language, question, intent, created_at FROM advisor_history WHERE user_id = ? ORDER BY created_at DESC LIMIT 20')
    .all(req.user!.id) as any[];
  res.json({ history: legacyRows });
});

// ======================= EQUIPMENT & STORAGE MARKETPLACE =======================

app.get('/api/equipment', attachUserOptional, (req: AuthedRequest, res: Response) => {
  const { category, district, maxPrice, availability, lat, lon } = req.query;
  const where = ['e.is_moderated = 0'];
  const params: any[] = [];
  if (category && category !== 'All') {
    where.push('LOWER(e.category) = LOWER(?)');
    params.push(String(category));
  }
  if (district && String(district).trim()) {
    where.push('(LOWER(e.district) LIKE LOWER(?) OR LOWER(e.village) LIKE LOWER(?))');
    params.push(`%${String(district).trim()}%`, `%${String(district).trim()}%`);
  }
  if (maxPrice && Number(maxPrice) > 0) {
    where.push('e.rental_price <= ?');
    params.push(Number(maxPrice));
  }
  if (availability && availability !== 'All') {
    where.push('e.availability = ?');
    params.push(String(availability));
  }
  const rows = db
    .prepare(
      `SELECT e.*, u.full_name as owner_name
       FROM equipment_listings e
       JOIN users u ON e.owner_id = u.id
       WHERE ${where.join(' AND ')}
       ORDER BY e.created_at DESC`
    )
    .all(...params) as any[];

  const uLat = lat ? Number(lat) : req.user?.latitude ?? null;
  const uLon = lon ? Number(lon) : req.user?.longitude ?? null;
  const enriched = rows.map((r) => ({
    ...r,
    distanceKm:
      uLat != null && uLon != null && r.latitude != null && r.longitude != null
        ? Math.round(haversineKm(uLat, uLon, r.latitude, r.longitude))
        : null,
  }));
  res.json({ listings: enriched });
});

app.get('/api/equipment/:id', (req: Request, res: Response) => {
  const item = db
    .prepare(
      `SELECT e.*, u.full_name as owner_name
       FROM equipment_listings e
       JOIN users u ON e.owner_id = u.id
       WHERE e.id = ?`
    )
    .get(Number(req.params.id));
  if (!item) {
    res.status(404).json({ error: 'Equipment listing not found.' });
    return;
  }
  res.json({ listing: item });
});

app.post('/api/equipment', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const {
      title,
      category,
      description,
      image_url = '',
      rental_price,
      pricing_unit = 'day',
      village,
      district,
      state = 'Karnataka',
      owner_contact,
    } = req.body || {};

    if (!title || !category || !description || !rental_price || !village || !district) {
      res.status(400).json({ error: 'All listing fields (title, category, description, price, location) are required.' });
      return;
    }
    const savedImage = image_url ? saveValidatedBase64Image(String(image_url)) : '/src/assets/images/equip_tractor_field_1796970375207.jpg';
    const geo = await geocodeLocation(`${village} ${district} ${state}`);

    const info = db
      .prepare(
        `INSERT INTO equipment_listings (owner_id, title, category, description, image_url, rental_price, pricing_unit, village, district, state, latitude, longitude, availability, owner_contact)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?)`
      )
      .run(
        req.user!.id,
        String(title).trim(),
        String(category).trim(),
        String(description).trim(),
        savedImage || '',
        Number(rental_price),
        String(pricing_unit),
        String(village).trim(),
        String(district).trim(),
        String(state).trim(),
        geo?.latitude ?? req.user!.latitude ?? null,
        geo?.longitude ?? req.user!.longitude ?? null,
        String(owner_contact || req.user!.contact)
      );
    const created = db.prepare('SELECT * FROM equipment_listings WHERE id = ?').get(Number(info.lastInsertRowid));
    res.status(201).json({ listing: created });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not create listing.' });
  }
});

app.put('/api/equipment/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const existing = db.prepare('SELECT * FROM equipment_listings WHERE id = ?').get(Number(req.params.id)) as any;
  if (!existing || existing.owner_id !== req.user!.id) {
    res.status(401).json({ error: 'Not authorized to update this listing.' });
    return;
  }
  const { title, description, rental_price, availability, owner_contact } = req.body || {};
  db.prepare(
    `UPDATE equipment_listings SET
      title = COALESCE(?, title),
      description = COALESCE(?, description),
      rental_price = COALESCE(?, rental_price),
      availability = COALESCE(?, availability),
      owner_contact = COALESCE(?, owner_contact)
     WHERE id = ? AND owner_id = ?`
  ).run(
    title ?? null,
    description ?? null,
    rental_price !== undefined ? Number(rental_price) : null,
    availability ?? null,
    owner_contact ?? null,
    existing.id,
    req.user!.id
  );
  res.json({ listing: db.prepare('SELECT * FROM equipment_listings WHERE id = ?').get(existing.id) });
});

app.delete('/api/equipment/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const info = db
    .prepare('DELETE FROM equipment_listings WHERE id = ? AND owner_id = ?')
    .run(Number(req.params.id), req.user!.id);
  if (info.changes === 0) {
    res.status(401).json({ error: 'Not authorized to delete this listing.' });
    return;
  }
  res.json({ ok: true });
});

// Storage Listings
app.get('/api/storage', attachUserOptional, (req: AuthedRequest, res: Response) => {
  const { category, district, availability, lat, lon } = req.query;
  const where = ['s.is_moderated = 0'];
  const params: any[] = [];
  if (category && category !== 'All') {
    where.push('LOWER(s.category) = LOWER(?)');
    params.push(String(category));
  }
  if (district && String(district).trim()) {
    where.push('(LOWER(s.district) LIKE LOWER(?) OR LOWER(s.village) LIKE LOWER(?))');
    params.push(`%${String(district).trim()}%`, `%${String(district).trim()}%`);
  }
  if (availability && availability !== 'All') {
    where.push('s.availability = ?');
    params.push(String(availability));
  }
  const rows = db
    .prepare(
      `SELECT s.*, u.full_name as owner_name
       FROM storage_listings s
       JOIN users u ON s.owner_id = u.id
       WHERE ${where.join(' AND ')}
       ORDER BY s.created_at DESC`
    )
    .all(...params) as any[];

  const uLat = lat ? Number(lat) : req.user?.latitude ?? null;
  const uLon = lon ? Number(lon) : req.user?.longitude ?? null;
  const enriched = rows.map((r) => ({
    ...r,
    distanceKm:
      uLat != null && uLon != null && r.latitude != null && r.longitude != null
        ? Math.round(haversineKm(uLat, uLon, r.latitude, r.longitude))
        : null,
  }));
  res.json({ listings: enriched });
});

app.post('/api/storage', requireAuth, async (req: AuthedRequest, res: Response) => {
  try {
    const {
      title,
      category,
      description,
      image_url = '',
      rental_price,
      pricing_unit = 'quintal/month',
      capacity_quintals = 100,
      village,
      district,
      state = 'Karnataka',
      owner_contact,
    } = req.body || {};

    if (!title || !category || !description || !rental_price || !village || !district) {
      res.status(400).json({ error: 'All storage listing fields are required.' });
      return;
    }
    const savedImage = image_url ? saveValidatedBase64Image(String(image_url)) : '/src/assets/images/storage_cold_warehouse_1796970376953.jpg';
    const geo = await geocodeLocation(`${village} ${district} ${state}`);

    const info = db
      .prepare(
        `INSERT INTO storage_listings (owner_id, title, category, description, image_url, rental_price, pricing_unit, capacity_quintals, village, district, state, latitude, longitude, availability, owner_contact)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'available', ?)`
      )
      .run(
        req.user!.id,
        String(title).trim(),
        String(category).trim(),
        String(description).trim(),
        savedImage || '',
        Number(rental_price),
        String(pricing_unit),
        Number(capacity_quintals) || 100,
        String(village).trim(),
        String(district).trim(),
        String(state).trim(),
        geo?.latitude ?? req.user!.latitude ?? null,
        geo?.longitude ?? req.user!.longitude ?? null,
        String(owner_contact || req.user!.contact)
      );
    const created = db.prepare('SELECT * FROM storage_listings WHERE id = ?').get(Number(info.lastInsertRowid));
    res.status(201).json({ listing: created });
  } catch (err: any) {
    res.status(400).json({ error: err?.message || 'Could not create storage listing.' });
  }
});

app.delete('/api/storage/:id', requireAuth, (req: AuthedRequest, res: Response) => {
  const info = db
    .prepare('DELETE FROM storage_listings WHERE id = ? AND owner_id = ?')
    .run(Number(req.params.id), req.user!.id);
  if (info.changes === 0) {
    res.status(401).json({ error: 'Not authorized to delete this storage listing.' });
    return;
  }
  res.json({ ok: true });
});

// ======================= BOOKINGS =======================

app.get('/api/bookings', requireAuth, (req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT b.*,
        req_u.full_name as requester_name, req_u.contact as requester_contact,
        own_u.full_name as owner_name, own_u.contact as owner_contact,
        CASE
          WHEN b.listing_type = 'equipment' THEN (SELECT title FROM equipment_listings WHERE id = b.listing_id)
          ELSE (SELECT title FROM storage_listings WHERE id = b.listing_id)
        END as listing_title
       FROM bookings b
       JOIN users req_u ON b.requester_id = req_u.id
       JOIN users own_u ON b.owner_id = own_u.id
       WHERE b.requester_id = ? OR b.owner_id = ?
       ORDER BY b.created_at DESC`
    )
    .all(req.user!.id, req.user!.id);
  res.json({ bookings: rows });
});

app.post('/api/bookings', requireAuth, (req: AuthedRequest, res: Response) => {
  const { listing_type, listing_id, start_date, end_date, duration_units = 1, notes = '' } = req.body || {};
  if (!['equipment', 'storage'].includes(listing_type) || !listing_id || !start_date || !end_date) {
    res.status(400).json({ error: 'Valid listing, start date, and end date are required.' });
    return;
  }

  const table = listing_type === 'equipment' ? 'equipment_listings' : 'storage_listings';
  const listing = db.prepare(`SELECT * FROM ${table} WHERE id = ?`).get(Number(listing_id)) as any;
  if (!listing) {
    res.status(404).json({ error: 'Listing not found.' });
    return;
  }
  if (listing.availability !== 'available') {
    res.status(400).json({ error: 'This listing is currently unavailable for booking.' });
    return;
  }

  const units = Math.max(1, Number(duration_units) || 1);
  const totalEstimate = Math.round(units * Number(listing.rental_price));

  const info = db
    .prepare(
      `INSERT INTO bookings (listing_type, listing_id, requester_id, owner_id, start_date, end_date, duration_units, total_estimate, notes, status)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
    )
    .run(
      listing_type,
      listing.id,
      req.user!.id,
      listing.owner_id,
      start_date,
      end_date,
      units,
      totalEstimate,
      String(notes)
    );

  // Notify requester and owner (never show confirmed before owner accepts!)
  createNotification({
    userId: req.user!.id,
    category: 'booking',
    title: `Booking Request Sent (Pending Owner Approval)`,
    message: `Your request for ${listing.title} (${start_date} to ${end_date}) is pending owner approval.`,
    severity: 'info',
    targetPage: 'bookings',
  });
  if (listing.owner_id !== req.user!.id) {
    createNotification({
      userId: listing.owner_id,
      category: 'booking',
      title: `New Booking Request: ${listing.title}`,
      message: `${req.user!.full_name} requested ${listing.title} from ${start_date} to ${end_date}. Review to accept or reject.`,
      severity: 'moderate',
      targetPage: 'bookings',
    });
  }

  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(Number(info.lastInsertRowid));
  res.status(201).json({ booking });
});

app.patch('/api/bookings/:id/status', requireAuth, (req: AuthedRequest, res: Response) => {
  const { status } = req.body || {};
  if (!['accepted', 'rejected', 'cancelled', 'completed'].includes(status)) {
    res.status(400).json({ error: 'Invalid booking status.' });
    return;
  }
  const booking = db.prepare('SELECT * FROM bookings WHERE id = ?').get(Number(req.params.id)) as any;
  if (!booking) {
    res.status(404).json({ error: 'Booking not found.' });
    return;
  }

  const isOwner = booking.owner_id === req.user!.id;
  const isRequester = booking.requester_id === req.user!.id;

  if (['accepted', 'rejected', 'completed'].includes(status) && !isOwner) {
    res.status(401).json({ error: 'Only the listing owner can accept, reject, or complete a booking.' });
    return;
  }
  if (status === 'cancelled' && !isRequester && !isOwner) {
    res.status(401).json({ error: 'Not authorized to cancel this booking.' });
    return;
  }

  db.prepare("UPDATE bookings SET status = ?, updated_at = datetime('now') WHERE id = ?").run(status, booking.id);
  createNotification({
    userId: booking.requester_id,
    category: 'booking',
    title: `Booking ${status.charAt(0).toUpperCase() + status.slice(1)}`,
    message: `Your booking #${booking.id} (${booking.start_date} to ${booking.end_date}) has been marked ${status}.`,
    severity: status === 'accepted' ? 'info' : 'moderate',
    targetPage: 'bookings',
  });

  res.json({ booking: db.prepare('SELECT * FROM bookings WHERE id = ?').get(booking.id) });
});

// ======================= NOTIFICATIONS =======================

app.get('/api/notifications', requireAuth, (req: AuthedRequest, res: Response) => {
  const rows = db
    .prepare(
      `SELECT * FROM notifications
       WHERE user_id = ? AND is_dismissed = 0
       ORDER BY created_at DESC LIMIT 50`
    )
    .all(req.user!.id);
  res.json({ notifications: rows });
});

app.patch('/api/notifications/:id/read', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE id = ? AND user_id = ?').run(
    Number(req.params.id),
    req.user!.id
  );
  res.json({ ok: true });
});

app.patch('/api/notifications/:id/dismiss', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare('UPDATE notifications SET is_dismissed = 1 WHERE id = ? AND user_id = ?').run(
    Number(req.params.id),
    req.user!.id
  );
  res.json({ ok: true });
});

app.post('/api/notifications/mark-all-read', requireAuth, (req: AuthedRequest, res: Response) => {
  db.prepare('UPDATE notifications SET is_read = 1 WHERE user_id = ?').run(req.user!.id);
  res.json({ ok: true });
});

// ======================= ADMIN PANEL =======================

app.get('/api/admin/overview', requireAdmin, (_req: AuthedRequest, res: Response) => {
  const usersCount = (db.prepare("SELECT COUNT(*) as c FROM users WHERE contact != 'coop@krishimitra.local'").get() as { c: number }).c;
  const equipCount = (db.prepare('SELECT COUNT(*) as c FROM equipment_listings').get() as { c: number }).c;
  const storageCount = (db.prepare('SELECT COUNT(*) as c FROM storage_listings').get() as { c: number }).c;
  const bookingsCount = (db.prepare('SELECT COUNT(*) as c FROM bookings').get() as { c: number }).c;
  const legacyAdvisorCalls = (db.prepare('SELECT COUNT(*) as c FROM advisor_history').get() as { c: number }).c;
  const chatAdvisorCalls = (db.prepare("SELECT COUNT(*) as c FROM conversation_messages WHERE role = 'assistant'").get() as { c: number }).c;
  const advisorCalls = legacyAdvisorCalls + chatAdvisorCalls;
  const recentUsers = db
    .prepare(
      `SELECT id, full_name, contact, role, preferred_language, state, district, village, created_at
       FROM users WHERE contact != 'coop@krishimitra.local' ORDER BY created_at DESC LIMIT 30`
    )
    .all();
  const allEquip = db
    .prepare(
      `SELECT e.*, u.full_name as owner_name FROM equipment_listings e JOIN users u ON e.owner_id = u.id ORDER BY e.created_at DESC`
    )
    .all();
  const allStorage = db
    .prepare(
      `SELECT s.*, u.full_name as owner_name FROM storage_listings s JOIN users u ON s.owner_id = u.id ORDER BY s.created_at DESC`
    )
    .all();
  const recentBookings = db
    .prepare(
      `SELECT b.*, u.full_name as requester_name FROM bookings b JOIN users u ON b.requester_id = u.id ORDER BY b.created_at DESC LIMIT 20`
    )
    .all();
  const apiLogs = db.prepare('SELECT * FROM api_logs ORDER BY created_at DESC LIMIT 25').all();
  const settings = db.prepare("SELECT key, value, updated_at FROM app_settings WHERE key != 'admin_hash'").all();
  const latestMandi = db.prepare('SELECT MAX(fetched_at) as last_mandi_fetch FROM mandi_prices').get() as any;
  const latestWeather = db.prepare('SELECT MAX(fetched_at) as last_weather_fetch FROM weather_records').get() as any;

  res.json({
    stats: {
      usersCount,
      equipCount,
      storageCount,
      bookingsCount,
      advisorCalls,
    },
    freshness: {
      lastMandiFetch: latestMandi?.last_mandi_fetch || null,
      lastWeatherFetch: latestWeather?.last_weather_fetch || null,
      dataGovConfigured: Boolean(process.env.DATA_GOV_API_KEY),
      geminiConfigured: Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY'),
    },
    recentUsers,
    listings: { equipment: allEquip, storage: allStorage },
    recentBookings,
    apiLogs,
    settings,
  });
});

app.patch('/api/admin/listings/:type/:id/moderate', requireAdmin, (req: AuthedRequest, res: Response) => {
  const { type, id } = req.params;
  const { is_moderated } = req.body || {};
  const table = type === 'storage' ? 'storage_listings' : 'equipment_listings';
  db.prepare(`UPDATE ${table} SET is_moderated = ? WHERE id = ?`).run(is_moderated ? 1 : 0, Number(id));
  res.json({ ok: true });
});

app.post('/api/admin/crops', requireAdmin, (req: AuthedRequest, res: Response) => {
  const { name, category, perishability, ideal_temp_min, ideal_temp_max, ideal_humidity_max, typical_days_to_harvest, monitoring_notes } =
    req.body || {};
  if (!name || !category) {
    res.status(400).json({ error: 'Crop name and category required.' });
    return;
  }
  db.prepare(
    `INSERT OR REPLACE INTO crops (name, category, perishability, ideal_temp_min, ideal_temp_max, ideal_humidity_max, typical_days_to_harvest, monitoring_notes)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
  ).run(
    String(name).trim(),
    String(category).trim(),
    perishability || 'medium',
    Number(ideal_temp_min) || 18,
    Number(ideal_temp_max) || 32,
    Number(ideal_humidity_max) || 75,
    Number(typical_days_to_harvest) || 100,
    String(monitoring_notes || 'Monitor moisture and harvest maturity.')
  );
  res.status(201).json({ crops: db.prepare('SELECT * FROM crops ORDER BY name ASC').all() });
});

app.put('/api/admin/settings', requireAdmin, (req: AuthedRequest, res: Response) => {
  const { key, value } = req.body || {};
  if (!key || key === 'admin_hash') {
    res.status(400).json({ error: 'Invalid setting key.' });
    return;
  }
  db.prepare(
    `INSERT INTO app_settings (key, value, updated_at) VALUES (?, ?, datetime('now'))
     ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`
  ).run(String(key), String(value));
  res.json({ ok: true });
});

// ======================= SERVER STARTUP =======================

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`Krishi Mitra server listening on http://0.0.0.0:${port}`);
  });
}

startServer();

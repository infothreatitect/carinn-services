import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { dbAll, dbGet, dbRun, dbTransaction, initDatabase } from './db.mjs';
import {
  dispatchBookingNotifications,
  dispatchContactNotifications,
  getBookingNotificationStatuses,
} from './notifications.mjs';
import { createV2Router, ensureCustomerForBooking } from './v2-routes.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_PATH = path.resolve(__dirname, '../.env');
if (fs.existsSync(ENV_PATH) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(ENV_PATH);
}
const DIST_DIR = path.resolve(__dirname, '../dist');

const app = express();
const PORT = process.env.PORT || 5000;
const ADMIN_USER = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASSWORD || 'admin';
const SESSION_TTL_MS = 24 * 60 * 60 * 1000;
const RATE_LIMIT_WINDOW_MS = 15 * 60 * 1000;

const trustProxyEnv = process.env.TRUST_PROXY?.trim();
if (trustProxyEnv) {
  app.set('trust proxy', /^\d+$/.test(trustProxyEnv) ? Number(trustProxyEnv) : trustProxyEnv);
} else if (process.env.VERCEL) {
  app.set('trust proxy', 1);
} else {
  app.set('trust proxy', false);
}

const DEFAULT_CORS_ORIGINS = [
  'http://localhost:5173',
  'http://127.0.0.1:5173',
  'http://localhost:5000',
  'http://127.0.0.1:5000',
  'https://infothreatitect.github.io',
];
const ALLOWED_ORIGINS = process.env.CORS_ORIGIN
  ? process.env.CORS_ORIGIN.split(',').map((o) => o.trim()).filter(Boolean)
  : DEFAULT_CORS_ORIGINS;

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'geolocation=(), microphone=(), camera=()');
  next();
});

app.use(
  cors((req, callback) => {
    const origin = req.headers.origin;
    const host = req.headers.host;
    const sameOrigin =
      Boolean(origin && host) &&
      (origin === `https://${host}` || origin === `http://${host}`);
    const vercelMatch =
      (process.env.VERCEL_URL && origin === `https://${process.env.VERCEL_URL}`) ||
      (process.env.VERCEL_PROJECT_PRODUCTION_URL &&
        origin === `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`);

    if (!origin || sameOrigin || ALLOWED_ORIGINS.includes(origin) || vercelMatch) {
      return callback(null, { origin: true });
    }
    return callback(new Error('Origin not allowed by CORS'));
  })
);
app.use(express.json({ limit: '2mb' }));

const asyncHandler = (fn) => (req, res, next) => {
  Promise.resolve(fn(req, res, next)).catch(next);
};

// Ensure database schema & seed data are initialized before any API route
app.use('/api', asyncHandler(async (_req, _res, next) => {
  await initDatabase();
  next();
}));

async function getSiteSettings() {
  const row = await dbGet('SELECT value FROM settings WHERE key = ?', ['site']);
  return row ? JSON.parse(row.value) : {};
}

function logSecurityEvent(event, details = {}) {
  console.warn(
    JSON.stringify({
      type: 'SECURITY_AUDIT',
      timestamp: new Date().toISOString(),
      event,
      ...details,
    })
  );
}

function hashRateLimitKey(rawKey) {
  return crypto.createHash('sha256').update(rawKey).digest('hex');
}

function getClientIp(req) {
  return req.ip || req.socket?.remoteAddress || 'unknown';
}

async function cleanupExpiredRateLimits(now = Date.now()) {
  await dbRun('DELETE FROM rate_limits WHERE windowExpiry <= ?', [now]);
}

async function checkRateLimitStatus(rawKey) {
  const now = Date.now();
  await cleanupExpiredRateLimits(now);
  const key = hashRateLimitKey(rawKey);
  const row = await dbGet(
    'SELECT count, windowStart, windowExpiry FROM rate_limits WHERE rateKey = ?',
    [key]
  );
  if (!row || Number(row.windowExpiry) <= now) {
    return { count: 0, retryAfter: 0 };
  }
  return {
    count: Number(row.count),
    retryAfter: Math.max(1, Math.ceil((Number(row.windowExpiry) - now) / 1000)),
  };
}

async function incrementRateLimit(rawKey, windowMs = RATE_LIMIT_WINDOW_MS) {
  const now = Date.now();
  const key = hashRateLimitKey(rawKey);
  const nowIso = new Date(now).toISOString();

  return dbTransaction(async (tx) => {
    await tx.run('DELETE FROM rate_limits WHERE windowExpiry <= ?', [now]);
    const row = await tx.get(
      'SELECT count, windowStart, windowExpiry FROM rate_limits WHERE rateKey = ?',
      [key]
    );
    let nextCount = 1;
    let windowStart = now;
    let windowExpiry = now + windowMs;
    if (row && Number(row.windowExpiry) > now) {
      nextCount = Number(row.count) + 1;
      windowStart = Number(row.windowStart);
      windowExpiry = Number(row.windowExpiry);
    }
    await tx.run(
      `INSERT INTO rate_limits (rateKey, count, windowStart, windowExpiry, updatedAt)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(rateKey) DO UPDATE SET
         count = excluded.count,
         windowStart = excluded.windowStart,
         windowExpiry = excluded.windowExpiry,
         updatedAt = excluded.updatedAt`,
      [key, nextCount, windowStart, windowExpiry, nowIso]
    );
    return {
      count: nextCount,
      retryAfter: Math.max(1, Math.ceil((windowExpiry - now) / 1000)),
    };
  });
}

async function resetRateLimit(rawKey) {
  await dbRun('DELETE FROM rate_limits WHERE rateKey = ?', [hashRateLimitKey(rawKey)]);
}

function createPersistentRateLimiter({ scope, max, windowMs = RATE_LIMIT_WINDOW_MS, message }) {
  return asyncHandler(async (req, res, next) => {
    const ip = getClientIp(req);
    const status = await incrementRateLimit(`${scope}:${ip}`, windowMs);
    if (status.count > max) {
      logSecurityEvent('RATE_LIMIT_EXCEEDED', { ip, scope, path: req.path, count: status.count });
      res.setHeader('Retry-After', String(status.retryAfter));
      return res.status(429).json({
        error: message || 'Too many requests. Please try again later.',
        retryAfter: status.retryAfter,
      });
    }
    return next();
  });
}

const bookingRateLimiter = createPersistentRateLimiter({
  scope: 'booking_submit',
  max: 10,
  message: 'Too many booking requests. Please try again later.',
});

const contactRateLimiter = createPersistentRateLimiter({
  scope: 'contact_submit',
  max: 10,
  message: 'Too many contact requests. Please try again later.',
});

function safeEqualStrings(a, b) {
  const hashA = crypto.createHash('sha256').update(String(a)).digest();
  const hashB = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(hashA, hashB);
}

function generateEnquiryId(prefix) {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${y}${m}${d}-${rand}`;
}

function mapVehicleRow(row) {
  return {
    ...row,
    highlights: JSON.parse(row.highlights || '[]'),
    active: Boolean(row.active),
  };
}

function mapPackageRow(row) {
  return {
    ...row,
    active: Boolean(row.active),
  };
}

const requireAdmin = asyncHandler(async (req, res, next) => {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const session = await dbGet(
    'SELECT token, username, expiresAt FROM admin_sessions WHERE token = ?',
    [token]
  );
  if (!session) {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
  if (session.expiresAt && new Date(session.expiresAt).getTime() <= Date.now()) {
    await dbRun('DELETE FROM admin_sessions WHERE token = ?', [token]);
    return res.status(401).json({ error: 'Session expired. Please sign in again.' });
  }
  req.admin = session;
  next();
});

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'CARINN SERVICES API', timestamp: new Date().toISOString() });
});

// Bootstrap public data
app.get('/api/bootstrap', asyncHandler(async (_req, res) => {
  const [vehicleRows, packageRows, settings] = await Promise.all([
    dbAll('SELECT * FROM vehicles'),
    dbAll('SELECT * FROM packages'),
    getSiteSettings(),
  ]);
  res.json({
    vehicles: vehicleRows.map(mapVehicleRow),
    packages: packageRows.map(mapPackageRow),
    settings,
  });
}));

// Admin Auth
app.post('/api/admin/login', asyncHandler(async (req, res) => {
  const { username, password } = req.body || {};
  const userStr = typeof username === 'string' ? username.trim() : '';
  const passStr = typeof password === 'string' ? password : '';
  const ip = getClientIp(req);
  const normalizedUser = userStr.toLowerCase();
  const userKey = `login_fail:user:${ip}:${normalizedUser}`;
  const ipKey = `login_fail:ip:${ip}`;

  const [userStatus, ipStatus] = await Promise.all([
    checkRateLimitStatus(userKey),
    checkRateLimitStatus(ipKey),
  ]);
  if (userStatus.count >= 5 || ipStatus.count >= 20) {
    const retryAfter = Math.max(userStatus.retryAfter, ipStatus.retryAfter, 1);
    logSecurityEvent('ADMIN_LOGIN_RATE_LIMITED', { ip, username: normalizedUser.slice(0, 40) });
    res.setHeader('Retry-After', String(retryAfter));
    return res.status(429).json({
      error: 'Too many failed login attempts. Please try again later.',
      retryAfter,
    });
  }

  if (!safeEqualStrings(userStr, ADMIN_USER) || !safeEqualStrings(passStr, ADMIN_PASS)) {
    const nextUser = await incrementRateLimit(userKey, RATE_LIMIT_WINDOW_MS);
    await incrementRateLimit(ipKey, RATE_LIMIT_WINDOW_MS);
    logSecurityEvent('ADMIN_LOGIN_FAILED', {
      ip,
      username: normalizedUser.slice(0, 40),
      attempts: nextUser.count,
    });
    return res.status(401).json({ error: 'Invalid credentials' });
  }

  await resetRateLimit(userKey);
  const token = crypto.randomBytes(24).toString('hex');
  const now = Date.now();
  const createdAt = new Date(now).toISOString();
  const expiresAt = new Date(now + SESSION_TTL_MS).toISOString();
  await dbRun(
    'INSERT INTO admin_sessions (token, username, createdAt, expiresAt) VALUES (?, ?, ?, ?)',
    [token, userStr, createdAt, expiresAt]
  );
  logSecurityEvent('ADMIN_LOGIN_SUCCESS', { username: userStr });
  res.json({ token, username: userStr });
}));

app.get('/api/admin/me', requireAdmin, (req, res) => {
  res.json({ username: req.admin.username });
});

app.get('/api/admin/stats', requireAdmin, asyncHandler(async (_req, res) => {
  const [totalBookings, newBookings, activeVehicles, totalContacts] = await Promise.all([
    dbGet('SELECT COUNT(*) AS cnt FROM bookings'),
    dbGet("SELECT COUNT(*) AS cnt FROM bookings WHERE status = 'New'"),
    dbGet('SELECT COUNT(*) AS cnt FROM vehicles WHERE active = 1'),
    dbGet('SELECT COUNT(*) AS cnt FROM contacts'),
  ]);
  res.json({
    totalBookings: Number(totalBookings?.cnt || 0),
    newBookings: Number(newBookings?.cnt || 0),
    activeVehicles: Number(activeVehicles?.cnt || 0),
    totalContacts: Number(totalContacts?.cnt || 0),
  });
}));

app.get('/api/admin/customers', requireAdmin, asyncHandler(async (_req, res) => {
  const rows = await dbAll(
    `SELECT customerName AS name, customerMobile AS mobile, MAX(customerEmail) AS email,
            COUNT(*) AS count, MAX(createdAt) AS lastEnquiry
     FROM bookings
     WHERE customerMobile != '' OR customerName != ''
     GROUP BY COALESCE(NULLIF(customerMobile, ''), customerName)
     ORDER BY lastEnquiry DESC`
  );
  res.json(rows);
}));

app.post('/api/admin/logout', requireAdmin, asyncHandler(async (req, res) => {
  await dbRun('DELETE FROM admin_sessions WHERE token = ?', [req.admin.token]);
  res.json({ ok: true });
}));

// Vehicles
app.get('/api/vehicles', asyncHandler(async (_req, res) => {
  const vehicles = await dbAll('SELECT * FROM vehicles');
  res.json(vehicles.map(mapVehicleRow));
}));

app.post('/api/vehicles', requireAdmin, asyncHandler(async (req, res) => {
  const { name, category, image, passengerPlaceholder, luggagePlaceholder, summary, highlights, active } = req.body || {};
  if (!name || !category) {
    return res.status(400).json({ error: 'Name and category are required' });
  }
  const id = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
  await dbRun(
    `INSERT INTO vehicles (id, name, category, image, passengerPlaceholder, luggagePlaceholder, summary, highlights, active)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      name,
      category,
      image || '/images/vehicles/dzire.png',
      passengerPlaceholder || 'Confirmed on Enquiry',
      luggagePlaceholder || 'Confirmed on Enquiry',
      summary || '',
      JSON.stringify(Array.isArray(highlights) ? highlights : [`${category} Class`, 'Chauffeur-Driven']),
      active === false ? 0 : 1,
    ]
  );
  const created = await dbGet('SELECT * FROM vehicles WHERE id = ?', [id]);
  res.status(201).json(mapVehicleRow(created));
}));

app.put('/api/vehicles/:id', requireAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await dbGet('SELECT * FROM vehicles WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'Vehicle not found' });

  const { name, category, image, passengerPlaceholder, luggagePlaceholder, summary, highlights, active } = req.body || {};
  await dbRun(
    `UPDATE vehicles
     SET name = ?, category = ?, image = ?, passengerPlaceholder = ?, luggagePlaceholder = ?, summary = ?, highlights = ?, active = ?
     WHERE id = ?`,
    [
      name ?? existing.name,
      category ?? existing.category,
      image ?? existing.image,
      passengerPlaceholder ?? existing.passengerPlaceholder,
      luggagePlaceholder ?? existing.luggagePlaceholder,
      summary ?? existing.summary,
      highlights ? JSON.stringify(highlights) : existing.highlights,
      typeof active === 'boolean' ? (active ? 1 : 0) : existing.active,
      id,
    ]
  );
  const updated = await dbGet('SELECT * FROM vehicles WHERE id = ?', [id]);
  res.json(mapVehicleRow(updated));
}));

app.delete('/api/vehicles/:id', requireAdmin, asyncHandler(async (req, res) => {
  const result = await dbRun('DELETE FROM vehicles WHERE id = ?', [req.params.id]);
  if (result.changes === 0) return res.status(404).json({ error: 'Vehicle not found' });
  res.json({ ok: true });
}));

// Packages
app.get('/api/packages', asyncHandler(async (_req, res) => {
  const packages = await dbAll('SELECT * FROM packages');
  res.json(packages.map(mapPackageRow));
}));

app.post('/api/packages', requireAdmin, asyncHandler(async (req, res) => {
  const { code, title, description, pricingLabel, iconName, active } = req.body || {};
  if (!title) return res.status(400).json({ error: 'Package title is required' });
  const id = `pkg-${Date.now().toString(36)}`;
  await dbRun(
    `INSERT INTO packages (id, code, title, description, pricingLabel, iconName, active)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      code || 'CUSTOM',
      title,
      description || '',
      pricingLabel || 'Contact for Pricing',
      iconName || 'clock',
      active === false ? 0 : 1,
    ]
  );
  const created = await dbGet('SELECT * FROM packages WHERE id = ?', [id]);
  res.status(201).json(mapPackageRow(created));
}));

app.put('/api/packages/:id', requireAdmin, asyncHandler(async (req, res) => {
  const { id } = req.params;
  const existing = await dbGet('SELECT * FROM packages WHERE id = ?', [id]);
  if (!existing) return res.status(404).json({ error: 'Package not found' });

  const { code, title, description, pricingLabel, iconName, active } = req.body || {};
  await dbRun(
    `UPDATE packages
     SET code = ?, title = ?, description = ?, pricingLabel = ?, iconName = ?, active = ?
     WHERE id = ?`,
    [
      code ?? existing.code,
      title ?? existing.title,
      description ?? existing.description,
      pricingLabel ?? existing.pricingLabel,
      iconName ?? existing.iconName,
      typeof active === 'boolean' ? (active ? 1 : 0) : existing.active,
      id,
    ]
  );
  const updated = await dbGet('SELECT * FROM packages WHERE id = ?', [id]);
  res.json(mapPackageRow(updated));
}));

app.delete('/api/packages/:id', requireAdmin, asyncHandler(async (req, res) => {
  const result = await dbRun('DELETE FROM packages WHERE id = ?', [req.params.id]);
  if (result.changes === 0) return res.status(404).json({ error: 'Package not found' });
  res.json({ ok: true });
}));

// Booking Enquiries
app.get('/api/bookings', requireAdmin, asyncHandler(async (_req, res) => {
  const bookings = await dbAll('SELECT * FROM bookings ORDER BY createdAt DESC');
  const enriched = await Promise.all(
    bookings.map(async (b) => ({
      ...b,
      outbox: await getBookingNotificationStatuses(b.id),
    }))
  );
  res.json(enriched);
}));

app.post('/api/bookings', bookingRateLimiter, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const pickupLocation = typeof body.pickupLocation === 'string' ? body.pickupLocation.trim() : '';
  const dropLocation = typeof body.dropLocation === 'string' ? body.dropLocation.trim() : '';
  const pickupDate = typeof body.pickupDate === 'string' ? body.pickupDate.trim() : '';
  const pickupTime = typeof body.pickupTime === 'string' ? body.pickupTime.trim() : '';
  const journeyType = typeof body.journeyType === 'string' ? body.journeyType.trim() : '';
  const vehicleId = typeof body.vehicleId === 'string' ? body.vehicleId.trim() : '';
  const packageId = typeof body.packageId === 'string' ? body.packageId.trim() : '';
  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
  const customerMobile = typeof body.customerMobile === 'string' ? body.customerMobile.trim() : '';
  const customerEmail = typeof body.customerEmail === 'string' ? body.customerEmail.trim() : '';
  const specialRequirements =
    typeof body.specialRequirements === 'string' ? body.specialRequirements.trim() : '';

  const validJourneyTypes = ['City Travel', 'Corporate / Business', 'Airport Transfer', 'Outstation'];
  const fieldErrors = {};
  if (pickupLocation.length < 2) fieldErrors.pickupLocation = 'Pickup location is required.';
  if (dropLocation.length < 2) fieldErrors.dropLocation = 'Drop location is required.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pickupDate)) {
    fieldErrors.pickupDate = 'Valid pickup date is required.';
  } else {
    const now = new Date();
    const todayIso = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    if (pickupDate < todayIso) fieldErrors.pickupDate = 'Pickup date cannot be in the past.';
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(pickupTime)) {
    fieldErrors.pickupTime = 'Valid pickup time is required.';
  }
  if (!validJourneyTypes.includes(journeyType)) {
    fieldErrors.journeyType = 'Valid journey type is required.';
  }

  const vehicle = vehicleId
    ? await dbGet('SELECT id, name FROM vehicles WHERE id = ? AND active = 1', [vehicleId])
    : null;
  if (!vehicle) fieldErrors.vehicleId = 'Valid active vehicle is required.';

  const pkg = packageId
    ? await dbGet('SELECT id, title FROM packages WHERE id = ? AND active = 1', [packageId])
    : null;
  if (!pkg) fieldErrors.packageId = 'Valid active duty package is required.';

  if (customerName.length < 2) fieldErrors.customerName = 'Customer full name is required.';
  const phoneDigits = customerMobile.replace(/\D/g, '');
  if (!/^[+\d\s\-()]+$/.test(customerMobile) || phoneDigits.length < 10 || phoneDigits.length > 15) {
    fieldErrors.customerMobile = 'Valid mobile number is required.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(customerEmail)) {
    fieldErrors.customerEmail = 'Valid email address is required.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return res.status(400).json({
      error: Object.values(fieldErrors)[0],
      fieldErrors,
    });
  }

  const id = generateEnquiryId('CRN');
  const createdAt = new Date().toISOString();
  const customer = await ensureCustomerForBooking({
    name: customerName,
    mobile: customerMobile,
    email: customerEmail,
  });
  let pickupCity = typeof body.pickupCity === 'string' ? body.pickupCity.trim() : '';
  if (!pickupCity) {
    const cityRows = await dbAll('SELECT cityName FROM cities WHERE active = 1');
    const locCombined = `${pickupLocation} ${dropLocation}`.toUpperCase();
    const matchedCity =
      cityRows.find((c) => pickupLocation.toUpperCase().includes(c.cityName.toUpperCase())) ||
      cityRows.find((c) => locCombined.includes(c.cityName.toUpperCase()));
    if (matchedCity) pickupCity = matchedCity.cityName;
  }
  await dbRun(
    `INSERT INTO bookings (
      id, createdAt, status, pickupLocation, dropLocation, pickupDate, pickupTime,
      journeyType, vehicleId, vehicleName, packageId, packageTitle,
      customerName, customerMobile, customerEmail, specialRequirements,
      pickupCity, customerId
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      createdAt,
      'New',
      pickupLocation,
      dropLocation,
      pickupDate,
      pickupTime,
      journeyType,
      vehicle.id,
      vehicle.name,
      pkg.id,
      pkg.title,
      customerName,
      customerMobile,
      customerEmail,
      specialRequirements,
      pickupCity,
      customer?.id || null,
    ]
  );
  await dbRun(
    `INSERT INTO enquiry_status_history (bookingId, previousStatus, newStatus, remarks, changedBy, changedAt)
     VALUES (?, ?, ?, ?, ?, ?)`,
    [id, null, 'New', 'Submitted via website', 'customer', createdAt]
  );
  const created = await dbGet('SELECT * FROM bookings WHERE id = ?', [id]);
  const settings = await getSiteSettings();
  const notifications = await dispatchBookingNotifications(created, settings);
  res.status(201).json({ ...created, notifications });
}));

app.put('/api/bookings/:id', requireAdmin, asyncHandler(async (req, res) => {
  const existing = await dbGet('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
  if (!existing) {
    return res.status(404).json({ error: 'Booking not found' });
  }

  const body = req.body || {};
  const pickupLocation = typeof body.pickupLocation === 'string' ? body.pickupLocation.trim() : '';
  const dropLocation = typeof body.dropLocation === 'string' ? body.dropLocation.trim() : '';
  const pickupDate = typeof body.pickupDate === 'string' ? body.pickupDate.trim() : '';
  const pickupTime = typeof body.pickupTime === 'string' ? body.pickupTime.trim() : '';
  const journeyType = typeof body.journeyType === 'string' ? body.journeyType.trim() : '';
  const vehicleId = typeof body.vehicleId === 'string' ? body.vehicleId.trim() : '';
  const packageId = typeof body.packageId === 'string' ? body.packageId.trim() : '';
  const customerName = typeof body.customerName === 'string' ? body.customerName.trim() : '';
  const customerMobile = typeof body.customerMobile === 'string' ? body.customerMobile.trim() : '';
  const customerEmail = typeof body.customerEmail === 'string' ? body.customerEmail.trim() : '';
  const specialRequirements =
    typeof body.specialRequirements === 'string' ? body.specialRequirements.trim() : '';

  const validJourneyTypes = ['City Travel', 'Corporate / Business', 'Airport Transfer', 'Outstation'];
  const fieldErrors = {};
  if (pickupLocation.length < 2) fieldErrors.pickupLocation = 'Pickup location is required.';
  if (dropLocation.length < 2) fieldErrors.dropLocation = 'Drop location is required.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(pickupDate)) {
    fieldErrors.pickupDate = 'Valid pickup date is required.';
  }
  if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(pickupTime)) {
    fieldErrors.pickupTime = 'Valid pickup time is required.';
  }
  if (!validJourneyTypes.includes(journeyType)) {
    fieldErrors.journeyType = 'Valid journey type is required.';
  }

  const vehicle = vehicleId ? await dbGet('SELECT id, name FROM vehicles WHERE id = ?', [vehicleId]) : null;
  if (!vehicle) fieldErrors.vehicleId = 'Valid vehicle is required.';

  const pkg = packageId ? await dbGet('SELECT id, title FROM packages WHERE id = ?', [packageId]) : null;
  if (!pkg) fieldErrors.packageId = 'Valid duty package is required.';

  if (customerName.length < 2) fieldErrors.customerName = 'Customer full name is required.';
  const phoneDigits = customerMobile.replace(/\D/g, '');
  if (!/^[+\d\s\-()]+$/.test(customerMobile) || phoneDigits.length < 10 || phoneDigits.length > 15) {
    fieldErrors.customerMobile = 'Valid mobile number is required.';
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(customerEmail)) {
    fieldErrors.customerEmail = 'Valid email address is required.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return res.status(400).json({
      error: Object.values(fieldErrors)[0],
      fieldErrors,
    });
  }

  const nextValues = {
    pickupLocation,
    dropLocation,
    pickupDate,
    pickupTime,
    journeyType,
    vehicleId: vehicle.id,
    vehicleName: vehicle.name,
    packageId: pkg.id,
    packageTitle: pkg.title,
    customerName,
    customerMobile,
    customerEmail,
    specialRequirements,
  };

  const trackedFields = Object.keys(nextValues);
  const changedFields = [];
  const previousValues = {};
  const updatedValues = {};
  for (const field of trackedFields) {
    const prevVal = existing[field] ?? '';
    const nextVal = nextValues[field] ?? '';
    if (prevVal !== nextVal) {
      changedFields.push(field);
      previousValues[field] = prevVal;
      updatedValues[field] = nextVal;
    }
  }

  await dbTransaction(async (tx) => {
    await tx.run(
      `UPDATE bookings
       SET pickupLocation = ?, dropLocation = ?, pickupDate = ?, pickupTime = ?,
           journeyType = ?, vehicleId = ?, vehicleName = ?, packageId = ?, packageTitle = ?,
           customerName = ?, customerMobile = ?, customerEmail = ?, specialRequirements = ?
       WHERE id = ?`,
      [
        nextValues.pickupLocation,
        nextValues.dropLocation,
        nextValues.pickupDate,
        nextValues.pickupTime,
        nextValues.journeyType,
        nextValues.vehicleId,
        nextValues.vehicleName,
        nextValues.packageId,
        nextValues.packageTitle,
        nextValues.customerName,
        nextValues.customerMobile,
        nextValues.customerEmail,
        nextValues.specialRequirements,
        existing.id,
      ]
    );

    if (changedFields.length > 0) {
      await tx.run(
        `INSERT INTO booking_audit_logs (bookingId, adminUsername, editedAt, changedFields, previousValues, updatedValues)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          existing.id,
          req.admin.username,
          new Date().toISOString(),
          JSON.stringify(changedFields),
          JSON.stringify(previousValues),
          JSON.stringify(updatedValues),
        ]
      );
    }
  });

  if (changedFields.length > 0) {
    logSecurityEvent('ADMIN_BOOKING_EDITED', {
      bookingId: existing.id,
      username: req.admin.username,
      changedFields,
    });
  }

  const updated = await dbGet('SELECT * FROM bookings WHERE id = ?', [existing.id]);
  res.json({ ...updated, outbox: await getBookingNotificationStatuses(existing.id) });
}));

app.get('/api/bookings/:id/audit', requireAdmin, asyncHandler(async (req, res) => {
  const rows = await dbAll(
    'SELECT * FROM booking_audit_logs WHERE bookingId = ? ORDER BY editedAt DESC',
    [req.params.id]
  );
  res.json(
    rows.map((r) => ({
      ...r,
      changedFields: JSON.parse(r.changedFields || '[]'),
      previousValues: JSON.parse(r.previousValues || '{}'),
      updatedValues: JSON.parse(r.updatedValues || '{}'),
    }))
  );
}));

app.patch('/api/bookings/:id/status', requireAdmin, asyncHandler(async (req, res) => {
  const { status } = req.body || {};
  const valid = [
    'New',
    'Contacted',
    'Quotation sent/pending',
    'Confirm',
    'Approved',
    'Rejected',
    'Pending',
    'Confirmed',
    'Cancelled',
  ];
  if (!valid.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  const result = await dbRun('UPDATE bookings SET status = ? WHERE id = ?', [status, req.params.id]);
  if (result.changes === 0) return res.status(404).json({ error: 'Booking not found' });
  const updated = await dbGet('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
  res.json(updated);
}));

app.delete('/api/bookings/:id', requireAdmin, asyncHandler(async (req, res) => {
  const result = await dbRun('DELETE FROM bookings WHERE id = ?', [req.params.id]);
  if (result.changes === 0) return res.status(404).json({ error: 'Booking not found' });
  res.json({ ok: true });
}));

// Contact Enquiries
app.get('/api/contacts', requireAdmin, asyncHandler(async (_req, res) => {
  const contacts = await dbAll('SELECT * FROM contacts ORDER BY createdAt DESC');
  res.json(contacts);
}));

app.post('/api/contacts', contactRateLimiter, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const mobile = typeof body.mobile === 'string' ? body.mobile.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';

  if (name.length < 2) {
    return res.status(400).json({ error: 'Valid name is required' });
  }
  const phoneDigits = mobile.replace(/\D/g, '');
  if (!/^[+\d\s\-()]+$/.test(mobile) || phoneDigits.length < 10 || phoneDigits.length > 15) {
    return res.status(400).json({ error: 'Valid mobile number is required' });
  }
  if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return res.status(400).json({ error: 'Valid email address is required' });
  }

  const id = generateEnquiryId('MSG');
  const createdAt = new Date().toISOString();
  await dbRun(
    `INSERT INTO contacts (id, createdAt, name, mobile, email, message, status)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [id, createdAt, name, mobile, email, message.slice(0, 2000), 'New']
  );
  const created = await dbGet('SELECT * FROM contacts WHERE id = ?', [id]);
  const settings = await getSiteSettings();
  const notifications = await dispatchContactNotifications(created, settings);
  res.status(201).json({ ...created, notifications });
}));

app.patch('/api/contacts/:id/status', requireAdmin, asyncHandler(async (req, res) => {
  const { status } = req.body || {};
  const valid = ['New', 'Contacted', 'Pending', 'Confirmed', 'Cancelled'];
  if (!valid.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  const result = await dbRun('UPDATE contacts SET status = ? WHERE id = ?', [status, req.params.id]);
  if (result.changes === 0) return res.status(404).json({ error: 'Contact not found' });
  const updated = await dbGet('SELECT * FROM contacts WHERE id = ?', [req.params.id]);
  res.json(updated);
}));

app.delete('/api/contacts/:id', requireAdmin, asyncHandler(async (req, res) => {
  const result = await dbRun('DELETE FROM contacts WHERE id = ?', [req.params.id]);
  if (result.changes === 0) return res.status(404).json({ error: 'Contact not found' });
  res.json({ ok: true });
}));

// Settings
app.get('/api/settings', asyncHandler(async (_req, res) => {
  res.json(await getSiteSettings());
}));

app.put('/api/settings', requireAdmin, asyncHandler(async (req, res) => {
  const body = req.body || {};
  const existing = await getSiteSettings();
  const allowedKeys = [
    'brandName',
    'tagline',
    'phone',
    'whatsappNumber',
    'primaryEmail',
    'secondaryEmail',
    'coverage',
    'mission',
    'vision',
  ];
  const next = { ...existing };
  for (const key of allowedKeys) {
    if (typeof body[key] === 'string') {
      next[key] = body[key].trim();
    }
  }
  await dbRun('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)', [
    'site',
    JSON.stringify(next),
  ]);
  logSecurityEvent('ADMIN_SETTINGS_UPDATED', { username: req.admin.username });
  res.json(next);
}));

app.use('/api/admin/v2', createV2Router(requireAdmin, asyncHandler));

app.use((err, _req, res, _next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

// Serve built frontend when running standalone Express server (non-Vercel)
if (!process.env.VERCEL && fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

if (!process.env.VERCEL) {
  initDatabase()
    .then(() => {
      app.listen(PORT, () => {
        console.log(`CARINN SERVICES API listening on http://localhost:${PORT}`);
      });
    })
    .catch((err) => {
      console.error('Failed to initialize database:', err);
      process.exit(1);
    });
}

export default app;

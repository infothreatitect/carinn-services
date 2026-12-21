import express from 'express';
import cors from 'cors';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, initDatabase } from './db.mjs';
import {
  dispatchBookingNotifications,
  dispatchContactNotifications,
} from './notifications.mjs';

function getSiteSettings() {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('site');
  return row ? JSON.parse(row.value) : {};
}

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '../dist');

initDatabase();

const app = express();
const PORT = process.env.PORT || 5000;
const ADMIN_USER = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASS = process.env.ADMIN_PASSWORD || 'admin';

app.use(cors());
app.use(express.json());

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

function requireAdmin(req, res, next) {
  const auth = req.headers.authorization || '';
  const token = auth.startsWith('Bearer ') ? auth.slice(7).trim() : '';
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const session = db.prepare('SELECT token, username FROM admin_sessions WHERE token = ?').get(token);
  if (!session) {
    return res.status(401).json({ error: 'Invalid or expired session' });
  }
  req.admin = session;
  next();
}

// Health check
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'CARINN SERVICES API', timestamp: new Date().toISOString() });
});

// Bootstrap public data
app.get('/api/bootstrap', (_req, res) => {
  const vehicles = db.prepare('SELECT * FROM vehicles').all().map(mapVehicleRow);
  const packages = db.prepare('SELECT * FROM packages').all().map(mapPackageRow);
  const settingsRow = db.prepare('SELECT value FROM settings WHERE key = ?').get('site');
  const settings = settingsRow ? JSON.parse(settingsRow.value) : {};
  res.json({ vehicles, packages, settings });
});

// Admin Auth
app.post('/api/admin/login', (req, res) => {
  const { username, password } = req.body || {};
  if (username !== ADMIN_USER || password !== ADMIN_PASS) {
    return res.status(401).json({ error: 'Invalid credentials' });
  }
  const token = crypto.randomBytes(24).toString('hex');
  db.prepare('INSERT INTO admin_sessions (token, username, createdAt) VALUES (?, ?, ?)').run(
    token,
    username,
    new Date().toISOString()
  );
  res.json({ token, username });
});

app.get('/api/admin/me', requireAdmin, (req, res) => {
  res.json({ username: req.admin.username });
});

app.get('/api/admin/stats', requireAdmin, (_req, res) => {
  const totalBookings = db.prepare('SELECT COUNT(*) AS cnt FROM bookings').get().cnt;
  const newBookings = db.prepare("SELECT COUNT(*) AS cnt FROM bookings WHERE status = 'New'").get().cnt;
  const activeVehicles = db.prepare('SELECT COUNT(*) AS cnt FROM vehicles WHERE active = 1').get().cnt;
  const totalContacts = db.prepare('SELECT COUNT(*) AS cnt FROM contacts').get().cnt;
  res.json({ totalBookings, newBookings, activeVehicles, totalContacts });
});

app.get('/api/admin/customers', requireAdmin, (_req, res) => {
  const rows = db
    .prepare(
      `SELECT customerName AS name, customerMobile AS mobile, MAX(customerEmail) AS email,
              COUNT(*) AS count, MAX(createdAt) AS lastEnquiry
       FROM bookings
       WHERE customerMobile != '' OR customerName != ''
       GROUP BY COALESCE(NULLIF(customerMobile, ''), customerName)
       ORDER BY lastEnquiry DESC`
    )
    .all();
  res.json(rows);
});

app.post('/api/admin/logout', requireAdmin, (req, res) => {
  db.prepare('DELETE FROM admin_sessions WHERE token = ?').run(req.admin.token);
  res.json({ ok: true });
});

// Vehicles
app.get('/api/vehicles', (_req, res) => {
  const vehicles = db.prepare('SELECT * FROM vehicles').all().map(mapVehicleRow);
  res.json(vehicles);
});

app.post('/api/vehicles', requireAdmin, (req, res) => {
  const { name, category, image, passengerPlaceholder, luggagePlaceholder, summary, highlights, active } = req.body || {};
  if (!name || !category) {
    return res.status(400).json({ error: 'Name and category are required' });
  }
  const id = `${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
  db.prepare(`
    INSERT INTO vehicles (id, name, category, image, passengerPlaceholder, luggagePlaceholder, summary, highlights, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    name,
    category,
    image || '/images/vehicles/dzire.png',
    passengerPlaceholder || 'Confirmed on Enquiry',
    luggagePlaceholder || 'Confirmed on Enquiry',
    summary || '',
    JSON.stringify(Array.isArray(highlights) ? highlights : [`${category} Class`, 'Chauffeur-Driven']),
    active === false ? 0 : 1
  );
  const created = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
  res.status(201).json(mapVehicleRow(created));
});

app.put('/api/vehicles/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Vehicle not found' });

  const { name, category, image, passengerPlaceholder, luggagePlaceholder, summary, highlights, active } = req.body || {};
  db.prepare(`
    UPDATE vehicles
    SET name = ?, category = ?, image = ?, passengerPlaceholder = ?, luggagePlaceholder = ?, summary = ?, highlights = ?, active = ?
    WHERE id = ?
  `).run(
    name ?? existing.name,
    category ?? existing.category,
    image ?? existing.image,
    passengerPlaceholder ?? existing.passengerPlaceholder,
    luggagePlaceholder ?? existing.luggagePlaceholder,
    summary ?? existing.summary,
    highlights ? JSON.stringify(highlights) : existing.highlights,
    typeof active === 'boolean' ? (active ? 1 : 0) : existing.active,
    id
  );
  const updated = db.prepare('SELECT * FROM vehicles WHERE id = ?').get(id);
  res.json(mapVehicleRow(updated));
});

app.delete('/api/vehicles/:id', requireAdmin, (req, res) => {
  const result = db.prepare('DELETE FROM vehicles WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Vehicle not found' });
  res.json({ ok: true });
});

// Packages
app.get('/api/packages', (_req, res) => {
  const packages = db.prepare('SELECT * FROM packages').all().map(mapPackageRow);
  res.json(packages);
});

app.post('/api/packages', requireAdmin, (req, res) => {
  const { code, title, description, pricingLabel, iconName, active } = req.body || {};
  if (!title) return res.status(400).json({ error: 'Package title is required' });
  const id = `pkg-${Date.now().toString(36)}`;
  db.prepare(`
    INSERT INTO packages (id, code, title, description, pricingLabel, iconName, active)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    code || 'CUSTOM',
    title,
    description || '',
    pricingLabel || 'Contact for Pricing',
    iconName || 'clock',
    active === false ? 0 : 1
  );
  const created = db.prepare('SELECT * FROM packages WHERE id = ?').get(id);
  res.status(201).json(mapPackageRow(created));
});

app.put('/api/packages/:id', requireAdmin, (req, res) => {
  const { id } = req.params;
  const existing = db.prepare('SELECT * FROM packages WHERE id = ?').get(id);
  if (!existing) return res.status(404).json({ error: 'Package not found' });

  const { code, title, description, pricingLabel, iconName, active } = req.body || {};
  db.prepare(`
    UPDATE packages
    SET code = ?, title = ?, description = ?, pricingLabel = ?, iconName = ?, active = ?
    WHERE id = ?
  `).run(
    code ?? existing.code,
    title ?? existing.title,
    description ?? existing.description,
    pricingLabel ?? existing.pricingLabel,
    iconName ?? existing.iconName,
    typeof active === 'boolean' ? (active ? 1 : 0) : existing.active,
    id
  );
  const updated = db.prepare('SELECT * FROM packages WHERE id = ?').get(id);
  res.json(mapPackageRow(updated));
});

app.delete('/api/packages/:id', requireAdmin, (req, res) => {
  const result = db.prepare('DELETE FROM packages WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Package not found' });
  res.json({ ok: true });
});

// Booking Enquiries
app.get('/api/bookings', (_req, res) => {
  const bookings = db.prepare('SELECT * FROM bookings ORDER BY createdAt DESC').all();
  res.json(bookings);
});

app.post('/api/bookings', async (req, res) => {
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
    ? db.prepare('SELECT id, name FROM vehicles WHERE id = ? AND active = 1').get(vehicleId)
    : null;
  if (!vehicle) fieldErrors.vehicleId = 'Valid active vehicle is required.';

  const pkg = packageId
    ? db.prepare('SELECT id, title FROM packages WHERE id = ? AND active = 1').get(packageId)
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
  if (!specialRequirements) {
    fieldErrors.specialRequirements = 'Special requirements are required.';
  }

  if (Object.keys(fieldErrors).length > 0) {
    return res.status(400).json({
      error: Object.values(fieldErrors)[0],
      fieldErrors,
    });
  }

  const id = generateEnquiryId('CRN');
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO bookings (
      id, createdAt, status, pickupLocation, dropLocation, pickupDate, pickupTime,
      journeyType, vehicleId, vehicleName, packageId, packageTitle,
      customerName, customerMobile, customerEmail, specialRequirements
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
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
    specialRequirements
  );
  const created = db.prepare('SELECT * FROM bookings WHERE id = ?').get(id);
  const notifications = await dispatchBookingNotifications(created, getSiteSettings());
  res.status(201).json({ ...created, notifications });
});

app.patch('/api/bookings/:id/status', requireAdmin, (req, res) => {
  const { status } = req.body || {};
  const valid = ['New', 'Contacted', 'Pending', 'Confirmed', 'Cancelled'];
  if (!valid.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  const result = db.prepare('UPDATE bookings SET status = ? WHERE id = ?').run(status, req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Booking not found' });
  const updated = db.prepare('SELECT * FROM bookings WHERE id = ?').get(req.params.id);
  res.json(updated);
});

app.delete('/api/bookings/:id', requireAdmin, (req, res) => {
  const result = db.prepare('DELETE FROM bookings WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Booking not found' });
  res.json({ ok: true });
});

// Contact Enquiries
app.get('/api/contacts', requireAdmin, (_req, res) => {
  const contacts = db.prepare('SELECT * FROM contacts ORDER BY createdAt DESC').all();
  res.json(contacts);
});

app.post('/api/contacts', async (req, res) => {
  const { name, mobile, email, message } = req.body || {};
  if (!name || !mobile) {
    return res.status(400).json({ error: 'Name and mobile are required' });
  }
  const id = generateEnquiryId('MSG');
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO contacts (id, createdAt, name, mobile, email, message, status)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, createdAt, name, mobile, email || '', message || '', 'New');
  const created = db.prepare('SELECT * FROM contacts WHERE id = ?').get(id);
  const notifications = await dispatchContactNotifications(created, getSiteSettings());
  res.status(201).json({ ...created, notifications });
});

app.patch('/api/contacts/:id/status', requireAdmin, (req, res) => {
  const { status } = req.body || {};
  const valid = ['New', 'Contacted', 'Pending', 'Confirmed', 'Cancelled'];
  if (!valid.includes(status)) {
    return res.status(400).json({ error: 'Invalid status' });
  }
  const result = db.prepare('UPDATE contacts SET status = ? WHERE id = ?').run(status, req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Contact not found' });
  const updated = db.prepare('SELECT * FROM contacts WHERE id = ?').get(req.params.id);
  res.json(updated);
});

app.delete('/api/contacts/:id', requireAdmin, (req, res) => {
  const result = db.prepare('DELETE FROM contacts WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Contact not found' });
  res.json({ ok: true });
});

// Settings
app.get('/api/settings', (_req, res) => {
  const row = db.prepare('SELECT value FROM settings WHERE key = ?').get('site');
  res.json(row ? JSON.parse(row.value) : {});
});

app.put('/api/settings', requireAdmin, (req, res) => {
  const next = req.body || {};
  db.prepare('INSERT OR REPLACE INTO settings (key, value) VALUES (?, ?)').run(
    'site',
    JSON.stringify(next)
  );
  res.json(next);
});

// Serve built frontend in production (supports /admin and SPA routes)
if (fs.existsSync(DIST_DIR)) {
  app.use(express.static(DIST_DIR));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api')) return next();
    res.sendFile(path.join(DIST_DIR, 'index.html'));
  });
}

app.listen(PORT, () => {
  console.log(`CARINN SERVICES API listening on http://localhost:${PORT}`);
});

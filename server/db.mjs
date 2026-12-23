import { createClient } from '@libsql/client';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ENV_PATH = path.resolve(__dirname, '../.env');
if (fs.existsSync(ENV_PATH) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(ENV_PATH);
}

const DB_PATH = path.join(__dirname, 'carinn.db');
const DB_URL = process.env.TURSO_DATABASE_URL?.trim() || `file:${DB_PATH}`;

export const db = createClient({
  url: DB_URL,
  authToken: process.env.TURSO_AUTH_TOKEN?.trim() || undefined,
});

export async function dbGet(sql, args = []) {
  const res = await db.execute({ sql, args });
  return res.rows[0] || null;
}

export async function dbAll(sql, args = []) {
  const res = await db.execute({ sql, args });
  return res.rows;
}

export async function dbRun(sql, args = []) {
  const res = await db.execute({ sql, args });
  return {
    changes: res.rowsAffected ?? 0,
    lastInsertRowid: res.lastInsertRowid,
  };
}

export async function dbTransaction(fn) {
  const tx = await db.transaction('write');
  try {
    const txHelpers = {
      get: async (sql, args = []) => {
        const res = await tx.execute({ sql, args });
        return res.rows[0] || null;
      },
      all: async (sql, args = []) => {
        const res = await tx.execute({ sql, args });
        return res.rows;
      },
      run: async (sql, args = []) => {
        const res = await tx.execute({ sql, args });
        return {
          changes: res.rowsAffected ?? 0,
          lastInsertRowid: res.lastInsertRowid,
        };
      },
    };
    const result = await fn(txHelpers);
    await tx.commit();
    return result;
  } catch (err) {
    await tx.rollback();
    throw err;
  }
}

let initPromise = null;

export function initDatabase() {
  if (initPromise) return initPromise;
  initPromise = (async () => {
    await db.executeMultiple(`
      CREATE TABLE IF NOT EXISTS vehicles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        category TEXT NOT NULL,
        image TEXT NOT NULL,
        passengerPlaceholder TEXT NOT NULL,
        luggagePlaceholder TEXT NOT NULL,
        summary TEXT NOT NULL,
        highlights TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS packages (
        id TEXT PRIMARY KEY,
        code TEXT NOT NULL,
        title TEXT NOT NULL,
        description TEXT NOT NULL,
        pricingLabel TEXT NOT NULL,
        iconName TEXT NOT NULL,
        active INTEGER NOT NULL DEFAULT 1
      );

      CREATE TABLE IF NOT EXISTS bookings (
        id TEXT PRIMARY KEY,
        createdAt TEXT NOT NULL,
        status TEXT NOT NULL,
        pickupLocation TEXT,
        dropLocation TEXT,
        pickupDate TEXT,
        pickupTime TEXT,
        journeyType TEXT NOT NULL,
        vehicleId TEXT,
        vehicleName TEXT NOT NULL,
        packageId TEXT,
        packageTitle TEXT NOT NULL,
        customerName TEXT NOT NULL,
        customerMobile TEXT NOT NULL,
        customerEmail TEXT,
        specialRequirements TEXT
      );

      CREATE TABLE IF NOT EXISTS contacts (
        id TEXT PRIMARY KEY,
        createdAt TEXT NOT NULL,
        name TEXT NOT NULL,
        mobile TEXT NOT NULL,
        email TEXT,
        message TEXT,
        status TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS settings (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS admin_sessions (
        token TEXT PRIMARY KEY,
        username TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        expiresAt TEXT
      );

      CREATE TABLE IF NOT EXISTS notification_outbox (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        bookingId TEXT NOT NULL,
        channel TEXT NOT NULL,
        recipient TEXT NOT NULL,
        status TEXT NOT NULL,
        attempts INTEGER NOT NULL DEFAULT 0,
        lastError TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL,
        UNIQUE(bookingId, channel)
      );

      CREATE TABLE IF NOT EXISTS booking_audit_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        bookingId TEXT NOT NULL,
        adminUsername TEXT NOT NULL,
        editedAt TEXT NOT NULL,
        changedFields TEXT NOT NULL,
        previousValues TEXT NOT NULL,
        updatedValues TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS rate_limits (
        rateKey TEXT PRIMARY KEY,
        count INTEGER NOT NULL DEFAULT 0,
        windowStart INTEGER NOT NULL,
        windowExpiry INTEGER NOT NULL,
        updatedAt TEXT NOT NULL
      );
    `);

    try {
      await db.execute('ALTER TABLE admin_sessions ADD COLUMN expiresAt TEXT');
    } catch {
      // Column already exists
    }

    const vehicleCountRow = await dbGet('SELECT COUNT(*) AS cnt FROM vehicles');
    if (Number(vehicleCountRow?.cnt || 0) === 0) {
      const seedVehicles = [
        ['dzire', 'Maruti Suzuki Dzire', 'Sedan', '/images/vehicles/dzire.png', 'Confirmed on Enquiry', 'Confirmed on Enquiry', 'Refined compact sedan tailored for effortless city commutes, airport transfers, and punctual daily duties.', JSON.stringify(['Sedan Class', 'PAN India Availability', 'Chauffeur-Driven']), 1],
        ['verna', 'Hyundai Verna', 'Sedan', '/images/vehicles/verna.png', 'Confirmed on Enquiry', 'Confirmed on Enquiry', 'Executive sedan with poised road presence for corporate travel, VIP arrivals, and intercity journeys.', JSON.stringify(['Executive Sedan', 'Business Travel', 'Chauffeur-Driven']), 1],
        ['altis', 'Toyota Altis', 'Sedan', '/images/vehicles/altis.png', 'Confirmed on Enquiry', 'Confirmed on Enquiry', 'Distinguished executive sedan offering composed highway stability and quiet cabin comfort.', JSON.stringify(['Executive Sedan', 'Corporate Duties', 'Chauffeur-Driven']), 1],
        ['aura', 'Hyundai Aura', 'Sedan', '/images/vehicles/aura.png', 'Confirmed on Enquiry', 'Confirmed on Enquiry', 'Agile urban sedan designed for smooth metropolitan navigation and dependable daily transfers.', JSON.stringify(['Sedan Class', 'City Travel', 'Chauffeur-Driven']), 1],
        ['innova', 'Toyota Innova', 'SUV', '/images/vehicles/innova.png', 'Confirmed on Enquiry', 'Confirmed on Enquiry', 'Spacious, dependable SUV built for long-distance outstation duties, family travel, and executive teams.', JSON.stringify(['SUV Class', 'Outstation Ready', 'Chauffeur-Driven']), 1],
        ['ertiga', 'Maruti Ertiga', 'SUV', '/images/vehicles/ertiga.png', 'Confirmed on Enquiry', 'Confirmed on Enquiry', 'Versatile multi-utility SUV suited for group city itineraries, airport pickups, and regional travel.', JSON.stringify(['SUV Class', 'Group Mobility', 'Chauffeur-Driven']), 1],
        ['innova-crysta', 'Toyota Innova Crysta', 'SUV', '/images/vehicles/innova-crysta.png', 'Confirmed on Enquiry', 'Confirmed on Enquiry', 'Flagship touring SUV delivering elevated cabin comfort for corporate delegations and extended outstation journeys.', JSON.stringify(['Flagship SUV', 'PAN India Touring', 'Chauffeur-Driven']), 1],
      ];
      for (const v of seedVehicles) {
        await dbRun(
          `INSERT INTO vehicles (id, name, category, image, passengerPlaceholder, luggagePlaceholder, summary, highlights, active)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          v
        );
      }
    }

    const pkgCountRow = await dbGet('SELECT COUNT(*) AS cnt FROM packages');
    if (Number(pkgCountRow?.cnt || 0) === 0) {
      const seedPkgs = [
        ['pkg-4-40', 'PACKAGE 01', '4 HRS / 40 KMS', 'Ideal for short trips and city travel.', 'Contact for Pricing', 'clock', 1],
        ['pkg-8-80', 'PACKAGE 02', '8 HRS / 80 KMS', 'Suitable for business and daily travel.', 'Contact for Pricing', 'briefcase', 1],
        ['pkg-outstation', 'PACKAGE 03', 'OUTSTATION DUTIES', 'Travel beyond city boundaries.', 'Contact for Pricing', 'compass', 1],
      ];
      for (const p of seedPkgs) {
        await dbRun(
          `INSERT INTO packages (id, code, title, description, pricingLabel, iconName, active)
           VALUES (?, ?, ?, ?, ?, ?, ?)`,
          p
        );
      }
    }

    const settingsRow = await dbGet('SELECT value FROM settings WHERE key = ?', ['site']);
    if (!settingsRow) {
      const defaultSettings = {
        brandName: 'CARINN SERVICES',
        tagline: 'CARE FOR EVERY RIDE',
        phone: '09323811331',
        whatsappNumber: '919323811331',
        primaryEmail: 'carinnservices@gmail.com',
        secondaryEmail: 'jmpsvoice@gmail.com',
        coverage: 'PAN India',
      };
      await dbRun('INSERT INTO settings (key, value) VALUES (?, ?)', [
        'site',
        JSON.stringify(defaultSettings),
      ]);
    }
  })().catch((err) => {
    initPromise = null;
    throw err;
  });

  return initPromise;
}

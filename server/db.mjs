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

      CREATE TABLE IF NOT EXISTS customers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        mobile TEXT NOT NULL,
        normalizedMobile TEXT UNIQUE NOT NULL,
        email TEXT,
        notes TEXT,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS cities (
        id TEXT PRIMARY KEY,
        cityName TEXT NOT NULL,
        normalizedName TEXT UNIQUE NOT NULL,
        state TEXT,
        active INTEGER NOT NULL DEFAULT 1,
        createdAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS vehicle_categories (
        id TEXT PRIMARY KEY,
        name TEXT UNIQUE NOT NULL
      );

      CREATE TABLE IF NOT EXISTS city_vehicle_rates (
        id TEXT PRIMARY KEY,
        cityId TEXT NOT NULL,
        vehicleCategoryId TEXT NOT NULL,
        transferRate REAL,
        package0880Rate REAL,
        pointToPointRate REAL,
        extraKmRate REAL,
        extraHourRate REAL,
        sourceVersion TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL,
        FOREIGN KEY (cityId) REFERENCES cities(id),
        FOREIGN KEY (vehicleCategoryId) REFERENCES vehicle_categories(id),
        UNIQUE(cityId, vehicleCategoryId)
      );

      CREATE TABLE IF NOT EXISTS rate_import_history (
        id TEXT PRIMARY KEY,
        filename TEXT NOT NULL,
        sourceVersion TEXT NOT NULL,
        importedAt TEXT NOT NULL,
        importedBy TEXT NOT NULL,
        totalCities INTEGER NOT NULL,
        successfulRecords INTEGER NOT NULL,
        failedRecords INTEGER NOT NULL,
        missingCells INTEGER NOT NULL,
        zeroCells INTEGER NOT NULL,
        importStatus TEXT NOT NULL,
        reportJson TEXT
      );

      CREATE TABLE IF NOT EXISTS rate_override_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        rateId TEXT NOT NULL,
        cityName TEXT NOT NULL,
        vehicleCategory TEXT NOT NULL,
        fieldName TEXT NOT NULL,
        originalRate REAL,
        overriddenRate REAL,
        reason TEXT NOT NULL,
        adminUsername TEXT NOT NULL,
        modifiedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS enquiry_status_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        bookingId TEXT NOT NULL,
        previousStatus TEXT,
        newStatus TEXT NOT NULL,
        remarks TEXT,
        followUpDate TEXT,
        changedBy TEXT NOT NULL,
        changedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS quotations (
        id TEXT PRIMARY KEY,
        quotationNumber TEXT UNIQUE NOT NULL,
        bookingId TEXT NOT NULL,
        customerId TEXT,
        customerName TEXT NOT NULL,
        customerMobile TEXT NOT NULL,
        customerEmail TEXT,
        pickupCity TEXT,
        pickupLocation TEXT,
        dropLocation TEXT,
        journeyDate TEXT,
        vehicleCategory TEXT NOT NULL,
        serviceType TEXT NOT NULL,
        baseRate REAL NOT NULL,
        extraKm REAL NOT NULL DEFAULT 0,
        extraKmRate REAL NOT NULL DEFAULT 0,
        extraHours REAL NOT NULL DEFAULT 0,
        extraHourRate REAL NOT NULL DEFAULT 0,
        additionalCharges REAL NOT NULL DEFAULT 0,
        discount REAL NOT NULL DEFAULT 0,
        finalAmount REAL NOT NULL,
        terms TEXT,
        validityDate TEXT,
        status TEXT NOT NULL DEFAULT 'Draft',
        createdBy TEXT NOT NULL,
        createdAt TEXT NOT NULL,
        updatedAt TEXT NOT NULL,
        sentAt TEXT,
        approvedAt TEXT,
        rejectedAt TEXT
      );

      CREATE TABLE IF NOT EXISTS confirmed_bookings (
        id TEXT PRIMARY KEY,
        bookingCode TEXT UNIQUE NOT NULL,
        enquiryId TEXT UNIQUE NOT NULL,
        quotationId TEXT,
        customerId TEXT,
        customerName TEXT NOT NULL,
        customerMobile TEXT NOT NULL,
        customerEmail TEXT,
        pickupCity TEXT,
        pickupLocation TEXT NOT NULL,
        dropLocation TEXT NOT NULL,
        pickupDate TEXT NOT NULL,
        pickupTime TEXT NOT NULL,
        journeyType TEXT NOT NULL,
        vehicleId TEXT,
        vehicleName TEXT NOT NULL,
        vehicleCategory TEXT NOT NULL,
        serviceType TEXT NOT NULL,
        finalAmount REAL NOT NULL,
        status TEXT NOT NULL DEFAULT 'Confirmed',
        confirmedBy TEXT NOT NULL,
        confirmedAt TEXT NOT NULL,
        cancelledAt TEXT,
        cancellationReason TEXT
      );

      CREATE TABLE IF NOT EXISTS booking_billing (
        id TEXT PRIMARY KEY,
        bookingId TEXT UNIQUE NOT NULL,
        invoiceNumber TEXT UNIQUE NOT NULL,
        baseCharge REAL NOT NULL DEFAULT 0,
        extraKmCharge REAL NOT NULL DEFAULT 0,
        extraHourCharge REAL NOT NULL DEFAULT 0,
        tollParking REAL NOT NULL DEFAULT 0,
        otherCharges REAL NOT NULL DEFAULT 0,
        discount REAL NOT NULL DEFAULT 0,
        taxAmount REAL NOT NULL DEFAULT 0,
        totalAmount REAL NOT NULL DEFAULT 0,
        paidAmount REAL NOT NULL DEFAULT 0,
        paymentStatus TEXT NOT NULL DEFAULT 'Pending',
        notes TEXT,
        updatedBy TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS driver_duty_slips (
        id TEXT PRIMARY KEY,
        bookingId TEXT NOT NULL,
        slipNumber TEXT UNIQUE NOT NULL,
        driverName TEXT NOT NULL,
        vehicleNumber TEXT NOT NULL,
        startKm REAL NOT NULL DEFAULT 0,
        endKm REAL NOT NULL DEFAULT 0,
        totalKm REAL NOT NULL DEFAULT 0,
        startTime TEXT,
        endTime TEXT,
        driverVerified INTEGER NOT NULL DEFAULT 0,
        driverSignature TEXT,
        attachmentName TEXT,
        attachmentData TEXT,
        remarks TEXT,
        createdBy TEXT NOT NULL,
        createdAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS vendor_rates (
        id TEXT PRIMARY KEY,
        vendorName TEXT NOT NULL,
        cityName TEXT NOT NULL,
        vehicleCategory TEXT NOT NULL,
        serviceType TEXT NOT NULL,
        baseRate REAL NOT NULL DEFAULT 0,
        extraKmRate REAL NOT NULL DEFAULT 0,
        extraHourRate REAL NOT NULL DEFAULT 0,
        notes TEXT,
        updatedBy TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );

      CREATE TABLE IF NOT EXISTS vendor_tariff_rows (
        id TEXT PRIMARY KEY,
        srNo INTEGER NOT NULL DEFAULT 0,
        city TEXT NOT NULL,
        vehicleType TEXT NOT NULL,
        localFullDay TEXT,
        localExtraKm TEXT,
        localExtraHrs TEXT,
        localNightCharge TEXT,
        outstationFullDay TEXT,
        outstationPerKm TEXT,
        driverAllowance TEXT,
        remarks TEXT,
        updatedBy TEXT NOT NULL,
        updatedAt TEXT NOT NULL
      );
    `);

    try {
      await db.execute('ALTER TABLE admin_sessions ADD COLUMN expiresAt TEXT');
    } catch {
      // Column already exists
    }

    const bookingColumns = [
      'pickupCity TEXT',
      'serviceType TEXT',
      'vehicleCategory TEXT',
      'baseRate REAL',
      'extraKm REAL DEFAULT 0',
      'extraKmRate REAL',
      'extraHours REAL DEFAULT 0',
      'extraHourRate REAL',
      'estimatedAmount REAL',
      'finalQuotation REAL',
      'isGenuine INTEGER NOT NULL DEFAULT 0',
      'markedGenuineBy TEXT',
      'markedGenuineAt TEXT',
      'internalNotes TEXT',
      'followUpDate TEXT',
      'quotationId TEXT',
      'confirmedBookingId TEXT',
      'customerId TEXT',
      'assignmentType TEXT',
      'vendorName TEXT',
      'driverName TEXT',
      'driverMobile TEXT',
      'assignedVehicleModel TEXT',
      'carRegistrationNumber TEXT',
      'assignedAt TEXT',
      'assignedBy TEXT',
    ];
    for (const colDef of bookingColumns) {
      try {
        await db.execute(`ALTER TABLE bookings ADD COLUMN ${colDef}`);
      } catch {
        // Column already exists
      }
    }

    const categorySeed = [
      ['sedan', 'Sedan'],
      ['innova-crysta', 'Innova Crysta'],
    ];
    for (const [id, name] of categorySeed) {
      await dbRun(
        'INSERT OR IGNORE INTO vehicle_categories (id, name) VALUES (?, ?)',
        [id, name]
      );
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
        mission:
          'To support busy professionals and partner businesses with punctual, well-kept vehicles and dependable service that keeps schedules on track.',
        vision:
          'To Become the most trusted and preferred mobility partner, making every journey safer, simple and most convenient to everyone.',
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

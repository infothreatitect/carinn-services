import express from 'express';
import crypto from 'node:crypto';
import * as XLSX from 'xlsx';
import { dbAll, dbGet, dbRun, dbTransaction } from './db.mjs';
import {
  calculateCityRate,
  importRatesToDatabase,
  normalizeCityName,
  parseRatesExcelBuffer,
  previewRatesDiff,
} from './rate-engine.mjs';

function normalizeMobile(mobile = '') {
  const digits = String(mobile).replace(/\D/g, '');
  if (digits.length > 10 && digits.startsWith('91')) return digits.slice(-10);
  if (digits.length > 10 && digits.startsWith('0')) return digits.slice(-10);
  return digits;
}

const WORKFLOW_STATUSES = [
  'New',
  'Contacted',
  'Quotation sent/pending',
  'Confirm',
  'Approved',
  'Rejected',
];

function genCode(prefix) {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = crypto.randomBytes(2).toString('hex').toUpperCase();
  return `${prefix}-${y}${m}${d}-${rand}`;
}

export async function ensureCustomerForBooking({ name, mobile, email }) {
  const norm = normalizeMobile(mobile) || String(name || '').trim().toLowerCase();
  if (!norm) return null;
  let existing = await dbGet('SELECT * FROM customers WHERE normalizedMobile = ?', [norm]);
  const nowIso = new Date().toISOString();
  if (!existing) {
    const id = `CUS-${crypto.createHash('sha1').update(norm).digest('hex').slice(0, 8).toUpperCase()}`;
    await dbRun(
      `INSERT OR IGNORE INTO customers (id, name, mobile, normalizedMobile, email, notes, createdAt, updatedAt)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, name || 'Guest', mobile || '', norm, email || '', '', nowIso, nowIso]
    );
    existing = await dbGet('SELECT * FROM customers WHERE normalizedMobile = ?', [norm]);
  } else if (email && !existing.email) {
    await dbRun('UPDATE customers SET email = ?, updatedAt = ? WHERE id = ?', [
      email,
      nowIso,
      existing.id,
    ]);
  }
  return existing;
}

export function createV2Router(requireAdmin, asyncHandler) {
  const router = express.Router();
  router.use(requireAdmin);

  // 1. DASHBOARD V2
  router.get('/dashboard', asyncHandler(async (req, res) => {
    const { from, to } = req.query;
    const whereParts = [];
    const args = [];
    if (from) {
      whereParts.push('createdAt >= ?');
      args.push(String(from));
    }
    if (to) {
      whereParts.push('createdAt <= ?');
      args.push(`${String(to)}T23:59:59.999Z`);
    }
    const whereSql = whereParts.length ? `WHERE ${whereParts.join(' AND ')}` : '';

    const [
      allBookings,
      confirmedList,
      customersCnt,
      vehiclesCnt,
      quotationsSentCnt,
    ] = await Promise.all([
      dbAll(`SELECT * FROM bookings ${whereSql} ORDER BY createdAt DESC`, args),
      dbAll('SELECT * FROM confirmed_bookings ORDER BY confirmedAt DESC'),
      dbGet('SELECT COUNT(*) AS cnt FROM customers'),
      dbGet('SELECT COUNT(*) AS cnt FROM vehicles WHERE active = 1'),
      dbGet("SELECT COUNT(*) AS cnt FROM quotations WHERE status IN ('Sent', 'Approved')"),
    ]);

    const totalEnquiries = allBookings.length;
    const newEnquiries = allBookings.filter((b) => b.status === 'New').length;
    const approvedEnquiries = allBookings.filter((b) => b.status === 'Approved').length;
    const rejectedEnquiries = allBookings.filter((b) => b.status === 'Rejected').length;
    const confirmedBookings = confirmedList.filter((c) => c.status === 'Confirmed').length;
    const cancelledBookings = confirmedList.filter((c) => c.status === 'Cancelled').length;

    const conversionRate =
      totalEnquiries > 0 ? Number(((confirmedBookings / totalEnquiries) * 100).toFixed(1)) : 0;

    res.json({
      stats: {
        totalEnquiries,
        newEnquiries,
        approvedEnquiries,
        rejectedEnquiries,
        quotationsSent: Number(quotationsSentCnt?.cnt || 0),
        confirmedBookings,
        cancelledBookings,
        totalCustomers: Number(customersCnt?.cnt || 0),
        availableVehicles: Number(vehiclesCnt?.cnt || 0),
        conversionRate,
      },
      recentEnquiries: allBookings.slice(0, 8),
      recentBookings: confirmedList.slice(0, 8),
    });
  }));

  // REPORTS & ANALYTICS
  router.get('/reports', asyncHandler(async (_req, res) => {
    const [bookings, confirmed, cities] = await Promise.all([
      dbAll('SELECT * FROM bookings ORDER BY createdAt DESC'),
      dbAll('SELECT * FROM confirmed_bookings ORDER BY confirmedAt DESC'),
      dbAll('SELECT COUNT(*) AS cnt FROM cities WHERE active = 1'),
    ]);

    const byStatus = {};
    const byCity = {};
    const byVehicle = {};
    for (const b of bookings) {
      byStatus[b.status] = (byStatus[b.status] || 0) + 1;
      const city = b.pickupCity || 'Unspecified';
      byCity[city] = (byCity[city] || 0) + 1;
      const veh = b.vehicleCategory || b.vehicleName || 'Unspecified';
      byVehicle[veh] = (byVehicle[veh] || 0) + 1;
    }

    res.json({
      totalEnquiries: bookings.length,
      totalConfirmed: confirmed.filter((c) => c.status === 'Confirmed').length,
      activeCitiesCount: Number(cities[0]?.cnt || 0),
      byStatus,
      byCity,
      byVehicle,
    });
  }));

  // 2. BOOKING ENQUIRIES (FILTERED, PAGINATED, SORTED)
  router.get('/enquiries', asyncHandler(async (req, res) => {
    const {
      search = '',
      city = '',
      vehicle = '',
      status = '',
      genuineOnly = '',
      from = '',
      to = '',
      page = '1',
      limit = '25',
      sortBy = 'createdAt',
      sortDir = 'desc',
    } = req.query;

    const allowedSort = new Set(['createdAt', 'pickupDate', 'customerName', 'status', 'estimatedAmount']);
    const safeSortCol = allowedSort.has(String(sortBy)) ? String(sortBy) : 'createdAt';
    const safeDir = String(sortDir).toLowerCase() === 'asc' ? 'ASC' : 'DESC';

    const where = [];
    const args = [];
    if (search) {
      const q = `%${String(search).trim()}%`;
      where.push(
        '(id LIKE ? OR customerName LIKE ? OR customerMobile LIKE ? OR customerEmail LIKE ? OR pickupLocation LIKE ? OR dropLocation LIKE ? OR pickupCity LIKE ?)'
      );
      args.push(q, q, q, q, q, q, q);
    }
    if (city) {
      where.push('UPPER(COALESCE(pickupCity, "")) = ?');
      args.push(normalizeCityName(String(city)));
    }
    if (vehicle) {
      where.push('(vehicleId = ? OR vehicleName LIKE ? OR vehicleCategory = ?)');
      args.push(String(vehicle), `%${String(vehicle)}%`, String(vehicle));
    }
    if (status) {
      where.push('status = ?');
      args.push(String(status));
    }
    if (genuineOnly === 'true') {
      where.push('isGenuine = 1');
    }
    if (from) {
      where.push('pickupDate >= ?');
      args.push(String(from));
    }
    if (to) {
      where.push('pickupDate <= ?');
      args.push(String(to));
    }

    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const pageNum = Math.max(1, Number(page) || 1);
    const limitNum = Math.min(100, Math.max(1, Number(limit) || 25));
    const offset = (pageNum - 1) * limitNum;

    const [totalRow, rows] = await Promise.all([
      dbGet(`SELECT COUNT(*) AS cnt FROM bookings ${whereSql}`, args),
      dbAll(
        `SELECT * FROM bookings ${whereSql} ORDER BY ${safeSortCol} ${safeDir} LIMIT ? OFFSET ?`,
        [...args, limitNum, offset]
      ),
    ]);

    res.json({
      items: rows,
      total: Number(totalRow?.cnt || 0),
      page: pageNum,
      limit: limitNum,
    });
  }));

  router.get('/enquiries/:id', asyncHandler(async (req, res) => {
    const enquiry = await dbGet('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
    if (!enquiry) return res.status(404).json({ error: 'Enquiry not found' });

    const [statusHistory, auditLogs, quotations, confirmedBooking, billing, dutySlips] = await Promise.all([
      dbAll('SELECT * FROM enquiry_status_history WHERE bookingId = ? ORDER BY changedAt DESC', [enquiry.id]),
      dbAll('SELECT * FROM booking_audit_logs WHERE bookingId = ? ORDER BY editedAt DESC', [enquiry.id]),
      dbAll('SELECT * FROM quotations WHERE bookingId = ? ORDER BY createdAt DESC', [enquiry.id]),
      dbGet('SELECT * FROM confirmed_bookings WHERE enquiryId = ?', [enquiry.id]),
      dbGet('SELECT * FROM booking_billing WHERE bookingId = ?', [enquiry.id]),
      dbAll('SELECT * FROM driver_duty_slips WHERE bookingId = ? ORDER BY createdAt DESC', [enquiry.id]),
    ]);

    res.json({
      enquiry,
      statusHistory,
      auditLogs,
      quotations,
      confirmedBooking,
      billing: billing || null,
      dutySlips: dutySlips.map((s) => ({ ...s, driverVerified: Boolean(s.driverVerified) })),
    });
  }));

  // Admin Create Enquiry
  router.post('/enquiries', asyncHandler(async (req, res) => {
    const b = req.body || {};
    if (!b.customerName || !b.customerMobile) {
      return res.status(400).json({ error: 'Customer name and mobile are required' });
    }
    const id = genCode('CRN');
    const nowIso = new Date().toISOString();
    const customer = await ensureCustomerForBooking({
      name: b.customerName,
      mobile: b.customerMobile,
      email: b.customerEmail || '',
    });

    await dbRun(
      `INSERT INTO bookings (
        id, createdAt, status, pickupLocation, dropLocation, pickupDate, pickupTime,
        journeyType, vehicleId, vehicleName, packageId, packageTitle,
        customerName, customerMobile, customerEmail, specialRequirements,
        pickupCity, vehicleCategory, serviceType, internalNotes, customerId
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        nowIso,
        'New',
        b.pickupLocation || '',
        b.dropLocation || '',
        b.pickupDate || '',
        b.pickupTime || '',
        b.journeyType || 'City Travel',
        b.vehicleId || '',
        b.vehicleName || 'To Be Assigned',
        b.packageId || '',
        b.packageTitle || 'Custom Duty',
        b.customerName.trim(),
        b.customerMobile.trim(),
        b.customerEmail || '',
        b.specialRequirements || '',
        b.pickupCity || '',
        b.vehicleCategory || 'Sedan',
        b.serviceType || 'Transfer 08/80',
        b.internalNotes || '',
        customer?.id || null,
      ]
    );
    await dbRun(
      `INSERT INTO enquiry_status_history (bookingId, previousStatus, newStatus, remarks, changedBy, changedAt)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [id, null, 'New', 'Created by admin', req.admin.username, nowIso]
    );

    const created = await dbGet('SELECT * FROM bookings WHERE id = ?', [id]);
    res.status(201).json(created);
  }));

  // DRIVER ASSIGNMENT
  router.patch('/enquiries/:id/assignment', asyncHandler(async (req, res) => {
    const enquiry = await dbGet('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
    if (!enquiry) return res.status(404).json({ error: 'Enquiry not found' });

    const {
      vendorName = '',
      driverName = '',
      driverMobile = '',
      assignedVehicleModel = '',
      carRegistrationNumber = '',
    } = req.body || {};

    const assignmentType = 'Assign Driver';
    const cleanVendorName = String(vendorName || '').trim();
    const cleanDriverName = String(driverName).trim();
    if (cleanDriverName.length < 2) {
      return res.status(400).json({ error: 'Driver name is required' });
    }
    const cleanMobile = String(driverMobile).trim();
    const mobileDigits = cleanMobile.replace(/\D/g, '');
    if (mobileDigits.length < 10 || mobileDigits.length > 15) {
      return res.status(400).json({ error: 'Valid driver contact number (10-15 digits) is required' });
    }
    const cleanModel = String(assignedVehicleModel).trim();
    if (!cleanModel) {
      return res.status(400).json({ error: 'Car model / name is required' });
    }
    const cleanReg = String(carRegistrationNumber).trim().toUpperCase().replace(/\s+/g, ' ');
    if (!/^[A-Z]{2}[-\s]?[0-9]{1,2}[-\s]?[A-Z]{1,3}[-\s]?[0-9]{1,4}$/.test(cleanReg)) {
      return res.status(400).json({ error: 'Valid vehicle registration number is required (e.g. MH 01 AB 1234)' });
    }

    const nowIso = new Date().toISOString();
    await dbTransaction(async (tx) => {
      await tx.run(
        `UPDATE bookings
         SET assignmentType = ?, vendorName = ?, driverName = ?, driverMobile = ?,
             assignedVehicleModel = ?, carRegistrationNumber = ?,
             assignedAt = ?, assignedBy = ?
         WHERE id = ?`,
        [assignmentType, cleanVendorName, cleanDriverName, cleanMobile, cleanModel, cleanReg, nowIso, req.admin.username, enquiry.id]
      );
      await tx.run(
        `INSERT INTO enquiry_status_history (bookingId, previousStatus, newStatus, remarks, followUpDate, changedBy, changedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [
          enquiry.id,
          enquiry.status,
          enquiry.status,
          `${cleanVendorName ? `Vendor: ${cleanVendorName} · ` : ''}${assignmentType}: ${cleanDriverName} (${cleanMobile}) · ${cleanModel} [${cleanReg}]`,
          null,
          req.admin.username,
          nowIso,
        ]
      );
    });

    const updated = await dbGet('SELECT * FROM bookings WHERE id = ?', [enquiry.id]);
    res.json(updated);
  }));

  // BILLING SAVE / UPDATE
  router.put('/enquiries/:id/billing', asyncHandler(async (req, res) => {
    const enquiry = await dbGet('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
    if (!enquiry) return res.status(404).json({ error: 'Enquiry not found' });

    const b = req.body || {};
    const baseCharge = Math.max(0, Number(b.baseCharge) || 0);
    const extraKmCharge = Math.max(0, Number(b.extraKmCharge) || 0);
    const extraHourCharge = Math.max(0, Number(b.extraHourCharge) || 0);
    const tollParking = Math.max(0, Number(b.tollParking) || 0);
    const otherCharges = Math.max(0, Number(b.otherCharges) || 0);
    const discount = Math.max(0, Number(b.discount) || 0);
    const taxAmount = Math.max(0, Number(b.taxAmount) || 0);
    const totalAmount = Math.max(
      0,
      baseCharge + extraKmCharge + extraHourCharge + tollParking + otherCharges + taxAmount - discount
    );
    const paidAmount = Math.max(0, Number(b.paidAmount) || 0);
    const paymentStatus = ['Pending', 'Partial', 'Paid'].includes(b.paymentStatus)
      ? b.paymentStatus
      : paidAmount >= totalAmount && totalAmount > 0
      ? 'Paid'
      : paidAmount > 0
      ? 'Partial'
      : 'Pending';

    const existing = await dbGet('SELECT * FROM booking_billing WHERE bookingId = ?', [enquiry.id]);
    const nowIso = new Date().toISOString();
    const billingId = existing?.id || genCode('BIL');
    const invoiceNumber = existing?.invoiceNumber || genCode('INV');

    if (existing) {
      await dbRun(
        `UPDATE booking_billing
         SET baseCharge = ?, extraKmCharge = ?, extraHourCharge = ?, tollParking = ?,
             otherCharges = ?, discount = ?, taxAmount = ?, totalAmount = ?,
             paidAmount = ?, paymentStatus = ?, notes = ?, updatedBy = ?, updatedAt = ?
         WHERE bookingId = ?`,
        [
          baseCharge,
          extraKmCharge,
          extraHourCharge,
          tollParking,
          otherCharges,
          discount,
          taxAmount,
          totalAmount,
          paidAmount,
          paymentStatus,
          String(b.notes || ''),
          req.admin.username,
          nowIso,
          enquiry.id,
        ]
      );
    } else {
      await dbRun(
        `INSERT INTO booking_billing (
          id, bookingId, invoiceNumber, baseCharge, extraKmCharge, extraHourCharge,
          tollParking, otherCharges, discount, taxAmount, totalAmount, paidAmount,
          paymentStatus, notes, updatedBy, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          billingId,
          enquiry.id,
          invoiceNumber,
          baseCharge,
          extraKmCharge,
          extraHourCharge,
          tollParking,
          otherCharges,
          discount,
          taxAmount,
          totalAmount,
          paidAmount,
          paymentStatus,
          String(b.notes || ''),
          req.admin.username,
          nowIso,
        ]
      );
    }

    const saved = await dbGet('SELECT * FROM booking_billing WHERE bookingId = ?', [enquiry.id]);
    res.json(saved);
  }));

  // DRIVER DUTY SLIPS
  router.post('/enquiries/:id/duty-slips', asyncHandler(async (req, res) => {
    const enquiry = await dbGet('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
    if (!enquiry) return res.status(404).json({ error: 'Enquiry not found' });

    const b = req.body || {};
    const driverName = String(b.driverName || enquiry.driverName || '').trim();
    const vehicleNumber = String(b.vehicleNumber || enquiry.carRegistrationNumber || '').trim().toUpperCase();
    if (!driverName) return res.status(400).json({ error: 'Driver name is required for duty slip' });
    if (!vehicleNumber) return res.status(400).json({ error: 'Vehicle number is required for duty slip' });

    const startKm = Math.max(0, Number(b.startKm) || 0);
    const endKm = Math.max(0, Number(b.endKm) || 0);
    if (endKm < startKm) {
      return res.status(400).json({ error: 'End KM cannot be less than Start KM' });
    }
    const totalKm = Math.max(0, endKm - startKm);
    const attachmentData = String(b.attachmentData || '');
    if (attachmentData.length > 3_000_000) {
      return res.status(400).json({ error: 'Attachment file is too large (max ~2MB)' });
    }

    const id = genCode('DSL');
    const slipNumber = genCode('SLIP');
    const nowIso = new Date().toISOString();

    await dbRun(
      `INSERT INTO driver_duty_slips (
        id, bookingId, slipNumber, driverName, vehicleNumber, startKm, endKm, totalKm,
        startTime, endTime, driverVerified, driverSignature, attachmentName, attachmentData,
        remarks, createdBy, createdAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        enquiry.id,
        slipNumber,
        driverName,
        vehicleNumber,
        startKm,
        endKm,
        totalKm,
        String(b.startTime || ''),
        String(b.endTime || ''),
        b.driverVerified ? 1 : 0,
        String(b.driverSignature || ''),
        String(b.attachmentName || ''),
        attachmentData,
        String(b.remarks || ''),
        req.admin.username,
        nowIso,
      ]
    );

    const created = await dbGet('SELECT * FROM driver_duty_slips WHERE id = ?', [id]);
    res.status(201).json({ ...created, driverVerified: Boolean(created.driverVerified) });
  }));

  router.delete('/duty-slips/:slipId', asyncHandler(async (req, res) => {
    const result = await dbRun('DELETE FROM driver_duty_slips WHERE id = ?', [req.params.slipId]);
    if (result.changes === 0) return res.status(404).json({ error: 'Duty slip not found' });
    res.json({ ok: true });
  }));

  // BILLING OVERVIEW LIST
  router.get('/billing-overview', asyncHandler(async (_req, res) => {
    const [bookings, billings, slips] = await Promise.all([
      dbAll('SELECT * FROM bookings ORDER BY createdAt DESC LIMIT 100'),
      dbAll('SELECT * FROM booking_billing'),
      dbAll('SELECT bookingId, totalKm FROM driver_duty_slips'),
    ]);

    const billingByBooking = new Map(billings.map((b) => [b.bookingId, b]));
    const slipStatsByBooking = new Map();
    for (const s of slips) {
      const prev = slipStatsByBooking.get(s.bookingId) || { count: 0, totalKm: 0 };
      prev.count += 1;
      prev.totalKm += Number(s.totalKm || 0);
      slipStatsByBooking.set(s.bookingId, prev);
    }

    const items = bookings.map((bk) => {
      const bil = billingByBooking.get(bk.id) || null;
      const slipInfo = slipStatsByBooking.get(bk.id) || { count: 0, totalKm: 0 };
      return {
        ...bk,
        billing: bil,
        dutySlipCount: slipInfo.count,
        dutyTotalKm: slipInfo.totalKm,
      };
    });

    res.json(items);
  }));

  // VENDOR RATE MANAGEMENT
  router.get('/vendor-rates', asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim();
    if (search) {
      const q = `%${search}%`;
      const rows = await dbAll(
        `SELECT * FROM vendor_rates
         WHERE vendorName LIKE ? OR cityName LIKE ? OR vehicleCategory LIKE ? OR serviceType LIKE ?
         ORDER BY vendorName ASC, cityName ASC`,
        [q, q, q, q]
      );
      return res.json(rows);
    }
    const rows = await dbAll('SELECT * FROM vendor_rates ORDER BY vendorName ASC, cityName ASC');
    res.json(rows);
  }));

  router.post('/vendor-rates', asyncHandler(async (req, res) => {
    const b = req.body || {};
    const vendorName = String(b.vendorName || '').trim();
    const cityName = String(b.cityName || '').trim();
    const vehicleCategory = String(b.vehicleCategory || '').trim();
    const serviceType = String(b.serviceType || '').trim();
    if (!vendorName) return res.status(400).json({ error: 'Vendor name is required' });
    if (!cityName) return res.status(400).json({ error: 'City name is required' });
    if (!vehicleCategory) return res.status(400).json({ error: 'Vehicle category is required' });
    if (!serviceType) return res.status(400).json({ error: 'Service type is required' });

    const baseRate = Math.max(0, Number(b.baseRate) || 0);
    const extraKmRate = Math.max(0, Number(b.extraKmRate) || 0);
    const extraHourRate = Math.max(0, Number(b.extraHourRate) || 0);
    const notes = String(b.notes || '').trim();
    const id = genCode('VND');
    const nowIso = new Date().toISOString();

    await dbRun(
      `INSERT INTO vendor_rates (
        id, vendorName, cityName, vehicleCategory, serviceType,
        baseRate, extraKmRate, extraHourRate, notes, updatedBy, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, vendorName, cityName, vehicleCategory, serviceType, baseRate, extraKmRate, extraHourRate, notes, req.admin.username, nowIso]
    );
    const created = await dbGet('SELECT * FROM vendor_rates WHERE id = ?', [id]);
    res.status(201).json(created);
  }));

  router.put('/vendor-rates/:id', asyncHandler(async (req, res) => {
    const existing = await dbGet('SELECT * FROM vendor_rates WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Vendor rate not found' });

    const b = req.body || {};
    const vendorName = String(b.vendorName ?? existing.vendorName).trim();
    const cityName = String(b.cityName ?? existing.cityName).trim();
    const vehicleCategory = String(b.vehicleCategory ?? existing.vehicleCategory).trim();
    const serviceType = String(b.serviceType ?? existing.serviceType).trim();
    if (!vendorName || !cityName || !vehicleCategory || !serviceType) {
      return res.status(400).json({ error: 'Vendor name, city, vehicle category, and service type are required' });
    }
    const baseRate = Math.max(0, Number(b.baseRate ?? existing.baseRate) || 0);
    const extraKmRate = Math.max(0, Number(b.extraKmRate ?? existing.extraKmRate) || 0);
    const extraHourRate = Math.max(0, Number(b.extraHourRate ?? existing.extraHourRate) || 0);
    const notes = String(b.notes ?? existing.notes ?? '').trim();
    const nowIso = new Date().toISOString();

    await dbRun(
      `UPDATE vendor_rates
       SET vendorName = ?, cityName = ?, vehicleCategory = ?, serviceType = ?,
           baseRate = ?, extraKmRate = ?, extraHourRate = ?, notes = ?, updatedBy = ?, updatedAt = ?
       WHERE id = ?`,
      [vendorName, cityName, vehicleCategory, serviceType, baseRate, extraKmRate, extraHourRate, notes, req.admin.username, nowIso, req.params.id]
    );
    const updated = await dbGet('SELECT * FROM vendor_rates WHERE id = ?', [req.params.id]);
    res.json(updated);
  }));

  router.delete('/vendor-rates/:id', asyncHandler(async (req, res) => {
    const result = await dbRun('DELETE FROM vendor_rates WHERE id = ?', [req.params.id]);
    if (result.changes === 0) return res.status(404).json({ error: 'Vendor rate not found' });
    res.json({ ok: true });
  }));

  router.post('/vendor-rates/import', asyncHandler(async (req, res) => {
    const { fileBase64, filename = 'vendor-rates.xlsx', defaultVendorName = '' } = req.body || {};
    if (!fileBase64) return res.status(400).json({ error: 'File data is required' });

    const buf = Buffer.from(String(fileBase64), 'base64');
    if (buf.length > 5 * 1024 * 1024) {
      return res.status(400).json({ error: 'File size must be under 5 MB' });
    }

    let wb;
    try {
      wb = XLSX.read(buf, { type: 'buffer' });
    } catch {
      return res.status(400).json({ error: 'Unable to parse Excel/CSV file' });
    }

    const sheetName = wb.SheetNames[0];
    if (!sheetName) return res.status(400).json({ error: 'No worksheet found in file' });
    const sheet = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'Worksheet is empty' });
    }

    const fallbackVendor =
      String(defaultVendorName || '').trim() ||
      String(filename).replace(/\.(xlsx|xls|csv)$/i, '').trim() ||
      'Default Vendor';

    const normalizeKey = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
    const pickField = (row, aliases) => {
      for (const [k, v] of Object.entries(row)) {
        if (aliases.includes(normalizeKey(k))) return v;
      }
      return '';
    };
    const parseNum = (v) => {
      const n = Number(String(v ?? '').replace(/,/g, '').trim());
      return Number.isFinite(n) && n >= 0 ? n : 0;
    };

    const recordsToInsert = [];
    for (const row of rows) {
      const vendorName =
        String(pickField(row, ['vendorname', 'vendor', 'partnername', 'partner']) || fallbackVendor).trim();
      const cityName = String(pickField(row, ['cityname', 'city', 'location']) || '').trim();
      const vehicleCategory = String(
        pickField(row, ['vehiclecategory', 'category', 'vehicle', 'carcategory']) || 'Sedan'
      ).trim();
      const serviceType = String(
        pickField(row, ['servicetype', 'service', 'package', 'dutytype']) || 'Transfer 08/80'
      ).trim();
      const baseRate = parseNum(pickField(row, ['baserate', 'rate', 'amount', 'price']));
      const extraKmRate = parseNum(pickField(row, ['extrakmrate', 'extrakm', 'kmrate']));
      const extraHourRate = parseNum(pickField(row, ['extrahourrate', 'extrahour', 'extrahours', 'hourrate']));
      const notes = String(pickField(row, ['notes', 'remarks', 'note']) || '').trim();

      if (!cityName) continue;
      recordsToInsert.push({
        id: genCode('VND'),
        vendorName,
        cityName,
        vehicleCategory,
        serviceType,
        baseRate,
        extraKmRate,
        extraHourRate,
        notes,
      });
    }

    if (recordsToInsert.length === 0) {
      return res.status(400).json({
        error: 'No valid rows found. Ensure your file has at least a City column (plus optional Vendor Name, Vehicle Category, Service Type, Base Rate, Extra KM, Extra Hour, Notes).',
      });
    }

    const nowIso = new Date().toISOString();
    await dbTransaction(async (tx) => {
      for (const rec of recordsToInsert) {
        await tx.run(
          `INSERT INTO vendor_rates (
            id, vendorName, cityName, vehicleCategory, serviceType,
            baseRate, extraKmRate, extraHourRate, notes, updatedBy, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            rec.id,
            rec.vendorName,
            rec.cityName,
            rec.vehicleCategory,
            rec.serviceType,
            rec.baseRate,
            rec.extraKmRate,
            rec.extraHourRate,
            rec.notes,
            req.admin.username,
            nowIso,
          ]
        );
      }
    });

    res.status(201).json({
      importedCount: recordsToInsert.length,
      skippedCount: rows.length - recordsToInsert.length,
    });
  }));

  // VENDOR TARIFF SHEET (PAN INDIA BASIS - DESTINATION TRAVELS FORMAT)
  router.get('/vendor-tariff', asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim();
    const city = String(req.query.city || '').trim();
    const where = [];
    const args = [];
    if (search) {
      const q = `%${search}%`;
      where.push('(city LIKE ? OR vehicleType LIKE ? OR remarks LIKE ?)');
      args.push(q, q, q);
    }
    if (city) {
      where.push('LOWER(city) = ?');
      args.push(city.toLowerCase());
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await dbAll(
      `SELECT * FROM vendor_tariff_rows ${whereSql} ORDER BY srNo ASC, id ASC`,
      args
    );
    res.json(rows);
  }));

  router.post('/vendor-tariff/seed', asyncHandler(async (req, res) => {
    const { rows = [] } = req.body || {};
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'Rows array is required' });
    }
    const existing = await dbGet('SELECT COUNT(*) AS cnt FROM vendor_tariff_rows');
    if (Number(existing?.cnt || 0) > 0) {
      const current = await dbAll('SELECT * FROM vendor_tariff_rows ORDER BY srNo ASC, id ASC');
      return res.json({ seeded: false, rows: current });
    }
    const nowIso = new Date().toISOString();
    await dbTransaction(async (tx) => {
      for (const r of rows) {
        await tx.run(
          `INSERT INTO vendor_tariff_rows (
            id, srNo, city, vehicleType, localFullDay, localExtraKm, localExtraHrs,
            localNightCharge, outstationFullDay, outstationPerKm, driverAllowance,
            remarks, updatedBy, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            String(r.id || genCode('VT')),
            Number(r.srNo) || 0,
            String(r.city || ''),
            String(r.vehicleType || ''),
            String(r.localFullDay || ''),
            String(r.localExtraKm || ''),
            String(r.localExtraHrs || ''),
            String(r.localNightCharge || ''),
            String(r.outstationFullDay || ''),
            String(r.outstationPerKm || ''),
            String(r.driverAllowance || ''),
            String(r.remarks || ''),
            req.admin.username,
            nowIso,
          ]
        );
      }
    });
    const inserted = await dbAll('SELECT * FROM vendor_tariff_rows ORDER BY srNo ASC, id ASC');
    res.status(201).json({ seeded: true, rows: inserted });
  }));

  router.post('/vendor-tariff', asyncHandler(async (req, res) => {
    const b = req.body || {};
    const city = String(b.city || '').trim();
    const vehicleType = String(b.vehicleType || '').trim();
    if (!city || !vehicleType) {
      return res.status(400).json({ error: 'City and Type Of Vehicle are required' });
    }
    const id = genCode('VT');
    const nowIso = new Date().toISOString();
    await dbRun(
      `INSERT INTO vendor_tariff_rows (
        id, srNo, city, vehicleType, localFullDay, localExtraKm, localExtraHrs,
        localNightCharge, outstationFullDay, outstationPerKm, driverAllowance,
        remarks, updatedBy, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        Number(b.srNo) || 0,
        city,
        vehicleType,
        String(b.localFullDay || ''),
        String(b.localExtraKm || ''),
        String(b.localExtraHrs || ''),
        String(b.localNightCharge || ''),
        String(b.outstationFullDay || ''),
        String(b.outstationPerKm || ''),
        String(b.driverAllowance || ''),
        String(b.remarks || ''),
        req.admin.username,
        nowIso,
      ]
    );
    const created = await dbGet('SELECT * FROM vendor_tariff_rows WHERE id = ?', [id]);
    res.status(201).json(created);
  }));

  router.put('/vendor-tariff/:id', asyncHandler(async (req, res) => {
    const existing = await dbGet('SELECT * FROM vendor_tariff_rows WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Tariff row not found' });
    const b = req.body || {};
    const city = String(b.city ?? existing.city).trim();
    const vehicleType = String(b.vehicleType ?? existing.vehicleType).trim();
    if (!city || !vehicleType) {
      return res.status(400).json({ error: 'City and Type Of Vehicle are required' });
    }
    const nowIso = new Date().toISOString();
    await dbRun(
      `UPDATE vendor_tariff_rows
       SET srNo = ?, city = ?, vehicleType = ?, localFullDay = ?, localExtraKm = ?,
           localExtraHrs = ?, localNightCharge = ?, outstationFullDay = ?,
           outstationPerKm = ?, driverAllowance = ?, remarks = ?, updatedBy = ?, updatedAt = ?
       WHERE id = ?`,
      [
        Number(b.srNo ?? existing.srNo) || 0,
        city,
        vehicleType,
        String(b.localFullDay ?? existing.localFullDay ?? ''),
        String(b.localExtraKm ?? existing.localExtraKm ?? ''),
        String(b.localExtraHrs ?? existing.localExtraHrs ?? ''),
        String(b.localNightCharge ?? existing.localNightCharge ?? ''),
        String(b.outstationFullDay ?? existing.outstationFullDay ?? ''),
        String(b.outstationPerKm ?? existing.outstationPerKm ?? ''),
        String(b.driverAllowance ?? existing.driverAllowance ?? ''),
        String(b.remarks ?? existing.remarks ?? ''),
        req.admin.username,
        nowIso,
        req.params.id,
      ]
    );
    const updated = await dbGet('SELECT * FROM vendor_tariff_rows WHERE id = ?', [req.params.id]);
    res.json(updated);
  }));

  router.delete('/vendor-tariff/:id', asyncHandler(async (req, res) => {
    const result = await dbRun('DELETE FROM vendor_tariff_rows WHERE id = ?', [req.params.id]);
    if (result.changes === 0) return res.status(404).json({ error: 'Tariff row not found' });
    res.json({ ok: true });
  }));

  router.post('/vendor-tariff/import', asyncHandler(async (req, res) => {
    const { fileBase64 } = req.body || {};
    if (!fileBase64) return res.status(400).json({ error: 'File data is required' });

    const buf = Buffer.from(String(fileBase64), 'base64');
    if (buf.length > 5 * 1024 * 1024) {
      return res.status(400).json({ error: 'File size must be under 5 MB' });
    }

    let wb;
    try {
      wb = XLSX.read(buf, { type: 'buffer' });
    } catch {
      return res.status(400).json({ error: 'Unable to parse Excel file' });
    }

    const sheetName = wb.SheetNames.includes('Rate') ? 'Rate' : wb.SheetNames[0];
    const ws = wb.Sheets[sheetName];
    const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

    let startIdx = 0;
    for (let i = 0; i < Math.min(raw.length, 15); i++) {
      const joined = raw[i].map((c) => String(c).toLowerCase()).join(' ');
      if (joined.includes('full day') || joined.includes('extra km')) {
        startIdx = i + 1;
        break;
      }
    }

    let curSr = 0;
    let curCity = '';
    const parsed = [];
    for (let i = startIdx; i < raw.length; i++) {
      const r = raw[i];
      const a = String(r[0] ?? '').trim();
      const b = String(r[1] ?? '').trim();
      const c = String(r[2] ?? '').trim();
      if (a.toLowerCase().startsWith('notes')) break;
      if (!c) continue;
      if (a && !isNaN(Number(a))) curSr = Number(a);
      if (b) curCity = b;
      const val = (idx) => String(r[idx] ?? '').trim();
      parsed.push({
        id: `VT-${String(parsed.length + 1).padStart(3, '0')}-${crypto.randomBytes(2).toString('hex')}`,
        srNo: curSr,
        city: curCity,
        vehicleType: c,
        localFullDay: val(3),
        localExtraKm: val(4),
        localExtraHrs: val(5),
        localNightCharge: val(6),
        outstationFullDay: val(7),
        outstationPerKm: val(8),
        driverAllowance: val(9),
        remarks: val(10),
      });
    }

    if (parsed.length === 0) {
      return res.status(400).json({ error: 'No valid tariff rows found in Excel sheet' });
    }

    const nowIso = new Date().toISOString();
    await dbTransaction(async (tx) => {
      await tx.run('DELETE FROM vendor_tariff_rows');
      for (const rec of parsed) {
        await tx.run(
          `INSERT INTO vendor_tariff_rows (
            id, srNo, city, vehicleType, localFullDay, localExtraKm, localExtraHrs,
            localNightCharge, outstationFullDay, outstationPerKm, driverAllowance,
            remarks, updatedBy, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            rec.id,
            rec.srNo,
            rec.city,
            rec.vehicleType,
            rec.localFullDay,
            rec.localExtraKm,
            rec.localExtraHrs,
            rec.localNightCharge,
            rec.outstationFullDay,
            rec.outstationPerKm,
            rec.driverAllowance,
            rec.remarks,
            req.admin.username,
            nowIso,
          ]
        );
      }
    });

    res.status(201).json({ importedCount: parsed.length });
  }));

  // WORKFLOW STATUS & NOTES UPDATE
  router.patch('/enquiries/:id/workflow', asyncHandler(async (req, res) => {
    const enquiry = await dbGet('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
    if (!enquiry) return res.status(404).json({ error: 'Enquiry not found' });

    const { status, remarks = '', followUpDate = '', internalNotes } = req.body || {};
    if (status && !WORKFLOW_STATUSES.includes(status)) {
      return res.status(400).json({ error: 'Invalid workflow status' });
    }
    if (status === 'Confirmed' && !enquiry.confirmedBookingId) {
      return res.status(400).json({
        error: 'Use Convert to Booking to confirm an enquiry with full validation',
      });
    }

    const nextStatus = status || enquiry.status;
    const nowIso = new Date().toISOString();

    await dbTransaction(async (tx) => {
      await tx.run(
        `UPDATE bookings
         SET status = ?,
             internalNotes = COALESCE(?, internalNotes),
             followUpDate = COALESCE(NULLIF(?, ''), followUpDate)
         WHERE id = ?`,
        [nextStatus, internalNotes !== undefined ? internalNotes : null, followUpDate, enquiry.id]
      );
      await tx.run(
        `INSERT INTO enquiry_status_history (bookingId, previousStatus, newStatus, remarks, followUpDate, changedBy, changedAt)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [enquiry.id, enquiry.status, nextStatus, remarks || 'Workflow updated', followUpDate || null, req.admin.username, nowIso]
      );
    });

    const updated = await dbGet('SELECT * FROM bookings WHERE id = ?', [enquiry.id]);
    res.json(updated);
  }));

  // APPLY AUTOMATIC CITY RATE TO ENQUIRY
  router.patch('/enquiries/:id/pricing', asyncHandler(async (req, res) => {
    const enquiry = await dbGet('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
    if (!enquiry) return res.status(404).json({ error: 'Enquiry not found' });

    const { cityId, vehicleCategory, serviceType, extraKm = 0, extraHours = 0 } = req.body || {};
    const calc = await calculateCityRate({ cityId, vehicleCategory, serviceType, extraKm, extraHours });
    if (!calc.valid) {
      return res.status(400).json(calc);
    }

    await dbRun(
      `UPDATE bookings
       SET pickupCity = ?, vehicleCategory = ?, serviceType = ?,
           baseRate = ?, extraKm = ?, extraKmRate = ?, extraHours = ?, extraHourRate = ?,
           estimatedAmount = ?
       WHERE id = ?`,
      [
        calc.cityName,
        calc.vehicleCategory,
        calc.serviceType,
        calc.baseRate,
        calc.extraKm,
        calc.extraKmRate,
        calc.extraHours,
        calc.extraHourRate,
        calc.estimatedTotal,
        enquiry.id,
      ]
    );

    const updated = await dbGet('SELECT * FROM bookings WHERE id = ?', [enquiry.id]);
    res.json({ enquiry: updated, calculation: calc });
  }));

  // 3. RATE ENGINE & MANAGEMENT
  router.get('/cities', asyncHandler(async (_req, res) => {
    const cities = await dbAll('SELECT * FROM cities ORDER BY cityName ASC');
    res.json(cities.map((c) => ({ ...c, active: Boolean(c.active) })));
  }));

  router.post('/cities', asyncHandler(async (req, res) => {
    const { cityName, state = '' } = req.body || {};
    if (!cityName || !String(cityName).trim()) {
      return res.status(400).json({ error: 'City name is required' });
    }
    const cleanName = String(cityName).trim();
    const norm = normalizeCityName(cleanName);
    const existing = await dbGet('SELECT * FROM cities WHERE normalizedName = ?', [norm]);
    if (existing) return res.status(409).json({ error: 'City already exists' });

    const id = `city-${norm.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
    const nowIso = new Date().toISOString();
    await dbRun(
      'INSERT INTO cities (id, cityName, normalizedName, state, active, createdAt) VALUES (?, ?, ?, ?, 1, ?)',
      [id, cleanName, norm, state, nowIso]
    );
    const created = await dbGet('SELECT * FROM cities WHERE id = ?', [id]);
    res.status(201).json({ ...created, active: Boolean(created.active) });
  }));

  router.patch('/cities/:id', asyncHandler(async (req, res) => {
    const existing = await dbGet('SELECT * FROM cities WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'City not found' });
    const { active, state } = req.body || {};
    await dbRun('UPDATE cities SET active = ?, state = ? WHERE id = ?', [
      typeof active === 'boolean' ? (active ? 1 : 0) : existing.active,
      state !== undefined ? state : existing.state,
      existing.id,
    ]);
    const updated = await dbGet('SELECT * FROM cities WHERE id = ?', [existing.id]);
    res.json({ ...updated, active: Boolean(updated.active) });
  }));

  router.get('/rates', asyncHandler(async (req, res) => {
    const { search = '', category = '' } = req.query;
    const cities = await dbAll('SELECT * FROM cities ORDER BY cityName ASC');
    const rates = await dbAll('SELECT * FROM city_vehicle_rates');
    const rateMap = new Map(rates.map((r) => [`${r.cityId}:${r.vehicleCategoryId}`, r]));

    const q = String(search).trim().toUpperCase();
    const filteredCities = q
      ? cities.filter((c) => c.normalizedName.includes(q) || String(c.state || '').toUpperCase().includes(q))
      : cities;

    const items = filteredCities.map((c) => ({
      ...c,
      active: Boolean(c.active),
      sedan: category === 'Innova Crysta' ? null : rateMap.get(`${c.id}:sedan`) || null,
      innovaCrysta: category === 'Sedan' ? null : rateMap.get(`${c.id}:innova-crysta`) || null,
    }));

    res.json(items);
  }));

  // VENDOR RATE MANAGEMENT
  router.get('/vendor-rates', asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim();
    if (search) {
      const q = `%${search}%`;
      const rows = await dbAll(
        `SELECT * FROM vendor_rates
         WHERE vendorName LIKE ? OR cityName LIKE ? OR vehicleCategory LIKE ? OR serviceType LIKE ?
         ORDER BY vendorName ASC, cityName ASC`,
        [q, q, q, q]
      );
      return res.json(rows);
    }
    const rows = await dbAll('SELECT * FROM vendor_rates ORDER BY vendorName ASC, cityName ASC');
    res.json(rows);
  }));

  router.post('/vendor-rates', asyncHandler(async (req, res) => {
    const b = req.body || {};
    const vendorName = String(b.vendorName || '').trim();
    const cityName = String(b.cityName || '').trim();
    const vehicleCategory = String(b.vehicleCategory || '').trim();
    const serviceType = String(b.serviceType || '').trim();
    if (!vendorName) return res.status(400).json({ error: 'Vendor name is required' });
    if (!cityName) return res.status(400).json({ error: 'City name is required' });
    if (!vehicleCategory) return res.status(400).json({ error: 'Vehicle category is required' });
    if (!serviceType) return res.status(400).json({ error: 'Service type is required' });

    const baseRate = Math.max(0, Number(b.baseRate) || 0);
    const extraKmRate = Math.max(0, Number(b.extraKmRate) || 0);
    const extraHourRate = Math.max(0, Number(b.extraHourRate) || 0);
    const notes = String(b.notes || '').trim();
    const id = genCode('VND');
    const nowIso = new Date().toISOString();

    await dbRun(
      `INSERT INTO vendor_rates (
        id, vendorName, cityName, vehicleCategory, serviceType,
        baseRate, extraKmRate, extraHourRate, notes, updatedBy, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, vendorName, cityName, vehicleCategory, serviceType, baseRate, extraKmRate, extraHourRate, notes, req.admin.username, nowIso]
    );
    const created = await dbGet('SELECT * FROM vendor_rates WHERE id = ?', [id]);
    res.status(201).json(created);
  }));

  router.put('/vendor-rates/:id', asyncHandler(async (req, res) => {
    const existing = await dbGet('SELECT * FROM vendor_rates WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Vendor rate not found' });

    const b = req.body || {};
    const vendorName = String(b.vendorName ?? existing.vendorName).trim();
    const cityName = String(b.cityName ?? existing.cityName).trim();
    const vehicleCategory = String(b.vehicleCategory ?? existing.vehicleCategory).trim();
    const serviceType = String(b.serviceType ?? existing.serviceType).trim();
    if (!vendorName || !cityName || !vehicleCategory || !serviceType) {
      return res.status(400).json({ error: 'Vendor name, city, vehicle category, and service type are required' });
    }
    const baseRate = Math.max(0, Number(b.baseRate ?? existing.baseRate) || 0);
    const extraKmRate = Math.max(0, Number(b.extraKmRate ?? existing.extraKmRate) || 0);
    const extraHourRate = Math.max(0, Number(b.extraHourRate ?? existing.extraHourRate) || 0);
    const notes = String(b.notes ?? existing.notes ?? '').trim();
    const nowIso = new Date().toISOString();

    await dbRun(
      `UPDATE vendor_rates
       SET vendorName = ?, cityName = ?, vehicleCategory = ?, serviceType = ?,
           baseRate = ?, extraKmRate = ?, extraHourRate = ?, notes = ?, updatedBy = ?, updatedAt = ?
       WHERE id = ?`,
      [vendorName, cityName, vehicleCategory, serviceType, baseRate, extraKmRate, extraHourRate, notes, req.admin.username, nowIso, req.params.id]
    );
    const updated = await dbGet('SELECT * FROM vendor_rates WHERE id = ?', [req.params.id]);
    res.json(updated);
  }));

  router.delete('/vendor-rates/:id', asyncHandler(async (req, res) => {
    const result = await dbRun('DELETE FROM vendor_rates WHERE id = ?', [req.params.id]);
    if (result.changes === 0) return res.status(404).json({ error: 'Vendor rate not found' });
    res.json({ ok: true });
  }));

  router.post('/vendor-rates/import', asyncHandler(async (req, res) => {
    const { fileBase64, filename = 'vendor-rates.xlsx', defaultVendorName = '' } = req.body || {};
    if (!fileBase64) return res.status(400).json({ error: 'File data is required' });

    const buf = Buffer.from(String(fileBase64), 'base64');
    if (buf.length > 5 * 1024 * 1024) {
      return res.status(400).json({ error: 'File size must be under 5 MB' });
    }

    let wb;
    try {
      wb = XLSX.read(buf, { type: 'buffer' });
    } catch {
      return res.status(400).json({ error: 'Unable to parse Excel/CSV file' });
    }

    const sheetName = wb.SheetNames[0];
    if (!sheetName) return res.status(400).json({ error: 'No worksheet found in file' });
    const sheet = wb.Sheets[sheetName];
    const rows = XLSX.utils.sheet_to_json(sheet, { defval: '' });
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'Worksheet is empty' });
    }

    const fallbackVendor =
      String(defaultVendorName || '').trim() ||
      String(filename).replace(/\.(xlsx|xls|csv)$/i, '').trim() ||
      'Default Vendor';

    const normalizeKey = (k) => String(k).toLowerCase().replace(/[^a-z0-9]/g, '');
    const pickField = (row, aliases) => {
      for (const [k, v] of Object.entries(row)) {
        if (aliases.includes(normalizeKey(k))) return v;
      }
      return '';
    };
    const parseNum = (v) => {
      const n = Number(String(v ?? '').replace(/,/g, '').trim());
      return Number.isFinite(n) && n >= 0 ? n : 0;
    };

    const recordsToInsert = [];
    for (const row of rows) {
      const vendorName =
        String(pickField(row, ['vendorname', 'vendor', 'partnername', 'partner']) || fallbackVendor).trim();
      const cityName = String(pickField(row, ['cityname', 'city', 'location']) || '').trim();
      const vehicleCategory = String(
        pickField(row, ['vehiclecategory', 'category', 'vehicle', 'carcategory']) || 'Sedan'
      ).trim();
      const serviceType = String(
        pickField(row, ['servicetype', 'service', 'package', 'dutytype']) || 'Transfer 08/80'
      ).trim();
      const baseRate = parseNum(pickField(row, ['baserate', 'rate', 'amount', 'price']));
      const extraKmRate = parseNum(pickField(row, ['extrakmrate', 'extrakm', 'kmrate']));
      const extraHourRate = parseNum(pickField(row, ['extrahourrate', 'extrahour', 'extrahours', 'hourrate']));
      const notes = String(pickField(row, ['notes', 'remarks', 'note']) || '').trim();

      if (!cityName) continue;
      recordsToInsert.push({
        id: genCode('VND'),
        vendorName,
        cityName,
        vehicleCategory,
        serviceType,
        baseRate,
        extraKmRate,
        extraHourRate,
        notes,
      });
    }

    if (recordsToInsert.length === 0) {
      return res.status(400).json({
        error: 'No valid rows found. Ensure your file has at least a City column (plus optional Vendor Name, Vehicle Category, Service Type, Base Rate, Extra KM, Extra Hour, Notes).',
      });
    }

    const nowIso = new Date().toISOString();
    await dbTransaction(async (tx) => {
      for (const rec of recordsToInsert) {
        await tx.run(
          `INSERT INTO vendor_rates (
            id, vendorName, cityName, vehicleCategory, serviceType,
            baseRate, extraKmRate, extraHourRate, notes, updatedBy, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            rec.id,
            rec.vendorName,
            rec.cityName,
            rec.vehicleCategory,
            rec.serviceType,
            rec.baseRate,
            rec.extraKmRate,
            rec.extraHourRate,
            rec.notes,
            req.admin.username,
            nowIso,
          ]
        );
      }
    });

    res.status(201).json({
      importedCount: recordsToInsert.length,
      skippedCount: rows.length - recordsToInsert.length,
    });
  }));

  // VENDOR TARIFF SHEET (PAN INDIA BASIS - DESTINATION TRAVELS FORMAT)
  router.get('/vendor-tariff', asyncHandler(async (req, res) => {
    const search = String(req.query.search || '').trim();
    const city = String(req.query.city || '').trim();
    const where = [];
    const args = [];
    if (search) {
      const q = `%${search}%`;
      where.push('(city LIKE ? OR vehicleType LIKE ? OR remarks LIKE ?)');
      args.push(q, q, q);
    }
    if (city) {
      where.push('LOWER(city) = ?');
      args.push(city.toLowerCase());
    }
    const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';
    const rows = await dbAll(
      `SELECT * FROM vendor_tariff_rows ${whereSql} ORDER BY srNo ASC, id ASC`,
      args
    );
    res.json(rows);
  }));

  router.post('/vendor-tariff/seed', asyncHandler(async (req, res) => {
    const { rows = [] } = req.body || {};
    if (!Array.isArray(rows) || rows.length === 0) {
      return res.status(400).json({ error: 'Rows array is required' });
    }
    const existing = await dbGet('SELECT COUNT(*) AS cnt FROM vendor_tariff_rows');
    if (Number(existing?.cnt || 0) > 0) {
      const current = await dbAll('SELECT * FROM vendor_tariff_rows ORDER BY srNo ASC, id ASC');
      return res.json({ seeded: false, rows: current });
    }
    const nowIso = new Date().toISOString();
    await dbTransaction(async (tx) => {
      for (const r of rows) {
        await tx.run(
          `INSERT INTO vendor_tariff_rows (
            id, srNo, city, vehicleType, localFullDay, localExtraKm, localExtraHrs,
            localNightCharge, outstationFullDay, outstationPerKm, driverAllowance,
            remarks, updatedBy, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            String(r.id || genCode('VT')),
            Number(r.srNo) || 0,
            String(r.city || ''),
            String(r.vehicleType || ''),
            String(r.localFullDay || ''),
            String(r.localExtraKm || ''),
            String(r.localExtraHrs || ''),
            String(r.localNightCharge || ''),
            String(r.outstationFullDay || ''),
            String(r.outstationPerKm || ''),
            String(r.driverAllowance || ''),
            String(r.remarks || ''),
            req.admin.username,
            nowIso,
          ]
        );
      }
    });
    const inserted = await dbAll('SELECT * FROM vendor_tariff_rows ORDER BY srNo ASC, id ASC');
    res.status(201).json({ seeded: true, rows: inserted });
  }));

  router.post('/vendor-tariff', asyncHandler(async (req, res) => {
    const b = req.body || {};
    const city = String(b.city || '').trim();
    const vehicleType = String(b.vehicleType || '').trim();
    if (!city || !vehicleType) {
      return res.status(400).json({ error: 'City and Type Of Vehicle are required' });
    }
    const id = genCode('VT');
    const nowIso = new Date().toISOString();
    await dbRun(
      `INSERT INTO vendor_tariff_rows (
        id, srNo, city, vehicleType, localFullDay, localExtraKm, localExtraHrs,
        localNightCharge, outstationFullDay, outstationPerKm, driverAllowance,
        remarks, updatedBy, updatedAt
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        Number(b.srNo) || 0,
        city,
        vehicleType,
        String(b.localFullDay || ''),
        String(b.localExtraKm || ''),
        String(b.localExtraHrs || ''),
        String(b.localNightCharge || ''),
        String(b.outstationFullDay || ''),
        String(b.outstationPerKm || ''),
        String(b.driverAllowance || ''),
        String(b.remarks || ''),
        req.admin.username,
        nowIso,
      ]
    );
    const created = await dbGet('SELECT * FROM vendor_tariff_rows WHERE id = ?', [id]);
    res.status(201).json(created);
  }));

  router.put('/vendor-tariff/:id', asyncHandler(async (req, res) => {
    const existing = await dbGet('SELECT * FROM vendor_tariff_rows WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Tariff row not found' });
    const b = req.body || {};
    const city = String(b.city ?? existing.city).trim();
    const vehicleType = String(b.vehicleType ?? existing.vehicleType).trim();
    if (!city || !vehicleType) {
      return res.status(400).json({ error: 'City and Type Of Vehicle are required' });
    }
    const nowIso = new Date().toISOString();
    await dbRun(
      `UPDATE vendor_tariff_rows
       SET srNo = ?, city = ?, vehicleType = ?, localFullDay = ?, localExtraKm = ?,
           localExtraHrs = ?, localNightCharge = ?, outstationFullDay = ?,
           outstationPerKm = ?, driverAllowance = ?, remarks = ?, updatedBy = ?, updatedAt = ?
       WHERE id = ?`,
      [
        Number(b.srNo ?? existing.srNo) || 0,
        city,
        vehicleType,
        String(b.localFullDay ?? existing.localFullDay ?? ''),
        String(b.localExtraKm ?? existing.localExtraKm ?? ''),
        String(b.localExtraHrs ?? existing.localExtraHrs ?? ''),
        String(b.localNightCharge ?? existing.localNightCharge ?? ''),
        String(b.outstationFullDay ?? existing.outstationFullDay ?? ''),
        String(b.outstationPerKm ?? existing.outstationPerKm ?? ''),
        String(b.driverAllowance ?? existing.driverAllowance ?? ''),
        String(b.remarks ?? existing.remarks ?? ''),
        req.admin.username,
        nowIso,
        req.params.id,
      ]
    );
    const updated = await dbGet('SELECT * FROM vendor_tariff_rows WHERE id = ?', [req.params.id]);
    res.json(updated);
  }));

  router.delete('/vendor-tariff/:id', asyncHandler(async (req, res) => {
    const result = await dbRun('DELETE FROM vendor_tariff_rows WHERE id = ?', [req.params.id]);
    if (result.changes === 0) return res.status(404).json({ error: 'Tariff row not found' });
    res.json({ ok: true });
  }));

  router.post('/vendor-tariff/import', asyncHandler(async (req, res) => {
    const { fileBase64 } = req.body || {};
    if (!fileBase64) return res.status(400).json({ error: 'File data is required' });

    const buf = Buffer.from(String(fileBase64), 'base64');
    if (buf.length > 5 * 1024 * 1024) {
      return res.status(400).json({ error: 'File size must be under 5 MB' });
    }

    let wb;
    try {
      wb = XLSX.read(buf, { type: 'buffer' });
    } catch {
      return res.status(400).json({ error: 'Unable to parse Excel file' });
    }

    const sheetName = wb.SheetNames.includes('Rate') ? 'Rate' : wb.SheetNames[0];
    const ws = wb.Sheets[sheetName];
    const raw = XLSX.utils.sheet_to_json(ws, { header: 1, defval: '' });

    let startIdx = 0;
    for (let i = 0; i < Math.min(raw.length, 15); i++) {
      const joined = raw[i].map((c) => String(c).toLowerCase()).join(' ');
      if (joined.includes('full day') || joined.includes('extra km')) {
        startIdx = i + 1;
        break;
      }
    }

    let curSr = 0;
    let curCity = '';
    const parsed = [];
    for (let i = startIdx; i < raw.length; i++) {
      const r = raw[i];
      const a = String(r[0] ?? '').trim();
      const b = String(r[1] ?? '').trim();
      const c = String(r[2] ?? '').trim();
      if (a.toLowerCase().startsWith('notes')) break;
      if (!c) continue;
      if (a && !isNaN(Number(a))) curSr = Number(a);
      if (b) curCity = b;
      const val = (idx) => String(r[idx] ?? '').trim();
      parsed.push({
        id: `VT-${String(parsed.length + 1).padStart(3, '0')}-${crypto.randomBytes(2).toString('hex')}`,
        srNo: curSr,
        city: curCity,
        vehicleType: c,
        localFullDay: val(3),
        localExtraKm: val(4),
        localExtraHrs: val(5),
        localNightCharge: val(6),
        outstationFullDay: val(7),
        outstationPerKm: val(8),
        driverAllowance: val(9),
        remarks: val(10),
      });
    }

    if (parsed.length === 0) {
      return res.status(400).json({ error: 'No valid tariff rows found in Excel sheet' });
    }

    const nowIso = new Date().toISOString();
    await dbTransaction(async (tx) => {
      await tx.run('DELETE FROM vendor_tariff_rows');
      for (const rec of parsed) {
        await tx.run(
          `INSERT INTO vendor_tariff_rows (
            id, srNo, city, vehicleType, localFullDay, localExtraKm, localExtraHrs,
            localNightCharge, outstationFullDay, outstationPerKm, driverAllowance,
            remarks, updatedBy, updatedAt
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            rec.id,
            rec.srNo,
            rec.city,
            rec.vehicleType,
            rec.localFullDay,
            rec.localExtraKm,
            rec.localExtraHrs,
            rec.localNightCharge,
            rec.outstationFullDay,
            rec.outstationPerKm,
            rec.driverAllowance,
            rec.remarks,
            req.admin.username,
            nowIso,
          ]
        );
      }
    });

    res.status(201).json({ importedCount: parsed.length });
  }));

  router.post('/rates/calculate', asyncHandler(async (req, res) => {
    const result = await calculateCityRate(req.body || {});
    if (!result.valid) return res.status(400).json(result);
    res.json(result);
  }));

  router.put('/rates/:rateId', asyncHandler(async (req, res) => {
    const { rateId } = req.params;
    const { transferRate, package0880Rate, pointToPointRate, extraKmRate, extraHourRate, reason } =
      req.body || {};
    if (!reason || String(reason).trim().length < 3) {
      return res.status(400).json({ error: 'Audit reason is required for manual rate override' });
    }

    const existing = await dbGet('SELECT * FROM city_vehicle_rates WHERE id = ?', [rateId]);
    let cityId = existing?.cityId;
    let catId = existing?.vehicleCategoryId;
    if (!existing) {
      const parts = rateId.split(':');
      if (parts.length !== 2) return res.status(404).json({ error: 'Rate record not found' });
      [cityId, catId] = parts;
    }

    const city = await dbGet('SELECT * FROM cities WHERE id = ?', [cityId]);
    if (!city) return res.status(404).json({ error: 'City not found' });

    const nowIso = new Date().toISOString();
    const fields = [
      ['transferRate', transferRate],
      ['package0880Rate', package0880Rate],
      ['pointToPointRate', pointToPointRate],
      ['extraKmRate', extraKmRate],
      ['extraHourRate', extraHourRate],
    ];

    const toNullable = (v) => (v === '' || v === null || v === undefined ? null : Number(v));

    await dbTransaction(async (tx) => {
      if (existing) {
        await tx.run(
          `UPDATE city_vehicle_rates
           SET transferRate = ?, package0880Rate = ?, pointToPointRate = ?,
               extraKmRate = ?, extraHourRate = ?, updatedAt = ?
           WHERE id = ?`,
          [
            toNullable(transferRate),
            toNullable(package0880Rate),
            toNullable(pointToPointRate),
            toNullable(extraKmRate),
            toNullable(extraHourRate),
            nowIso,
            rateId,
          ]
        );
      } else {
        await tx.run(
          `INSERT INTO city_vehicle_rates (
             id, cityId, vehicleCategoryId, transferRate, package0880Rate,
             pointToPointRate, extraKmRate, extraHourRate, sourceVersion, createdAt, updatedAt
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            rateId,
            cityId,
            catId,
            toNullable(transferRate),
            toNullable(package0880Rate),
            toNullable(pointToPointRate),
            toNullable(extraKmRate),
            toNullable(extraHourRate),
            'manual-override',
            nowIso,
            nowIso,
          ]
        );
      }

      for (const [fieldName, nextRaw] of fields) {
        const prevVal = existing ? existing[fieldName] : null;
        const nextVal = toNullable(nextRaw);
        if (prevVal !== nextVal) {
          await tx.run(
            `INSERT INTO rate_override_logs (
               rateId, cityName, vehicleCategory, fieldName, originalRate, overriddenRate,
               reason, adminUsername, modifiedAt
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              rateId,
              city.cityName,
              catId === 'sedan' ? 'Sedan' : 'Innova Crysta',
              fieldName,
              prevVal,
              nextVal,
              String(reason).trim(),
              req.admin.username,
              nowIso,
            ]
          );
        }
      }
    });

    const updated = await dbGet('SELECT * FROM city_vehicle_rates WHERE id = ?', [rateId]);
    res.json(updated);
  }));

  router.post('/rates/import/preview', asyncHandler(async (req, res) => {
    const { base64, filename = 'upload.xlsx' } = req.body || {};
    if (!base64) return res.status(400).json({ error: 'Excel file content is required' });
    const buf = Buffer.from(base64, 'base64');
    const parsed = parseRatesExcelBuffer(buf, filename);
    if (!parsed.valid) {
      return res.status(400).json({ error: parsed.errors[0] || 'Invalid Excel format', errors: parsed.errors });
    }
    const diffRows = await previewRatesDiff(parsed.rows);
    res.json({
      filename,
      summary: parsed.summary,
      previewRows: diffRows,
    });
  }));

  router.post('/rates/import/confirm', asyncHandler(async (req, res) => {
    const { base64, filename = 'upload.xlsx', sourceVersion } = req.body || {};
    if (!base64) return res.status(400).json({ error: 'Excel file content is required' });
    const buf = Buffer.from(base64, 'base64');
    const parsed = parseRatesExcelBuffer(buf, filename);
    if (!parsed.valid) {
      return res.status(400).json({ error: parsed.errors[0] || 'Invalid Excel format', errors: parsed.errors });
    }
    const result = await importRatesToDatabase(parsed, {
      filename,
      sourceVersion,
      importedBy: req.admin.username,
    });
    res.json(result);
  }));

  router.get('/rates/history', asyncHandler(async (_req, res) => {
    const [imports, overrides] = await Promise.all([
      dbAll('SELECT * FROM rate_import_history ORDER BY importedAt DESC LIMIT 30'),
      dbAll('SELECT * FROM rate_override_logs ORDER BY modifiedAt DESC LIMIT 50'),
    ]);
    res.json({ imports, overrides });
  }));

  // 4. QUOTATION MANAGEMENT
  router.get('/quotations', asyncHandler(async (_req, res) => {
    const rows = await dbAll('SELECT * FROM quotations ORDER BY createdAt DESC');
    res.json(rows);
  }));

  router.post('/quotations', asyncHandler(async (req, res) => {
    const {
      bookingId,
      pickupCity,
      vehicleCategory,
      serviceType,
      baseRate,
      extraKm = 0,
      extraKmRate = 0,
      extraHours = 0,
      extraHourRate = 0,
      additionalCharges = 0,
      discount = 0,
      terms = 'Toll, parking, and state taxes extra as actuals. Duty hours & km calculated garage-to-garage.',
      validityDate = '',
    } = req.body || {};

    const enquiry = await dbGet('SELECT * FROM bookings WHERE id = ?', [bookingId]);
    if (!enquiry) return res.status(404).json({ error: 'Enquiry not found' });

    const baseNum = Number(baseRate);
    if (!Number.isFinite(baseNum) || baseNum <= 0) {
      return res.status(400).json({ error: 'Valid positive Base Rate is required' });
    }

    const finalAmount = Math.max(
      0,
      baseNum +
        (Number(extraKm) || 0) * (Number(extraKmRate) || 0) +
        (Number(extraHours) || 0) * (Number(extraHourRate) || 0) +
        (Number(additionalCharges) || 0) -
        (Number(discount) || 0)
    );

    const id = genCode('QID');
    const quotationNumber = genCode('QTN');
    const nowIso = new Date().toISOString();

    await dbTransaction(async (tx) => {
      await tx.run(
        `INSERT INTO quotations (
          id, quotationNumber, bookingId, customerId, customerName, customerMobile, customerEmail,
          pickupCity, pickupLocation, dropLocation, journeyDate, vehicleCategory, serviceType,
          baseRate, extraKm, extraKmRate, extraHours, extraHourRate, additionalCharges, discount,
          finalAmount, terms, validityDate, status, createdBy, createdAt, updatedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          quotationNumber,
          enquiry.id,
          enquiry.customerId || null,
          enquiry.customerName,
          enquiry.customerMobile,
          enquiry.customerEmail || '',
          pickupCity || enquiry.pickupCity || '',
          enquiry.pickupLocation || '',
          enquiry.dropLocation || '',
          enquiry.pickupDate || '',
          vehicleCategory || enquiry.vehicleCategory || 'Sedan',
          serviceType || enquiry.serviceType || 'Transfer 08/80',
          baseNum,
          Number(extraKm) || 0,
          Number(extraKmRate) || 0,
          Number(extraHours) || 0,
          Number(extraHourRate) || 0,
          Number(additionalCharges) || 0,
          Number(discount) || 0,
          finalAmount,
          terms,
          validityDate,
          'Draft',
          req.admin.username,
          nowIso,
          nowIso,
        ]
      );

      await tx.run(
        `UPDATE bookings
         SET quotationId = ?, finalQuotation = ?, pickupCity = COALESCE(NULLIF(?, ''), pickupCity),
             vehicleCategory = ?, serviceType = ?, status = ?
         WHERE id = ?`,
        [
          id,
          finalAmount,
          pickupCity || '',
          vehicleCategory || enquiry.vehicleCategory || 'Sedan',
          serviceType || enquiry.serviceType || 'Transfer 08/80',
          'Quotation Pending',
          enquiry.id,
        ]
      );

      await tx.run(
        `INSERT INTO enquiry_status_history (bookingId, previousStatus, newStatus, remarks, changedBy, changedAt)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          enquiry.id,
          enquiry.status,
          'Quotation Pending',
          `Quotation ${quotationNumber} generated (₹${finalAmount})`,
          req.admin.username,
          nowIso,
        ]
      );
    });

    const created = await dbGet('SELECT * FROM quotations WHERE id = ?', [id]);
    res.status(201).json(created);
  }));

  router.patch('/quotations/:id/status', asyncHandler(async (req, res) => {
    const q = await dbGet('SELECT * FROM quotations WHERE id = ?', [req.params.id]);
    if (!q) return res.status(404).json({ error: 'Quotation not found' });

    const { status } = req.body || {};
    if (!['Draft', 'Sent', 'Approved', 'Rejected'].includes(status)) {
      return res.status(400).json({ error: 'Invalid quotation status' });
    }
    const nowIso = new Date().toISOString();

    await dbTransaction(async (tx) => {
      await tx.run(
        `UPDATE quotations
         SET status = ?, updatedAt = ?,
             sentAt = CASE WHEN ? = 'Sent' THEN ? ELSE sentAt END,
             approvedAt = CASE WHEN ? = 'Approved' THEN ? ELSE approvedAt END,
             rejectedAt = CASE WHEN ? = 'Rejected' THEN ? ELSE rejectedAt END
         WHERE id = ?`,
        [status, nowIso, status, nowIso, status, nowIso, status, nowIso, q.id]
      );

      const enquiryStatus =
        status === 'Sent'
          ? 'Quotation Sent'
          : status === 'Approved'
          ? 'Approved'
          : status === 'Rejected'
          ? 'Rejected'
          : null;

      if (enquiryStatus) {
        const enq = await tx.get('SELECT status FROM bookings WHERE id = ?', [q.bookingId]);
        await tx.run('UPDATE bookings SET status = ? WHERE id = ?', [enquiryStatus, q.bookingId]);
        await tx.run(
          `INSERT INTO enquiry_status_history (bookingId, previousStatus, newStatus, remarks, changedBy, changedAt)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            q.bookingId,
            enq?.status || null,
            enquiryStatus,
            `Quotation ${q.quotationNumber} marked as ${status}`,
            req.admin.username,
            nowIso,
          ]
        );
      }
    });

    const updated = await dbGet('SELECT * FROM quotations WHERE id = ?', [q.id]);
    res.json(updated);
  }));

  // 5. CONVERT ENQUIRY TO CONFIRMED BOOKING
  router.post('/enquiries/:id/convert', asyncHandler(async (req, res) => {
    const enquiry = await dbGet('SELECT * FROM bookings WHERE id = ?', [req.params.id]);
    if (!enquiry) return res.status(404).json({ error: 'Enquiry not found' });

    const existingConfirmed = await dbGet('SELECT * FROM confirmed_bookings WHERE enquiryId = ?', [
      enquiry.id,
    ]);
    if (existingConfirmed || enquiry.confirmedBookingId) {
      return res.status(409).json({
        error: 'Duplicate conversion prevented: this enquiry is already converted into a confirmed booking',
        confirmedBooking: existingConfirmed,
      });
    }

    const quotation = enquiry.quotationId
      ? await dbGet('SELECT * FROM quotations WHERE id = ?', [enquiry.quotationId])
      : await dbGet("SELECT * FROM quotations WHERE bookingId = ? AND status = 'Approved' ORDER BY createdAt DESC LIMIT 1", [
          enquiry.id,
        ]);

    // Strict validations before conversion
    const validationErrors = [];
    if (!enquiry.customerName || !enquiry.customerMobile) validationErrors.push('Customer details are required');
    if (!enquiry.pickupDate) validationErrors.push('Travel date is required');
    if (!enquiry.pickupLocation) validationErrors.push('Pickup location is required');
    if (!enquiry.dropLocation) validationErrors.push('Destination is required');
    if (!enquiry.pickupCity && !quotation?.pickupCity) validationErrors.push('Pickup city is required');
    if (!enquiry.vehicleName) validationErrors.push('Vehicle is required');
    if (!enquiry.serviceType && !quotation?.serviceType) validationErrors.push('Service type is required');

    const finalAmount = Number(quotation?.finalAmount || enquiry.finalQuotation || enquiry.estimatedAmount || 0);
    if (!Number.isFinite(finalAmount) || finalAmount <= 0) {
      validationErrors.push('Valid approved pricing is required before conversion');
    }
    if (!quotation || quotation.status !== 'Approved') {
      if (enquiry.status !== 'Approved') {
        validationErrors.push('Customer & quotation approval are required before final booking confirmation');
      }
    }

    if (validationErrors.length > 0) {
      return res.status(400).json({ error: validationErrors[0], validationErrors });
    }

    const customer = await ensureCustomerForBooking({
      name: enquiry.customerName,
      mobile: enquiry.customerMobile,
      email: enquiry.customerEmail,
    });

    const id = genCode('CBK');
    const bookingCode = genCode('BK');
    const nowIso = new Date().toISOString();

    await dbTransaction(async (tx) => {
      await tx.run(
        `INSERT INTO confirmed_bookings (
          id, bookingCode, enquiryId, quotationId, customerId,
          customerName, customerMobile, customerEmail,
          pickupCity, pickupLocation, dropLocation, pickupDate, pickupTime,
          journeyType, vehicleId, vehicleName, vehicleCategory, serviceType,
          finalAmount, status, confirmedBy, confirmedAt
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          bookingCode,
          enquiry.id,
          quotation?.id || null,
          customer?.id || enquiry.customerId || null,
          enquiry.customerName,
          enquiry.customerMobile,
          enquiry.customerEmail || '',
          enquiry.pickupCity || quotation?.pickupCity || '',
          enquiry.pickupLocation,
          enquiry.dropLocation,
          enquiry.pickupDate,
          enquiry.pickupTime || '09:00',
          enquiry.journeyType,
          enquiry.vehicleId || '',
          enquiry.vehicleName,
          enquiry.vehicleCategory || quotation?.vehicleCategory || 'Sedan',
          enquiry.serviceType || quotation?.serviceType || 'Transfer 08/80',
          finalAmount,
          'Confirmed',
          req.admin.username,
          nowIso,
        ]
      );

      await tx.run(
        `UPDATE bookings SET status = 'Confirmed', confirmedBookingId = ?, customerId = ? WHERE id = ?`,
        [id, customer?.id || enquiry.customerId || null, enquiry.id]
      );

      await tx.run(
        `INSERT INTO enquiry_status_history (bookingId, previousStatus, newStatus, remarks, changedBy, changedAt)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [
          enquiry.id,
          enquiry.status,
          'Confirmed',
          `Converted to Confirmed Booking ${bookingCode}`,
          req.admin.username,
          nowIso,
        ]
      );
    });

    const created = await dbGet('SELECT * FROM confirmed_bookings WHERE id = ?', [id]);
    res.status(201).json(created);
  }));

  router.get('/confirmed-bookings', asyncHandler(async (_req, res) => {
    const rows = await dbAll('SELECT * FROM confirmed_bookings ORDER BY confirmedAt DESC');
    res.json(rows);
  }));

  router.patch('/confirmed-bookings/:id/cancel', asyncHandler(async (req, res) => {
    const booking = await dbGet('SELECT * FROM confirmed_bookings WHERE id = ?', [req.params.id]);
    if (!booking) return res.status(404).json({ error: 'Confirmed booking not found' });

    const { reason = 'Cancelled by admin' } = req.body || {};
    const nowIso = new Date().toISOString();

    await dbTransaction(async (tx) => {
      await tx.run(
        `UPDATE confirmed_bookings SET status = 'Cancelled', cancelledAt = ?, cancellationReason = ? WHERE id = ?`,
        [nowIso, reason, booking.id]
      );
      await tx.run(`UPDATE bookings SET status = 'Cancelled' WHERE id = ?`, [booking.enquiryId]);
      await tx.run(
        `INSERT INTO enquiry_status_history (bookingId, previousStatus, newStatus, remarks, changedBy, changedAt)
         VALUES (?, ?, ?, ?, ?, ?)`,
        [booking.enquiryId, 'Confirmed', 'Cancelled', reason, req.admin.username, nowIso]
      );
    });

    const updated = await dbGet('SELECT * FROM confirmed_bookings WHERE id = ?', [booking.id]);
    res.json(updated);
  }));

  // 6. CUSTOMER MANAGEMENT
  router.get('/customers', asyncHandler(async (_req, res) => {
    const [customers, bookings, confirmed] = await Promise.all([
      dbAll('SELECT * FROM customers ORDER BY updatedAt DESC'),
      dbAll('SELECT id, customerId, customerMobile, pickupDate, status FROM bookings'),
      dbAll('SELECT id, customerId, customerMobile, pickupDate, status FROM confirmed_bookings'),
    ]);

    const enriched = customers.map((c) => {
      const custEnqs = bookings.filter(
        (b) => b.customerId === c.id || normalizeMobile(b.customerMobile) === c.normalizedMobile
      );
      const custConf = confirmed.filter(
        (cb) =>
          cb.status === 'Confirmed' &&
          (cb.customerId === c.id || normalizeMobile(cb.customerMobile) === c.normalizedMobile)
      );
      const dates = custEnqs.map((e) => e.pickupDate).filter(Boolean).sort();
      return {
        ...c,
        totalEnquiries: custEnqs.length,
        confirmedBookings: custConf.length,
        lastTravelDate: dates.length ? dates[dates.length - 1] : null,
      };
    });

    res.json(enriched);
  }));

  router.put('/customers/:id', asyncHandler(async (req, res) => {
    const existing = await dbGet('SELECT * FROM customers WHERE id = ?', [req.params.id]);
    if (!existing) return res.status(404).json({ error: 'Customer not found' });
    const { name, email, notes } = req.body || {};
    await dbRun('UPDATE customers SET name = ?, email = ?, notes = ?, updatedAt = ? WHERE id = ?', [
      name ?? existing.name,
      email ?? existing.email,
      notes ?? existing.notes,
      new Date().toISOString(),
      existing.id,
    ]);
    const updated = await dbGet('SELECT * FROM customers WHERE id = ?', [existing.id]);
    res.json(updated);
  }));

  return router;
}

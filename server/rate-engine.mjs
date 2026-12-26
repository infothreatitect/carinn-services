import crypto from 'node:crypto';
import * as XLSX from 'xlsx';
import { db, dbAll, dbGet } from './db.mjs';

function parseNullableNumber(val) {
  if (val === null || val === undefined) return null;
  if (typeof val === 'string') {
    const trimmed = val.trim();
    if (!trimmed) return null;
    const num = Number(trimmed.replace(/,/g, ''));
    return Number.isFinite(num) ? num : null;
  }
  if (typeof val === 'number') {
    return Number.isFinite(val) ? val : null;
  }
  return null;
}

export function normalizeCityName(name = '') {
  return String(name).trim().replace(/\s+/g, ' ').toUpperCase();
}

export function parseRatesExcelBuffer(buffer, filename = 'Car Rates.xlsx') {
  const wb = XLSX.read(buffer, { type: 'buffer' });
  const sheetName = wb.SheetNames[0];
  if (!sheetName) {
    return { valid: false, errors: ['Excel workbook has no sheets'], rows: [], summary: null };
  }
  const ws = wb.Sheets[sheetName];
  const rawRows = XLSX.utils.sheet_to_json(ws, { header: 1, defval: null });
  if (rawRows.length < 3) {
    return { valid: false, errors: ['Excel sheet has insufficient rows'], rows: [], summary: null };
  }

  const header1 = (rawRows[0] || []).map((c) => String(c || '').trim().toUpperCase());
  const header2 = (rawRows[1] || []).map((c) => String(c || '').trim().toUpperCase());
  const errors = [];
  if (header1[0] !== 'CITY') {
    errors.push(`Expected column A1 to be CITY, found "${header1[0] || ''}"`);
  }
  if (!header2[1]?.includes('TRANSFER') || !header2[2]?.includes('08/80')) {
    errors.push('Sedan columns (B2:F2) do not match expected rate template');
  }
  if (!header2[6]?.includes('TRANSFER') || !header2[7]?.includes('08/80')) {
    errors.push('Innova Crysta columns (G2:K2) do not match expected rate template');
  }

  const seenCities = new Map();
  const duplicateCities = [];
  const parsedRows = [];
  let missingCells = 0;
  let zeroCells = 0;

  for (let i = 2; i < rawRows.length; i++) {
    const r = rawRows[i];
    if (!r || !r[0] || String(r[0]).trim() === '') continue;

    const cityName = String(r[0]).trim().replace(/\s+/g, ' ');
    const normalizedName = normalizeCityName(cityName);

    if (seenCities.has(normalizedName)) {
      duplicateCities.push({ cityName, rowIndex: i + 1, firstRow: seenCities.get(normalizedName) });
      continue;
    }
    seenCities.set(normalizedName, i + 1);

    const sedan = {
      transferRate: parseNullableNumber(r[1]),
      package0880Rate: parseNullableNumber(r[2]),
      pointToPointRate: parseNullableNumber(r[3]),
      extraKmRate: parseNullableNumber(r[4]),
      extraHourRate: parseNullableNumber(r[5]),
    };

    const innovaCrysta = {
      transferRate: parseNullableNumber(r[6]),
      package0880Rate: parseNullableNumber(r[7]),
      pointToPointRate: parseNullableNumber(r[8]),
      extraKmRate: parseNullableNumber(r[9]),
      extraHourRate: parseNullableNumber(r[10]),
    };

    for (const rateObj of [sedan, innovaCrysta]) {
      for (const val of Object.values(rateObj)) {
        if (val === null) missingCells++;
        else if (val === 0) zeroCells++;
      }
    }

    parsedRows.push({
      rowIndex: i + 1,
      cityName,
      normalizedName,
      sedan,
      innovaCrysta,
    });
  }

  return {
    valid: errors.length === 0 && parsedRows.length > 0,
    filename,
    errors,
    rows: parsedRows,
    summary: {
      totalCities: parsedRows.length,
      duplicateCities,
      missingCells,
      zeroCells,
    },
  };
}

export async function previewRatesDiff(parsedRows) {
  const existingCities = await dbAll('SELECT * FROM cities');
  const existingRates = await dbAll('SELECT * FROM city_vehicle_rates');
  const cityByNorm = new Map(existingCities.map((c) => [c.normalizedName, c]));
  const rateByCityCat = new Map(
    existingRates.map((r) => [`${r.cityId}:${r.vehicleCategoryId}`, r])
  );

  return parsedRows.map((row) => {
    const existingCity = cityByNorm.get(row.normalizedName);
    const prevSedan = existingCity ? rateByCityCat.get(`${existingCity.id}:sedan`) || null : null;
    const prevCrysta = existingCity
      ? rateByCityCat.get(`${existingCity.id}:innova-crysta`) || null
      : null;

    return {
      ...row,
      isNewCity: !existingCity,
      previous: {
        sedan: prevSedan
          ? {
              transferRate: prevSedan.transferRate,
              package0880Rate: prevSedan.package0880Rate,
              pointToPointRate: prevSedan.pointToPointRate,
              extraKmRate: prevSedan.extraKmRate,
              extraHourRate: prevSedan.extraHourRate,
            }
          : null,
        innovaCrysta: prevCrysta
          ? {
              transferRate: prevCrysta.transferRate,
              package0880Rate: prevCrysta.package0880Rate,
              pointToPointRate: prevCrysta.pointToPointRate,
              extraKmRate: prevCrysta.extraKmRate,
              extraHourRate: prevCrysta.extraHourRate,
            }
          : null,
      },
    };
  });
}

export async function importRatesToDatabase(parsed, { filename, sourceVersion, importedBy }) {
  const nowIso = new Date().toISOString();
  const version = sourceVersion || `v-${nowIso.slice(0, 10)}`;
  const existingCities = await dbAll('SELECT id, normalizedName FROM cities');
  const cityByNorm = new Map(existingCities.map((c) => [c.normalizedName, c.id]));

  const statements = [];
  let successfulRecords = 0;

  for (const row of parsed.rows) {
    let cityId = cityByNorm.get(row.normalizedName);
    if (!cityId) {
      cityId = `city-${row.normalizedName.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      cityByNorm.set(row.normalizedName, cityId);
      statements.push({
        sql: `INSERT OR IGNORE INTO cities (id, cityName, normalizedName, state, active, createdAt)
              VALUES (?, ?, ?, ?, ?, ?)`,
        args: [cityId, row.cityName, row.normalizedName, '', 1, nowIso],
      });
    }

    const categories = [
      { catId: 'sedan', data: row.sedan },
      { catId: 'innova-crysta', data: row.innovaCrysta },
    ];

    for (const { catId, data } of categories) {
      const rateId = `${cityId}:${catId}`;
      statements.push({
        sql: `INSERT INTO city_vehicle_rates (
                id, cityId, vehicleCategoryId, transferRate, package0880Rate,
                pointToPointRate, extraKmRate, extraHourRate, sourceVersion, createdAt, updatedAt
              ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
              ON CONFLICT(cityId, vehicleCategoryId) DO UPDATE SET
                transferRate = excluded.transferRate,
                package0880Rate = excluded.package0880Rate,
                pointToPointRate = excluded.pointToPointRate,
                extraKmRate = excluded.extraKmRate,
                extraHourRate = excluded.extraHourRate,
                sourceVersion = excluded.sourceVersion,
                updatedAt = excluded.updatedAt`,
        args: [
          rateId,
          cityId,
          catId,
          data.transferRate,
          data.package0880Rate,
          data.pointToPointRate,
          data.extraKmRate,
          data.extraHourRate,
          version,
          nowIso,
          nowIso,
        ],
      });
      successfulRecords++;
    }
  }

  const importId = `IMP-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
  statements.push({
    sql: `INSERT INTO rate_import_history (
            id, filename, sourceVersion, importedAt, importedBy,
            totalCities, successfulRecords, failedRecords, missingCells, zeroCells, importStatus, reportJson
          ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    args: [
      importId,
      filename || parsed.filename,
      version,
      nowIso,
      importedBy || 'system',
      parsed.summary.totalCities,
      successfulRecords,
      0,
      parsed.summary.missingCells,
      parsed.summary.zeroCells,
      'Success',
      JSON.stringify(parsed.summary),
    ],
  });

  await db.batch(statements, 'write');

  return {
    version,
    totalCities: parsed.summary.totalCities,
    successfulRecords,
    failedRecords: 0,
    missingCells: parsed.summary.missingCells,
    zeroCells: parsed.summary.zeroCells,
    duplicateCities: parsed.summary.duplicateCities,
  };
}

export async function calculateCityRate({
  cityId,
  vehicleCategory,
  serviceType,
  extraKm = 0,
  extraHours = 0,
}) {
  const catId =
    vehicleCategory === 'Innova Crysta' || vehicleCategory === 'innova-crysta'
      ? 'innova-crysta'
      : 'sedan';

  const city = await dbGet('SELECT * FROM cities WHERE id = ? OR normalizedName = ?', [
    cityId,
    normalizeCityName(cityId),
  ]);
  if (!city) {
    return { valid: false, error: 'Selected city not found in rate database', missingCity: true };
  }
  if (!city.active) {
    return { valid: false, error: `${city.cityName} is currently inactive`, inactiveCity: true };
  }

  const rateRow = await dbGet(
    'SELECT * FROM city_vehicle_rates WHERE cityId = ? AND vehicleCategoryId = ?',
    [city.id, catId]
  );
  if (!rateRow) {
    return {
      valid: false,
      error: `No rates configured for ${city.cityName} (${catId === 'sedan' ? 'Sedan' : 'Innova Crysta'})`,
      missingRate: true,
    };
  }

  const normalizedService = String(serviceType || '').trim().toLowerCase();
  let baseRate = null;
  let resolvedService = serviceType;
  if (normalizedService === 'transfer') {
    baseRate = rateRow.transferRate;
    resolvedService = 'Transfer';
  } else if (normalizedService === 'transfer 08/80' || normalizedService === '08/80') {
    baseRate = rateRow.package0880Rate;
    resolvedService = 'Transfer 08/80';
  } else if (normalizedService === 'point to point') {
    baseRate = rateRow.pointToPointRate;
    resolvedService = 'Point to Point';
  } else {
    return { valid: false, error: 'Invalid service type selected' };
  }

  const extraKmNum = Math.max(0, Number(extraKm) || 0);
  const extraHrsNum = Math.max(0, Number(extraHours) || 0);

  if (baseRate === null || baseRate === undefined) {
    return {
      valid: false,
      error: `${resolvedService} rate is unavailable for ${city.cityName}`,
      missingRate: true,
    };
  }
  if (Number(baseRate) === 0) {
    return {
      valid: false,
      error: `${resolvedService} rate is ₹0 for ${city.cityName} and requires manual admin verification`,
      requiresVerification: true,
    };
  }

  const extraKmRate = rateRow.extraKmRate;
  const extraHourRate = rateRow.extraHourRate;

  if (extraKmNum > 0) {
    if (extraKmRate === null || extraKmRate === undefined) {
      return {
        valid: false,
        error: `Extra KM rate is unavailable for ${city.cityName}`,
        missingRate: true,
      };
    }
    if (Number(extraKmRate) === 0) {
      return {
        valid: false,
        error: `Extra KM rate is ₹0 for ${city.cityName} and requires manual admin verification`,
        requiresVerification: true,
      };
    }
  }

  if (extraHrsNum > 0) {
    if (extraHourRate === null || extraHourRate === undefined) {
      return {
        valid: false,
        error: `Extra Hour rate is unavailable for ${city.cityName}`,
        missingRate: true,
      };
    }
    if (Number(extraHourRate) === 0) {
      return {
        valid: false,
        error: `Extra Hour rate is ₹0 for ${city.cityName} and requires manual admin verification`,
        requiresVerification: true,
      };
    }
  }

  const extraKmTotal = extraKmNum * (Number(extraKmRate) || 0);
  const extraHoursTotal = extraHrsNum * (Number(extraHourRate) || 0);
  const estimatedTotal = Number(baseRate) + extraKmTotal + extraHoursTotal;

  return {
    valid: true,
    cityId: city.id,
    cityName: city.cityName,
    vehicleCategory: catId === 'sedan' ? 'Sedan' : 'Innova Crysta',
    serviceType: resolvedService,
    baseRate: Number(baseRate),
    extraKm: extraKmNum,
    extraKmRate: extraKmRate === null ? null : Number(extraKmRate),
    extraKmTotal,
    extraHours: extraHrsNum,
    extraHourRate: extraHourRate === null ? null : Number(extraHourRate),
    extraHoursTotal,
    estimatedTotal,
    sourceVersion: rateRow.sourceVersion,
  };
}

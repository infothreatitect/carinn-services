import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db, initDatabase } from './db.mjs';
import { importRatesToDatabase, parseRatesExcelBuffer, calculateCityRate } from './rate-engine.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const EXCEL_PATH = path.resolve(__dirname, '../Car Rates.xlsx');

async function main() {
  await initDatabase();
  const buf = fs.readFileSync(EXCEL_PATH);
  const parsed = parseRatesExcelBuffer(buf, 'Car Rates.xlsx');
  if (!parsed.valid) {
    console.error('Excel validation failed:', parsed.errors);
    process.exit(1);
  }

  const importResult = await importRatesToDatabase(parsed, {
    filename: 'Car Rates.xlsx',
    sourceVersion: 'CarRates-2026-v1',
    importedBy: 'initial-migration',
  });

  // Verify Mumbai Sedan Point to Point + Extra KM + Extra Hours calculation
  // Note: Mumbai in Car Rates.xlsx:
  // Sedan: TRANSFER=1500, 08/80=2200, POINT TO POINT=3000, EXTRA KM=18, EXTRA HRS=150
  // Crysta: TRANSFER=2400, 08/80=3300, POINT TO POINT=3550, EXTRA KM=25, EXTRA HRS=255
  const mumbaiSedan0880 = await calculateCityRate({
    cityId: 'MUMBAI',
    vehicleCategory: 'Sedan',
    serviceType: 'Transfer 08/80',
    extraKm: 20,
    extraHours: 2,
  });
  const mumbaiCrysta0880 = await calculateCityRate({
    cityId: 'MUMBAI',
    vehicleCategory: 'Innova Crysta',
    serviceType: 'Transfer 08/80',
    extraKm: 0,
    extraHours: 0,
  });
  const trichyZeroCheck = await calculateCityRate({
    cityId: 'TRICHY',
    vehicleCategory: 'Innova Crysta',
    serviceType: 'Transfer',
    extraKm: 0,
    extraHours: 1,
  });

  const fullReport = {
    importedAt: new Date().toISOString(),
    ...importResult,
    sampleVerifications: {
      mumbaiSedan0880,
      mumbaiCrysta0880,
      trichyZeroCheck,
    },
  };

  fs.writeFileSync(
    path.join(__dirname, 'excel-import-report.json'),
    JSON.stringify(fullReport, null, 2)
  );
  console.log(JSON.stringify(fullReport, null, 2));

  if (typeof db.close === 'function') db.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});

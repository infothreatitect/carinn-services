import { CityWithRates } from '../types';

type RawExcelRow = [
  string,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
  number | null,
];

const RAW_EXCEL_ROWS: RawExcelRow[] = [
  ['AHMEDABAD', 1400, 2200, 3000, 16, 170, 2100, 3350, 3600, 25, 225],
  ['VADODARA', 1700, 2800, null, 18, 175, 2400, 4000, null, 25, 235],
  ['SURAT', 1700, 2800, null, 18, 175, 2400, 4000, null, 25, 235],
  ['RAJKOT', 1700, 2800, null, 18, 175, 2400, 4000, null, 25, 235],
  ['JAMNAGAR', 1700, 2800, null, 18, 175, 2400, 4000, null, 25, 235],
  ['BHUJ', 1700, 2800, null, 18, 175, 2400, 4000, null, 25, 235],
  ['VAPI', 1700, 2800, null, 18, 175, 2400, 4000, null, 25, 235],
  ['DAMAN', null, 2000, null, 15, 170, 0, 3500, null, 25, 255],
  ['SILVASSSA', null, 2000, null, 15, 170, 0, 3500, null, 25, 255],
  ['MUMBAI', 1500, 2200, 3000, 18, 150, 2400, 3300, 3550, 25, 255],
  ['PUNE', 1500, 2200, 3000, 18, 150, 0, 3600, 3850, 25, 275],
  ['SOLAPUR', 1300, 2300, null, 15, 150, 1900, 4000, null, 25, 275],
  ['KOLHAPUR', 1300, 2200, null, 16, 100, 1900, 3600, null, 25, 175],
  ['NAGPUR', 1400, 2200, 3000, 16, 175, 2100, 3100, 3350, 25, 250],
  ['AMRAVATI', 1400, 2200, null, 16, 175, 2100, 3100, null, 25, 250],
  ['RAIPUR', 1800, 2500, null, 16, 150, 2500, 4000, null, 25, 225],
  ['AURANGABAD', 1800, 2500, null, 16, 150, 2500, 4000, null, 25, 225],
  ['AHMADNAGAR', 1800, 2500, null, 16, 150, 2500, 4000, null, 25, 225],
  ['NASHIK', 1400, 2200, null, 15, 150, 0, 3800, null, 25, 250],
  ['GOA', null, 2500, null, 23, 150, 0, 3500, null, 30, 275],
  ['BENGALURU', 1500, 2300, 3000, 16, 190, 2200, 3300, 3550, 25, 250],
  ['MANGALORE', 1500, 2500, null, 16, 250, 2500, 4300, null, 25, 425],
  ['HYDERABAD', null, 2300, 3000, 18, 160, 0, 3400, 3650, 25, 255],
  ['VIJYAWADA', 2100, 2600, null, 18, 190, 3500, 4300, null, 26, 325],
  ['ANDHRAPRADESH', 2100, 2600, null, 18, 190, 3500, 4300, null, 26, 325],
  ['KAKINADA', null, 2300, null, 16, 170, 0, 4000, null, 25, 275],
  ['TIRUPATHI', null, 2100, null, 16, 170, 0, 3900, null, 25, 275],
  ['COCHIN', 1700, 2200, 3000, 23, 210, 2400, 3300, 3550, 26, 335],
  ['KERALA', 2000, 2700, 3000, 23, 300, 2900, 3800, 4050, 26, 375],
  ['KANNUR', 2100, 3000, null, null, null, 2900, 4000, null, null, null],
  ['CALICUT', null, 2000, null, 15, 170, 0, 2900, null, 25, 225],
  ['VISAKHAPATNAM', 2000, 2300, null, 16, 210, 0, 4500, null, 25, 475],
  ['SALEM', null, 1700, null, 18, 250, 0, 2500, null, 25, 375],
  ['CHENNAI', 1550, 2300, 3000, 18, 210, 2500, 3900, 4150, 25, 375],
  ['TRICHY', 1300, 1900, null, 15, 225, 1600, 2900, null, 25, 0],
  ['MADURAI', null, 2500, null, 17, 225, null, 4100, null, 25, 425],
  ['PONDICHERRY', 1450, 2300, null, 18, 160, 2100, 3600, null, 25, 285],
  ['COIMBATORE', 1400, 2200, null, 17, 200, 2200, 3600, null, 25, 335],
];

const CITY_ALIASES: Record<string, string> = {
  BANGALORE: 'BENGALURU',
  BLR: 'BENGALURU',
  KOCHI: 'COCHIN',
  COK: 'COCHIN',
  KOZHIKODE: 'CALICUT',
  CCJ: 'CALICUT',
  BARODA: 'VADODARA',
  BDQ: 'VADODARA',
  VIZAG: 'VISAKHAPATNAM',
  VTZ: 'VISAKHAPATNAM',
  VIJAYAWADA: 'VIJYAWADA',
  VGA: 'VIJYAWADA',
  TIRUCHIRAPPALLI: 'TRICHY',
  TRZ: 'TRICHY',
  TIRUPATI: 'TIRUPATHI',
  SILVASSA: 'SILVASSSA',
  PONDY: 'PONDICHERRY',
  PUDUCHERRY: 'PONDICHERRY',
  AHMEDNAGAR: 'AHMADNAGAR',
  BOM: 'MUMBAI',
  PNQ: 'PUNE',
  AMD: 'AHMEDABAD',
  HYD: 'HYDERABAD',
  MAA: 'CHENNAI',
  GOI: 'GOA',
  NAG: 'NAGPUR',
  STV: 'SURAT',
  CJB: 'COIMBATORE',
  IXM: 'MADURAI',
  RPR: 'RAIPUR',
};

export function resolveCityFromLocations(
  pickupCity?: string | null,
  pickupLocation?: string | null,
  dropLocation?: string | null,
  cities: CityWithRates[] = EXCEL_CITIES_FALLBACK
): CityWithRates | null {
  const activeCities = cities.length > 0 ? cities : EXCEL_CITIES_FALLBACK;
  const findByText = (raw?: string | null): CityWithRates | null => {
    if (!raw || !raw.trim()) return null;
    const upper = raw.toUpperCase();
    const exact = activeCities.find((c) => c.cityName.toUpperCase() === upper.trim());
    if (exact) return exact;
    const direct = activeCities.find((c) => upper.includes(c.cityName.toUpperCase()));
    if (direct) return direct;
    for (const [alias, canonical] of Object.entries(CITY_ALIASES)) {
      const regex = new RegExp(`\\b${alias}\\b`, 'i');
      if (regex.test(upper)) {
        const match = activeCities.find((c) => c.cityName.toUpperCase() === canonical);
        if (match) return match;
      }
    }
    return null;
  };

  return (
    findByText(pickupCity) ||
    findByText(pickupLocation) ||
    findByText(dropLocation) ||
    null
  );
}

export const EXCEL_CITIES_FALLBACK: CityWithRates[] = RAW_EXCEL_ROWS.map((row) => {
  const [
    cityName,
    sTransfer,
    s0880,
    sP2p,
    sExtraKm,
    sExtraHr,
    cTransfer,
    c0880,
    cP2p,
    cExtraKm,
    cExtraHr,
  ] = row;
  const id = cityName.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const now = new Date().toISOString();
  return {
    id,
    cityName,
    normalizedName: cityName,
    state: '',
    active: true,
    sedan: {
      id: `${id}-sedan`,
      cityId: id,
      vehicleCategoryId: 'sedan',
      transferRate: sTransfer,
      package0880Rate: s0880,
      pointToPointRate: sP2p,
      extraKmRate: sExtraKm,
      extraHourRate: sExtraHr,
      sourceVersion: 'Car Rates.xlsx',
      updatedAt: now,
    },
    innovaCrysta: {
      id: `${id}-crysta`,
      cityId: id,
      vehicleCategoryId: 'innova-crysta',
      transferRate: cTransfer,
      package0880Rate: c0880,
      pointToPointRate: cP2p,
      extraKmRate: cExtraKm,
      extraHourRate: cExtraHr,
      sourceVersion: 'Car Rates.xlsx',
      updatedAt: now,
    },
  };
});

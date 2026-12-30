import { DutyPackage, Vehicle, WebsiteSettings } from '../types';

const withBase = (path: string) => `${import.meta.env.BASE_URL}${path.replace(/^\/+/, '')}`;

export const BRAND_LOGO_PATH = withBase('images/carinn-logo.png');
export const BRAND_LOGO_ORIGINAL_PATH = withBase('images/carinn-logo-original.png');
export const HERO_IMAGE_PATH = withBase('images/hero-sedan.jpg');

export const INITIAL_SETTINGS: WebsiteSettings = {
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

export const INITIAL_VEHICLES: Vehicle[] = [
  {
    id: 'dzire',
    name: 'Maruti Suzuki Dzire',
    category: 'Sedan',
    image: withBase('images/vehicles/dzire.png'),
    passengerPlaceholder: 'Confirmed on Enquiry',
    luggagePlaceholder: 'Confirmed on Enquiry',
    summary: 'Refined compact sedan tailored for effortless city commutes, airport transfers, and punctual daily duties.',
    highlights: ['Sedan Class', 'PAN India Availability', 'Chauffeur-Driven'],
    active: true,
  },
  {
    id: 'verna',
    name: 'Hyundai Verna',
    category: 'Sedan',
    image: withBase('images/vehicles/verna.png'),
    passengerPlaceholder: 'Confirmed on Enquiry',
    luggagePlaceholder: 'Confirmed on Enquiry',
    summary: 'Executive sedan with poised road presence for corporate travel, VIP arrivals, and intercity journeys.',
    highlights: ['Executive Sedan', 'Business Travel', 'Chauffeur-Driven'],
    active: true,
  },
  {
    id: 'altis',
    name: 'Toyota Altis',
    category: 'Sedan',
    image: withBase('images/vehicles/altis.png'),
    passengerPlaceholder: 'Confirmed on Enquiry',
    luggagePlaceholder: 'Confirmed on Enquiry',
    summary: 'Distinguished executive sedan offering composed highway stability and quiet cabin comfort.',
    highlights: ['Executive Sedan', 'Corporate Duties', 'Chauffeur-Driven'],
    active: true,
  },
  {
    id: 'aura',
    name: 'Hyundai Aura',
    category: 'Sedan',
    image: withBase('images/vehicles/aura.png'),
    passengerPlaceholder: 'Confirmed on Enquiry',
    luggagePlaceholder: 'Confirmed on Enquiry',
    summary: 'Agile urban sedan designed for smooth metropolitan navigation and dependable daily transfers.',
    highlights: ['Sedan Class', 'City Travel', 'Chauffeur-Driven'],
    active: true,
  },
  {
    id: 'innova',
    name: 'Toyota Innova',
    category: 'SUV',
    image: withBase('images/vehicles/innova.png'),
    passengerPlaceholder: 'Confirmed on Enquiry',
    luggagePlaceholder: 'Confirmed on Enquiry',
    summary: 'Spacious, dependable SUV built for long-distance outstation duties, family travel, and executive teams.',
    highlights: ['SUV Class', 'Outstation Ready', 'Chauffeur-Driven'],
    active: true,
  },
  {
    id: 'ertiga',
    name: 'Maruti Ertiga',
    category: 'SUV',
    image: withBase('images/vehicles/ertiga.png'),
    passengerPlaceholder: 'Confirmed on Enquiry',
    luggagePlaceholder: 'Confirmed on Enquiry',
    summary: 'Versatile multi-utility SUV suited for group city itineraries, airport pickups, and regional travel.',
    highlights: ['SUV Class', 'Group Mobility', 'Chauffeur-Driven'],
    active: true,
  },
  {
    id: 'innova-crysta',
    name: 'Toyota Innova Crysta',
    category: 'SUV',
    image: withBase('images/vehicles/innova-crysta.png'),
    passengerPlaceholder: 'Confirmed on Enquiry',
    luggagePlaceholder: 'Confirmed on Enquiry',
    summary: 'Flagship touring SUV delivering elevated cabin comfort for corporate delegations and extended outstation journeys.',
    highlights: ['Flagship SUV', 'PAN India Touring', 'Chauffeur-Driven'],
    active: true,
  },
];

export const INITIAL_PACKAGES: DutyPackage[] = [
  {
    id: 'pkg-4-40',
    code: 'PACKAGE 01',
    title: '4 HRS / 40 KMS',
    description: 'Ideal for short trips and city travel.',
    pricingLabel: 'Contact for Pricing',
    iconName: 'clock',
    active: true,
  },
  {
    id: 'pkg-8-80',
    code: 'PACKAGE 02',
    title: '8 HRS / 80 KMS',
    description: 'Suitable for business and daily travel.',
    pricingLabel: 'Contact for Pricing',
    iconName: 'briefcase',
    active: true,
  },
  {
    id: 'pkg-outstation',
    code: 'PACKAGE 03',
    title: 'OUTSTATION DUTIES',
    description: 'Travel beyond city boundaries.',
    pricingLabel: 'Contact for Pricing',
    iconName: 'compass',
    active: true,
  },
];

export const WHY_CARINN_FEATURES = [
  {
    title: 'Premium Fleet',
    description: 'Well-maintained Sedan and SUV vehicles curated for comfort, cleanliness, and poised road presence.',
  },
  {
    title: 'Professional Drivers',
    description: 'Courteous, experienced chauffeurs committed to punctuality, route discipline, and attentive care.',
  },
  {
    title: 'PAN India Services',
    description: 'Seamless mobility coordination across major metropolitan hubs and outstation corridors nationwide.',
  },
  {
    title: 'Reliable & Safe',
    description: 'Dependable dispatch, verified vehicle readiness, and safety-first standards on every duty.',
  },
  {
    title: 'Customer First',
    description: 'Tailored support from initial enquiry to drop-off, upholding our promise: Care For Every Ride.',
  },
];

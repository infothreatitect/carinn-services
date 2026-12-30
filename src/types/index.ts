export type VehicleCategory = 'Sedan' | 'SUV';

export type EnquiryStatus = 'New' | 'Contacted' | 'Pending' | 'Confirmed' | 'Cancelled';

export type JourneyType = 'City Travel' | 'Corporate / Business' | 'Airport Transfer' | 'Outstation';

export interface Vehicle {
  id: string;
  name: string;
  category: VehicleCategory;
  image: string;
  passengerPlaceholder: string;
  luggagePlaceholder: string;
  summary: string;
  highlights: string[];
  active: boolean;
}

export interface DutyPackage {
  id: string;
  code: string;
  title: string;
  description: string;
  pricingLabel: string;
  iconName: 'clock' | 'briefcase' | 'compass';
  active: boolean;
}

export interface EnquiryNotifications {
  whatsappUrl: string;
  mailtoUrl: string;
  emailSent: boolean;
  whatsappApiSent: boolean;
  customerEmailSent?: boolean;
  businessEmailStatus?: string;
  customerEmailStatus?: string;
  whatsappStatus?: string;
}

export interface BookingEnquiry {
  id: string;
  createdAt: string;
  status: EnquiryStatus;
  pickupLocation: string;
  dropLocation: string;
  pickupDate: string;
  pickupTime: string;
  journeyType: JourneyType;
  vehicleId: string;
  vehicleName: string;
  packageId: string;
  packageTitle: string;
  customerName: string;
  customerMobile: string;
  customerEmail: string;
  specialRequirements: string;
  notifications?: EnquiryNotifications;
}

export interface ContactEnquiry {
  id: string;
  createdAt: string;
  name: string;
  mobile: string;
  email: string;
  message: string;
  status: EnquiryStatus;
  notifications?: EnquiryNotifications;
}

export interface WebsiteSettings {
  brandName: string;
  tagline: string;
  phone: string;
  whatsappNumber: string;
  primaryEmail: string;
  secondaryEmail: string;
  coverage: string;
  mission?: string;
  vision?: string;
}

export type WorkflowStatus =
  | 'New'
  | 'Contacted'
  | 'Quotation sent/pending'
  | 'Confirm'
  | 'Approved'
  | 'Rejected';

export type AssignmentType = 'Assign Driver';

export interface EnquiryV2 extends Omit<BookingEnquiry, 'status'> {
  status: WorkflowStatus;
  pickupCity?: string;
  serviceType?: string;
  vehicleCategory?: string;
  baseRate?: number | null;
  extraKm?: number | null;
  extraKmRate?: number | null;
  extraHours?: number | null;
  extraHourRate?: number | null;
  estimatedAmount?: number | null;
  finalQuotation?: number | null;
  internalNotes?: string | null;
  followUpDate?: string | null;
  quotationId?: string | null;
  confirmedBookingId?: string | null;
  customerId?: string | null;
  assignmentType?: AssignmentType | null;
  vendorName?: string | null;
  driverName?: string | null;
  driverMobile?: string | null;
  assignedVehicleModel?: string | null;
  carRegistrationNumber?: string | null;
  assignedAt?: string | null;
  assignedBy?: string | null;
}

export interface BookingBillingRecord {
  id: string;
  bookingId: string;
  invoiceNumber: string;
  baseCharge: number;
  extraKmCharge: number;
  extraHourCharge: number;
  tollParking: number;
  otherCharges: number;
  discount: number;
  taxAmount: number;
  totalAmount: number;
  paidAmount: number;
  paymentStatus: 'Pending' | 'Partial' | 'Paid';
  notes: string;
  updatedBy: string;
  updatedAt: string;
}

export interface DriverDutySlipRecord {
  id: string;
  bookingId: string;
  slipNumber: string;
  driverName: string;
  vehicleNumber: string;
  startKm: number;
  endKm: number;
  totalKm: number;
  startTime: string;
  endTime: string;
  driverVerified: boolean;
  driverSignature: string;
  attachmentName: string;
  attachmentData: string;
  remarks: string;
  createdBy: string;
  createdAt: string;
}

export interface VendorRateRecord {
  id: string;
  vendorName: string;
  cityName: string;
  vehicleCategory: string;
  serviceType: string;
  baseRate: number;
  extraKmRate: number;
  extraHourRate: number;
  notes: string;
  updatedBy: string;
  updatedAt: string;
}

export interface CityRateRecord {
  id: string;
  cityId: string;
  vehicleCategoryId: string;
  transferRate: number | null;
  package0880Rate: number | null;
  pointToPointRate: number | null;
  extraKmRate: number | null;
  extraHourRate: number | null;
  sourceVersion: string;
  updatedAt: string;
}

export interface CityWithRates {
  id: string;
  cityName: string;
  normalizedName: string;
  state: string;
  active: boolean;
  sedan: CityRateRecord | null;
  innovaCrysta: CityRateRecord | null;
}

export interface RateCalculationResult {
  valid: boolean;
  error?: string;
  missingRate?: boolean;
  requiresVerification?: boolean;
  cityId?: string;
  cityName?: string;
  vehicleCategory?: string;
  serviceType?: string;
  baseRate?: number;
  extraKm?: number;
  extraKmRate?: number | null;
  extraKmTotal?: number;
  extraHours?: number;
  extraHourRate?: number | null;
  extraHoursTotal?: number;
  estimatedTotal?: number;
  sourceVersion?: string;
}

export interface QuotationRecord {
  id: string;
  quotationNumber: string;
  bookingId: string;
  customerName: string;
  customerMobile: string;
  customerEmail: string;
  pickupCity: string;
  pickupLocation: string;
  dropLocation: string;
  journeyDate: string;
  vehicleCategory: string;
  serviceType: string;
  baseRate: number;
  extraKm: number;
  extraKmRate: number;
  extraHours: number;
  extraHourRate: number;
  additionalCharges: number;
  discount: number;
  finalAmount: number;
  terms: string;
  validityDate: string;
  status: 'Draft' | 'Sent' | 'Approved' | 'Rejected';
  createdBy: string;
  createdAt: string;
}

export interface VendorRateRecord {
  id: string;
  vendorName: string;
  cityName: string;
  vehicleCategory: string;
  serviceType: string;
  baseRate: number;
  extraKmRate: number;
  extraHourRate: number;
  notes: string;
  updatedBy: string;
  updatedAt: string;
}

export interface ConfirmedBookingRecord {
  id: string;
  bookingCode: string;
  enquiryId: string;
  quotationId: string | null;
  customerId: string | null;
  customerName: string;
  customerMobile: string;
  customerEmail: string;
  pickupCity: string;
  pickupLocation: string;
  dropLocation: string;
  pickupDate: string;
  pickupTime: string;
  journeyType: string;
  vehicleName: string;
  vehicleCategory: string;
  serviceType: string;
  finalAmount: number;
  status: 'Confirmed' | 'Cancelled';
  confirmedBy: string;
  confirmedAt: string;
  cancellationReason?: string | null;
}

export interface CustomerRecord {
  id: string;
  name: string;
  mobile: string;
  normalizedMobile: string;
  email: string;
  notes: string;
  totalEnquiries: number;
  confirmedBookings: number;
  lastTravelDate: string | null;
}

export interface BookingDraft {
  pickupLocation: string;
  dropLocation: string;
  pickupDate: string;
  pickupTime: string;
  journeyType: JourneyType;
  vehicleId: string;
  packageId: string;
  customerName: string;
  customerMobile: string;
  customerEmail: string;
  specialRequirements: string;
}

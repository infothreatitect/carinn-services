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

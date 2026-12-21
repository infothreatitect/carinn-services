import type { BookingDraft, DutyPackage, JourneyType, Vehicle } from '../types';

export const SELECTED_VEHICLE_STORAGE_KEY = 'carinn_selected_vehicle';
export const BOOKING_DRAFT_STORAGE_KEY = 'carinn_booking_draft';

export const VALID_JOURNEY_TYPES: JourneyType[] = [
  'City Travel',
  'Corporate / Business',
  'Airport Transfer',
  'Outstation',
];

export interface SelectedVehicleSnapshot {
  id: string;
  name: string;
  category?: string;
  image?: string;
}

export type BookingFieldName =
  | 'pickupLocation'
  | 'dropLocation'
  | 'pickupDate'
  | 'pickupTime'
  | 'journeyType'
  | 'vehicleId'
  | 'packageId'
  | 'customerName'
  | 'customerMobile'
  | 'customerEmail'
  | 'specialRequirements';

export type BookingFieldErrors = Partial<Record<BookingFieldName, string>>;

export function getTodayLocalIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email.trim());
}

export function isValidPhone(phone: string): boolean {
  const cleaned = phone.trim();
  if (!/^[+\d\s\-()]+$/.test(cleaned)) return false;
  const digits = cleaned.replace(/\D/g, '');
  return digits.length >= 10 && digits.length <= 15;
}

export function isValidIsoDate(dateStr: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function isValidTime(timeStr: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(timeStr);
}

export function validateBookingStep(
  step: number,
  draft: BookingDraft,
  activeVehicles: Vehicle[],
  activePackages: DutyPackage[]
): BookingFieldErrors {
  const errors: BookingFieldErrors = {};

  if (step === 1) {
    if (!draft.pickupLocation.trim()) {
      errors.pickupLocation = 'Pickup location is required.';
    } else if (draft.pickupLocation.trim().length < 2) {
      errors.pickupLocation = 'Enter a valid pickup location.';
    }

    if (!draft.dropLocation.trim()) {
      errors.dropLocation = 'Drop location is required.';
    } else if (draft.dropLocation.trim().length < 2) {
      errors.dropLocation = 'Enter a valid drop location.';
    }

    if (!draft.pickupDate.trim()) {
      errors.pickupDate = 'Pickup date is required.';
    } else if (!isValidIsoDate(draft.pickupDate.trim())) {
      errors.pickupDate = 'Enter a valid pickup date.';
    } else if (draft.pickupDate.trim() < getTodayLocalIsoDate()) {
      errors.pickupDate = 'Pickup date cannot be in the past.';
    }

    if (!draft.pickupTime.trim()) {
      errors.pickupTime = 'Pickup time is required.';
    } else if (!isValidTime(draft.pickupTime.trim())) {
      errors.pickupTime = 'Select a valid pickup time.';
    }

    if (!VALID_JOURNEY_TYPES.includes(draft.journeyType)) {
      errors.journeyType = 'Please select a journey type.';
    }
  } else if (step === 2) {
    const exists = activeVehicles.some((v) => v.id === draft.vehicleId);
    if (!draft.vehicleId || !exists) {
      errors.vehicleId = 'Please select a vehicle to continue.';
    }
  } else if (step === 3) {
    const exists = activePackages.some((p) => p.id === draft.packageId);
    if (!draft.packageId || !exists) {
      errors.packageId = 'Please select a duty package to continue.';
    }
  } else if (step === 4) {
    if (!draft.customerName.trim()) {
      errors.customerName = 'Full name is required.';
    } else if (draft.customerName.trim().length < 2) {
      errors.customerName = 'Enter at least 2 characters for your name.';
    }

    if (!draft.customerMobile.trim()) {
      errors.customerMobile = 'Mobile number is required.';
    } else if (!isValidPhone(draft.customerMobile)) {
      errors.customerMobile = 'Enter a valid 10 to 15 digit mobile number.';
    }

    if (!draft.customerEmail.trim()) {
      errors.customerEmail = 'Email address is required.';
    } else if (!isValidEmail(draft.customerEmail)) {
      errors.customerEmail = 'Enter a valid email address (e.g. name@example.com).';
    }

    if (!draft.specialRequirements.trim()) {
      errors.specialRequirements =
        'Special requirements are required (enter "None" if no special instructions).';
    }
  }

  return errors;
}

export function validateAllBookingSteps(
  draft: BookingDraft,
  activeVehicles: Vehicle[],
  activePackages: DutyPackage[]
): { valid: boolean; firstInvalidStep: number | null; errors: BookingFieldErrors } {
  const allErrors: BookingFieldErrors = {};
  let firstInvalidStep: number | null = null;

  for (const step of [1, 2, 3, 4]) {
    const stepErrors = validateBookingStep(step, draft, activeVehicles, activePackages);
    if (Object.keys(stepErrors).length > 0) {
      if (firstInvalidStep === null) firstInvalidStep = step;
      Object.assign(allErrors, stepErrors);
    }
  }

  return {
    valid: firstInvalidStep === null,
    firstInvalidStep,
    errors: allErrors,
  };
}

export function getMaxAllowedBookingStep(
  draft: BookingDraft,
  activeVehicles: Vehicle[],
  activePackages: DutyPackage[]
): number {
  for (const step of [1, 2, 3, 4]) {
    const stepErrors = validateBookingStep(step, draft, activeVehicles, activePackages);
    if (Object.keys(stepErrors).length > 0) {
      return step;
    }
  }
  return 5;
}

export function sanitizeBookingDraft(draft: BookingDraft): BookingDraft {
  return {
    ...draft,
    pickupLocation: draft.pickupLocation.trim(),
    dropLocation: draft.dropLocation.trim(),
    pickupDate: draft.pickupDate.trim(),
    pickupTime: draft.pickupTime.trim(),
    customerName: draft.customerName.trim(),
    customerMobile: draft.customerMobile.trim(),
    customerEmail: draft.customerEmail.trim(),
    specialRequirements: draft.specialRequirements.trim(),
  };
}

export function saveSelectedVehicleToSession(vehicle: Vehicle): void {
  try {
    const snapshot: SelectedVehicleSnapshot = {
      id: vehicle.id,
      name: vehicle.name,
      category: vehicle.category,
      image: vehicle.image,
    };
    sessionStorage.setItem(SELECTED_VEHICLE_STORAGE_KEY, JSON.stringify(snapshot));
  } catch {
    // Ignore sessionStorage errors (e.g. private mode quota)
  }
}

export function loadSelectedVehicleFromSession(
  activeVehicles: Vehicle[]
): SelectedVehicleSnapshot | null {
  try {
    const raw = sessionStorage.getItem(SELECTED_VEHICLE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<SelectedVehicleSnapshot> | null;
    if (!parsed || typeof parsed.id !== 'string' || !parsed.id.trim()) {
      sessionStorage.removeItem(SELECTED_VEHICLE_STORAGE_KEY);
      return null;
    }
    const matched = activeVehicles.find((v) => v.id === parsed.id);
    if (!matched) {
      sessionStorage.removeItem(SELECTED_VEHICLE_STORAGE_KEY);
      return null;
    }
    return {
      id: matched.id,
      name: matched.name,
      category: matched.category,
      image: matched.image,
    };
  } catch {
    try {
      sessionStorage.removeItem(SELECTED_VEHICLE_STORAGE_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

export function clearSelectedVehicleFromSession(): void {
  try {
    sessionStorage.removeItem(SELECTED_VEHICLE_STORAGE_KEY);
  } catch {
    // ignore
  }
}

export function saveBookingDraftToSession(draft: BookingDraft): void {
  try {
    sessionStorage.setItem(BOOKING_DRAFT_STORAGE_KEY, JSON.stringify(draft));
  } catch {
    // ignore
  }
}

export function loadBookingDraftFromSession(): Partial<BookingDraft> | null {
  try {
    const raw = sessionStorage.getItem(BOOKING_DRAFT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Record<string, unknown> | null;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      sessionStorage.removeItem(BOOKING_DRAFT_STORAGE_KEY);
      return null;
    }
    const safeString = (val: unknown): string => (typeof val === 'string' ? val : '');
    const jt = parsed.journeyType;
    const journeyType: JourneyType = VALID_JOURNEY_TYPES.includes(jt as JourneyType)
      ? (jt as JourneyType)
      : 'City Travel';

    return {
      pickupLocation: safeString(parsed.pickupLocation),
      dropLocation: safeString(parsed.dropLocation),
      pickupDate: safeString(parsed.pickupDate),
      pickupTime: safeString(parsed.pickupTime),
      journeyType,
      vehicleId: safeString(parsed.vehicleId),
      packageId: safeString(parsed.packageId),
      customerName: safeString(parsed.customerName),
      customerMobile: safeString(parsed.customerMobile),
      customerEmail: safeString(parsed.customerEmail),
      specialRequirements: safeString(parsed.specialRequirements),
    };
  } catch {
    try {
      sessionStorage.removeItem(BOOKING_DRAFT_STORAGE_KEY);
    } catch {
      // ignore
    }
    return null;
  }
}

export function clearBookingDraftFromSession(): void {
  try {
    sessionStorage.removeItem(BOOKING_DRAFT_STORAGE_KEY);
  } catch {
    // ignore
  }
}

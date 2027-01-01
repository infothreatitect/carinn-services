import {
  BookingBillingRecord,
  BookingDraft,
  BookingEnquiry,
  CityWithRates,
  ConfirmedBookingRecord,
  ContactEnquiry,
  CustomerRecord,
  DriverDutySlipRecord,
  DutyPackage,
  EnquiryStatus,
  EnquiryV2,
  QuotationRecord,
  RateCalculationResult,
  Vehicle,
  VendorRateRecord,
  WebsiteSettings,
} from '../types';

const TOKEN_KEY = 'carinn_admin_token';
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '').replace(/\/+$/, '');

export function getApiBaseUrl(): string {
  return API_BASE_URL;
}

export function getAdminToken(): string | null {
  return localStorage.getItem(TOKEN_KEY);
}

export function setAdminToken(token: string | null) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  else localStorage.removeItem(TOKEN_KEY);
}

async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = getAdminToken();
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers['Authorization'] = `Bearer ${token}`;
  }

  const url = `${API_BASE_URL}${path.startsWith('/') ? path : `/${path}`}`;
  const res = await fetch(url, { ...options, headers });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `Request failed: ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export const api = {
  health: () => request<{ status: string }>('/api/health'),
  bootstrap: () =>
    request<{ vehicles: Vehicle[]; packages: DutyPackage[]; settings: WebsiteSettings }>(
      '/api/bootstrap'
    ),

  // Admin auth
  adminLogin: (username: string, password: string) =>
    request<{ token: string; username: string }>('/api/admin/login', {
      method: 'POST',
      body: JSON.stringify({ username, password }),
    }),
  adminMe: () => request<{ username: string }>('/api/admin/me'),
  adminLogout: () => request<{ ok: boolean }>('/api/admin/logout', { method: 'POST' }),

  // Bookings
  getBookings: () => request<BookingEnquiry[]>('/api/bookings'),
  createBooking: (draft: BookingDraft) =>
    request<BookingEnquiry>('/api/bookings', {
      method: 'POST',
      body: JSON.stringify(draft),
    }),
  updateBookingStatus: (id: string, status: EnquiryStatus) =>
    request<BookingEnquiry>(`/api/bookings/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  updateBooking: (id: string, draft: BookingDraft) =>
    request<BookingEnquiry>(`/api/bookings/${id}`, {
      method: 'PUT',
      body: JSON.stringify(draft),
    }),

  // Contacts
  getContacts: () => request<ContactEnquiry[]>('/api/contacts'),
  createContact: (payload: Omit<ContactEnquiry, 'id' | 'createdAt' | 'status'>) =>
    request<ContactEnquiry>('/api/contacts', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateContactStatus: (id: string, status: EnquiryStatus) =>
    request<ContactEnquiry>(`/api/contacts/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  // Vehicles
  createVehicle: (vehicle: Omit<Vehicle, 'id'>) =>
    request<Vehicle>('/api/vehicles', {
      method: 'POST',
      body: JSON.stringify(vehicle),
    }),
  updateVehicle: (vehicle: Vehicle) =>
    request<Vehicle>(`/api/vehicles/${vehicle.id}`, {
      method: 'PUT',
      body: JSON.stringify(vehicle),
    }),
  deleteVehicle: (id: string) =>
    request<{ ok: boolean }>(`/api/vehicles/${id}`, { method: 'DELETE' }),

  // Packages
  updatePackage: (pkg: DutyPackage) =>
    request<DutyPackage>(`/api/packages/${pkg.id}`, {
      method: 'PUT',
      body: JSON.stringify(pkg),
    }),
  createPackage: (pkg: Omit<DutyPackage, 'id'>) =>
    request<DutyPackage>('/api/packages', {
      method: 'POST',
      body: JSON.stringify(pkg),
    }),

  // Settings
  updateSettings: (settings: WebsiteSettings) =>
    request<WebsiteSettings>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(settings),
    }),

  // --- ADMIN V2 APIS ---
  v2Dashboard: (from = '', to = '') => {
    const params = new URLSearchParams();
    if (from) params.set('from', from);
    if (to) params.set('to', to);
    const qs = params.toString();
    return request<{
      stats: {
        totalEnquiries: number;
        newEnquiries: number;
        quotationsSent: number;
        approvedEnquiries?: number;
        rejectedEnquiries?: number;
        confirmedBookings: number;
        cancelledBookings: number;
        totalCustomers: number;
        availableVehicles: number;
        conversionRate: number;
      };
      recentEnquiries: EnquiryV2[];
      recentBookings: ConfirmedBookingRecord[];
    }>(`/api/admin/v2/dashboard${qs ? `?${qs}` : ''}`);
  },

  v2Reports: () =>
    request<{
      totalEnquiries: number;
      totalConfirmed: number;
      activeCitiesCount: number;
      byStatus: Record<string, number>;
      byCity: Record<string, number>;
      byVehicle: Record<string, number>;
    }>('/api/admin/v2/reports'),

  v2Enquiries: (paramsObj: Record<string, string | number | boolean> = {}) => {
    const params = new URLSearchParams();
    Object.entries(paramsObj).forEach(([k, v]) => {
      if (v !== '' && v !== undefined && v !== null) params.set(k, String(v));
    });
    return request<{ items: EnquiryV2[]; total: number; page: number; limit: number }>(
      `/api/admin/v2/enquiries?${params.toString()}`
    );
  },

  v2EnquiryDetail: (id: string) =>
    request<{
      enquiry: EnquiryV2;
      statusHistory: Array<{
        id: number;
        previousStatus: string | null;
        newStatus: string;
        remarks: string | null;
        followUpDate: string | null;
        changedBy: string;
        changedAt: string;
      }>;
      quotations: QuotationRecord[];
      confirmedBooking: ConfirmedBookingRecord | null;
      billing: BookingBillingRecord | null;
      dutySlips: DriverDutySlipRecord[];
    }>(`/api/admin/v2/enquiries/${id}`),

  v2CreateEnquiry: (payload: Record<string, unknown>) =>
    request<EnquiryV2>('/api/admin/v2/enquiries', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  v2UpdateWorkflow: (
    id: string,
    payload: { status?: string; remarks?: string; followUpDate?: string; internalNotes?: string }
  ) =>
    request<EnquiryV2>(`/api/admin/v2/enquiries/${id}/workflow`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  v2AssignDriverVendor: (
    id: string,
    payload: {
      assignmentType?: 'Assign Driver';
      vendorName?: string;
      driverName: string;
      driverMobile: string;
      assignedVehicleModel: string;
      carRegistrationNumber: string;
    }
  ) =>
    request<EnquiryV2>(`/api/admin/v2/enquiries/${id}/assignment`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),

  v2SaveBilling: (
    id: string,
    payload: {
      baseCharge: number;
      extraKmCharge: number;
      extraHourCharge: number;
      tollParking: number;
      otherCharges: number;
      discount: number;
      taxAmount: number;
      paidAmount: number;
      paymentStatus: 'Pending' | 'Partial' | 'Paid';
      notes?: string;
    }
  ) =>
    request<BookingBillingRecord>(`/api/admin/v2/enquiries/${id}/billing`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  v2CreateDutySlip: (
    id: string,
    payload: {
      driverName: string;
      vehicleNumber: string;
      startKm: number;
      endKm: number;
      startTime: string;
      endTime: string;
      driverVerified: boolean;
      driverSignature: string;
      attachmentName?: string;
      attachmentData?: string;
      remarks?: string;
    }
  ) =>
    request<DriverDutySlipRecord>(`/api/admin/v2/enquiries/${id}/duty-slips`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  v2DeleteDutySlip: (slipId: string) =>
    request<{ ok: boolean }>(`/api/admin/v2/duty-slips/${slipId}`, {
      method: 'DELETE',
    }),

  v2BillingOverview: () =>
    request<
      Array<
        EnquiryV2 & {
          billing: BookingBillingRecord | null;
          dutySlipCount: number;
          dutyTotalKm: number;
        }
      >
    >('/api/admin/v2/billing-overview'),

  // Vendor Rate Management
  v2VendorRates: (search = '') => {
    const qs = search ? `?search=${encodeURIComponent(search)}` : '';
    return request<VendorRateRecord[]>(`/api/admin/v2/vendor-rates${qs}`);
  },

  v2CreateVendorRate: (payload: {
    vendorName: string;
    cityName: string;
    vehicleCategory: string;
    serviceType: string;
    baseRate: number;
    extraKmRate: number;
    extraHourRate: number;
    notes?: string;
  }) =>
    request<VendorRateRecord>('/api/admin/v2/vendor-rates', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  v2UpdateVendorRate: (
    id: string,
    payload: {
      vendorName: string;
      cityName: string;
      vehicleCategory: string;
      serviceType: string;
      baseRate: number;
      extraKmRate: number;
      extraHourRate: number;
      notes?: string;
    }
  ) =>
    request<VendorRateRecord>(`/api/admin/v2/vendor-rates/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  v2DeleteVendorRate: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/v2/vendor-rates/${id}`, {
      method: 'DELETE',
    }),

  v2ImportVendorRates: (fileBase64: string, filename: string, defaultVendorName = '') =>
    request<{ importedCount: number; skippedCount: number }>('/api/admin/v2/vendor-rates/import', {
      method: 'POST',
      body: JSON.stringify({ fileBase64, filename, defaultVendorName }),
    }),

  // Vendor Tariff Sheet (Pan India Basis)
  v2VendorTariffList: (search = '', city = '') => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (city) params.set('city', city);
    const qs = params.toString();
    return request<
      Array<{
        id: string;
        srNo: number;
        city: string;
        vehicleType: string;
        localFullDay: string;
        localExtraKm: string;
        localExtraHrs: string;
        localNightCharge: string;
        outstationFullDay: string;
        outstationPerKm: string;
        driverAllowance: string;
        remarks: string;
      }>
    >(`/api/admin/v2/vendor-tariff${qs ? `?${qs}` : ''}`);
  },

  v2VendorTariffSeed: (
    rows: Array<{
      id: string;
      srNo: number;
      city: string;
      vehicleType: string;
      localFullDay: string;
      localExtraKm: string;
      localExtraHrs: string;
      localNightCharge: string;
      outstationFullDay: string;
      outstationPerKm: string;
      driverAllowance: string;
      remarks: string;
    }>
  ) =>
    request<{ seeded: boolean; rows: unknown[] }>('/api/admin/v2/vendor-tariff/seed', {
      method: 'POST',
      body: JSON.stringify({ rows }),
    }),

  v2VendorTariffCreate: (payload: {
    srNo: number;
    city: string;
    vehicleType: string;
    localFullDay: string;
    localExtraKm: string;
    localExtraHrs: string;
    localNightCharge: string;
    outstationFullDay: string;
    outstationPerKm: string;
    driverAllowance: string;
    remarks: string;
  }) =>
    request('/api/admin/v2/vendor-tariff', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  v2VendorTariffUpdate: (
    id: string,
    payload: {
      srNo: number;
      city: string;
      vehicleType: string;
      localFullDay: string;
      localExtraKm: string;
      localExtraHrs: string;
      localNightCharge: string;
      outstationFullDay: string;
      outstationPerKm: string;
      driverAllowance: string;
      remarks: string;
    }
  ) =>
    request(`/api/admin/v2/vendor-tariff/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  v2VendorTariffDelete: (id: string) =>
    request<{ ok: boolean }>(`/api/admin/v2/vendor-tariff/${id}`, {
      method: 'DELETE',
    }),

  v2VendorTariffImport: (fileBase64: string) =>
    request<{ importedCount: number }>('/api/admin/v2/vendor-tariff/import', {
      method: 'POST',
      body: JSON.stringify({ fileBase64 }),
    }),

  v2ApplyPricing: (
    id: string,
    payload: {
      cityId: string;
      vehicleCategory: string;
      serviceType: string;
      extraKm: number;
      extraHours: number;
    }
  ) =>
    request<{ enquiry: EnquiryV2; calculation: RateCalculationResult }>(
      `/api/admin/v2/enquiries/${id}/pricing`,
      { method: 'PATCH', body: JSON.stringify(payload) }
    ),

  v2ConvertToBooking: (id: string) =>
    request<ConfirmedBookingRecord>(`/api/admin/v2/enquiries/${id}/convert`, {
      method: 'POST',
    }),

  v2ConfirmedBookings: () => request<ConfirmedBookingRecord[]>('/api/admin/v2/confirmed-bookings'),

  v2CancelConfirmedBooking: (id: string, reason: string) =>
    request<ConfirmedBookingRecord>(`/api/admin/v2/confirmed-bookings/${id}/cancel`, {
      method: 'PATCH',
      body: JSON.stringify({ reason }),
    }),

  // Rate Management
  v2Rates: (search = '', category = '') => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (category) params.set('category', category);
    return request<CityWithRates[]>(`/api/admin/v2/rates?${params.toString()}`);
  },

  v2AddCity: (cityName: string, state = '') =>
    request<{ id: string; cityName: string }>('/api/admin/v2/cities', {
      method: 'POST',
      body: JSON.stringify({ cityName, state }),
    }),

  v2ToggleCity: (id: string, active: boolean) =>
    request<{ id: string; active: boolean }>(`/api/admin/v2/cities/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ active }),
    }),

  v2CalculateRate: (payload: {
    cityId: string;
    vehicleCategory: string;
    serviceType: string;
    extraKm: number;
    extraHours: number;
  }) =>
    request<RateCalculationResult>('/api/admin/v2/rates/calculate', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  v2OverrideRate: (
    rateId: string,
    payload: {
      transferRate: number | null;
      package0880Rate: number | null;
      pointToPointRate: number | null;
      extraKmRate: number | null;
      extraHourRate: number | null;
      reason: string;
    }
  ) =>
    request(`/api/admin/v2/rates/${encodeURIComponent(rateId)}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),

  v2PreviewExcelImport: (base64: string, filename: string) =>
    request<{
      filename: string;
      summary: { totalCities: number; missingCells: number; zeroCells: number; duplicateCities: unknown[] };
      previewRows: Array<{
        cityName: string;
        isNewCity: boolean;
        sedan: Record<string, number | null>;
        innovaCrysta: Record<string, number | null>;
        previous: { sedan: Record<string, number | null> | null; innovaCrysta: Record<string, number | null> | null };
      }>;
    }>('/api/admin/v2/rates/import/preview', {
      method: 'POST',
      body: JSON.stringify({ base64, filename }),
    }),

  v2ConfirmExcelImport: (base64: string, filename: string, sourceVersion?: string) =>
    request<{ totalCities: number; successfulRecords: number; version: string }>(
      '/api/admin/v2/rates/import/confirm',
      {
        method: 'POST',
        body: JSON.stringify({ base64, filename, sourceVersion }),
      }
    ),

  v2RateHistory: () =>
    request<{
      imports: Array<{
        id: string;
        filename: string;
        sourceVersion: string;
        importedAt: string;
        importedBy: string;
        totalCities: number;
        successfulRecords: number;
        missingCells: number;
        zeroCells: number;
        importStatus: string;
      }>;
      overrides: Array<{
        id: number;
        cityName: string;
        vehicleCategory: string;
        fieldName: string;
        originalRate: number | null;
        overriddenRate: number | null;
        reason: string;
        adminUsername: string;
        modifiedAt: string;
      }>;
    }>('/api/admin/v2/rates/history'),

  // Quotations
  v2Quotations: () => request<QuotationRecord[]>('/api/admin/v2/quotations'),

  v2CreateQuotation: (payload: Record<string, unknown>) =>
    request<QuotationRecord>('/api/admin/v2/quotations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),

  v2UpdateQuotationStatus: (id: string, status: 'Draft' | 'Sent' | 'Approved' | 'Rejected') =>
    request<QuotationRecord>(`/api/admin/v2/quotations/${id}/status`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),

  // Customers
  v2Customers: () => request<CustomerRecord[]>('/api/admin/v2/customers'),
  v2UpdateCustomer: (id: string, payload: { name?: string; email?: string; notes?: string }) =>
    request<CustomerRecord>(`/api/admin/v2/customers/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
};

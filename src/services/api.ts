import {
  BookingDraft,
  BookingEnquiry,
  ContactEnquiry,
  DutyPackage,
  EnquiryStatus,
  Vehicle,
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
};

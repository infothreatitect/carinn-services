import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  BookingDraft,
  BookingEnquiry,
  ContactEnquiry,
  DutyPackage,
  EnquiryStatus,
  Vehicle,
  WebsiteSettings,
} from '../types';
import {
  INITIAL_PACKAGES,
  INITIAL_SETTINGS,
  INITIAL_VEHICLES,
} from '../data/brandData';
import { api, getAdminToken, setAdminToken } from '../services/api';
import {
  clearBookingDraftFromSession,
  getMaxAllowedBookingStep,
  loadBookingDraftFromSession,
  loadSelectedVehicleFromSession,
  sanitizeBookingDraft,
  saveBookingDraftToSession,
  saveSelectedVehicleToSession,
  validateAllBookingSteps,
} from '../utils/bookingValidation';

interface AppContextValue {
  vehicles: Vehicle[];
  packages: DutyPackage[];
  bookingEnquiries: BookingEnquiry[];
  contactEnquiries: ContactEnquiry[];
  settings: WebsiteSettings;
  apiConnected: boolean;
  adminUser: string | null;
  loginAdmin: (username: string, password: string) => Promise<void>;
  logoutAdmin: () => Promise<void>;
  bookingDraft: BookingDraft;
  setBookingDraft: React.Dispatch<React.SetStateAction<BookingDraft>>;
  resetBookingDraft: () => void;
  submitBookingEnquiry: (draft: BookingDraft) => Promise<BookingEnquiry>;
  submitContactEnquiry: (
    payload: Omit<ContactEnquiry, 'id' | 'createdAt' | 'status'>
  ) => Promise<ContactEnquiry>;
  updateBookingStatus: (id: string, status: EnquiryStatus) => Promise<void>;
  updateBooking: (id: string, draft: BookingDraft) => Promise<BookingEnquiry>;
  updateContactStatus: (id: string, status: EnquiryStatus) => Promise<void>;
  addVehicle: (vehicle: Omit<Vehicle, 'id'>) => Promise<void>;
  updateVehicle: (vehicle: Vehicle) => Promise<void>;
  deleteVehicle: (id: string) => Promise<void>;
  updatePackage: (pkg: DutyPackage) => Promise<void>;
  addPackage: (pkg: Omit<DutyPackage, 'id'>) => Promise<void>;
  updateSettings: (next: WebsiteSettings) => Promise<void>;
  isBookingModalOpen: boolean;
  openBookingModal: (prefill?: Partial<BookingDraft>, initialStep?: number) => void;
  closeBookingModal: () => void;
  bookingModalStep: number;
  setBookingModalStep: React.Dispatch<React.SetStateAction<number>>;
  selectedVehicleForDetails: Vehicle | null;
  setSelectedVehicleForDetails: (vehicle: Vehicle | null) => void;
}

const STORAGE_KEYS = {
  VEHICLES: 'carinn_vehicles_v1',
  PACKAGES: 'carinn_packages_v1',
  BOOKINGS: 'carinn_bookings_v1',
  CONTACTS: 'carinn_contacts_v1',
  SETTINGS: 'carinn_settings_v1',
};

const EMPTY_DRAFT: BookingDraft = {
  pickupLocation: '',
  dropLocation: '',
  pickupDate: '',
  pickupTime: '',
  journeyType: 'City Travel',
  vehicleId: '',
  packageId: '',
  customerName: '',
  customerMobile: '',
  customerEmail: '',
  specialRequirements: '',
};

function generateEnquiryId(prefix: string): string {
  const now = new Date();
  const y = String(now.getFullYear()).slice(-2);
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `${prefix}-${y}${m}${d}-${rand}`;
}

function loadFromStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [vehicles, setVehicles] = useState<Vehicle[]>(() => {
    const stored = loadFromStorage(STORAGE_KEYS.VEHICLES, INITIAL_VEHICLES);
    return stored.map((v) =>
      v.id === 'aura' && v.name === 'Honda Aura' ? { ...v, name: 'Hyundai Aura' } : v
    );
  });
  const [packages, setPackages] = useState<DutyPackage[]>(() =>
    loadFromStorage(STORAGE_KEYS.PACKAGES, INITIAL_PACKAGES)
  );
  const [bookingEnquiries, setBookingEnquiries] = useState<BookingEnquiry[]>(() =>
    loadFromStorage(STORAGE_KEYS.BOOKINGS, [])
  );
  const [contactEnquiries, setContactEnquiries] = useState<ContactEnquiry[]>(() =>
    loadFromStorage(STORAGE_KEYS.CONTACTS, [])
  );
  const [settings, setSettings] = useState<WebsiteSettings>(() =>
    loadFromStorage(STORAGE_KEYS.SETTINGS, INITIAL_SETTINGS)
  );

  const [apiConnected, setApiConnected] = useState(false);
  const [adminUser, setAdminUser] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem('carinn_static_admin_v1') === 'admin' ? 'admin' : null;
    } catch {
      return null;
    }
  });

  const [bookingDraft, setBookingDraft] = useState<BookingDraft>(() => {
    const savedDraft = loadBookingDraftFromSession();
    const activeVehicles = vehicles.filter((v) => v.active);
    const savedVehicle = loadSelectedVehicleFromSession(activeVehicles);
    const merged: BookingDraft = {
      ...EMPTY_DRAFT,
      ...(savedDraft || {}),
    };
    const mergedVehicleValid = activeVehicles.some((v) => v.id === merged.vehicleId);
    if (!mergedVehicleValid) {
      merged.vehicleId = savedVehicle?.id || '';
    } else {
      const matched = activeVehicles.find((v) => v.id === merged.vehicleId);
      if (matched) saveSelectedVehicleToSession(matched);
    }
    return merged;
  });
  const [isBookingModalOpen, setIsBookingModalOpen] = useState(false);
  const [bookingModalStep, setBookingModalStep] = useState(1);
  const [selectedVehicleForDetails, setSelectedVehicleForDetails] = useState<Vehicle | null>(null);

  // Hydrate from backend API on mount
  useEffect(() => {
    let cancelled = false;
    async function hydrate() {
      try {
        const data = await api.bootstrap();
        if (cancelled) return;
        setVehicles(data.vehicles);
        setPackages(data.packages);
        setSettings(data.settings);
        setApiConnected(true);

        if (getAdminToken()) {
          try {
            const me = await api.adminMe();
            if (!cancelled) {
              setAdminUser(me.username);
              const [bookings, contacts] = await Promise.all([
                api.getBookings(),
                api.getContacts(),
              ]);
              if (!cancelled) {
                setBookingEnquiries(bookings);
                setContactEnquiries(contacts);
              }
            }
          } catch {
            setAdminToken(null);
          }
        }
      } catch {
        // Offline / static preview fallback
        if (!cancelled) setApiConnected(false);
      }
    }
    hydrate();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.VEHICLES, JSON.stringify(vehicles));
  }, [vehicles]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.PACKAGES, JSON.stringify(packages));
  }, [packages]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.BOOKINGS, JSON.stringify(bookingEnquiries));
  }, [bookingEnquiries]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.CONTACTS, JSON.stringify(contactEnquiries));
  }, [contactEnquiries]);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.SETTINGS, JSON.stringify(settings));
  }, [settings]);

  useEffect(() => {
    saveBookingDraftToSession(bookingDraft);
    if (bookingDraft.vehicleId) {
      const matched = vehicles.find((v) => v.active && v.id === bookingDraft.vehicleId);
      if (matched) {
        saveSelectedVehicleToSession(matched);
      }
    }
  }, [bookingDraft, vehicles]);

  useEffect(() => {
    const activeVehicles = vehicles.filter((v) => v.active);
    const activePackages = packages.filter((p) => p.active);
    setBookingDraft((prev) => {
      let nextVehicleId = prev.vehicleId;
      if (nextVehicleId && !activeVehicles.some((v) => v.id === nextVehicleId)) {
        nextVehicleId = '';
      }
      if (!nextVehicleId) {
        const restored = loadSelectedVehicleFromSession(activeVehicles);
        if (restored) {
          nextVehicleId = restored.id;
        }
      }
      const nextPackageId =
        prev.packageId && !activePackages.some((p) => p.id === prev.packageId)
          ? ''
          : prev.packageId;

      if (nextVehicleId === prev.vehicleId && nextPackageId === prev.packageId) {
        return prev;
      }
      return {
        ...prev,
        vehicleId: nextVehicleId,
        packageId: nextPackageId,
      };
    });
  }, [vehicles, packages]);

  const loginAdmin = async (username: string, password: string) => {
    if (!apiConnected) {
      if (username.trim() === 'admin' && password === 'admin') {
        sessionStorage.setItem('carinn_static_admin_v1', 'admin');
        setAdminUser('admin');
        return;
      }
      throw new Error('Invalid username or password');
    }
    const res = await api.adminLogin(username, password);
    setAdminToken(res.token);
    setAdminUser(res.username);
    const [bookings, contacts] = await Promise.all([api.getBookings(), api.getContacts()]);
    setBookingEnquiries(bookings);
    setContactEnquiries(contacts);
  };

  const logoutAdmin = async () => {
    sessionStorage.removeItem('carinn_static_admin_v1');
    try {
      if (apiConnected) {
        await api.adminLogout();
      }
    } catch {
      // ignore
    }
    setAdminToken(null);
    setAdminUser(null);
  };

  const resetBookingDraft = () => {
    clearBookingDraftFromSession();
    const activeVehicles = vehicles.filter((v) => v.active);
    const sessionVehicle = loadSelectedVehicleFromSession(activeVehicles);
    setBookingDraft({
      ...EMPTY_DRAFT,
      vehicleId: sessionVehicle?.id || '',
    });
  };

  const openBookingModal = (prefill?: Partial<BookingDraft>, initialStep = 1) => {
    const activeVehicles = vehicles.filter((v) => v.active);
    const activePackages = packages.filter((p) => p.active);

    const nextDraft: BookingDraft = {
      ...bookingDraft,
      ...(prefill || {}),
    };

    if (prefill?.vehicleId) {
      const matched = activeVehicles.find((v) => v.id === prefill.vehicleId);
      if (matched) {
        saveSelectedVehicleToSession(matched);
      } else {
        nextDraft.vehicleId = '';
      }
    } else if (!nextDraft.vehicleId || !activeVehicles.some((v) => v.id === nextDraft.vehicleId)) {
      const sessionVehicle = loadSelectedVehicleFromSession(activeVehicles);
      nextDraft.vehicleId = sessionVehicle?.id || '';
    }

    const maxAllowed = getMaxAllowedBookingStep(nextDraft, activeVehicles, activePackages);
    const safeStep = Math.max(1, Math.min(initialStep, maxAllowed));

    setBookingDraft(nextDraft);
    setBookingModalStep(safeStep);
    setIsBookingModalOpen(true);
  };

  const closeBookingModal = () => {
    setIsBookingModalOpen(false);
  };

  const submitBookingEnquiry = async (draft: BookingDraft): Promise<BookingEnquiry> => {
    const activeVehicles = vehicles.filter((v) => v.active);
    const activePackages = packages.filter((p) => p.active);
    const cleanDraft = sanitizeBookingDraft(draft);
    const check = validateAllBookingSteps(cleanDraft, activeVehicles, activePackages);
    if (!check.valid) {
      throw new Error('Please complete all required booking details before submitting.');
    }

    if (apiConnected) {
      const created = await api.createBooking(cleanDraft);
      setBookingEnquiries((prev) => [created, ...prev]);
      return created;
    }
    const vehicle = activeVehicles.find((v) => v.id === cleanDraft.vehicleId);
    const pkg = activePackages.find((p) => p.id === cleanDraft.packageId);
    const enquiry: BookingEnquiry = {
      id: generateEnquiryId('CRN'),
      createdAt: new Date().toISOString(),
      status: 'New',
      pickupLocation: cleanDraft.pickupLocation,
      dropLocation: cleanDraft.dropLocation,
      pickupDate: cleanDraft.pickupDate,
      pickupTime: cleanDraft.pickupTime,
      journeyType: cleanDraft.journeyType,
      vehicleId: cleanDraft.vehicleId,
      vehicleName: vehicle?.name || 'To Be Assigned',
      packageId: cleanDraft.packageId,
      packageTitle: pkg?.title || 'Custom Duty',
      customerName: cleanDraft.customerName,
      customerMobile: cleanDraft.customerMobile,
      customerEmail: cleanDraft.customerEmail,
      specialRequirements: cleanDraft.specialRequirements,
    };
    setBookingEnquiries((prev) => [enquiry, ...prev]);
    return enquiry;
  };

  const submitContactEnquiry = async (
    payload: Omit<ContactEnquiry, 'id' | 'createdAt' | 'status'>
  ): Promise<ContactEnquiry> => {
    if (apiConnected) {
      const created = await api.createContact(payload);
      setContactEnquiries((prev) => [created, ...prev]);
      return created;
    }
    const enquiry: ContactEnquiry = {
      ...payload,
      id: generateEnquiryId('MSG'),
      createdAt: new Date().toISOString(),
      status: 'New',
    };
    setContactEnquiries((prev) => [enquiry, ...prev]);
    return enquiry;
  };

  const updateBookingStatus = async (id: string, status: EnquiryStatus) => {
    if (apiConnected) {
      const updated = await api.updateBookingStatus(id, status);
      setBookingEnquiries((prev) => prev.map((item) => (item.id === id ? updated : item)));
      return;
    }
    setBookingEnquiries((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status } : item))
    );
  };

  const updateBooking = async (id: string, draft: BookingDraft): Promise<BookingEnquiry> => {
    const cleanDraft = sanitizeBookingDraft(draft);
    const check = validateAllBookingSteps(cleanDraft, vehicles, packages, { allowPastDate: true });
    if (!check.valid) {
      const firstErr = Object.values(check.errors)[0] || 'Please check the booking fields.';
      throw new Error(firstErr);
    }

    if (apiConnected) {
      const updated = await api.updateBooking(id, cleanDraft);
      setBookingEnquiries((prev) => prev.map((item) => (item.id === id ? updated : item)));
      return updated;
    }

    const vehicle = vehicles.find((v) => v.id === cleanDraft.vehicleId);
    const pkg = packages.find((p) => p.id === cleanDraft.packageId);
    let updatedRecord: BookingEnquiry | null = null;
    setBookingEnquiries((prev) =>
      prev.map((item) => {
        if (item.id !== id) return item;
        updatedRecord = {
          ...item,
          pickupLocation: cleanDraft.pickupLocation,
          dropLocation: cleanDraft.dropLocation,
          pickupDate: cleanDraft.pickupDate,
          pickupTime: cleanDraft.pickupTime,
          journeyType: cleanDraft.journeyType,
          vehicleId: cleanDraft.vehicleId,
          vehicleName: vehicle?.name || item.vehicleName,
          packageId: cleanDraft.packageId,
          packageTitle: pkg?.title || item.packageTitle,
          customerName: cleanDraft.customerName,
          customerMobile: cleanDraft.customerMobile,
          customerEmail: cleanDraft.customerEmail,
          specialRequirements: cleanDraft.specialRequirements,
        };
        return updatedRecord;
      })
    );
    if (!updatedRecord) {
      throw new Error('Booking not found');
    }
    return updatedRecord;
  };

  const updateContactStatus = async (id: string, status: EnquiryStatus) => {
    if (apiConnected) {
      const updated = await api.updateContactStatus(id, status);
      setContactEnquiries((prev) => prev.map((item) => (item.id === id ? updated : item)));
      return;
    }
    setContactEnquiries((prev) =>
      prev.map((item) => (item.id === id ? { ...item, status } : item))
    );
  };

  const addVehicle = async (vehicle: Omit<Vehicle, 'id'>) => {
    if (apiConnected) {
      const created = await api.createVehicle(vehicle);
      setVehicles((prev) => [...prev, created]);
      return;
    }
    const id = `${vehicle.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}-${Date.now().toString(36)}`;
    setVehicles((prev) => [...prev, { ...vehicle, id }]);
  };

  const updateVehicle = async (vehicle: Vehicle) => {
    if (apiConnected) {
      const updated = await api.updateVehicle(vehicle);
      setVehicles((prev) => prev.map((v) => (v.id === vehicle.id ? updated : v)));
      return;
    }
    setVehicles((prev) => prev.map((v) => (v.id === vehicle.id ? vehicle : v)));
  };

  const deleteVehicle = async (id: string) => {
    if (apiConnected) {
      await api.deleteVehicle(id);
    }
    setVehicles((prev) => prev.filter((v) => v.id !== id));
  };

  const updatePackage = async (pkg: DutyPackage) => {
    if (apiConnected) {
      const updated = await api.updatePackage(pkg);
      setPackages((prev) => prev.map((p) => (p.id === pkg.id ? updated : p)));
      return;
    }
    setPackages((prev) => prev.map((p) => (p.id === pkg.id ? pkg : p)));
  };

  const addPackage = async (pkg: Omit<DutyPackage, 'id'>) => {
    if (apiConnected) {
      const created = await api.createPackage(pkg);
      setPackages((prev) => [...prev, created]);
      return;
    }
    const id = `pkg-${Date.now().toString(36)}`;
    setPackages((prev) => [...prev, { ...pkg, id }]);
  };

  const updateSettings = async (next: WebsiteSettings) => {
    if (apiConnected) {
      const updated = await api.updateSettings(next);
      setSettings(updated);
      return;
    }
    setSettings(next);
  };

  return (
    <AppContext.Provider
      value={{
        vehicles,
        packages,
        bookingEnquiries,
        contactEnquiries,
        settings,
        apiConnected,
        adminUser,
        loginAdmin,
        logoutAdmin,
        bookingDraft,
        setBookingDraft,
        resetBookingDraft,
        submitBookingEnquiry,
        submitContactEnquiry,
        updateBookingStatus,
        updateBooking,
        updateContactStatus,
        addVehicle,
        updateVehicle,
        deleteVehicle,
        updatePackage,
        addPackage,
        updateSettings,
        isBookingModalOpen,
        openBookingModal,
        closeBookingModal,
        bookingModalStep,
        setBookingModalStep,
        selectedVehicleForDetails,
        setSelectedVehicleForDetails,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}

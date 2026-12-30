import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BarChart3,
  Bell,
  Calculator,
  Car,
  CheckCircle2,
  ClipboardList,
  Download,
  LayoutDashboard,
  Lock,
  LogOut,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Receipt,
  Search,
  Settings,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import { useApp } from '../../context/AppContext';
import { EXCEL_CITIES_FALLBACK, resolveCityFromLocations } from '../../data/excelRates';
import { api } from '../../services/api';
import {
  BookingBillingRecord,
  CityWithRates,
  ConfirmedBookingRecord,
  CustomerRecord,
  EnquiryStatus,
  EnquiryV2,
  Vehicle,
  VehicleCategory,
} from '../../types';
import { Modal } from '../ui/Modal';
import { EnquiryDetailModal } from './EnquiryDetailModal';
import { RateManagementView } from './RateManagementView';
import { QuotationsView } from './QuotationsView';
import { exportEnquiriesToCsv } from '../../utils/quotationPdf';

type AdminSection =
  | 'dashboard'
  | 'bookings'
  | 'billing'
  | 'customers'
  | 'vehicles'
  | 'rates'
  | 'reports'
  | 'notifications'
  | 'settings';

type BookingSubTab =
  | 'all'
  | 'new'
  | 'approved'
  | 'quotations'
  | 'confirmed'
  | 'rejected';

const CONTACT_STATUS_OPTIONS: EnquiryStatus[] = [
  'New',
  'Contacted',
  'Pending',
  'Confirmed',
  'Cancelled',
];

interface AdminPortalProps {
  onExit: () => void;
}

export const AdminPortal: React.FC<AdminPortalProps> = ({ onExit }) => {
  const {
    vehicles,
    packages,
    bookingEnquiries,
    contactEnquiries,
    settings,
    adminUser,
    loginAdmin,
    logoutAdmin,
    updateContactStatus,
    addVehicle,
    updateVehicle,
    deleteVehicle,
    updatePackage,
    updateSettings,
  } = useApp();

  // Auth state
  const [loginUsername, setLoginUsername] = useState('admin');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  // Navigation
  const [section, setSection] = useState<AdminSection>('dashboard');
  const [bookingSubTab, setBookingSubTab] = useState<BookingSubTab>('all');
  const [sidebarPinned, setSidebarPinned] = useState(false);
  const [sidebarHovered, setSidebarHovered] = useState(false);
  const isSidebarExpanded = sidebarPinned || sidebarHovered;

  // Dashboard V2 state
  const [dashFrom, setDashFrom] = useState('');
  const [dashTo, setDashTo] = useState('');
  const [dashData, setDashData] = useState<{
    stats: {
      totalEnquiries: number;
      newEnquiries: number;
      approvedEnquiries?: number;
      rejectedEnquiries?: number;
      quotationsSent: number;
      confirmedBookings: number;
      cancelledBookings: number;
      totalCustomers: number;
      availableVehicles: number;
      conversionRate: number;
    };
    recentEnquiries: EnquiryV2[];
    recentBookings: ConfirmedBookingRecord[];
  } | null>(null);

  // Enquiries Table state
  const [enquiries, setEnquiries] = useState<EnquiryV2[]>([]);
  const [enquiriesTotal, setEnquiriesTotal] = useState(0);
  const [enqPage, setEnqPage] = useState(1);
  const [enqSearch, setEnqSearch] = useState('');
  const [enqCity, setEnqCity] = useState('');
  const [enqVehicle, setEnqVehicle] = useState('');
  const [enqService, setEnqService] = useState('');
  const [enqStatus, setEnqStatus] = useState('');
  const [enqFrom, setEnqFrom] = useState('');
  const [enqTo, setEnqTo] = useState('');
  const [enqSortBy, setEnqSortBy] = useState('createdAt');
  const [enqSortDir, setEnqSortDir] = useState<'asc' | 'desc'>('desc');
  const [selectedEnquiryId, setSelectedEnquiryId] = useState<string | null>(null);

  // Add Enquiry modal
  const [addEnquiryOpen, setAddEnquiryOpen] = useState(false);
  const [newEnq, setNewEnq] = useState({
    customerName: '',
    customerMobile: '',
    customerEmail: '',
    pickupCity: '',
    pickupLocation: '',
    dropLocation: '',
    pickupDate: '',
    pickupTime: '09:00',
    journeyType: 'City Travel',
    vehicleName: 'Maruti Suzuki Dzire',
    vehicleCategory: 'Sedan',
    serviceType: 'Transfer 08/80',
    internalNotes: '',
  });

  // Confirmed Bookings
  const [confirmedBookings, setConfirmedBookings] = useState<ConfirmedBookingRecord[]>([]);
  const [cancelBookingTarget, setCancelBookingTarget] = useState<ConfirmedBookingRecord | null>(null);
  const [cancelReason, setCancelReason] = useState('');

  // Cities for dropdowns (seeded with Excel fallback so all 38 cities are always available)
  const [cities, setCities] = useState<CityWithRates[]>(EXCEL_CITIES_FALLBACK);
  const [dashLoading, setDashLoading] = useState(false);

  // Customers
  const [customers, setCustomers] = useState<CustomerRecord[]>([]);
  const [editingCustomer, setEditingCustomer] = useState<CustomerRecord | null>(null);

  // Billing Overview
  const [billingItems, setBillingItems] = useState<
    Array<
      EnquiryV2 & {
        billing: BookingBillingRecord | null;
        dutySlipCount: number;
        dutyTotalKm: number;
      }
    >
  >([]);
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingSearch, setBillingSearch] = useState('');
  const [selectedEnquiryInitialTab, setSelectedEnquiryInitialTab] = useState<
    'workflow' | 'assignment' | 'billing' | 'history'
  >('workflow');

  // Reports
  const [reports, setReports] = useState<{
    totalEnquiries: number;
    totalConfirmed: number;
    activeCitiesCount: number;
    byStatus: Record<string, number>;
    byCity: Record<string, number>;
    byVehicle: Record<string, number>;
  } | null>(null);

  // Vehicles
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [deleteVehicleTarget, setDeleteVehicleTarget] = useState<Vehicle | null>(null);
  const [showAddVehicle, setShowAddVehicle] = useState(false);
  const [newVehicleForm, setNewVehicleForm] = useState({
    name: '',
    category: 'Sedan' as VehicleCategory,
    image: '/images/vehicles/dzire.png',
    passengerPlaceholder: 'Confirmed on Enquiry',
    luggagePlaceholder: 'Confirmed on Enquiry',
    summary: '',
  });

  // Settings
  const [settingsDraft, setSettingsDraft] = useState(settings);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const loadDashboard = async () => {
    setDashLoading(true);
    try {
      const d = await api.v2Dashboard(dashFrom, dashTo);
      setDashData(d);
    } catch {
      const filtered = bookingEnquiries.filter((b) => {
        const day = (b.createdAt || '').slice(0, 10);
        if (dashFrom && day < dashFrom) return false;
        if (dashTo && day > dashTo) return false;
        return true;
      });
      const confirmedCount = filtered.filter((b) => b.status === 'Confirmed').length;
      setDashData({
        stats: {
          totalEnquiries: filtered.length,
          newEnquiries: filtered.filter((b) => b.status === 'New').length,
          approvedEnquiries: filtered.filter((b) => String(b.status) === 'Approved').length,
          rejectedEnquiries: filtered.filter((b) => String(b.status) === 'Rejected').length,
          quotationsSent: 0,
          confirmedBookings: confirmedCount,
          cancelledBookings: filtered.filter((b) => b.status === 'Cancelled').length,
          totalCustomers: new Set(filtered.map((b) => b.customerMobile).filter(Boolean)).size,
          availableVehicles: vehicles.filter((v) => v.active).length,
          conversionRate:
            filtered.length > 0 ? Math.round((confirmedCount / filtered.length) * 100) : 0,
        },
        recentEnquiries: filtered.slice(0, 6).map((b) => ({
          id: b.id,
          createdAt: b.createdAt,
          status: b.status,
          pickupLocation: b.pickupLocation,
          dropLocation: b.dropLocation,
          pickupDate: b.pickupDate,
          pickupTime: b.pickupTime,
          journeyType: b.journeyType,
          vehicleId: b.vehicleId,
          vehicleName: b.vehicleName,
          packageId: b.packageId,
          packageTitle: b.packageTitle,
          customerName: b.customerName,
          customerMobile: b.customerMobile,
          customerEmail: b.customerEmail,
          specialRequirements: b.specialRequirements,
        })) as EnquiryV2[],
        recentBookings: [],
      });
    } finally {
      setDashLoading(false);
    }
  };

  const loadCities = async () => {
    try {
      const list = await api.v2Rates();
      if (list.length > 0) setCities(list);
    } catch {
      // Retain EXCEL_CITIES_FALLBACK
    }
  };

  const loadEnquiries = async () => {
    try {
      const statusOverride =
        bookingSubTab === 'new'
          ? 'New'
          : bookingSubTab === 'approved'
          ? 'Approved'
          : bookingSubTab === 'rejected'
          ? 'Rejected'
          : enqStatus;
      const res = await api.v2Enquiries({
        search: enqSearch,
        city: enqCity,
        vehicle: enqVehicle,
        status: statusOverride,
        from: enqFrom,
        to: enqTo,
        page: enqPage,
        limit: 15,
        sortBy: enqSortBy,
        sortDir: enqSortDir,
      });
      setEnquiries(res.items);
      setEnquiriesTotal(res.total);
    } catch {
      const statusOverride =
        bookingSubTab === 'new'
          ? 'New'
          : bookingSubTab === 'approved'
          ? 'Approved'
          : bookingSubTab === 'rejected'
          ? 'Rejected'
          : enqStatus;
      const q = enqSearch.trim().toLowerCase();
      const filtered = bookingEnquiries.filter((b) => {
        if (statusOverride && b.status !== statusOverride) return false;
        if (enqVehicle && b.vehicleId !== enqVehicle && !b.vehicleName.toLowerCase().includes(enqVehicle.toLowerCase())) {
          return false;
        }
        if (
          enqCity &&
          !`${b.pickupLocation} ${b.dropLocation}`.toLowerCase().includes(enqCity.toLowerCase())
        ) {
          return false;
        }
        if (
          q &&
          !`${b.id} ${b.customerName} ${b.customerMobile} ${b.customerEmail} ${b.pickupLocation} ${b.dropLocation} ${b.vehicleName}`
            .toLowerCase()
            .includes(q)
        ) {
          return false;
        }
        return true;
      });
      setEnquiries(
        filtered.map((b) => {
          const mappedCity = resolveCityFromLocations(
            null,
            b.pickupLocation,
            b.dropLocation,
            cities
          );
          return {
            id: b.id,
            createdAt: b.createdAt,
            status: b.status,
            pickupCity: mappedCity?.cityName || null,
            pickupLocation: b.pickupLocation,
            dropLocation: b.dropLocation,
            pickupDate: b.pickupDate,
            pickupTime: b.pickupTime,
            journeyType: b.journeyType,
            vehicleId: b.vehicleId,
            vehicleName: b.vehicleName,
            packageId: b.packageId,
            packageTitle: b.packageTitle,
            customerName: b.customerName,
            customerMobile: b.customerMobile,
            customerEmail: b.customerEmail,
            specialRequirements: b.specialRequirements,
          };
        }) as EnquiryV2[]
      );
      setEnquiriesTotal(filtered.length);
    }
  };

  const loadConfirmed = async () => {
    try {
      setConfirmedBookings(await api.v2ConfirmedBookings());
    } catch {
      // ignore
    }
  };

  const loadCustomers = async () => {
    try {
      setCustomers(await api.v2Customers());
    } catch {
      // ignore
    }
  };

  const loadBillingOverview = async () => {
    setBillingLoading(true);
    try {
      setBillingItems(await api.v2BillingOverview());
    } catch {
      // ignore
    } finally {
      setBillingLoading(false);
    }
  };

  const loadReports = async () => {
    try {
      setReports(await api.v2Reports());
    } catch {
      // ignore
    }
  };

  useEffect(() => {
    if (!adminUser) return;
    loadDashboard();
    loadCities();
  }, [adminUser, section, dashFrom, dashTo, bookingEnquiries.length]);

  useEffect(() => {
    if (!adminUser) return;
    if (section === 'bookings') {
      if (bookingSubTab === 'confirmed') loadConfirmed();
      else if (bookingSubTab !== 'quotations') loadEnquiries();
    } else if (section === 'billing') {
      loadBillingOverview();
    } else if (section === 'customers') {
      loadCustomers();
    } else if (section === 'reports') {
      loadReports();
    }
  }, [
    adminUser,
    section,
    bookingSubTab,
    enqPage,
    enqSearch,
    enqCity,
    enqVehicle,
    enqStatus,
    enqFrom,
    enqTo,
    enqSortBy,
    enqSortDir,
    bookingEnquiries.length,
  ]);

  if (!adminUser) {
    return (
      <div className="min-h-screen bg-[#FAF6F0] flex items-center justify-center p-4">
        <div className="w-full max-w-md rounded-3xl bg-white border border-[#E2D6C3] shadow-xl p-8 space-y-6">
          <div className="flex flex-col items-center text-center">
            <BrandLogo variant="light" size="md" showWordmark={false} />
            <h1 className="font-display font-bold text-2xl text-[#211A14] mt-4">
              CARINN Admin Panel V2
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Sign in with your administrator credentials to access Turso-backed operations.
            </p>
          </div>

          <form
            onSubmit={async (e) => {
              e.preventDefault();
              setLoginError('');
              setLoggingIn(true);
              try {
                await loginAdmin(loginUsername, loginPassword);
              } catch (err) {
                setLoginError(err instanceof Error ? err.message : 'Login failed');
              } finally {
                setLoggingIn(false);
              }
            }}
            className="space-y-4"
          >
            <label className="block">
              <span className="text-xs font-semibold text-slate-700 block mb-1">Username</span>
              <input
                type="text"
                required
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                className="w-full rounded-xl bg-white border border-[#E2D6C3] px-4 py-3 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-slate-700 block mb-1">Password</span>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-xl bg-white border border-[#E2D6C3] px-4 py-3 text-sm"
              />
            </label>

            {loginError && (
              <p className="text-xs font-medium text-red-700 bg-red-50 px-3 py-2 rounded-lg border border-red-200">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="w-full py-3.5 rounded-xl bg-[#211A14] hover:bg-slate-800 text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4 text-[#C49A65]" />
              <span>{loggingIn ? 'Signing in...' : 'Sign In to Admin V2'}</span>
            </button>
          </form>

          <button
            type="button"
            onClick={onExit}
            className="w-full py-2.5 rounded-xl border border-[#E2D6C3] text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Back to Website
          </button>
        </div>
      </div>
    );
  }

  const navItems: { id: AdminSection; label: string; icon: React.ElementType }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'bookings', label: 'Booking Management', icon: ClipboardList },
    { id: 'billing', label: 'Billing', icon: Receipt },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'vehicles', label: 'Vehicle Management', icon: Car },
    { id: 'rates', label: 'Rate Management', icon: Calculator },
    { id: 'reports', label: 'Reports & Analytics', icon: BarChart3 },
    { id: 'notifications', label: 'Notifications', icon: Bell },
    { id: 'settings', label: 'Settings', icon: Settings },
  ];

  const statusBadge = (st: string) => {
    const base = 'px-2.5 py-0.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1';
    if (st === 'Approved' || st === 'Confirmed') return `${base} bg-emerald-100 text-emerald-800`;
    if (st === 'Contacted') return `${base} bg-blue-100 text-blue-800`;
    if (st === 'Clarification / Pending Confirmation') return `${base} bg-amber-100 text-amber-800`;
    if (st === 'Rejected' || st === 'Cancelled') return `${base} bg-red-100 text-red-800`;
    return `${base} bg-slate-100 text-slate-700`;
  };

  return (
    <div className="min-h-screen lg:h-screen lg:overflow-hidden bg-[#FAF6F0] text-[#211A14] flex flex-col lg:flex-row">
      {/* Obsidian SaaS Sidebar — Fixed Non-Scrolling Icon Rail with Auto-Hide / Hover Expand */}
      <aside
        onMouseEnter={() => setSidebarHovered(true)}
        onMouseLeave={() => setSidebarHovered(false)}
        className={`bg-[#211A14] text-white flex flex-col justify-between shrink-0 border-b lg:border-b-0 lg:border-r border-white/10 lg:h-screen lg:sticky lg:top-0 lg:overflow-hidden transition-all duration-200 ${
          isSidebarExpanded ? 'lg:w-72 p-4 lg:p-5' : 'lg:w-20 p-3 lg:py-4 lg:px-3'
        }`}
      >
        <div>
          <div
            className={`flex items-center pb-3 border-b border-white/10 ${
              isSidebarExpanded ? 'justify-between gap-2' : 'lg:justify-center justify-between gap-2'
            }`}
          >
            <BrandLogo variant="dark" size="sm" showWordmark={isSidebarExpanded} />
            <button
              type="button"
              onClick={() => {
                setSidebarPinned((prev) => !prev);
                setSidebarHovered(false);
              }}
              title={sidebarPinned ? 'Enable Auto-Hide (Icons)' : 'Pin Sidebar Open'}
              aria-label={sidebarPinned ? 'Enable Auto-Hide (Icons)' : 'Pin Sidebar Open'}
              className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white/10 hover:bg-white/20 text-[#E9D3B3] hover:text-white text-[10px] font-semibold transition-colors cursor-pointer shrink-0 ${
                !isSidebarExpanded ? 'lg:hidden' : ''
              }`}
            >
              {sidebarPinned ? (
                <>
                  <PanelLeftClose className="w-3.5 h-3.5 text-[#C49A65]" />
                  <span>Auto-Hide</span>
                </>
              ) : (
                <>
                  <PanelLeftOpen className="w-3.5 h-3.5 text-[#C49A65]" />
                  <span>Pin</span>
                </>
              )}
            </button>
          </div>

          {!isSidebarExpanded && (
            <div className="hidden lg:flex justify-center mt-3">
              <button
                type="button"
                onClick={() => setSidebarPinned(true)}
                title="Pin Sidebar Open"
                aria-label="Pin Sidebar Open"
                className="p-2 rounded-lg bg-white/10 hover:bg-white/20 text-[#C49A65] transition-colors cursor-pointer"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
            </div>
          )}

          {isSidebarExpanded && (
            <p className="mt-4 px-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#C49A65]">
              Admin Panel V2 · Turso
            </p>
          )}

          <nav className="mt-2.5 flex lg:flex-col gap-1 overflow-x-auto lg:overflow-visible no-scrollbar">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  title={item.label}
                  aria-label={item.label}
                  onClick={() => {
                    setSection(item.id);
                    if (!sidebarPinned) setSidebarHovered(false);
                  }}
                  className={`flex items-center rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    isSidebarExpanded
                      ? 'gap-3 px-3.5 py-2'
                      : 'lg:justify-center lg:px-0 lg:py-2 gap-2 px-3 py-2'
                  } ${
                    active
                      ? 'bg-[#C49A65] hover:bg-[#d3aa74] text-[#211A14] font-semibold shadow-sm'
                      : 'text-white/75 hover:bg-white/10 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  {isSidebarExpanded && <span>{item.label}</span>}
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-3 lg:mt-4 space-y-2 pt-3 border-t border-white/10">
          <button
            type="button"
            title={`Sign Out (${adminUser})`}
            aria-label={`Sign Out (${adminUser})`}
            onClick={logoutAdmin}
            className={`w-full inline-flex items-center justify-center rounded-xl bg-white/10 text-white hover:bg-white/20 text-xs font-semibold cursor-pointer ${
              isSidebarExpanded ? 'gap-2 px-4 py-2.5' : 'p-2.5'
            }`}
          >
            <LogOut className="w-4 h-4 text-[#C49A65] shrink-0" />
            {isSidebarExpanded && <span>Sign Out ({adminUser})</span>}
          </button>
          <button
            type="button"
            title="Back to Website"
            aria-label="Back to Website"
            onClick={onExit}
            className={`w-full inline-flex items-center justify-center rounded-xl border border-white/20 text-white/80 hover:bg-white/10 text-xs font-semibold cursor-pointer ${
              isSidebarExpanded ? 'gap-2 px-4 py-2.5' : 'p-2.5'
            }`}
          >
            <ArrowLeft className="w-4 h-4 shrink-0" />
            {isSidebarExpanded && <span>Back to Website</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0 p-5 sm:p-8 overflow-y-auto lg:h-screen">
        {/* 1. DASHBOARD */}
        {section === 'dashboard' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display font-bold text-2xl sm:text-3xl text-[#211A14]">
                  Operations Dashboard
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Live Turso metrics across enquiries, workflow approvals, quotations, and confirmed bookings.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold ${
                    dashLoading
                      ? 'bg-[#E9D3B3]/60 text-[#493323]'
                      : 'bg-emerald-100 text-emerald-800'
                  }`}
                >
                  {dashLoading ? 'Syncing...' : 'Live Auto-Fetch'}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    const today = new Date().toISOString().slice(0, 10);
                    setDashFrom(today);
                    setDashTo(today);
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E2D6C3] bg-white hover:bg-[#FAF6F0] font-medium cursor-pointer"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const end = new Date();
                    const start = new Date();
                    start.setDate(end.getDate() - 7);
                    setDashFrom(start.toISOString().slice(0, 10));
                    setDashTo(end.toISOString().slice(0, 10));
                  }}
                  className="px-2.5 py-1.5 rounded-lg border border-[#E2D6C3] bg-white hover:bg-[#FAF6F0] font-medium cursor-pointer"
                >
                  7 Days
                </button>
                <input
                  type="date"
                  value={dashFrom}
                  onChange={(e) => setDashFrom(e.target.value)}
                  className="rounded-xl bg-white border border-[#E2D6C3] px-3 py-2"
                />
                <span className="text-slate-400">to</span>
                <input
                  type="date"
                  value={dashTo}
                  onChange={(e) => setDashTo(e.target.value)}
                  className="rounded-xl bg-white border border-[#E2D6C3] px-3 py-2"
                />
                {(dashFrom || dashTo) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDashFrom('');
                      setDashTo('');
                    }}
                    className="px-3 py-2 rounded-xl border border-[#E2D6C3] bg-white cursor-pointer"
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            {dashData && (
              <>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
                  {[
                    { label: 'Total Enquiries', value: dashData.stats.totalEnquiries },
                    { label: 'New Enquiries', value: dashData.stats.newEnquiries },
                    { label: 'Approved', value: dashData.stats.approvedEnquiries ?? 0, accent: 'text-emerald-700' },
                    { label: 'Quotations Sent', value: dashData.stats.quotationsSent },
                    { label: 'Confirmed Bookings', value: dashData.stats.confirmedBookings, accent: 'text-[#10B981]' },
                    { label: 'Cancelled Bookings', value: dashData.stats.cancelledBookings, accent: 'text-red-600' },
                    { label: 'Total Customers', value: dashData.stats.totalCustomers },
                    { label: 'Available Vehicles', value: dashData.stats.availableVehicles },
                  ].map((stat) => (
                    <div key={stat.label} className="bg-white rounded-2xl border border-[#E2D6C3] p-5 shadow-sm">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                        {stat.label}
                      </span>
                      <p className={`font-display font-bold text-3xl mt-2 ${stat.accent || 'text-[#211A14]'}`}>
                        {stat.value}
                      </p>
                    </div>
                  ))}
                </div>

                <div className="bg-white rounded-2xl border border-[#E2D6C3] p-5 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="text-xs font-semibold text-slate-500 uppercase tracking-wider">
                      Enquiry Conversion Rate
                    </p>
                    <p className="font-display font-bold text-2xl text-[#211A14] mt-1">
                      {dashData.stats.conversionRate}%
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSection('bookings')}
                    className="px-4 py-2.5 rounded-xl bg-[#C49A65] hover:bg-[#d3aa74] text-[#211A14] text-xs font-semibold cursor-pointer"
                  >
                    Open Booking Management
                  </button>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                  <div className="bg-white rounded-2xl border border-[#E2D6C3] p-5 space-y-3">
                    <h2 className="font-display font-bold text-base">Recent Enquiries</h2>
                    {dashData.recentEnquiries.length === 0 ? (
                      <p className="text-xs text-slate-500">No enquiries recorded yet.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {dashData.recentEnquiries.map((e) => (
                          <div
                            key={e.id}
                            onClick={() => setSelectedEnquiryId(e.id)}
                            className="p-3 rounded-xl bg-[#FAF6F0] border border-[#E2D6C3] flex items-center justify-between gap-3 cursor-pointer hover:border-[#C49A65]/40"
                          >
                            <div className="min-w-0">
                              <p className="text-xs font-bold text-[#211A14] truncate">
                                {e.id} · {e.customerName}
                              </p>
                              <p className="text-[11px] text-slate-500 truncate">
                                {e.pickupCity || e.pickupLocation || 'TBD'} → {e.dropLocation || 'TBD'}
                              </p>
                            </div>
                            <span className={statusBadge(e.status)}>{e.status}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="bg-white rounded-2xl border border-[#E2D6C3] p-5 space-y-3">
                    <h2 className="font-display font-bold text-base">Recent Confirmed Bookings</h2>
                    {dashData.recentBookings.length === 0 ? (
                      <p className="text-xs text-slate-500">No confirmed bookings yet.</p>
                    ) : (
                      <div className="space-y-2.5">
                        {dashData.recentBookings.map((b) => (
                          <div
                            key={b.id}
                            className="p-3 rounded-xl bg-[#FAF6F0] border border-[#E2D6C3] flex items-center justify-between gap-3 text-xs"
                          >
                            <div>
                              <p className="font-bold text-[#211A14]">
                                {b.bookingCode} · {b.customerName}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {b.pickupCity} · {b.vehicleCategory} · ₹{b.finalAmount.toLocaleString('en-IN')}
                              </p>
                            </div>
                            <span className={statusBadge(b.status)}>{b.status}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* 2. BOOKING MANAGEMENT */}
        {section === 'bookings' && (
          <div className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display font-bold text-2xl text-[#211A14]">
                  Booking Management
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Manage enquiries, update workflow status, assign drivers/vendors, calculate city rates, and handle billing.
                </p>
              </div>
              <div className="flex items-center gap-2.5">
                <button
                  type="button"
                  onClick={() => exportEnquiriesToCsv(enquiries as unknown as Array<Record<string, unknown>>)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border border-[#E2D6C3] bg-white text-xs font-semibold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>Export CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => setAddEnquiryOpen(true)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#C49A65] hover:bg-[#d3aa74] text-[#211A14] text-xs font-semibold cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add Enquiry</span>
                </button>
              </div>
            </div>

            {/* Sub-navigation Tabs */}
            <div className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl bg-white border border-[#E2D6C3] w-fit">
              {(
                [
                  ['all', 'All Enquiries'],
                  ['new', 'New Enquiries'],
                  ['approved', 'Approved'],
                  ['quotations', 'Quotations'],
                  ['confirmed', 'Confirmed Bookings'],
                  ['rejected', 'Rejected'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => {
                    setBookingSubTab(id);
                    setEnqPage(1);
                  }}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                    bookingSubTab === id
                      ? 'bg-[#211A14] text-white'
                      : 'text-slate-600 hover:bg-slate-100'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {bookingSubTab === 'quotations' ? (
              <QuotationsView settings={settings} onRefreshDashboard={loadDashboard} />
            ) : bookingSubTab === 'confirmed' ? (
              <div className="bg-white rounded-2xl border border-[#E2D6C3] overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-[#FAF6F0] border-b border-[#E2D6C3] text-slate-500 uppercase text-[10px]">
                      <tr>
                        <th className="px-4 py-3">Booking ID</th>
                        <th className="px-4 py-3">Enquiry ID</th>
                        <th className="px-4 py-3">Customer</th>
                        <th className="px-4 py-3">City & Route</th>
                        <th className="px-4 py-3">Travel Date</th>
                        <th className="px-4 py-3">Vehicle & Service</th>
                        <th className="px-4 py-3">Amount</th>
                        <th className="px-4 py-3">Status</th>
                        <th className="px-4 py-3 text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2D6C3]">
                      {confirmedBookings.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                            No confirmed bookings yet.
                          </td>
                        </tr>
                      ) : (
                        confirmedBookings.map((cb) => (
                          <tr key={cb.id}>
                            <td className="px-4 py-3 font-bold text-[#211A14]">{cb.bookingCode}</td>
                            <td className="px-4 py-3 text-slate-600">{cb.enquiryId}</td>
                            <td className="px-4 py-3">
                              <p className="font-semibold">{cb.customerName}</p>
                              <p className="text-slate-500">{cb.customerMobile}</p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-semibold">{cb.pickupCity}</p>
                              <p className="text-slate-500">
                                {cb.pickupLocation} → {cb.dropLocation}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              {cb.pickupDate} · {cb.pickupTime}
                            </td>
                            <td className="px-4 py-3">
                              {cb.vehicleName} ({cb.serviceType})
                            </td>
                            <td className="px-4 py-3 font-bold text-emerald-700">
                              ₹{cb.finalAmount.toLocaleString('en-IN')}
                            </td>
                            <td className="px-4 py-3">
                              <span className={statusBadge(cb.status)}>{cb.status}</span>
                            </td>
                            <td className="px-4 py-3 text-right">
                              {cb.status === 'Confirmed' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCancelBookingTarget(cb);
                                    setCancelReason('');
                                  }}
                                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-red-200 text-red-700 hover:bg-red-50 cursor-pointer"
                                >
                                  <XCircle className="w-3.5 h-3.5" /> Cancel
                                </button>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <>
                {/* Filter Bar */}
                <div className="bg-white rounded-2xl border border-[#E2D6C3] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3 text-xs">
                  <div className="relative lg:col-span-2">
                    <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={enqSearch}
                      onChange={(e) => {
                        setEnqSearch(e.target.value);
                        setEnqPage(1);
                      }}
                      placeholder="Search ID, name, mobile, email, location..."
                      className="w-full rounded-xl border border-[#E2D6C3] pl-9 pr-3 py-2"
                    />
                  </div>
                  <select
                    value={enqCity}
                    onChange={(e) => {
                      setEnqCity(e.target.value);
                      setEnqPage(1);
                    }}
                    className="rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
                  >
                    <option value="">All Cities</option>
                    {cities.map((c) => (
                      <option key={c.id} value={c.cityName}>
                        {c.cityName}
                      </option>
                    ))}
                  </select>
                  <select
                    value={enqVehicle}
                    onChange={(e) => {
                      setEnqVehicle(e.target.value);
                      setEnqPage(1);
                    }}
                    className="rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
                  >
                    <option value="">All Vehicles (Excel)</option>
                    <option value="Sedan">SEDAN</option>
                    <option value="Innova Crysta">INNOVA CRYSTA</option>
                    {vehicles.map((v) => (
                      <option key={v.id} value={v.id}>
                        {v.name}
                      </option>
                    ))}
                  </select>
                  <select
                    value={enqService}
                    onChange={(e) => {
                      setEnqService(e.target.value);
                      setEnqPage(1);
                    }}
                    className="rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
                  >
                    <option value="">All Services (Excel)</option>
                    <option value="Transfer">TRANSFER</option>
                    <option value="Transfer 08/80">08/80</option>
                    <option value="Point to Point">POINT TO POINT</option>
                  </select>
                  <select
                    value={enqStatus}
                    onChange={(e) => {
                      setEnqStatus(e.target.value);
                      setEnqPage(1);
                    }}
                    className="rounded-xl border border-[#E2D6C3] px-3 py-2 bg-white"
                  >
                    <option value="">All Statuses</option>
                    {[
                      'New',
                      'Contacted',
                      'Clarification / Pending Confirmation',
                      'Approved',
                      'Rejected',
                    ].map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                  <div className="flex gap-2">
                    <input
                      type="date"
                      value={enqFrom}
                      onChange={(e) => setEnqFrom(e.target.value)}
                      className="w-full rounded-xl border border-[#E2D6C3] px-2 py-2"
                      title="Travel Date From"
                    />
                    <input
                      type="date"
                      value={enqTo}
                      onChange={(e) => setEnqTo(e.target.value)}
                      className="w-full rounded-xl border border-[#E2D6C3] px-2 py-2"
                      title="Travel Date To"
                    />
                  </div>
                </div>

                {/* Enquiry Table */}
                <div className="bg-white rounded-2xl border border-[#E2D6C3] overflow-hidden shadow-sm">
                  <div className="overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="bg-[#FAF6F0] border-b border-[#E2D6C3] text-slate-500 uppercase text-[10px]">
                        <tr>
                          <th className="px-4 py-3">Enquiry ID</th>
                          <th
                            className="px-4 py-3 cursor-pointer"
                            onClick={() => {
                              setEnqSortBy('customerName');
                              setEnqSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                            }}
                          >
                            Customer
                          </th>
                          <th className="px-4 py-3">Pickup City & Route</th>
                          <th
                            className="px-4 py-3 cursor-pointer"
                            onClick={() => {
                              setEnqSortBy('pickupDate');
                              setEnqSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
                            }}
                          >
                            Pickup Date & Time
                          </th>
                          <th className="px-4 py-3">Vehicle & Service</th>
                          <th className="px-4 py-3">Est. Amount</th>
                          <th className="px-4 py-3">Status</th>
                          <th className="px-4 py-3">Created</th>
                          <th className="px-4 py-3 text-right">Actions</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#E2D6C3]">
                        {enquiries.length === 0 ? (
                          <tr>
                            <td colSpan={9} className="px-4 py-10 text-center text-slate-400">
                              No enquiries match the current filters.
                            </td>
                          </tr>
                        ) : (
                          (enqService
                            ? enquiries.filter(
                                (item) =>
                                  (item.serviceType || item.packageTitle || '')
                                    .toLowerCase()
                                    .includes(enqService.toLowerCase()) ||
                                  (enqService === 'Transfer 08/80' &&
                                    (item.packageTitle || '').includes('8 HRS'))
                              )
                            : enquiries
                          ).map((e) => (
                            <tr key={e.id} className="hover:bg-[#FAF6F0]">
                              <td className="px-4 py-3 font-bold text-[#211A14] whitespace-nowrap">
                                {e.id}
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-semibold text-[#211A14]">{e.customerName}</p>
                                <p className="text-slate-500">{e.customerMobile}</p>
                                {e.customerEmail && (
                                  <p className="text-[11px] text-slate-400">{e.customerEmail}</p>
                                )}
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-semibold text-[#211A14]">
                                  {resolveCityFromLocations(
                                    e.pickupCity,
                                    e.pickupLocation,
                                    e.dropLocation,
                                    cities
                                  )?.cityName || 'Unmapped'}
                                </p>
                                <p className="text-slate-500">
                                  {e.pickupLocation || 'TBD'} → {e.dropLocation || 'TBD'}
                                </p>
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <p>{e.pickupDate || 'Flexible'}</p>
                                <p className="text-slate-500">{e.pickupTime || '—'}</p>
                              </td>
                              <td className="px-4 py-3">
                                <p className="font-medium">{e.assignedVehicleModel || e.vehicleCategory || e.vehicleName}</p>
                                <p className="text-slate-500">{e.serviceType || e.packageTitle}</p>
                                {e.driverName && (
                                  <p className="text-[11px] text-emerald-700 font-semibold mt-0.5">
                                    {e.assignmentType || 'Assigned'}: {e.driverName} · {e.carRegistrationNumber}
                                  </p>
                                )}
                              </td>
                              <td className="px-4 py-3 font-bold text-emerald-700 whitespace-nowrap">
                                {e.finalQuotation
                                  ? `₹${e.finalQuotation.toLocaleString('en-IN')}`
                                  : e.estimatedAmount
                                  ? `₹${e.estimatedAmount.toLocaleString('en-IN')}`
                                  : '—'}
                              </td>
                              <td className="px-4 py-3 whitespace-nowrap">
                                <span className={statusBadge(e.status)}>
                                  {e.status}
                                </span>
                              </td>
                              <td className="px-4 py-3 text-slate-500 whitespace-nowrap">
                                {e.createdAt.slice(0, 10)}
                              </td>
                              <td className="px-4 py-3 text-right whitespace-nowrap">
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedEnquiryInitialTab('workflow');
                                    setSelectedEnquiryId(e.id);
                                  }}
                                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[#211A14] text-white font-semibold cursor-pointer"
                                >
                                  <Calculator className="w-3.5 h-3.5 text-[#C49A65]" />
                                  <span>Select Rate / Manage</span>
                                </button>
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>

                  {/* Pagination */}
                  <div className="px-4 py-3 bg-[#FAF6F0] border-t border-[#E2D6C3] flex items-center justify-between text-xs">
                    <span className="text-slate-500">
                      Showing {enquiries.length} of {enquiriesTotal} enquiries
                    </span>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={enqPage <= 1}
                        onClick={() => setEnqPage((p) => p - 1)}
                        className="px-3 py-1 rounded-lg border border-[#E2D6C3] bg-white disabled:opacity-40 cursor-pointer"
                      >
                        Prev
                      </button>
                      <button
                        type="button"
                        disabled={enqPage * 15 >= enquiriesTotal}
                        onClick={() => setEnqPage((p) => p + 1)}
                        className="px-3 py-1 rounded-lg border border-[#E2D6C3] bg-white disabled:opacity-40 cursor-pointer"
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        )}

        {/* 3. CUSTOMERS */}
        {section === 'customers' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display font-bold text-2xl text-[#211A14]">Customers</h1>
              <p className="text-xs text-slate-500 mt-1">
                Deduplicated customer profiles matched by normalized mobile number.
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2D6C3] overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF6F0] border-b border-[#E2D6C3] text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Mobile</th>
                      <th className="px-4 py-3">Email</th>
                      <th className="px-4 py-3">Enquiries</th>
                      <th className="px-4 py-3">Confirmed</th>
                      <th className="px-4 py-3">Last Travel Date</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2D6C3]">
                    {customers.map((c) => (
                      <tr key={c.id}>
                        <td className="px-4 py-3 font-bold text-[#211A14]">{c.name}</td>
                        <td className="px-4 py-3">{c.mobile}</td>
                        <td className="px-4 py-3 text-slate-500">{c.email || '—'}</td>
                        <td className="px-4 py-3 font-semibold">{c.totalEnquiries}</td>
                        <td className="px-4 py-3 font-semibold text-emerald-700">
                          {c.confirmedBookings}
                        </td>
                        <td className="px-4 py-3 text-slate-500">{c.lastTravelDate || '—'}</td>
                        <td className="px-4 py-3 text-right">
                          <button
                            type="button"
                            onClick={() => setEditingCustomer(c)}
                            className="px-3 py-1 rounded-lg border border-[#E2D6C3] hover:bg-slate-50 cursor-pointer"
                          >
                            Edit / Notes
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 4. VEHICLE MANAGEMENT */}
        {section === 'vehicles' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-4">
              <h1 className="font-display font-bold text-2xl text-[#211A14]">Vehicle Management</h1>
              <button
                type="button"
                onClick={() => setShowAddVehicle(true)}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-[#211A14] text-white text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#C49A65]" />
                <span>Add Vehicle</span>
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {vehicles.map((v) => (
                <div
                  key={v.id}
                  className="bg-white rounded-2xl border border-[#E2D6C3] p-4 flex gap-4 items-center shadow-sm"
                >
                  <img src={v.image} alt={v.name} className="w-28 h-20 rounded-xl object-cover shrink-0" />
                  <div className="flex-1 min-w-0">
                    <span className="text-[10px] uppercase tracking-widest font-semibold text-[#C49A65]">
                      {v.category}
                    </span>
                    <h3 className="font-display font-bold text-base truncate">{v.name}</h3>
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => setEditingVehicle(v)}
                        className="px-3 py-1 rounded-lg bg-[#211A14] text-white text-xs cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => updateVehicle({ ...v, active: !v.active })}
                        className="px-3 py-1 rounded-lg border border-[#E2D6C3] text-xs cursor-pointer"
                      >
                        {v.active ? 'Hide' : 'Show'}
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeleteVehicleTarget(v)}
                        className="p-1.5 rounded-lg text-red-700 hover:bg-red-50 cursor-pointer"
                        title="Delete vehicle"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. RATE MANAGEMENT */}
        {section === 'rates' && <RateManagementView />}

        {/* 6. REPORTS & ANALYTICS */}
        {section === 'reports' && (
          <div className="space-y-6">
            <div>
              <h1 className="font-display font-bold text-2xl text-[#211A14]">
                Reports & Analytics
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Real-time breakdowns from Turso. No fabricated revenue or payment records.
              </p>
            </div>
            {reports && (
              <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                <div className="bg-white rounded-2xl border border-[#E2D6C3] p-5 space-y-2 text-xs">
                  <h3 className="font-bold text-sm">Enquiries by Status</h3>
                  {Object.entries(reports.byStatus).map(([k, v]) => (
                    <div key={k} className="flex justify-between py-1 border-b border-slate-100">
                      <span>{k}</span>
                      <strong>{v}</strong>
                    </div>
                  ))}
                </div>
                <div className="bg-white rounded-2xl border border-[#E2D6C3] p-5 space-y-2 text-xs">
                  <h3 className="font-bold text-sm">Enquiries by City</h3>
                  {Object.entries(reports.byCity).map(([k, v]) => (
                    <div key={k} className="flex justify-between py-1 border-b border-slate-100">
                      <span>{k}</span>
                      <strong>{v}</strong>
                    </div>
                  ))}
                </div>
                <div className="bg-white rounded-2xl border border-[#E2D6C3] p-5 space-y-2 text-xs">
                  <h3 className="font-bold text-sm">Enquiries by Vehicle</h3>
                  {Object.entries(reports.byVehicle).map(([k, v]) => (
                    <div key={k} className="flex justify-between py-1 border-b border-slate-100">
                      <span>{k}</span>
                      <strong>{v}</strong>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* 2B. BILLING & DRIVER DUTY SLIPS */}
        {section === 'billing' && (
          <div className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div>
                <h1 className="font-display font-bold text-2xl text-[#211A14]">
                  Billing & Driver Duty Slips
                </h1>
                <p className="text-xs text-slate-500 mt-1">
                  Input Driver Duty Slip first, then proceed directly to Trip Billing & Invoice.
                </p>
              </div>
              <div className="relative w-full sm:w-72">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="Search booking ID, customer, vehicle..."
                  value={billingSearch}
                  onChange={(e) => setBillingSearch(e.target.value)}
                  className="w-full rounded-xl border border-[#E2D6C3] bg-white pl-9 pr-3 py-2 text-xs"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
              <div className="bg-white rounded-2xl border border-[#E2D6C3] p-4 shadow-sm">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Total Billed
                </span>
                <p className="font-display font-bold text-2xl text-[#211A14] mt-1">
                  ₹
                  {billingItems
                    .reduce((acc, item) => acc + Number(item.billing?.totalAmount || 0), 0)
                    .toLocaleString('en-IN')}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#E2D6C3] p-4 shadow-sm">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Collected
                </span>
                <p className="font-display font-bold text-2xl text-emerald-700 mt-1">
                  ₹
                  {billingItems
                    .reduce((acc, item) => acc + Number(item.billing?.paidAmount || 0), 0)
                    .toLocaleString('en-IN')}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#E2D6C3] p-4 shadow-sm">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Pending Balance
                </span>
                <p className="font-display font-bold text-2xl text-amber-700 mt-1">
                  ₹
                  {billingItems
                    .reduce(
                      (acc, item) =>
                        acc +
                        Math.max(
                          0,
                          Number(item.billing?.totalAmount || 0) -
                            Number(item.billing?.paidAmount || 0)
                        ),
                      0
                    )
                    .toLocaleString('en-IN')}
                </p>
              </div>
              <div className="bg-white rounded-2xl border border-[#E2D6C3] p-4 shadow-sm">
                <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Duty Slips Logged
                </span>
                <p className="font-display font-bold text-2xl text-[#211A14] mt-1">
                  {billingItems.reduce((acc, item) => acc + Number(item.dutySlipCount || 0), 0)}
                </p>
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-[#E2D6C3] overflow-hidden shadow-sm">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF6F0] border-b border-[#E2D6C3] text-slate-500 uppercase text-[10px]">
                    <tr>
                      <th className="px-4 py-3">Booking ID</th>
                      <th className="px-4 py-3">Customer</th>
                      <th className="px-4 py-3">Driver & Vehicle</th>
                      <th className="px-4 py-3">Duty Slips</th>
                      <th className="px-4 py-3">Invoice & Total</th>
                      <th className="px-4 py-3">Payment Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E2D6C3]">
                    {billingLoading ? (
                      <tr>
                        <td colSpan={7} className="px-4 py-10 text-center text-slate-400">
                          Loading billing records...
                        </td>
                      </tr>
                    ) : (
                      billingItems
                        .filter((item) => {
                          const q = billingSearch.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            item.id.toLowerCase().includes(q) ||
                            item.customerName.toLowerCase().includes(q) ||
                            (item.driverName || '').toLowerCase().includes(q) ||
                            (item.carRegistrationNumber || '').toLowerCase().includes(q) ||
                            (item.billing?.invoiceNumber || '').toLowerCase().includes(q)
                          );
                        })
                        .map((item) => (
                          <tr key={item.id} className="hover:bg-[#FAF6F0]">
                            <td className="px-4 py-3 font-bold text-[#211A14] whitespace-nowrap">
                              {item.id}
                              <p className="text-[11px] font-normal text-slate-500">
                                {item.pickupDate || 'Flexible'}
                              </p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-semibold text-[#211A14]">{item.customerName}</p>
                              <p className="text-slate-500">{item.customerMobile}</p>
                            </td>
                            <td className="px-4 py-3">
                              <p className="font-medium">
                                {item.assignedVehicleModel || item.vehicleName}
                              </p>
                              {item.driverName ? (
                                <p className="text-[11px] text-emerald-700 font-semibold">
                                  {item.driverName} · {item.carRegistrationNumber}
                                </p>
                              ) : (
                                <p className="text-[11px] text-slate-400">Driver not assigned</p>
                              )}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span className="font-semibold text-[#211A14]">
                                {item.dutySlipCount} slip(s)
                              </span>
                              {item.dutyTotalKm > 0 && (
                                <p className="text-[11px] text-slate-500">{item.dutyTotalKm} km</p>
                              )}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              {item.billing ? (
                                <>
                                  <p className="font-bold text-emerald-700">
                                    ₹{item.billing.totalAmount.toLocaleString('en-IN')}
                                  </p>
                                  <p className="text-[11px] text-slate-500">
                                    {item.billing.invoiceNumber}
                                  </p>
                                </>
                              ) : (
                                <span className="text-slate-400">Not billed</span>
                              )}
                            </td>
                            <td className="px-4 py-3 whitespace-nowrap">
                              <span
                                className={`px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
                                  item.billing?.paymentStatus === 'Paid'
                                    ? 'bg-emerald-100 text-emerald-800'
                                    : item.billing?.paymentStatus === 'Partial'
                                    ? 'bg-amber-100 text-amber-800'
                                    : 'bg-slate-100 text-slate-700'
                                }`}
                              >
                                {item.billing?.paymentStatus || 'Pending'}
                              </span>
                            </td>
                            <td className="px-4 py-3 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedEnquiryInitialTab('billing');
                                  setSelectedEnquiryId(item.id);
                                }}
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#C49A65] hover:bg-[#d3aa74] text-[#211A14] font-semibold cursor-pointer"
                              >
                                <Receipt className="w-3.5 h-3.5" />
                                <span>Duty Slip → Billing</span>
                              </button>
                            </td>
                          </tr>
                        ))
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}

        {/* 7. NOTIFICATIONS (CONTACT ENQUIRIES) */}
        {section === 'notifications' && (
          <div className="space-y-6">
            <h1 className="font-display font-bold text-2xl text-[#211A14]">
              Contact Enquiries & Notifications
            </h1>
            {contactEnquiries.length === 0 ? (
              <div className="bg-white rounded-2xl border border-[#E2D6C3] p-8 text-center text-xs text-slate-500">
                No contact enquiries submitted yet.
              </div>
            ) : (
              <div className="space-y-3">
                {contactEnquiries.map((c) => (
                  <div
                    key={c.id}
                    className="bg-white rounded-2xl border border-[#E2D6C3] p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-xs"
                  >
                    <div className="space-y-1">
                      <span className="font-bold text-sm">{c.id}</span>
                      <p className="font-semibold text-slate-800">
                        {c.name} · {c.mobile} {c.email && `· ${c.email}`}
                      </p>
                      <p className="text-slate-500">{c.message}</p>
                    </div>
                    <select
                      value={c.status}
                      onChange={(e) => updateContactStatus(c.id, e.target.value as EnquiryStatus)}
                      className="rounded-xl bg-white border border-[#E2D6C3] px-3 py-2 font-semibold"
                    >
                      {CONTACT_STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 8. SETTINGS */}
        {section === 'settings' && (
          <div className="space-y-8 max-w-3xl">
            <div>
              <h1 className="font-display font-bold text-2xl text-[#211A14]">
                Brand & Website Settings
              </h1>
              <p className="text-xs text-slate-500 mt-1">
                Manage CARINN SERVICES contact details, Mission & Vision statements, and Duty Packages.
              </p>
            </div>

            <form
              onSubmit={async (e) => {
                e.preventDefault();
                await updateSettings(settingsDraft);
                setSettingsSaved(true);
                setTimeout(() => setSettingsSaved(false), 2500);
              }}
              className="bg-white rounded-2xl border border-[#E2D6C3] p-6 space-y-4 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {(
                  [
                    ['brandName', 'Brand Name'],
                    ['tagline', 'Tagline'],
                    ['phone', 'Phone Number'],
                    ['whatsappNumber', 'WhatsApp Number (91...)'],
                    ['primaryEmail', 'Primary Email'],
                    ['secondaryEmail', 'Secondary Email'],
                    ['coverage', 'Service Coverage'],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key} className="block">
                    <span className="font-semibold text-slate-700 block mb-1">{label}</span>
                    <input
                      type="text"
                      value={settingsDraft[key] || ''}
                      onChange={(e) => setSettingsDraft((p) => ({ ...p, [key]: e.target.value }))}
                      className="w-full rounded-xl border border-[#E2D6C3] px-3.5 py-2.5 text-sm"
                    />
                  </label>
                ))}
              </div>

              <label className="block">
                <span className="font-semibold text-slate-700 block mb-1">Mission Statement</span>
                <textarea
                  rows={2}
                  value={settingsDraft.mission || ''}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, mission: e.target.value }))}
                  className="w-full rounded-xl border border-[#E2D6C3] px-3.5 py-2.5 text-sm"
                />
              </label>

              <label className="block">
                <span className="font-semibold text-slate-700 block mb-1">Vision Statement</span>
                <textarea
                  rows={2}
                  value={settingsDraft.vision || ''}
                  onChange={(e) => setSettingsDraft((p) => ({ ...p, vision: e.target.value }))}
                  className="w-full rounded-xl border border-[#E2D6C3] px-3.5 py-2.5 text-sm"
                />
              </label>

              <div className="flex items-center gap-4">
                <button
                  type="submit"
                  className="px-6 py-2.5 rounded-xl bg-[#211A14] text-white text-xs font-semibold cursor-pointer"
                >
                  Save Settings
                </button>
                {settingsSaved && (
                  <span className="text-emerald-700 font-semibold flex items-center gap-1">
                    <CheckCircle2 className="w-4 h-4" /> Saved!
                  </span>
                )}
              </div>
            </form>

            <div className="bg-white rounded-2xl border border-[#E2D6C3] p-6 space-y-3">
              <h2 className="font-display font-bold text-base">Duty Packages</h2>
              {packages.map((pkg) => (
                <div key={pkg.id} className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                  <input
                    type="text"
                    value={pkg.title}
                    onChange={(e) => updatePackage({ ...pkg, title: e.target.value })}
                    className="rounded-xl border border-[#E2D6C3] px-3 py-2 font-semibold"
                  />
                  <input
                    type="text"
                    value={pkg.description}
                    onChange={(e) => updatePackage({ ...pkg, description: e.target.value })}
                    className="rounded-xl border border-[#E2D6C3] px-3 py-2"
                  />
                  <input
                    type="text"
                    value={pkg.pricingLabel}
                    onChange={(e) => updatePackage({ ...pkg, pricingLabel: e.target.value })}
                    className="rounded-xl border border-[#E2D6C3] px-3 py-2"
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </main>

      {/* MODALS */}
      <EnquiryDetailModal
        enquiryId={selectedEnquiryId}
        fallbackEnquiry={
          enquiries.find((e) => e.id === selectedEnquiryId) ||
          billingItems.find((e) => e.id === selectedEnquiryId) ||
          null
        }
        initialTab={selectedEnquiryInitialTab}
        cities={cities}
        onClose={() => setSelectedEnquiryId(null)}
        onUpdated={() => {
          loadDashboard();
          loadEnquiries();
          loadConfirmed();
          loadBillingOverview();
        }}
      />

      {/* Add Enquiry Modal */}
      <Modal
        open={addEnquiryOpen}
        onClose={() => setAddEnquiryOpen(false)}
        title="Add New Enquiry"
        size="md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await api.v2CreateEnquiry(newEnq);
            setAddEnquiryOpen(false);
            await loadEnquiries();
            await loadDashboard();
          }}
          className="space-y-3 text-xs"
        >
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              required
              placeholder="Customer Name *"
              value={newEnq.customerName}
              onChange={(e) => setNewEnq((p) => ({ ...p, customerName: e.target.value }))}
              className="rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
            />
            <input
              type="tel"
              required
              placeholder="Mobile Number *"
              value={newEnq.customerMobile}
              onChange={(e) => setNewEnq((p) => ({ ...p, customerMobile: e.target.value }))}
              className="rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
            />
          </div>
          <input
            type="email"
            placeholder="Email"
            value={newEnq.customerEmail}
            onChange={(e) => setNewEnq((p) => ({ ...p, customerEmail: e.target.value }))}
            className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
          />
          <div className="grid grid-cols-2 gap-3">
            <select
              value={newEnq.pickupCity}
              onChange={(e) => setNewEnq((p) => ({ ...p, pickupCity: e.target.value }))}
              className="rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm bg-white"
            >
              <option value="">Select Pickup City</option>
              {cities.map((c) => (
                <option key={c.id} value={c.cityName}>
                  {c.cityName}
                </option>
              ))}
            </select>
            <input
              type="date"
              value={newEnq.pickupDate}
              onChange={(e) => setNewEnq((p) => ({ ...p, pickupDate: e.target.value }))}
              className="rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
            />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <select
              value={newEnq.vehicleName}
              onChange={(e) => {
                const name = e.target.value;
                const lower = name.toLowerCase();
                const cat =
                  lower.includes('crysta') || lower.includes('innova') || lower.includes('ertiga') || lower.includes('suv')
                    ? 'Innova Crysta'
                    : 'Sedan';
                setNewEnq((p) => ({
                  ...p,
                  vehicleCategory: cat,
                  vehicleName: name,
                }));
              }}
              className="rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm bg-white"
            >
              <option value="Sedan">Sedan (Excel Rate)</option>
              <option value="Maruti Suzuki Dzire">Maruti Suzuki Dzire (Sedan)</option>
              <option value="Hyundai Verna">Hyundai Verna (Sedan)</option>
              <option value="Toyota Altis">Toyota Altis (Sedan)</option>
              <option value="Hyundai Aura">Hyundai Aura (Sedan)</option>
              <option value="Toyota Innova">Toyota Innova (SUV)</option>
              <option value="Maruti Ertiga">Maruti Ertiga (SUV)</option>
              <option value="Toyota Innova Crysta">Toyota Innova Crysta (SUV)</option>
            </select>
            <select
              value={newEnq.serviceType}
              onChange={(e) => setNewEnq((p) => ({ ...p, serviceType: e.target.value }))}
              className="rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm bg-white"
            >
              <option value="Transfer">TRANSFER</option>
              <option value="Transfer 08/80">08/80</option>
              <option value="Point to Point">POINT TO POINT</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              placeholder="Pickup Location"
              value={newEnq.pickupLocation}
              onChange={(e) => setNewEnq((p) => ({ ...p, pickupLocation: e.target.value }))}
              className="rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              placeholder="Drop Location"
              value={newEnq.dropLocation}
              onChange={(e) => setNewEnq((p) => ({ ...p, dropLocation: e.target.value }))}
              className="rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
            />
          </div>
          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-[#C49A65] hover:bg-[#d3aa74] text-[#211A14] font-semibold text-sm cursor-pointer"
          >
            Create Enquiry
          </button>
        </form>
      </Modal>

      {/* Cancel Confirmed Booking Confirmation */}
      <Modal
        open={Boolean(cancelBookingTarget)}
        onClose={() => setCancelBookingTarget(null)}
        title="Cancel Confirmed Booking"
        size="sm"
      >
        {cancelBookingTarget && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.v2CancelConfirmedBooking(cancelBookingTarget.id, cancelReason);
              setCancelBookingTarget(null);
              await loadConfirmed();
              await loadDashboard();
            }}
            className="space-y-4 text-xs"
          >
            <p className="text-slate-600">
              Cancel booking <strong>{cancelBookingTarget.bookingCode}</strong> for{' '}
              <strong>{cancelBookingTarget.customerName}</strong>?
            </p>
            <input
              type="text"
              required
              placeholder="Cancellation reason *"
              value={cancelReason}
              onChange={(e) => setCancelReason(e.target.value)}
              className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setCancelBookingTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#E2D6C3] font-semibold cursor-pointer"
              >
                Keep Booking
              </button>
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-red-600 text-white font-semibold cursor-pointer"
              >
                Confirm Cancel
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* Edit Customer Modal */}
      <Modal
        open={Boolean(editingCustomer)}
        onClose={() => setEditingCustomer(null)}
        title={editingCustomer ? `Customer: ${editingCustomer.name}` : 'Customer'}
        size="sm"
      >
        {editingCustomer && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await api.v2UpdateCustomer(editingCustomer.id, {
                name: editingCustomer.name,
                email: editingCustomer.email,
                notes: editingCustomer.notes,
              });
              setEditingCustomer(null);
              await loadCustomers();
            }}
            className="space-y-3 text-xs"
          >
            <input
              type="text"
              value={editingCustomer.name}
              onChange={(e) => setEditingCustomer({ ...editingCustomer, name: e.target.value })}
              className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
            />
            <input
              type="email"
              value={editingCustomer.email || ''}
              onChange={(e) => setEditingCustomer({ ...editingCustomer, email: e.target.value })}
              placeholder="Email"
              className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
            />
            <textarea
              rows={3}
              value={editingCustomer.notes || ''}
              onChange={(e) => setEditingCustomer({ ...editingCustomer, notes: e.target.value })}
              placeholder="Customer preferences / internal notes..."
              className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#211A14] text-white font-semibold text-sm cursor-pointer"
            >
              Save Customer
            </button>
          </form>
        )}
      </Modal>

      {/* Add Vehicle Modal */}
      <Modal
        open={showAddVehicle}
        onClose={() => setShowAddVehicle(false)}
        title="Add New Vehicle"
        size="md"
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            await addVehicle({
              ...newVehicleForm,
              highlights: [`${newVehicleForm.category} Class`, 'Chauffeur-Driven'],
              active: true,
            });
            setShowAddVehicle(false);
          }}
          className="space-y-3 text-xs"
        >
          <input
            type="text"
            required
            placeholder="Vehicle Name *"
            value={newVehicleForm.name}
            onChange={(e) => setNewVehicleForm((p) => ({ ...p, name: e.target.value }))}
            className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
          />
          <select
            value={newVehicleForm.category}
            onChange={(e) =>
              setNewVehicleForm((p) => ({ ...p, category: e.target.value as VehicleCategory }))
            }
            className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm bg-white"
          >
            <option value="Sedan">Sedan</option>
            <option value="SUV">SUV</option>
          </select>
          <input
            type="text"
            placeholder="Image path"
            value={newVehicleForm.image}
            onChange={(e) => setNewVehicleForm((p) => ({ ...p, image: e.target.value }))}
            className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
          />
          <textarea
            rows={2}
            placeholder="Summary"
            value={newVehicleForm.summary}
            onChange={(e) => setNewVehicleForm((p) => ({ ...p, summary: e.target.value }))}
            className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
          />
          <button
            type="submit"
            className="w-full py-2.5 rounded-xl bg-[#211A14] text-white font-semibold text-sm cursor-pointer"
          >
            Save Vehicle
          </button>
        </form>
      </Modal>

      {/* Edit Vehicle Modal */}
      <Modal
        open={Boolean(editingVehicle)}
        onClose={() => setEditingVehicle(null)}
        title="Edit Vehicle"
        size="md"
      >
        {editingVehicle && (
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              await updateVehicle(editingVehicle);
              setEditingVehicle(null);
            }}
            className="space-y-3 text-xs"
          >
            <input
              type="text"
              value={editingVehicle.name}
              onChange={(e) => setEditingVehicle({ ...editingVehicle, name: e.target.value })}
              className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
            />
            <input
              type="text"
              value={editingVehicle.image}
              onChange={(e) => setEditingVehicle({ ...editingVehicle, image: e.target.value })}
              className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
            />
            <textarea
              rows={3}
              value={editingVehicle.summary}
              onChange={(e) => setEditingVehicle({ ...editingVehicle, summary: e.target.value })}
              className="w-full rounded-xl border border-[#E2D6C3] px-3 py-2.5 text-sm"
            />
            <button
              type="submit"
              className="w-full py-2.5 rounded-xl bg-[#211A14] text-white font-semibold text-sm cursor-pointer"
            >
              Save Changes
            </button>
          </form>
        )}
      </Modal>

      {/* Delete Vehicle Confirmation */}
      <Modal
        open={Boolean(deleteVehicleTarget)}
        onClose={() => setDeleteVehicleTarget(null)}
        title="Delete Vehicle"
        size="sm"
      >
        {deleteVehicleTarget && (
          <div className="space-y-4 text-xs">
            <p className="text-slate-600">
              Remove <strong>{deleteVehicleTarget.name}</strong> from the fleet?
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setDeleteVehicleTarget(null)}
                className="px-4 py-2 rounded-xl border border-[#E2D6C3] font-semibold cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={async () => {
                  await deleteVehicle(deleteVehicleTarget.id);
                  setDeleteVehicleTarget(null);
                }}
                className="px-4 py-2 rounded-xl bg-red-600 text-white font-semibold cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
};

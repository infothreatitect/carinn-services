import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Car,
  ClipboardList,
  Layers,
  LayoutDashboard,
  Lock,
  LogOut,
  Mail,
  Package,
  Pencil,
  Plus,
  Settings,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import { useApp } from '../../context/AppContext';
import {
  BookingDraft,
  BookingEnquiry,
  EnquiryStatus,
  JourneyType,
  Vehicle,
  VehicleCategory,
} from '../../types';
import {
  BookingFieldErrors,
  VALID_JOURNEY_TYPES,
  validateAllBookingSteps,
} from '../../utils/bookingValidation';

type AdminSection =
  | 'dashboard'
  | 'bookings'
  | 'vehicles'
  | 'categories'
  | 'packages'
  | 'customers'
  | 'contacts'
  | 'settings';

const STATUS_OPTIONS: EnquiryStatus[] = [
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
    updateBookingStatus,
    updateBooking,
    updateContactStatus,
    addVehicle,
    updateVehicle,
    deleteVehicle,
    updatePackage,
    updateSettings,
  } = useApp();

  const [loginUsername, setLoginUsername] = useState('admin');
  const [loginPassword, setLoginPassword] = useState('');
  const [loginError, setLoginError] = useState('');
  const [loggingIn, setLoggingIn] = useState(false);

  const [section, setSection] = useState<AdminSection>('dashboard');
  const [editingVehicle, setEditingVehicle] = useState<Vehicle | null>(null);
  const [editingBooking, setEditingBooking] = useState<BookingEnquiry | null>(null);
  const [editBookingDraft, setEditBookingDraft] = useState<BookingDraft | null>(null);
  const [editBookingErrors, setEditBookingErrors] = useState<BookingFieldErrors>({});
  const [editBookingSaving, setEditBookingSaving] = useState(false);
  const [editBookingError, setEditBookingError] = useState('');
  const [bookingBanner, setBookingBanner] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [newVehicleForm, setNewVehicleForm] = useState({
    name: '',
    category: 'Sedan' as VehicleCategory,
    image: '/images/vehicles/dzire.png',
    passengerPlaceholder: 'Confirmed on Enquiry',
    luggagePlaceholder: 'Confirmed on Enquiry',
    summary: '',
  });
  const [showAddVehicle, setShowAddVehicle] = useState(false);

  const [settingsDraft, setSettingsDraft] = useState(settings);
  const [settingsSaved, setSettingsSaved] = useState(false);

  const customers = useMemo(() => {
    const map = new Map<
      string,
      { name: string; mobile: string; email: string; count: number; lastEnquiry: string }
    >();
    bookingEnquiries.forEach((b) => {
      const key = b.customerMobile || b.customerName;
      if (!key) return;
      const existing = map.get(key);
      if (existing) {
        existing.count += 1;
      } else {
        map.set(key, {
          name: b.customerName || 'Guest',
          mobile: b.customerMobile,
          email: b.customerEmail,
          count: 1,
          lastEnquiry: b.createdAt,
        });
      }
    });
    return Array.from(map.values());
  }, [bookingEnquiries]);

  const navItems: { id: AdminSection; label: string; icon: React.ElementType }[] = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'bookings', label: 'Booking Enquiries', icon: ClipboardList },
    { id: 'vehicles', label: 'Vehicle Management', icon: Car },
    { id: 'categories', label: 'Fleet Categories', icon: Layers },
    { id: 'packages', label: 'Duty Packages', icon: Package },
    { id: 'customers', label: 'Customers', icon: Users },
    { id: 'contacts', label: 'Contact Enquiries', icon: Mail },
    { id: 'settings', label: 'Website Settings', icon: Settings },
  ];

  const handleAddVehicle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newVehicleForm.name.trim()) return;
    await addVehicle({
      ...newVehicleForm,
      highlights: [`${newVehicleForm.category} Class`, 'Chauffeur-Driven'],
      active: true,
    });
    setNewVehicleForm({
      name: '',
      category: 'Sedan',
      image: '/images/vehicles/dzire.png',
      passengerPlaceholder: 'Confirmed on Enquiry',
      luggagePlaceholder: 'Confirmed on Enquiry',
      summary: '',
    });
    setShowAddVehicle(false);
  };

  if (!adminUser) {
    return (
      <div className="min-h-screen bg-[#FAF6F0] flex items-center justify-center p-4">
        <div className="w-full max-w-md glass-card-light rounded-3xl p-8 space-y-6">
          <div className="flex flex-col items-center text-center">
            <BrandLogo variant="light" size="md" showWordmark={false} />
            <h1 className="font-display font-bold text-2xl text-[#211A14] mt-4">
              Admin Concierge Sign In
            </h1>
            <p className="text-xs text-[#817466] mt-1">
              Sign in to manage fleet, packages, and live enquiries.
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
              <span className="text-xs font-semibold text-[#493323] block mb-1">Username</span>
              <input
                type="text"
                required
                value={loginUsername}
                onChange={(e) => setLoginUsername(e.target.value)}
                className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-4 py-3 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[#493323] block mb-1">Password</span>
              <input
                type="password"
                required
                value={loginPassword}
                onChange={(e) => setLoginPassword(e.target.value)}
                placeholder="Enter password"
                className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-4 py-3 text-sm"
              />
            </label>

            {loginError && (
              <p className="text-xs font-medium text-red-700 bg-red-50 px-3 py-2 rounded-lg">
                {loginError}
              </p>
            )}

            <button
              type="submit"
              disabled={loggingIn}
              className="gold-glow-btn w-full py-3.5 rounded-xl bg-[#211A14] text-[#FAF6F0] font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
            >
              <Lock className="w-4 h-4 text-[#C49A65]" />
              <span>{loggingIn ? 'Signing in...' : 'Sign In'}</span>
            </button>
          </form>

          <button
            type="button"
            onClick={onExit}
            className="w-full py-2.5 rounded-xl border border-[#C49A65]/40 text-xs font-semibold text-[#493323] cursor-pointer"
          >
            Back to Website
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#211A14] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="lg:w-72 bg-[#211A14] text-[#FAF6F0] p-5 flex flex-col justify-between shrink-0 border-b lg:border-b-0 lg:border-r border-[#C49A65]/25">
        <div>
          <div className="flex items-center justify-between gap-2 pb-5 border-b border-white/10">
            <BrandLogo variant="dark" size="sm" showWordmark />
          </div>
          <p className="mt-4 px-2 text-[10px] font-semibold uppercase tracking-[0.24em] text-[#C49A65]">
            Admin Concierge Console
          </p>

          <nav className="mt-3 flex lg:flex-col gap-1.5 overflow-x-auto lg:overflow-visible no-scrollbar">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = section === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setSection(item.id)}
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-medium whitespace-nowrap transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#C49A65] text-[#211A14] font-semibold'
                      : 'text-[#FAF6F0]/80 hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="mt-6 space-y-2">
          {adminUser && (
            <button
              type="button"
              onClick={logoutAdmin}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-white/10 text-[#FAF6F0] hover:bg-white/20 text-xs font-semibold cursor-pointer"
            >
              <LogOut className="w-4 h-4 text-[#C49A65]" />
              <span>Sign Out ({adminUser})</span>
            </button>
          )}
          <button
            type="button"
            onClick={onExit}
            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-[#C49A65]/40 text-[#E9D3B3] hover:bg-white/10 text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Back to Website</span>
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 p-5 sm:p-8 lg:p-10 overflow-y-auto">
        {/* DASHBOARD */}
        {section === 'dashboard' && (
          <div className="space-y-8">
            <div>
              <h1 className="font-display font-bold text-2xl sm:text-3xl">Operations Dashboard</h1>
              <p className="text-sm text-[#817466] mt-1">
                Live overview of booking enquiries, fleet inventory, and duty packages.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
              {[
                { label: 'Booking Enquiries', value: bookingEnquiries.length },
                {
                  label: 'New Enquiries',
                  value: bookingEnquiries.filter((b) => b.status === 'New').length,
                },
                { label: 'Active Fleet Models', value: vehicles.filter((v) => v.active).length },
                { label: 'Contact Enquiries', value: contactEnquiries.length },
              ].map((stat) => (
                <div key={stat.label} className="glass-card-light rounded-2xl p-5">
                  <span className="text-xs uppercase tracking-wider text-[#817466]">
                    {stat.label}
                  </span>
                  <p className="font-display font-bold text-3xl text-[#211A14] mt-2">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="glass-card-light rounded-3xl p-6">
              <h2 className="font-display font-bold text-lg mb-4">Recent Booking Enquiries</h2>
              {bookingEnquiries.length === 0 ? (
                <p className="text-sm text-[#817466]">
                  No booking enquiries recorded yet. Enquiries submitted from the website or mobile app appear here immediately.
                </p>
              ) : (
                <div className="space-y-3">
                  {bookingEnquiries.slice(0, 5).map((b) => (
                    <div
                      key={b.id}
                      className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-2xl bg-white border border-[#C49A65]/20 text-sm"
                    >
                      <div>
                        <span className="font-bold text-[#211A14]">{b.id}</span>
                        <span className="mx-2 text-[#817466]">·</span>
                        <span>{b.customerName}</span>
                        <span className="mx-2 text-[#817466]">·</span>
                        <span className="text-[#493323]">{b.vehicleName}</span>
                      </div>
                      <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[#E9D3B3]/50 text-[#493323]">
                        {b.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* BOOKING ENQUIRIES */}
        {section === 'bookings' && (
          <div className="space-y-6">
            <h1 className="font-display font-bold text-2xl sm:text-3xl">Booking Enquiries</h1>
            {bookingBanner && (
              <div
                role="status"
                className={`rounded-2xl px-4 py-3 text-xs sm:text-sm font-medium border ${
                  bookingBanner.type === 'success'
                    ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                    : 'bg-red-50 border-red-300 text-red-700'
                }`}
              >
                {bookingBanner.text}
              </div>
            )}
            {bookingEnquiries.length === 0 ? (
              <div className="glass-card-light rounded-3xl p-8 text-center text-sm text-[#817466]">
                No booking enquiries yet.
              </div>
            ) : (
              <div className="space-y-4">
                {bookingEnquiries.map((b) => (
                  <div
                    key={b.id}
                    className="glass-card-light rounded-2xl p-5 flex flex-col md:flex-row md:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 text-sm">
                      <div className="flex items-center gap-2.5">
                        <span className="font-display font-bold text-base text-[#211A14]">{b.id}</span>
                        <span className="text-xs text-[#817466]">
                          {new Date(b.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p className="font-semibold text-[#493323]">
                        {b.customerName} · {b.customerMobile} {b.customerEmail && `· ${b.customerEmail}`}
                      </p>
                      <p className="text-xs text-[#817466]">
                        {b.pickupLocation || 'TBD'} → {b.dropLocation || 'TBD'} | {b.pickupDate || 'Flexible'} {b.pickupTime} | {b.journeyType}
                      </p>
                      <p className="text-xs text-[#211A14]">
                        Vehicle: <strong>{b.vehicleName}</strong> · Package: <strong>{b.packageTitle}</strong>
                      </p>
                      {b.specialRequirements && (
                        <p className="text-xs text-[#817466]">
                          Notes: <span className="text-[#493323]">{b.specialRequirements}</span>
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setBookingBanner(null);
                          setEditBookingError('');
                          setEditBookingErrors({});
                          setEditingBooking(b);
                          setEditBookingDraft({
                            pickupLocation: b.pickupLocation || '',
                            dropLocation: b.dropLocation || '',
                            pickupDate: b.pickupDate || '',
                            pickupTime: b.pickupTime || '',
                            journeyType: b.journeyType || 'City Travel',
                            vehicleId: b.vehicleId || vehicles[0]?.id || '',
                            packageId: b.packageId || packages[0]?.id || '',
                            customerName: b.customerName || '',
                            customerMobile: b.customerMobile || '',
                            customerEmail: b.customerEmail || '',
                            specialRequirements: b.specialRequirements || '',
                          });
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-[#C49A65]/45 bg-white hover:bg-[#FAF6F0] px-3 py-2 text-xs font-semibold text-[#211A14] cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-[#C49A65]" />
                        <span>Edit</span>
                      </button>
                      <label className="text-xs text-[#817466]">Status:</label>
                      <select
                        value={b.status}
                        onChange={(e) => updateBookingStatus(b.id, e.target.value as EnquiryStatus)}
                        className="rounded-xl bg-white border border-[#C49A65]/40 px-3 py-2 text-xs font-semibold"
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {editingBooking && editBookingDraft && (
              <div
                className="fixed inset-0 z-50 bg-[#211A14]/70 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
                onClick={() => !editBookingSaving && setEditingBooking(null)}
              >
                <div
                  role="dialog"
                  aria-modal="true"
                  aria-label="Edit Booking Enquiry"
                  onClick={(e) => e.stopPropagation()}
                  className="w-full max-w-2xl rounded-3xl bg-[#FAF6F0] border border-[#C49A65]/40 shadow-2xl overflow-hidden my-auto"
                >
                  <div className="bg-[#211A14] text-[#FAF6F0] px-6 py-4 flex items-center justify-between border-b border-[#C49A65]/25">
                    <div>
                      <h2 className="font-display font-bold text-lg">Edit Booking Enquiry</h2>
                      <p className="text-xs text-[#E9D3B3]">
                        ID: {editingBooking.id} · Created: {new Date(editingBooking.createdAt).toLocaleString()} · Status: {editingBooking.status}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={editBookingSaving}
                      onClick={() => setEditingBooking(null)}
                      aria-label="Close edit booking modal"
                      className="h-8 w-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      setEditBookingError('');
                      const check = validateAllBookingSteps(editBookingDraft, vehicles, packages, {
                        allowPastDate: true,
                      });
                      if (!check.valid) {
                        setEditBookingErrors(check.errors);
                        setEditBookingError(
                          Object.values(check.errors)[0] || 'Please correct the highlighted fields.'
                        );
                        return;
                      }
                      setEditBookingErrors({});
                      setEditBookingSaving(true);
                      try {
                        await updateBooking(editingBooking.id, editBookingDraft);
                        setBookingBanner({
                          type: 'success',
                          text: `Booking ${editingBooking.id} updated successfully.`,
                        });
                        setEditingBooking(null);
                        setEditBookingDraft(null);
                      } catch (err) {
                        setEditBookingError(
                          err instanceof Error ? err.message : 'Failed to update booking enquiry.'
                        );
                      } finally {
                        setEditBookingSaving(false);
                      }
                    }}
                    className="p-6 space-y-4 max-h-[75vh] overflow-y-auto text-sm"
                  >
                    {editBookingError && (
                      <div className="rounded-xl bg-red-50 border border-red-300 px-3.5 py-2.5 text-xs text-red-700 font-medium">
                        {editBookingError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-[#493323]">Customer Name *</span>
                        <input
                          type="text"
                          value={editBookingDraft.customerName}
                          onChange={(e) =>
                            setEditBookingDraft((p) => (p ? { ...p, customerName: e.target.value } : p))
                          }
                          className={`rounded-xl bg-white border px-3.5 py-2.5 text-sm ${
                            editBookingErrors.customerName ? 'border-red-500' : 'border-[#C49A65]/30'
                          }`}
                        />
                        {editBookingErrors.customerName && (
                          <span className="text-[11px] text-red-600">{editBookingErrors.customerName}</span>
                        )}
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-[#493323]">Mobile Number *</span>
                        <input
                          type="tel"
                          value={editBookingDraft.customerMobile}
                          onChange={(e) =>
                            setEditBookingDraft((p) => (p ? { ...p, customerMobile: e.target.value } : p))
                          }
                          className={`rounded-xl bg-white border px-3.5 py-2.5 text-sm ${
                            editBookingErrors.customerMobile ? 'border-red-500' : 'border-[#C49A65]/30'
                          }`}
                        />
                        {editBookingErrors.customerMobile && (
                          <span className="text-[11px] text-red-600">{editBookingErrors.customerMobile}</span>
                        )}
                      </label>
                      <label className="flex flex-col gap-1 sm:col-span-2">
                        <span className="text-xs font-semibold text-[#493323]">Customer Email *</span>
                        <input
                          type="email"
                          value={editBookingDraft.customerEmail}
                          onChange={(e) =>
                            setEditBookingDraft((p) => (p ? { ...p, customerEmail: e.target.value } : p))
                          }
                          className={`rounded-xl bg-white border px-3.5 py-2.5 text-sm ${
                            editBookingErrors.customerEmail ? 'border-red-500' : 'border-[#C49A65]/30'
                          }`}
                        />
                        {editBookingErrors.customerEmail && (
                          <span className="text-[11px] text-red-600">{editBookingErrors.customerEmail}</span>
                        )}
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-[#493323]">Pickup Location *</span>
                        <input
                          type="text"
                          value={editBookingDraft.pickupLocation}
                          onChange={(e) =>
                            setEditBookingDraft((p) => (p ? { ...p, pickupLocation: e.target.value } : p))
                          }
                          className={`rounded-xl bg-white border px-3.5 py-2.5 text-sm ${
                            editBookingErrors.pickupLocation ? 'border-red-500' : 'border-[#C49A65]/30'
                          }`}
                        />
                        {editBookingErrors.pickupLocation && (
                          <span className="text-[11px] text-red-600">{editBookingErrors.pickupLocation}</span>
                        )}
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-[#493323]">Drop Location *</span>
                        <input
                          type="text"
                          value={editBookingDraft.dropLocation}
                          onChange={(e) =>
                            setEditBookingDraft((p) => (p ? { ...p, dropLocation: e.target.value } : p))
                          }
                          className={`rounded-xl bg-white border px-3.5 py-2.5 text-sm ${
                            editBookingErrors.dropLocation ? 'border-red-500' : 'border-[#C49A65]/30'
                          }`}
                        />
                        {editBookingErrors.dropLocation && (
                          <span className="text-[11px] text-red-600">{editBookingErrors.dropLocation}</span>
                        )}
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-[#493323]">Pickup Date *</span>
                        <input
                          type="date"
                          value={editBookingDraft.pickupDate}
                          onChange={(e) =>
                            setEditBookingDraft((p) => (p ? { ...p, pickupDate: e.target.value } : p))
                          }
                          className={`rounded-xl bg-white border px-3.5 py-2.5 text-sm ${
                            editBookingErrors.pickupDate ? 'border-red-500' : 'border-[#C49A65]/30'
                          }`}
                        />
                        {editBookingErrors.pickupDate && (
                          <span className="text-[11px] text-red-600">{editBookingErrors.pickupDate}</span>
                        )}
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-[#493323]">Pickup Time *</span>
                        <input
                          type="time"
                          value={editBookingDraft.pickupTime}
                          onChange={(e) =>
                            setEditBookingDraft((p) => (p ? { ...p, pickupTime: e.target.value } : p))
                          }
                          className={`rounded-xl bg-white border px-3.5 py-2.5 text-sm ${
                            editBookingErrors.pickupTime ? 'border-red-500' : 'border-[#C49A65]/30'
                          }`}
                        />
                        {editBookingErrors.pickupTime && (
                          <span className="text-[11px] text-red-600">{editBookingErrors.pickupTime}</span>
                        )}
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-[#493323]">Journey Type *</span>
                        <select
                          value={editBookingDraft.journeyType}
                          onChange={(e) =>
                            setEditBookingDraft((p) =>
                              p ? { ...p, journeyType: e.target.value as JourneyType } : p
                            )
                          }
                          className="rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-2.5 text-sm"
                        >
                          {VALID_JOURNEY_TYPES.map((jt) => (
                            <option key={jt} value={jt}>{jt}</option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-xs font-semibold text-[#493323]">Selected Vehicle *</span>
                        <select
                          value={editBookingDraft.vehicleId}
                          onChange={(e) =>
                            setEditBookingDraft((p) => (p ? { ...p, vehicleId: e.target.value } : p))
                          }
                          className="rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-2.5 text-sm"
                        >
                          {vehicles.map((v) => (
                            <option key={v.id} value={v.id}>
                              {v.name} ({v.category})
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 sm:col-span-2">
                        <span className="text-xs font-semibold text-[#493323]">Duty Package *</span>
                        <select
                          value={editBookingDraft.packageId}
                          onChange={(e) =>
                            setEditBookingDraft((p) => (p ? { ...p, packageId: e.target.value } : p))
                          }
                          className="rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-2.5 text-sm"
                        >
                          {packages.map((pkg) => (
                            <option key={pkg.id} value={pkg.id}>
                              {pkg.code} — {pkg.title}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="flex flex-col gap-1 sm:col-span-2">
                        <span className="text-xs font-semibold text-[#493323]">
                          Special Requirements (Optional)
                        </span>
                        <textarea
                          rows={2}
                          value={editBookingDraft.specialRequirements}
                          onChange={(e) =>
                            setEditBookingDraft((p) =>
                              p ? { ...p, specialRequirements: e.target.value } : p
                            )
                          }
                          className="rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-2.5 text-sm resize-none"
                        />
                      </label>
                    </div>

                    <div className="flex items-center justify-end gap-3 pt-2 border-t border-[#C49A65]/20">
                      <button
                        type="button"
                        disabled={editBookingSaving}
                        onClick={() => setEditingBooking(null)}
                        className="px-4 py-2 rounded-xl border border-[#C49A65]/35 text-xs font-semibold text-[#493323] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={editBookingSaving}
                        className="px-5 py-2 rounded-xl bg-[#C49A65] hover:bg-[#d3aa74] disabled:opacity-50 text-[#211A14] text-xs font-semibold cursor-pointer"
                      >
                        {editBookingSaving ? 'Saving...' : 'Save Changes'}
                      </button>
                    </div>
                  </form>
                </div>
              </div>
            )}
          </div>
        )}

        {/* VEHICLE MANAGEMENT */}
        {section === 'vehicles' && (
          <div className="space-y-6">
            <div className="flex items-center justify-between gap-4">
              <h1 className="font-display font-bold text-2xl sm:text-3xl">Vehicle Management</h1>
              <button
                type="button"
                onClick={() => setShowAddVehicle((v) => !v)}
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-[#211A14] text-[#FAF6F0] text-xs font-semibold cursor-pointer"
              >
                <Plus className="w-4 h-4 text-[#C49A65]" />
                <span>Add Vehicle</span>
              </button>
            </div>

            {showAddVehicle && (
              <form onSubmit={handleAddVehicle} className="glass-card-light rounded-3xl p-6 space-y-4">
                <h2 className="font-display font-bold text-lg">Add New Vehicle</h2>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <input
                    type="text"
                    required
                    placeholder="Vehicle Name (e.g., Toyota Altis)"
                    value={newVehicleForm.name}
                    onChange={(e) => setNewVehicleForm((p) => ({ ...p, name: e.target.value }))}
                    className="rounded-xl bg-white border border-[#C49A65]/30 px-4 py-2.5 text-sm"
                  />
                  <select
                    value={newVehicleForm.category}
                    onChange={(e) =>
                      setNewVehicleForm((p) => ({ ...p, category: e.target.value as VehicleCategory }))
                    }
                    className="rounded-xl bg-white border border-[#C49A65]/30 px-4 py-2.5 text-sm"
                  >
                    <option value="Sedan">Sedan</option>
                    <option value="SUV">SUV</option>
                  </select>
                  <input
                    type="text"
                    placeholder="Image URL or /images/vehicles/..."
                    value={newVehicleForm.image}
                    onChange={(e) => setNewVehicleForm((p) => ({ ...p, image: e.target.value }))}
                    className="rounded-xl bg-white border border-[#C49A65]/30 px-4 py-2.5 text-sm sm:col-span-2"
                  />
                  <textarea
                    rows={2}
                    placeholder="Vehicle description"
                    value={newVehicleForm.summary}
                    onChange={(e) => setNewVehicleForm((p) => ({ ...p, summary: e.target.value }))}
                    className="rounded-xl bg-white border border-[#C49A65]/30 px-4 py-2.5 text-sm sm:col-span-2"
                  />
                </div>
                <div className="flex gap-3">
                  <button
                    type="submit"
                    className="px-6 py-2.5 rounded-xl bg-[#C49A65] text-[#211A14] font-semibold text-xs cursor-pointer"
                  >
                    Save Vehicle
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowAddVehicle(false)}
                    className="px-5 py-2.5 rounded-xl border border-[#C49A65]/40 text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
              {vehicles.map((v) => (
                <div key={v.id} className="glass-card-light rounded-2xl p-4 flex gap-4 items-center">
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
                        className="px-3 py-1 rounded-lg bg-[#211A14] text-[#FAF6F0] text-xs cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => updateVehicle({ ...v, active: !v.active })}
                        className="px-3 py-1 rounded-lg border border-[#C49A65]/40 text-xs cursor-pointer"
                      >
                        {v.active ? 'Hide' : 'Show'}
                      </button>
                      <button
                        type="button"
                        onClick={() => deleteVehicle(v.id)}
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

            {editingVehicle && (
              <div className="fixed inset-0 z-50 bg-[#211A14]/70 backdrop-blur-sm flex items-center justify-center p-4">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    updateVehicle(editingVehicle);
                    setEditingVehicle(null);
                  }}
                  className="w-full max-w-lg rounded-3xl bg-[#FAF6F0] p-6 space-y-4 border border-[#C49A65]/40"
                >
                  <h3 className="font-display font-bold text-xl">Edit Vehicle</h3>
                  <input
                    type="text"
                    value={editingVehicle.name}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, name: e.target.value })}
                    className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-4 py-2.5 text-sm"
                  />
                  <input
                    type="text"
                    value={editingVehicle.image}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, image: e.target.value })}
                    placeholder="Image URL"
                    className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-4 py-2.5 text-sm"
                  />
                  <textarea
                    rows={3}
                    value={editingVehicle.summary}
                    onChange={(e) => setEditingVehicle({ ...editingVehicle, summary: e.target.value })}
                    className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-4 py-2.5 text-sm"
                  />
                  <div className="flex justify-end gap-3">
                    <button
                      type="button"
                      onClick={() => setEditingVehicle(null)}
                      className="px-4 py-2 rounded-xl border border-[#C49A65]/40 text-xs font-semibold cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="submit"
                      className="px-5 py-2 rounded-xl bg-[#211A14] text-[#FAF6F0] text-xs font-semibold cursor-pointer"
                    >
                      Save Changes
                    </button>
                  </div>
                </form>
              </div>
            )}
          </div>
        )}

        {/* FLEET CATEGORIES */}
        {section === 'categories' && (
          <div className="space-y-6">
            <h1 className="font-display font-bold text-2xl sm:text-3xl">Fleet Categories</h1>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6">
              {(['Sedan', 'SUV'] as VehicleCategory[]).map((cat) => {
                const list = vehicles.filter((v) => v.category === cat);
                return (
                  <div key={cat} className="glass-card-light rounded-3xl p-6 space-y-3">
                    <h2 className="font-display font-bold text-2xl text-[#211A14]">{cat}</h2>
                    <p className="text-sm text-[#817466]">{list.length} vehicles configured</p>
                    <ul className="space-y-1.5 text-sm text-[#493323]">
                      {list.map((v) => (
                        <li key={v.id}>• {v.name}</li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* DUTY PACKAGES */}
        {section === 'packages' && (
          <div className="space-y-6">
            <h1 className="font-display font-bold text-2xl sm:text-3xl">Duty Packages</h1>
            <div className="space-y-4">
              {packages.map((pkg) => (
                <div key={pkg.id} className="glass-card-light rounded-2xl p-5 space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <input
                      type="text"
                      value={pkg.title}
                      onChange={(e) => updatePackage({ ...pkg, title: e.target.value })}
                      className="rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-2 text-sm font-semibold"
                    />
                    <input
                      type="text"
                      value={pkg.description}
                      onChange={(e) => updatePackage({ ...pkg, description: e.target.value })}
                      className="rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-2 text-sm"
                    />
                    <input
                      type="text"
                      value={pkg.pricingLabel}
                      onChange={(e) => updatePackage({ ...pkg, pricingLabel: e.target.value })}
                      className="rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-2 text-sm"
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* CUSTOMERS */}
        {section === 'customers' && (
          <div className="space-y-6">
            <h1 className="font-display font-bold text-2xl sm:text-3xl">Customers</h1>
            {customers.length === 0 ? (
              <div className="glass-card-light rounded-3xl p-8 text-center text-sm text-[#817466]">
                Customer records appear automatically as booking enquiries are submitted.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {customers.map((c) => (
                  <div key={c.mobile || c.name} className="glass-card-light rounded-2xl p-5">
                    <h3 className="font-display font-bold text-base">{c.name}</h3>
                    <p className="text-sm text-[#493323]">{c.mobile}</p>
                    {c.email && <p className="text-xs text-[#817466]">{c.email}</p>}
                    <p className="text-xs font-semibold text-[#C49A65] mt-2">
                      Total Enquiries: {c.count}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* CONTACT ENQUIRIES */}
        {section === 'contacts' && (
          <div className="space-y-6">
            <h1 className="font-display font-bold text-2xl sm:text-3xl">Contact Enquiries</h1>
            {contactEnquiries.length === 0 ? (
              <div className="glass-card-light rounded-3xl p-8 text-center text-sm text-[#817466]">
                No contact enquiries submitted yet.
              </div>
            ) : (
              <div className="space-y-4">
                {contactEnquiries.map((c) => (
                  <div
                    key={c.id}
                    className="glass-card-light rounded-2xl p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1 text-sm">
                      <span className="font-bold">{c.id}</span>
                      <p className="font-semibold text-[#493323]">
                        {c.name} · {c.mobile} {c.email && `· ${c.email}`}
                      </p>
                      <p className="text-xs text-[#817466]">{c.message}</p>
                    </div>
                    <select
                      value={c.status}
                      onChange={(e) => updateContactStatus(c.id, e.target.value as EnquiryStatus)}
                      className="rounded-xl bg-white border border-[#C49A65]/40 px-3 py-2 text-xs font-semibold"
                    >
                      {STATUS_OPTIONS.map((st) => (
                        <option key={st} value={st}>{st}</option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* WEBSITE SETTINGS */}
        {section === 'settings' && (
          <div className="space-y-6 max-w-2xl">
            <h1 className="font-display font-bold text-2xl sm:text-3xl">Website Settings</h1>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                updateSettings(settingsDraft);
                setSettingsSaved(true);
                setTimeout(() => setSettingsSaved(false), 2500);
              }}
              className="glass-card-light rounded-3xl p-6 space-y-4"
            >
              {(
                [
                  { key: 'brandName', label: 'Brand Name' },
                  { key: 'tagline', label: 'Tagline' },
                  { key: 'phone', label: 'Phone Number' },
                  { key: 'whatsappNumber', label: 'WhatsApp Number (with 91)' },
                  { key: 'primaryEmail', label: 'Primary Email' },
                  { key: 'secondaryEmail', label: 'Secondary Email' },
                  { key: 'coverage', label: 'Service Coverage' },
                ] as const
              ).map((field) => (
                <label key={field.key} className="block">
                  <span className="text-xs font-semibold text-[#493323] block mb-1">
                    {field.label}
                  </span>
                  <input
                    type="text"
                    value={settingsDraft[field.key]}
                    onChange={(e) =>
                      setSettingsDraft((p) => ({ ...p, [field.key]: e.target.value }))
                    }
                    className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-4 py-2.5 text-sm"
                  />
                </label>
              ))}
              <div className="flex items-center gap-4 pt-2">
                <button
                  type="submit"
                  className="px-6 py-3 rounded-xl bg-[#211A14] text-[#FAF6F0] text-sm font-semibold cursor-pointer"
                >
                  Save Settings
                </button>
                {settingsSaved && (
                  <span className="text-xs font-semibold text-[#C49A65]">Settings updated!</span>
                )}
              </div>
            </form>
          </div>
        )}
      </main>
    </div>
  );
};

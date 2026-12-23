import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft,
  ArrowRight,
  Briefcase,
  Calendar,
  Car,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  FileText,
  Home,
  Info,
  Mail,
  MapPin,
  MessageCircle,
  Monitor,
  Phone,
  Search,
  User,
  Users,
} from 'lucide-react';
import { BrandLogo } from '../BrandLogo';
import { useApp } from '../../context/AppContext';
import { HERO_IMAGE_PATH } from '../../data/brandData';
import { BookingEnquiry, JourneyType, Vehicle, VehicleCategory } from '../../types';

type MobileTab = 'home' | 'fleet' | 'bookings' | 'contact' | 'profile';
type MobileFlowScreen =
  | 'splash'
  | 'onboarding'
  | 'main'
  | 'vehicle-details'
  | 'booking-details'
  | 'customer-details'
  | 'booking-confirmation';

interface MobileAppShellProps {
  onSwitchToDesktop: () => void;
}

const JOURNEY_TYPES: JourneyType[] = [
  'City Travel',
  'Corporate / Business',
  'Airport Transfer',
  'Outstation',
];

export const MobileAppShell: React.FC<MobileAppShellProps> = ({
  onSwitchToDesktop,
}) => {
  const {
    vehicles,
    packages,
    bookingEnquiries,
    bookingDraft,
    setBookingDraft,
    resetBookingDraft,
    submitBookingEnquiry,
    submitContactEnquiry,
    settings,
  } = useApp();

  const [screen, setScreen] = useState<MobileFlowScreen>('splash');
  const [activeTab, setActiveTab] = useState<MobileTab>('home');
  const [fleetFilter, setFleetFilter] = useState<'All' | VehicleCategory>('All');
  const [fleetSearch, setFleetSearch] = useState('');
  const [featuredSlide, setFeaturedSlide] = useState(0);
  const featuredTrackRef = React.useRef<HTMLDivElement | null>(null);
  const [detailVehicle, setDetailVehicle] = useState<Vehicle | null>(null);
  const [confirmedEnquiry, setConfirmedEnquiry] = useState<BookingEnquiry | null>(null);
  const [infoModal, setInfoModal] = useState<'about' | 'terms' | 'privacy' | null>(null);

  // Contact quick form state
  const [cName, setCName] = useState('');
  const [cMobile, setCMobile] = useState('');
  const [cMsg, setCMsg] = useState('');
  const [cSentId, setCSentId] = useState<string | null>(null);

  useEffect(() => {
    if (screen === 'splash') {
      const timer = setTimeout(() => {
        const seenOnboarding = sessionStorage.getItem('carinn_mobile_onboarded');
        setScreen(seenOnboarding ? 'main' : 'onboarding');
      }, 1700);
      return () => clearTimeout(timer);
    }
  }, [screen]);

  const finishOnboarding = () => {
    sessionStorage.setItem('carinn_mobile_onboarded', '1');
    setScreen('main');
  };

  const activeVehicles = vehicles.filter((v) => v.active);
  const activePackages = packages.filter((p) => p.active);

  const filteredFleet = activeVehicles.filter((v) => {
    const matchesCat = fleetFilter === 'All' || v.category === fleetFilter;
    const matchesQuery =
      !fleetSearch.trim() ||
      v.name.toLowerCase().includes(fleetSearch.toLowerCase()) ||
      v.category.toLowerCase().includes(fleetSearch.toLowerCase());
    return matchesCat && matchesQuery;
  });

  const startBookingForVehicle = (vehicleId?: string) => {
    if (vehicleId) {
      setBookingDraft((p) => ({ ...p, vehicleId }));
    }
    setScreen('booking-details');
  };

  const handleConfirmBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    const record = await submitBookingEnquiry(bookingDraft);
    setConfirmedEnquiry(record);
    setScreen('booking-confirmation');
  };

  const buildWhatsAppUrl = (enq: BookingEnquiry) => {
    if (enq.notifications?.whatsappUrl) return enq.notifications.whatsappUrl;
    const msg = `Hello CARINN SERVICES,%0AEnquiry ID: *${enq.id}*%0AName: ${enq.customerName}%0APhone: ${enq.customerMobile}%0APickup: ${enq.pickupLocation}%0ADrop: ${enq.dropLocation}%0AVehicle: ${enq.vehicleName}%0APackage: ${enq.packageTitle}`;
    return `https://wa.me/${settings.whatsappNumber}?text=${msg}`;
  };

  const buildMailtoUrl = (enq: BookingEnquiry) => {
    if (enq.notifications?.mailtoUrl) return enq.notifications.mailtoUrl;
    const subject = encodeURIComponent(`CARINN Booking Enquiry ${enq.id} - ${enq.customerName}`);
    const body = encodeURIComponent(
      `Booking Enquiry ID: ${enq.id}\nName: ${enq.customerName}\nPhone: ${enq.customerMobile}\nPickup: ${enq.pickupLocation}\nDrop: ${enq.dropLocation}\nVehicle: ${enq.vehicleName}\nPackage: ${enq.packageTitle}`
    );
    return `mailto:${settings.primaryEmail}?cc=${encodeURIComponent(settings.secondaryEmail)}&subject=${subject}&body=${body}`;
  };

  // 1. SPLASH SCREEN
  if (screen === 'splash') {
    return (
      <div className="min-h-screen bg-[#FAF6F0] flex flex-col items-center justify-center px-6 text-center relative overflow-hidden">
        <motion.div
          initial={{ scale: 0.85, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 0.7, ease: [0.22, 1, 0.36, 1] }}
          className="flex flex-col items-center"
        >
          <div className="p-2 rounded-full ring-2 ring-[#C49A65]/50 shadow-[0_0_50px_rgba(196,154,101,0.35)]">
            <BrandLogo variant="light" size="xl" showWordmark={false} />
          </div>
          <h1 className="mt-6 font-display font-bold text-2xl tracking-[0.18em] text-[#211A14]">
            {settings.brandName}
          </h1>
          <motion.p
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.35, duration: 0.5 }}
            className="mt-2 text-xs tracking-[0.3em] uppercase text-[#C49A65] font-semibold"
          >
            {settings.tagline}
          </motion.p>
        </motion.div>
        <div className="absolute bottom-10 w-32 h-1 rounded-full bg-[#E9D3B3] overflow-hidden">
          <motion.div
            initial={{ x: '-100%' }}
            animate={{ x: '100%' }}
            transition={{ repeat: Infinity, duration: 1.2, ease: 'easeInOut' }}
            className="h-full w-1/2 bg-[#C49A65]"
          />
        </div>
      </div>
    );
  }

  // 2. ONBOARDING SCREEN
  if (screen === 'onboarding') {
    return (
      <div className="min-h-screen bg-[#211A14] text-[#FAF6F0] flex flex-col justify-between relative overflow-hidden">
        <img
          src={HERO_IMAGE_PATH}
          alt="Luxury Black Sedan"
          className="absolute inset-0 w-full h-full object-cover opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-t from-[#211A14] via-[#211A14]/60 to-[#211A14]/35" />

        <div className="relative z-10 p-6 pt-safe flex items-center justify-between">
          <BrandLogo variant="dark" size="sm" showWordmark />
          <button
            type="button"
            onClick={finishOnboarding}
            className="text-xs font-medium text-[#E9D3B3] underline underline-offset-4 cursor-pointer"
          >
            Skip
          </button>
        </div>

        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6 }}
          className="relative z-10 p-6 pb-10 space-y-5"
        >
          <span className="inline-block px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-[0.2em] bg-[#C49A65]/20 text-[#E9D3B3] border border-[#C49A65]/40">
            PAN India Mobility
          </span>
          <h1 className="font-display font-bold text-3xl leading-tight">
            Every Journey Deserves Excellence.
          </h1>
          <p className="text-sm text-[#FAF6F0]/80 leading-relaxed">
            Curated Sedan & SUV fleet, professional chauffeurs, and effortless enquiry coordination wherever life takes you.
          </p>
          <button
            type="button"
            onClick={finishOnboarding}
            className="gold-glow-btn w-full py-4 rounded-2xl bg-[#C49A65] text-[#211A14] font-semibold text-base flex items-center justify-center gap-2 cursor-pointer"
          >
            <span>Continue</span>
            <ArrowRight className="w-5 h-5" />
          </button>
        </motion.div>
      </div>
    );
  }

  return (
    <div
      className={`min-h-screen bg-[#FAF6F0] text-[#211A14] ${
        screen === 'main' ? '' : 'pb-28'
      } max-w-md mx-auto relative overflow-x-hidden shadow-2xl border-x border-[#C49A65]/15`}
    >
      {/* Desktop-Style Sticky Header — Dark Espresso Glass */}
      <header className="sticky top-0 z-30 bg-[#211A14]/92 backdrop-blur-xl text-[#FAF6F0] border-b border-[#C49A65]/25 shadow-[0_12px_36px_rgba(0,0,0,0.24)] px-4 py-3 pt-safe flex items-center justify-between gap-2">
        {screen !== 'main' ? (
          <button
            type="button"
            onClick={() => {
              if (screen === 'customer-details') setScreen('booking-details');
              else setScreen('main');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white/10 border border-[#C49A65]/35 text-xs font-semibold text-[#FAF6F0] cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4 text-[#C49A65]" />
            <span>Back</span>
          </button>
        ) : (
          <BrandLogo variant="dark" size="md" showWordmark />
        )}

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onSwitchToDesktop}
            className="p-2 rounded-full border border-white/15 hover:border-[#C49A65]/45 text-[#FAF6F0]/80 hover:text-[#E9D3B3] cursor-pointer"
            title="Switch to Desktop Website"
          >
            <Monitor className="w-4 h-4" />
          </button>
          <a
            href={`tel:+91${settings.phone.replace(/^0/, '')}`}
            className="gold-glow-btn px-4 py-2 rounded-full bg-[#C49A65] hover:bg-[#d3aa74] text-[#211A14] text-xs font-semibold tracking-wide flex items-center gap-1.5 whitespace-nowrap shrink-0"
          >
            <Phone className="w-3.5 h-3.5" />
            <span>Call Now</span>
          </a>
        </div>
      </header>

      {/* SCREEN: MAIN TABS */}
      {screen === 'main' && (
        <AnimatePresence mode="wait">
          {/* TAB 1: HOME */}
          {activeTab === 'home' && (
            <motion.div
              key="tab-home"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="p-4 space-y-6"
            >
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-[0.2em] text-[#C49A65]">
                  Welcome to CARINN
                </p>
                <h1 className="font-display font-bold text-2xl text-[#211A14] mt-1">
                  Every Journey Deserves Excellence.
                </h1>
              </div>

              {/* Mobile Hero Card */}
              <div className="relative rounded-3xl overflow-hidden h-52 bg-[#211A14] shadow-lg border border-[#C49A65]/30">
                <img
                  src={HERO_IMAGE_PATH}
                  alt="Luxury Sedan"
                  className="w-full h-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#211A14] via-[#211A14]/45 to-transparent p-4 flex flex-col justify-between">
                  <span className="self-start px-3 py-1 rounded-full text-[10px] font-semibold uppercase tracking-[0.18em] bg-[#211A14]/80 text-[#E9D3B3] border border-[#C49A65]/35 backdrop-blur-md">
                    PAN India Service
                  </span>
                  <div>
                    <p className="text-xs text-[#E9D3B3]">Chauffeur-Driven Mobility</p>
                    <p className="font-display font-bold text-lg text-[#FAF6F0]">
                      Premium Travel. Thoughtful Service.
                    </p>
                  </div>
                </div>
              </div>

              {/* Quick Mobile Booking Form */}
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setScreen('booking-details');
                }}
                className="glass-card-light rounded-3xl p-4 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-display font-bold text-base text-[#211A14]">
                    Plan Your Ride
                  </h2>
                  <span className="text-[10px] uppercase tracking-widest font-semibold text-[#C49A65]">
                    Instant Enquiry
                  </span>
                </div>
                <input
                  type="text"
                  placeholder="Pickup Location"
                  value={bookingDraft.pickupLocation}
                  onChange={(e) =>
                    setBookingDraft((p) => ({ ...p, pickupLocation: e.target.value }))
                  }
                  className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-3 text-sm"
                />
                <input
                  type="text"
                  placeholder="Drop Location"
                  value={bookingDraft.dropLocation}
                  onChange={(e) =>
                    setBookingDraft((p) => ({ ...p, dropLocation: e.target.value }))
                  }
                  className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-3 text-sm"
                />
                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#817466] block mb-1">
                      Pickup Date
                    </span>
                    <input
                      type="date"
                      value={bookingDraft.pickupDate}
                      onChange={(e) =>
                        setBookingDraft((p) => ({ ...p, pickupDate: e.target.value }))
                      }
                      className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3 py-2.5 text-xs"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-[#817466] block mb-1">
                      Pickup Time
                    </span>
                    <input
                      type="time"
                      value={bookingDraft.pickupTime}
                      onChange={(e) =>
                        setBookingDraft((p) => ({ ...p, pickupTime: e.target.value }))
                      }
                      className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3 py-2.5 text-xs"
                    />
                  </label>
                </div>
                <select
                  value={bookingDraft.journeyType}
                  onChange={(e) =>
                    setBookingDraft((p) => ({ ...p, journeyType: e.target.value as JourneyType }))
                  }
                  className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-2.5 text-xs font-medium text-[#211A14]"
                >
                  {JOURNEY_TYPES.map((jt) => (
                    <option key={jt} value={jt}>
                      Journey: {jt}
                    </option>
                  ))}
                </select>
                <button
                  type="submit"
                  className="gold-glow-btn w-full min-h-[46px] py-3.5 rounded-xl bg-[#211A14] text-[#FAF6F0] font-semibold text-sm cursor-pointer"
                >
                  Continue Booking Enquiry
                </button>
              </form>

              {/* Sedan & SUV Category Cards */}
              <div>
                <h2 className="font-display font-bold text-base mb-3">Fleet Categories</h2>
                <div className="grid grid-cols-2 gap-3">
                  {(['Sedan', 'SUV'] as VehicleCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => {
                        setFleetFilter(cat);
                        setActiveTab('fleet');
                      }}
                      className="rounded-2xl bg-[#211A14] text-[#FAF6F0] p-4 text-left border border-[#C49A65]/35 cursor-pointer"
                    >
                      <Car className="w-5 h-5 text-[#C49A65] mb-2" />
                      <p className="font-display font-bold text-base">{cat}</p>
                      <p className="text-[11px] text-[#E9D3B3]/75">
                        {activeVehicles.filter((v) => v.category === cat).length} Models
                      </p>
                    </button>
                  ))}
                </div>
              </div>

              {/* Featured Vehicles Slide Carousel */}
              <div>
                <div className="flex items-center justify-between mb-3">
                  <h2 className="font-display font-bold text-base">Featured Fleet</h2>
                  <button
                    type="button"
                    onClick={() => setActiveTab('fleet')}
                    className="text-xs font-semibold text-[#C49A65] cursor-pointer"
                  >
                    View All
                  </button>
                </div>

                {(() => {
                  const featuredList = activeVehicles.slice(0, 5);
                  const goToSlide = (idx: number) => {
                    const clamped = Math.max(0, Math.min(featuredList.length - 1, idx));
                    setFeaturedSlide(clamped);
                    if (featuredTrackRef.current) {
                      featuredTrackRef.current.scrollTo({
                        left: clamped * featuredTrackRef.current.clientWidth,
                        behavior: 'smooth',
                      });
                    }
                  };

                  return (
                    <div className="space-y-3">
                      <div className="relative">
                        <div
                          ref={featuredTrackRef}
                          onScroll={(e) => {
                            const el = e.currentTarget;
                            if (el.clientWidth > 0) {
                              const idx = Math.round(el.scrollLeft / el.clientWidth);
                              if (idx !== featuredSlide) setFeaturedSlide(idx);
                            }
                          }}
                          className="flex overflow-x-auto snap-x snap-mandatory no-scrollbar scroll-smooth"
                        >
                          {featuredList.map((v) => (
                            <div
                              key={v.id}
                              onClick={() => {
                                setDetailVehicle(v);
                                setScreen('vehicle-details');
                              }}
                              className="w-full shrink-0 snap-center px-0.5 cursor-pointer"
                            >
                              <div className="rounded-3xl bg-white border border-[#C49A65]/30 overflow-hidden shadow-sm">
                                <div className="relative h-44 bg-[#211A14]">
                                  <img
                                    src={v.image}
                                    alt={v.name}
                                    className="w-full h-full object-cover"
                                  />
                                  <span className="absolute top-3 left-3 px-3 py-1 rounded-full text-[10px] uppercase tracking-widest font-semibold bg-[#211A14]/85 text-[#E9D3B3] border border-[#C49A65]/35">
                                    {v.category}
                                  </span>
                                </div>
                                <div className="p-4 flex items-center justify-between gap-3">
                                  <div className="min-w-0">
                                    <p className="font-display font-bold text-base text-[#211A14] truncate">
                                      {v.name}
                                    </p>
                                    <p className="text-xs text-[#817466] truncate mt-0.5">
                                      {v.passengerPlaceholder}
                                    </p>
                                  </div>
                                  <span className="px-3.5 py-2 rounded-xl bg-[#211A14] text-[#FAF6F0] text-xs font-semibold shrink-0">
                                    Details
                                  </span>
                                </div>
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      {/* Slide Controls & Dots */}
                      <div className="flex items-center justify-between px-1">
                        <div className="flex items-center gap-1.5">
                          {featuredList.map((v, idx) => (
                            <button
                              key={v.id}
                              type="button"
                              aria-label={`Slide ${idx + 1}`}
                              onClick={() => goToSlide(idx)}
                              className={`h-1.5 rounded-full transition-all cursor-pointer ${
                                featuredSlide === idx
                                  ? 'w-6 bg-[#C49A65]'
                                  : 'w-1.5 bg-[#C49A65]/35'
                              }`}
                            />
                          ))}
                        </div>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            aria-label="Previous vehicle"
                            onClick={() => goToSlide(featuredSlide - 1)}
                            disabled={featuredSlide === 0}
                            className="h-8 w-8 rounded-full border border-[#C49A65]/35 bg-white flex items-center justify-center text-[#211A14] disabled:opacity-35 cursor-pointer"
                          >
                            <ChevronLeft className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Next vehicle"
                            onClick={() => goToSlide(featuredSlide + 1)}
                            disabled={featuredSlide >= featuredList.length - 1}
                            className="h-8 w-8 rounded-full border border-[#C49A65]/35 bg-white flex items-center justify-center text-[#211A14] disabled:opacity-35 cursor-pointer"
                          >
                            <ChevronRight className="w-4 h-4" />
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })()}
              </div>

              {/* Duty Packages */}
              <div>
                <h2 className="font-display font-bold text-base mb-3">Duty Packages</h2>
                <div className="space-y-3">
                  {activePackages.map((pkg) => (
                    <div
                      key={pkg.id}
                      className="glass-card-light rounded-2xl p-4 flex items-center justify-between gap-3"
                    >
                      <div>
                        <span className="text-[10px] font-semibold uppercase tracking-widest text-[#C49A65]">
                          {pkg.code}
                        </span>
                        <h3 className="font-display font-bold text-sm text-[#211A14]">{pkg.title}</h3>
                        <p className="text-xs text-[#817466]">{pkg.description}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setBookingDraft((p) => ({ ...p, packageId: pkg.id }));
                          setScreen('booking-details');
                        }}
                        className="px-3.5 py-2 rounded-xl bg-[#211A14] text-[#FAF6F0] text-xs font-semibold shrink-0 cursor-pointer"
                      >
                        Enquire
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            </motion.div>
          )}

          {/* TAB 2: FLEET (VEHICLE EXPLORER) */}
          {activeTab === 'fleet' && (
            <motion.div
              key="tab-fleet"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="p-4 space-y-4"
            >
              <h1 className="font-display font-bold text-2xl">Explore Fleet</h1>

              <div className="relative">
                <Search className="w-4 h-4 text-[#817466] absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={fleetSearch}
                  onChange={(e) => setFleetSearch(e.target.value)}
                  placeholder="Search Sedan or SUV..."
                  className="w-full rounded-xl bg-white border border-[#C49A65]/30 pl-10 pr-4 py-3 text-sm"
                />
              </div>

              <div className="flex gap-2">
                {(['All', 'Sedan', 'SUV'] as const).map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setFleetFilter(cat)}
                    className={`px-4 py-2 rounded-full text-xs font-semibold cursor-pointer ${
                      fleetFilter === cat
                        ? 'bg-[#211A14] text-[#FAF6F0]'
                        : 'bg-white border border-[#C49A65]/25 text-[#493323]'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>

              <div className="space-y-4">
                {filteredFleet.map((v) => (
                  <div
                    key={v.id}
                    className="glass-card-light rounded-3xl overflow-hidden"
                  >
                    <img src={v.image} alt={v.name} className="w-full h-44 object-cover" />
                    <div className="p-4">
                      <span className="text-[10px] uppercase tracking-widest font-semibold text-[#C49A65]">
                        {v.category}
                      </span>
                      <h3 className="font-display font-bold text-lg text-[#211A14]">{v.name}</h3>
                      <p className="text-xs text-[#817466] mt-1">{v.summary}</p>
                      <div className="mt-3 pt-3 border-t border-[#C49A65]/20 grid grid-cols-2 gap-2 text-[11px] text-[#493323]">
                        <span className="flex items-center gap-1.5">
                          <Users className="w-3.5 h-3.5 text-[#C49A65] shrink-0" />
                          <span className="truncate">{v.passengerPlaceholder}</span>
                        </span>
                        <span className="flex items-center gap-1.5">
                          <Briefcase className="w-3.5 h-3.5 text-[#C49A65] shrink-0" />
                          <span className="truncate">{v.luggagePlaceholder}</span>
                        </span>
                      </div>
                      <div className="mt-4 flex gap-2.5">
                        <button
                          type="button"
                          onClick={() => startBookingForVehicle(v.id)}
                          className="flex-1 min-h-[44px] py-2.5 rounded-xl bg-[#211A14] text-[#FAF6F0] text-xs font-semibold cursor-pointer"
                        >
                          Book Now
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDetailVehicle(v);
                            setScreen('vehicle-details');
                          }}
                          className="min-h-[44px] py-2.5 px-4 rounded-xl border border-[#C49A65]/40 text-[#493323] text-xs font-semibold cursor-pointer"
                        >
                          Details
                        </button>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </motion.div>
          )}

          {/* TAB 3: MY BOOKINGS */}
          {activeTab === 'bookings' && (
            <motion.div
              key="tab-bookings"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="p-4 space-y-4"
            >
              <div className="flex items-center justify-between">
                <h1 className="font-display font-bold text-2xl">My Bookings</h1>
                <button
                  type="button"
                  onClick={() => setScreen('booking-details')}
                  className="px-3.5 py-2 rounded-full bg-[#C49A65] text-[#211A14] text-xs font-semibold cursor-pointer"
                >
                  + New Enquiry
                </button>
              </div>

              {bookingEnquiries.length === 0 ? (
                <div className="glass-card-light rounded-3xl p-8 text-center space-y-3">
                  <ClipboardList className="w-10 h-10 text-[#C49A65] mx-auto" />
                  <h3 className="font-display font-bold text-base">No Enquiries Yet</h3>
                  <p className="text-xs text-[#817466]">
                    Your submitted ride enquiries and status updates will appear here.
                  </p>
                  <button
                    type="button"
                    onClick={() => setScreen('booking-details')}
                    className="px-5 py-2.5 rounded-full bg-[#211A14] text-[#FAF6F0] text-xs font-semibold cursor-pointer"
                  >
                    Start an Enquiry
                  </button>
                </div>
              ) : (
                <div className="space-y-3">
                  {bookingEnquiries.map((b) => (
                    <div key={b.id} className="glass-card-light rounded-2xl p-4 space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="font-display font-bold text-sm text-[#211A14]">{b.id}</span>
                        <span className="px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[#E9D3B3]/60 text-[#493323]">
                          {b.status}
                        </span>
                      </div>
                      <p className="text-xs font-semibold text-[#493323]">
                        {b.vehicleName} · {b.packageTitle}
                      </p>
                      <p className="text-xs text-[#817466]">
                        {b.pickupLocation || 'TBD'} → {b.dropLocation || 'TBD'}
                      </p>
                      <p className="text-[11px] text-[#817466]">
                        {b.pickupDate || 'Flexible Date'} {b.pickupTime} · {b.journeyType}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </motion.div>
          )}

          {/* TAB 4: CONTACT */}
          {activeTab === 'contact' && (
            <motion.div
              key="tab-contact"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="p-4 space-y-4"
            >
              <h1 className="font-display font-bold text-2xl">Contact Concierge</h1>

              <div className="grid grid-cols-2 gap-3">
                <a
                  href={`tel:+91${settings.phone.replace(/^0/, '')}`}
                  className="glass-card-light rounded-2xl p-4 flex flex-col items-center text-center gap-2"
                >
                  <Phone className="w-5 h-5 text-[#C49A65]" />
                  <span className="text-xs font-semibold">Call {settings.phone}</span>
                </a>
                <a
                  href={`https://wa.me/${settings.whatsappNumber}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-2xl bg-[#211A14] text-[#FAF6F0] p-4 flex flex-col items-center text-center gap-2"
                >
                  <MessageCircle className="w-5 h-5 text-[#C49A65]" />
                  <span className="text-xs font-semibold">WhatsApp</span>
                </a>
              </div>

              <div className="glass-card-light rounded-2xl p-4 space-y-2 text-xs">
                <p className="font-semibold text-[#493323]">Official Emails</p>
                <a href={`mailto:${settings.primaryEmail}`} className="flex items-center gap-2 text-[#211A14]">
                  <Mail className="w-3.5 h-3.5 text-[#C49A65]" />
                  {settings.primaryEmail}
                </a>
                <a href={`mailto:${settings.secondaryEmail}`} className="flex items-center gap-2 text-[#211A14]">
                  <Mail className="w-3.5 h-3.5 text-[#C49A65]" />
                  {settings.secondaryEmail}
                </a>
              </div>

              <div className="glass-card-light rounded-3xl p-4">
                {cSentId ? (
                  <div className="py-6 text-center space-y-2">
                    <CheckCircle2 className="w-8 h-8 text-[#C49A65] mx-auto" />
                    <p className="font-display font-bold text-base">Message Sent ({cSentId})</p>
                    <button
                      type="button"
                      onClick={() => setCSentId(null)}
                      className="text-xs font-semibold text-[#C49A65] underline cursor-pointer"
                    >
                      Send another
                    </button>
                  </div>
                ) : (
                  <form
                    onSubmit={async (e) => {
                      e.preventDefault();
                      const res = await submitContactEnquiry({
                        name: cName,
                        mobile: cMobile,
                        email: '',
                        message: cMsg,
                      });
                      setCSentId(res.id);
                      setCName('');
                      setCMobile('');
                      setCMsg('');
                    }}
                    className="space-y-3"
                  >
                    <h3 className="font-display font-bold text-base">Quick Message</h3>
                    <input
                      type="text"
                      required
                      placeholder="Full Name"
                      value={cName}
                      onChange={(e) => setCName(e.target.value)}
                      className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-2.5 text-sm"
                    />
                    <input
                      type="tel"
                      required
                      placeholder="Mobile Number"
                      value={cMobile}
                      onChange={(e) => setCMobile(e.target.value)}
                      className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-2.5 text-sm"
                    />
                    <textarea
                      rows={3}
                      placeholder="Your enquiry..."
                      value={cMsg}
                      onChange={(e) => setCMsg(e.target.value)}
                      className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-2.5 text-sm resize-none"
                    />
                    <button
                      type="submit"
                      className="w-full py-3 rounded-xl bg-[#C49A65] text-[#211A14] font-semibold text-sm cursor-pointer"
                    >
                      Submit
                    </button>
                  </form>
                )}
              </div>
            </motion.div>
          )}

          {/* TAB 5: PROFILE */}
          {activeTab === 'profile' && (
            <motion.div
              key="tab-profile"
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0 }}
              className="p-4 space-y-4"
            >
              <div className="rounded-3xl bg-[#211A14] text-[#FAF6F0] p-5 flex items-center gap-4">
                <BrandLogo variant="dark" size="md" showWordmark={false} />
                <div>
                  <h2 className="font-display font-bold text-lg">{settings.brandName}</h2>
                  <p className="text-xs text-[#E9D3B3] tracking-widest uppercase">
                    {settings.tagline}
                  </p>
                </div>
              </div>

              {bookingDraft.customerName && (
                <div className="glass-card-light rounded-2xl p-4 text-xs space-y-1">
                  <p className="text-[#817466] uppercase tracking-wider text-[10px]">
                    Saved Traveller Details
                  </p>
                  <p className="font-semibold text-sm text-[#211A14]">{bookingDraft.customerName}</p>
                  <p className="text-[#493323]">{bookingDraft.customerMobile}</p>
                  <p className="text-[#817466]">{bookingDraft.customerEmail}</p>
                </div>
              )}

              <div className="glass-card-light rounded-2xl divide-y divide-[#C49A65]/20">
                <button
                  type="button"
                  onClick={() => setActiveTab('contact')}
                  className="w-full p-4 flex items-center justify-between text-sm font-medium cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Phone className="w-4 h-4 text-[#C49A65]" />
                    Contact Support
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#817466]" />
                </button>
                <button
                  type="button"
                  onClick={() => setInfoModal('about')}
                  className="w-full p-4 flex items-center justify-between text-sm font-medium cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <Info className="w-4 h-4 text-[#C49A65]" />
                    About CARINN SERVICES
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#817466]" />
                </button>
                <button
                  type="button"
                  onClick={() => setInfoModal('terms')}
                  className="w-full p-4 flex items-center justify-between text-sm font-medium cursor-pointer"
                >
                  <span className="flex items-center gap-3">
                    <FileText className="w-4 h-4 text-[#C49A65]" />
                    Terms & Privacy Policy
                  </span>
                  <ArrowRight className="w-4 h-4 text-[#817466]" />
                </button>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      )}

      {/* SCREEN: VEHICLE DETAILS */}
      {screen === 'vehicle-details' && detailVehicle && (
        <div className="p-4 space-y-5 pb-28">
          <div className="rounded-3xl overflow-hidden bg-[#211A14] shadow-lg">
            <img
              src={detailVehicle.image}
              alt={detailVehicle.name}
              className="w-full h-56 object-cover"
            />
          </div>
          <div>
            <span className="px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-widest bg-[#211A14] text-[#E9D3B3]">
              {detailVehicle.category}
            </span>
            <h1 className="font-display font-bold text-2xl mt-2">{detailVehicle.name}</h1>
            <p className="text-sm text-[#817466] mt-2 leading-relaxed">{detailVehicle.summary}</p>
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="glass-card-light rounded-2xl p-3.5">
              <span className="text-[#817466] block">Passenger Capacity</span>
              <span className="font-semibold text-[#211A14]">{detailVehicle.passengerPlaceholder}</span>
            </div>
            <div className="glass-card-light rounded-2xl p-3.5">
              <span className="text-[#817466] block">Luggage Capacity</span>
              <span className="font-semibold text-[#211A14]">{detailVehicle.luggagePlaceholder}</span>
            </div>
          </div>

          <div className="fixed bottom-24 inset-x-0 max-w-md mx-auto px-4 z-20">
            <button
              type="button"
              onClick={() => startBookingForVehicle(detailVehicle.id)}
              className="gold-glow-btn w-full py-4 rounded-2xl bg-[#211A14] text-[#FAF6F0] font-semibold text-sm cursor-pointer shadow-xl"
            >
              Book Now — Enquire
            </button>
          </div>
        </div>
      )}

      {/* SCREEN: BOOKING DETAILS */}
      {screen === 'booking-details' && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setScreen('customer-details');
          }}
          className="p-4 space-y-4"
        >
          <h1 className="font-display font-bold text-2xl">Booking Details</h1>
          <div className="space-y-3">
            <label className="block">
              <span className="text-xs font-semibold text-[#493323] flex items-center gap-1.5 mb-1">
                <MapPin className="w-3.5 h-3.5 text-[#C49A65]" /> Pickup Location
              </span>
              <input
                type="text"
                required
                value={bookingDraft.pickupLocation}
                onChange={(e) =>
                  setBookingDraft((p) => ({ ...p, pickupLocation: e.target.value }))
                }
                placeholder="City, Airport, or Address"
                className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-3 text-sm"
              />
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[#493323] mb-1 block">Destination</span>
              <input
                type="text"
                required
                value={bookingDraft.dropLocation}
                onChange={(e) =>
                  setBookingDraft((p) => ({ ...p, dropLocation: e.target.value }))
                }
                placeholder="Drop City or Venue"
                className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-3 text-sm"
              />
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="text-xs font-semibold text-[#493323] flex items-center gap-1 mb-1">
                  <Calendar className="w-3.5 h-3.5 text-[#C49A65]" /> Date
                </span>
                <input
                  type="date"
                  value={bookingDraft.pickupDate}
                  onChange={(e) =>
                    setBookingDraft((p) => ({ ...p, pickupDate: e.target.value }))
                  }
                  className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3 py-2.5 text-xs"
                />
              </label>
              <label className="block">
                <span className="text-xs font-semibold text-[#493323] flex items-center gap-1 mb-1">
                  <Clock className="w-3.5 h-3.5 text-[#C49A65]" /> Time
                </span>
                <input
                  type="time"
                  value={bookingDraft.pickupTime}
                  onChange={(e) =>
                    setBookingDraft((p) => ({ ...p, pickupTime: e.target.value }))
                  }
                  className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3 py-2.5 text-xs"
                />
              </label>
            </div>
            <label className="block">
              <span className="text-xs font-semibold text-[#493323] mb-1 block">Journey Type</span>
              <select
                value={bookingDraft.journeyType}
                onChange={(e) =>
                  setBookingDraft((p) => ({ ...p, journeyType: e.target.value as JourneyType }))
                }
                className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-3 text-sm"
              >
                {JOURNEY_TYPES.map((jt) => (
                  <option key={jt} value={jt}>{jt}</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[#493323] mb-1 block">Selected Vehicle</span>
              <select
                value={bookingDraft.vehicleId}
                onChange={(e) =>
                  setBookingDraft((p) => ({ ...p, vehicleId: e.target.value }))
                }
                className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-3 text-sm"
              >
                <option value="">Select a vehicle</option>
                {activeVehicles.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name} ({v.category})
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="text-xs font-semibold text-[#493323] mb-1 block">Selected Package</span>
              <select
                value={bookingDraft.packageId}
                onChange={(e) =>
                  setBookingDraft((p) => ({ ...p, packageId: e.target.value }))
                }
                className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-3 text-sm"
              >
                <option value="">Select duty package</option>
                {activePackages.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.title}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <button
            type="submit"
            className="gold-glow-btn w-full py-4 rounded-2xl bg-[#211A14] text-[#FAF6F0] font-semibold text-sm cursor-pointer"
          >
            Next: Customer Details
          </button>
        </form>
      )}

      {/* SCREEN: CUSTOMER DETAILS */}
      {screen === 'customer-details' && (
        <form onSubmit={handleConfirmBooking} className="p-4 space-y-4">
          <h1 className="font-display font-bold text-2xl">Customer Details</h1>
          <input
            type="text"
            required
            placeholder="Full Name *"
            value={bookingDraft.customerName}
            onChange={(e) =>
              setBookingDraft((p) => ({ ...p, customerName: e.target.value }))
            }
            className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-3 text-sm"
          />
          <input
            type="tel"
            required
            placeholder="Mobile Number *"
            value={bookingDraft.customerMobile}
            onChange={(e) =>
              setBookingDraft((p) => ({ ...p, customerMobile: e.target.value }))
            }
            className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-3 text-sm"
          />
          <input
            type="email"
            placeholder="Email Address"
            value={bookingDraft.customerEmail}
            onChange={(e) =>
              setBookingDraft((p) => ({ ...p, customerEmail: e.target.value }))
            }
            className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-3 text-sm"
          />
          <textarea
            rows={3}
            placeholder="Special Requirements (Optional)"
            value={bookingDraft.specialRequirements}
            onChange={(e) =>
              setBookingDraft((p) => ({ ...p, specialRequirements: e.target.value }))
            }
            className="w-full rounded-xl bg-white border border-[#C49A65]/30 px-3.5 py-3 text-sm resize-none"
          />
          <button
            type="submit"
            className="gold-glow-btn w-full py-4 rounded-2xl bg-[#C49A65] text-[#211A14] font-semibold text-sm cursor-pointer"
          >
            Submit Booking Enquiry
          </button>
        </form>
      )}

      {/* SCREEN: BOOKING CONFIRMATION */}
      {screen === 'booking-confirmation' && confirmedEnquiry && (
        <div className="p-6 text-center space-y-5">
          <motion.div
            initial={{ scale: 0.75, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            className="flex flex-col items-center gap-3"
          >
            <BrandLogo variant="light" size="lg" showWordmark={false} />
            <CheckCircle2 className="w-12 h-12 text-[#C49A65]" />
          </motion.div>

          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C49A65]">
              Enquiry Confirmed
            </p>
            <h1 className="font-display font-bold text-2xl mt-1">{confirmedEnquiry.id}</h1>
            <p className="text-xs text-[#817466] mt-2">
              Our concierge team will confirm availability & tariff shortly.
            </p>
          </div>

          <div className="glass-card-light rounded-2xl p-4 text-left text-xs space-y-1.5">
            <p><span className="text-[#817466]">Vehicle:</span> <strong>{confirmedEnquiry.vehicleName}</strong></p>
            <p><span className="text-[#817466]">Package:</span> <strong>{confirmedEnquiry.packageTitle}</strong></p>
            <p><span className="text-[#817466]">Route:</span> <strong>{confirmedEnquiry.pickupLocation} → {confirmedEnquiry.dropLocation}</strong></p>
          </div>

          <a
            href={buildWhatsAppUrl(confirmedEnquiry)}
            target="_blank"
            rel="noopener noreferrer"
            className="gold-glow-btn w-full py-3.5 rounded-2xl bg-[#211A14] text-[#FAF6F0] font-semibold text-sm flex items-center justify-center gap-2"
          >
            <MessageCircle className="w-4 h-4 text-[#C49A65]" />
            <span>WhatsApp Concierge</span>
          </a>

          <a
            href={buildMailtoUrl(confirmedEnquiry)}
            className="w-full py-3.5 rounded-2xl bg-[#C49A65] text-[#211A14] font-semibold text-sm flex items-center justify-center gap-2"
          >
            <Mail className="w-4 h-4" />
            <span>Email Enquiry</span>
          </a>

          <button
            type="button"
            onClick={() => {
              resetBookingDraft();
              setActiveTab('bookings');
              setScreen('main');
            }}
            className="w-full py-3 rounded-2xl border border-[#C49A65]/40 text-sm font-semibold cursor-pointer"
          >
            View My Bookings
          </button>
        </div>
      )}

      {/* Info Modal for About / Terms */}
      {infoModal && (
        <div
          className="fixed inset-0 z-50 bg-[#211A14]/70 backdrop-blur-sm flex items-end justify-center p-4"
          onClick={() => setInfoModal(null)}
        >
          <div
            role="dialog"
            aria-modal="true"
            aria-label={infoModal === 'about' ? 'About CARINN SERVICES' : 'Terms and Privacy Policy'}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-3xl bg-[#FAF6F0] p-6 space-y-3 border border-[#C49A65]/35"
          >
            <h3 className="font-display font-bold text-lg">
              {infoModal === 'about' ? 'About CARINN SERVICES' : 'Terms & Privacy'}
            </h3>
            <p className="text-xs text-[#493323] leading-relaxed">
              {infoModal === 'about'
                ? 'CARINN SERVICES is a leading car vendor specializing in Sedan and SUV vehicles across PAN India, dedicated to exceptional customer satisfaction and reliable mobility.'
                : 'All bookings submitted on CARINN SERVICES are enquiries until vehicle availability and tariffs are confirmed by our concierge desk.'}
            </p>
            <button
              type="button"
              onClick={() => setInfoModal(null)}
              className="w-full py-3 rounded-xl bg-[#211A14] text-[#FAF6F0] text-xs font-semibold cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}

      {/* Desktop-Style Mobile Footer */}
      {screen === 'main' && (
        <footer className="mt-6 bg-[#211A14] text-[#FAF6F0] border-t border-[#C49A65]/25 px-5 pt-10 pb-28 space-y-8">
          <div>
            <BrandLogo variant="dark" size="lg" showWordmark />
            <p className="mt-4 text-xs text-[#E9D3B3]/75 leading-relaxed">
              Premium car rental & mobility services specializing in Sedan and SUV vehicles across {settings.coverage}.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-6 text-xs">
            <div>
              <h4 className="font-display font-semibold uppercase tracking-[0.18em] text-[#C49A65] mb-3">
                Navigation
              </h4>
              <ul className="space-y-2 text-[#FAF6F0]/80">
                <li>
                  <button type="button" onClick={() => setActiveTab('home')} className="hover:text-[#E9D3B3] cursor-pointer">
                    Home
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setActiveTab('fleet')} className="hover:text-[#E9D3B3] cursor-pointer">
                    Fleet
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setActiveTab('bookings')} className="hover:text-[#E9D3B3] cursor-pointer">
                    My Bookings
                  </button>
                </li>
                <li>
                  <button type="button" onClick={() => setActiveTab('contact')} className="hover:text-[#E9D3B3] cursor-pointer">
                    Contact
                  </button>
                </li>
              </ul>
            </div>

            <div>
              <h4 className="font-display font-semibold uppercase tracking-[0.18em] text-[#C49A65] mb-3">
                Concierge
              </h4>
              <ul className="space-y-2 text-[#FAF6F0]/85">
                <li>
                  <a href={`tel:+91${settings.phone.replace(/^0/, '')}`} className="hover:text-[#E9D3B3]">
                    {settings.phone}
                  </a>
                </li>
                <li className="break-all">
                  <a href={`mailto:${settings.primaryEmail}`} className="hover:text-[#E9D3B3]">
                    {settings.primaryEmail}
                  </a>
                </li>
                <li className="break-all">
                  <a href={`mailto:${settings.secondaryEmail}`} className="hover:text-[#E9D3B3]">
                    {settings.secondaryEmail}
                  </a>
                </li>
                <li className="text-[#E9D3B3]/75">{settings.coverage} Coverage</li>
              </ul>
            </div>
          </div>

          <div className="pt-5 border-t border-white/10 flex flex-col items-center gap-1.5 text-[11px] text-[#E9D3B3]/60 text-center">
            <p>© {new Date().getFullYear()} {settings.brandName}. All rights reserved.</p>
            <p className="tracking-[0.18em] uppercase">{settings.tagline}</p>
          </div>
        </footer>
      )}

      {/* FIXED BOTTOM NAVIGATION — Matching Desktop Espresso & Gold Theme */}
      <nav
        aria-label="Mobile Navigation"
        className="fixed bottom-0 inset-x-0 max-w-md mx-auto z-40 bg-[#211A14]/95 backdrop-blur-xl border-t border-[#C49A65]/25 px-2 pt-1.5 pb-safe grid grid-cols-5 shadow-[0_-8px_30px_rgba(0,0,0,0.28)]"
      >
        {(
          [
            { id: 'home', label: 'Home', icon: Home },
            { id: 'fleet', label: 'Fleet', icon: Car },
            { id: 'bookings', label: 'Bookings', icon: ClipboardList },
            { id: 'contact', label: 'Contact', icon: Phone },
            { id: 'profile', label: 'Profile', icon: User },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id && screen === 'main';
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                setActiveTab(tab.id);
                setScreen('main');
              }}
              className={`flex flex-col items-center justify-center min-h-[50px] py-1.5 rounded-xl transition-colors cursor-pointer ${
                active
                  ? 'text-[#E9D3B3]'
                  : 'text-[#FAF6F0]/65 hover:text-[#FAF6F0]'
              }`}
            >
              <Icon className={`w-5 h-5 ${active ? 'text-[#C49A65]' : ''}`} />
              <span className={`text-[10px] mt-1 font-medium ${active ? 'text-[#E9D3B3]' : ''}`}>
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>
    </div>
  );
};

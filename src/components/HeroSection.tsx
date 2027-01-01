import React, { useRef, useState } from 'react';
import { motion, useReducedMotion, useScroll, useTransform } from 'framer-motion';
import { Calendar, ChevronDown, Clock, Compass, MapPin, Navigation, Search, ArrowRight } from 'lucide-react';
import { HERO_IMAGE_PATH } from '../data/brandData';
import { useApp } from '../context/AppContext';
import { JourneyType } from '../types';

const JOURNEY_TYPES: JourneyType[] = [
  'City Travel',
  'Corporate / Business',
  'Airport Transfer',
  'Outstation',
];

interface HeroSectionProps {
  onExploreFleet?: () => void;
}

export const HeroSection: React.FC<HeroSectionProps> = ({ onExploreFleet }) => {
  const { openBookingModal } = useApp();
  const prefersReduced = useReducedMotion();
  const { scrollY } = useScroll();
  const yBg = useTransform(scrollY, [0, 650], [0, prefersReduced ? 0 : 110]);
  const scaleBg = useTransform(scrollY, [0, 650], [1, prefersReduced ? 1 : 1.06]);
  const opacityHeroText = useTransform(scrollY, [0, 420], [1, prefersReduced ? 1 : 0.25]);

  const [pickupLocation, setPickupLocation] = useState('');
  const [dropLocation, setDropLocation] = useState('');
  const [pickupDate, setPickupDate] = useState('');
  const [pickupTime, setPickupTime] = useState('');
  const [journeyType, setJourneyType] = useState<JourneyType>('City Travel');

  const dateInputRef = useRef<HTMLInputElement | null>(null);
  const timeInputRef = useRef<HTMLInputElement | null>(null);

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;

  const openNativePicker = (input: HTMLInputElement | null) => {
    if (!input) return;
    input.focus({ preventScroll: true });
    try {
      const pickerInput = input as HTMLInputElement & { showPicker?: () => void };
      if (typeof pickerInput.showPicker === 'function') {
        pickerInput.showPicker();
      }
    } catch {
      // Fallback: native input focus/click behavior handles browsers without showPicker()
    }
  };

  const handleSearchRide = (e: React.FormEvent) => {
    e.preventDefault();
    const hasCompleteJourney =
      pickupLocation.trim().length > 0 &&
      dropLocation.trim().length > 0 &&
      pickupDate.trim().length > 0 &&
      pickupTime.trim().length > 0;
    openBookingModal(
      {
        pickupLocation,
        dropLocation,
        pickupDate,
        pickupTime,
        journeyType,
      },
      hasCompleteJourney ? 2 : 1
    );
  };

  const containerVariants = {
    hidden: {},
    visible: {
      transition: {
        staggerChildren: prefersReduced ? 0 : 0.12,
        delayChildren: prefersReduced ? 0 : 0.08,
      },
    },
  };

  const itemVariants = {
    hidden: prefersReduced ? { opacity: 1, y: 0 } : { opacity: 0, y: 24 },
    visible: {
      opacity: 1,
      y: 0,
      transition: { duration: 0.75, ease: [0.22, 1, 0.36, 1] as const },
    },
  };

  return (
    <section id="home" className="relative min-h-[92vh] min-h-[92svh] sm:min-h-[95vh] flex flex-col justify-between bg-[#211A14]">
      {/* Cinematic Parallax & Ken Burns Background */}
      <div className="absolute inset-0 overflow-hidden pointer-events-none">
        <motion.div
          style={{ y: yBg, scale: scaleBg }}
          initial={prefersReduced ? false : { scale: 1.05, opacity: 0.85 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ duration: 1.4, ease: [0.22, 1, 0.36, 1] }}
          className="absolute inset-0 will-change-transform"
        >
          <img
            src={HERO_IMAGE_PATH}
            alt="Luxury black executive sedan at golden hour"
            className="w-full h-full object-cover object-[62%_62%] md:object-[62%_65%]"
          />
          <div className="absolute inset-0 bg-gradient-to-r from-[#211A14]/78 via-[#211A14]/25 to-transparent" />
          <div className="absolute inset-0 bg-gradient-to-t from-[#211A14]/65 via-transparent to-[#211A14]/20" />
        </motion.div>

        {/* Ambient Golden-Hour Light Shimmer */}
        {!prefersReduced && (
          <motion.div
            aria-hidden="true"
            animate={{ x: ['-15%', '15%', '-15%'], opacity: [0.18, 0.32, 0.18] }}
            transition={{ duration: 14, repeat: Infinity, ease: 'easeInOut' }}
            className="absolute -top-24 right-1/4 w-[520px] h-[520px] rounded-full bg-[#C49A65]/20 blur-[130px]"
          />
        )}
      </div>

      {/* Hero Copy */}
      <motion.div
        style={{ opacity: opacityHeroText }}
        className="relative z-10 max-w-7xl mx-auto w-full px-5 sm:px-8 pt-24 sm:pt-28 lg:pt-32 pb-6"
      >
        <motion.div
          variants={containerVariants}
          initial="hidden"
          animate="visible"
          className="max-w-xl"
        >
          <motion.div
            variants={itemVariants}
            className="inline-flex items-center gap-2.5 px-3.5 py-1.5 rounded-full glass-dark text-[#E9D3B3] text-xs font-medium tracking-[0.2em] uppercase mb-6"
          >
            <motion.span
              animate={prefersReduced ? undefined : { scale: [1, 1.35, 1], opacity: [0.75, 1, 0.75] }}
              transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
              className="h-1.5 w-1.5 rounded-full bg-[#C49A65]"
            />
            PAN India Chauffeur-Driven Mobility
          </motion.div>

          <motion.h1
            variants={itemVariants}
            className="font-display font-bold text-4xl sm:text-6xl lg:text-[64px] leading-[1.06] tracking-tight text-[#FAF6F0]"
          >
            Every Journey
            <br />
            <span className="text-[#E9D3B3]">Deserves Excellence.</span>
          </motion.h1>

          <motion.p
            variants={itemVariants}
            className="mt-5 text-base sm:text-lg text-[#FAF6F0]/80 font-light max-w-xl leading-relaxed"
          >
            Premium travel. Thoughtful service. Wherever life takes you.
          </motion.p>

          <motion.div variants={itemVariants} className="mt-8 flex flex-wrap items-center gap-4">
            <motion.button
              type="button"
              whileHover={prefersReduced ? undefined : { scale: 1.03, y: -2 }}
              whileTap={prefersReduced ? undefined : { scale: 0.98 }}
              onClick={() => openBookingModal({}, 1)}
              className="gold-glow-btn inline-flex items-center gap-2.5 px-7 py-3.5 rounded-full bg-[#C49A65] hover:bg-[#d3aa74] text-[#211A14] font-semibold text-sm tracking-wide cursor-pointer"
            >
              <span>Book Your Ride</span>
              <ArrowRight className="w-4 h-4" />
            </motion.button>

            <motion.a
              href={`${import.meta.env.BASE_URL}fleet`}
              whileHover={prefersReduced ? undefined : { scale: 1.03, y: -2 }}
              whileTap={prefersReduced ? undefined : { scale: 0.98 }}
              onClick={(e) => {
                if (onExploreFleet) {
                  e.preventDefault();
                  onExploreFleet();
                }
              }}
              className="inline-flex items-center gap-2 px-7 py-3.5 rounded-full border border-[#E9D3B3]/40 text-[#FAF6F0] hover:bg-[#FAF6F0]/10 font-medium text-sm tracking-wide transition-colors"
            >
              <span>Explore Our Fleet</span>
            </motion.a>
          </motion.div>
        </motion.div>
      </motion.div>

      {/* Compact Dark-Glass Horizontal Booking Search Panel inside bottom of Hero */}
      <div className="relative z-20 max-w-5xl mx-auto w-full px-4 sm:px-6 pb-5 sm:pb-7">
        <motion.form
          onSubmit={handleSearchRide}
          initial={prefersReduced ? false : { opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.85, delay: 0.35, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-2xl bg-[#211A14]/78 backdrop-blur-xl border border-[#C49A65]/35 p-2.5 sm:p-3 shadow-[0_20px_50px_rgba(0,0,0,0.45)] overflow-hidden"
        >
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-2 sm:gap-2.5 items-end">
            <label className="flex flex-col gap-1 min-w-0">
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#E9D3B3]/90 flex items-center gap-1 whitespace-nowrap">
                <MapPin className="w-3 h-3 text-[#C49A65] shrink-0" />
                Pickup Location
              </span>
              <input
                type="text"
                placeholder="City or airport"
                value={pickupLocation}
                onChange={(e) => setPickupLocation(e.target.value)}
                className="w-full h-[34px] rounded-lg bg-[#FAF6F0]/10 hover:bg-[#FAF6F0]/14 border border-[#C49A65]/25 px-2.5 text-xs text-[#FAF6F0] placeholder:text-[#E9D3B3]/50 focus:outline-none focus:ring-2 focus:ring-[#C49A65]/60 focus:border-[#C49A65]"
              />
            </label>

            <label className="flex flex-col gap-1 min-w-0">
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#E9D3B3]/90 flex items-center gap-1 whitespace-nowrap">
                <Navigation className="w-3 h-3 text-[#C49A65] shrink-0" />
                Drop Location
              </span>
              <input
                type="text"
                placeholder="Drop city or venue"
                value={dropLocation}
                onChange={(e) => setDropLocation(e.target.value)}
                className="w-full h-[34px] rounded-lg bg-[#FAF6F0]/10 hover:bg-[#FAF6F0]/14 border border-[#C49A65]/25 px-2.5 text-xs text-[#FAF6F0] placeholder:text-[#E9D3B3]/50 focus:outline-none focus:ring-2 focus:ring-[#C49A65]/60 focus:border-[#C49A65]"
              />
            </label>

            <label className="flex flex-col gap-1 min-w-0">
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#E9D3B3]/90 flex items-center gap-1 whitespace-nowrap">
                <Calendar className="w-3 h-3 text-[#C49A65] shrink-0" />
                Pickup Date
              </span>
              <input
                ref={dateInputRef}
                type="date"
                min={todayStr}
                value={pickupDate}
                onClick={() => openNativePicker(dateInputRef.current)}
                onChange={(e) => setPickupDate(e.target.value)}
                className="block w-full min-w-0 max-w-full appearance-none h-[34px] rounded-lg bg-[#FAF6F0]/10 hover:bg-[#FAF6F0]/14 border border-[#C49A65]/25 px-2.5 text-xs text-[#FAF6F0] [color-scheme:dark] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#C49A65]/60 focus:border-[#C49A65]"
              />
            </label>

            <label className="flex flex-col gap-1 min-w-0">
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#E9D3B3]/90 flex items-center gap-1 whitespace-nowrap">
                <Clock className="w-3 h-3 text-[#C49A65] shrink-0" />
                Pickup Time
              </span>
              <input
                ref={timeInputRef}
                type="time"
                value={pickupTime}
                onClick={() => openNativePicker(timeInputRef.current)}
                onChange={(e) => setPickupTime(e.target.value)}
                className="block w-full min-w-0 max-w-full appearance-none h-[34px] rounded-lg bg-[#FAF6F0]/10 hover:bg-[#FAF6F0]/14 border border-[#C49A65]/25 px-2.5 text-xs text-[#FAF6F0] [color-scheme:dark] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#C49A65]/60 focus:border-[#C49A65]"
              />
            </label>

            <label className="flex flex-col gap-1 min-w-0">
              <span className="text-[9.5px] font-semibold uppercase tracking-[0.12em] text-[#E9D3B3]/90 flex items-center gap-1 whitespace-nowrap">
                <Compass className="w-3 h-3 text-[#C49A65] shrink-0" />
                Journey Type
              </span>
              <div className="relative">
                <select
                  value={journeyType}
                  onChange={(e) => setJourneyType(e.target.value as JourneyType)}
                  className="w-full h-[34px] appearance-none rounded-lg bg-[#FAF6F0]/10 hover:bg-[#FAF6F0]/14 border border-[#C49A65]/25 pl-2.5 pr-7 text-xs text-[#FAF6F0] cursor-pointer focus:outline-none focus:ring-2 focus:ring-[#C49A65]/60 focus:border-[#C49A65]"
                >
                  {JOURNEY_TYPES.map((type) => (
                    <option key={type} value={type} className="bg-[#211A14] text-[#FAF6F0]">
                      {type}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-3.5 h-3.5 text-[#E9D3B3]/70 pointer-events-none absolute right-2 top-1/2 -translate-y-1/2" />
              </div>
            </label>

            <motion.button
              type="submit"
              whileHover={prefersReduced ? undefined : { scale: 1.02 }}
              whileTap={prefersReduced ? undefined : { scale: 0.98 }}
              className="gold-glow-btn w-full h-[34px] inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#C49A65] hover:bg-[#d3aa74] text-[#211A14] font-semibold text-xs px-3.5 cursor-pointer transition-colors whitespace-nowrap"
            >
              <Search className="w-3.5 h-3.5 text-[#211A14] shrink-0" />
              <span>Search Ride</span>
            </motion.button>
          </div>
        </motion.form>
      </div>
    </section>
  );
};

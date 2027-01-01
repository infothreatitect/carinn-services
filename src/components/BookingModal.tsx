import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Mail,
  MessageCircle,
  X,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { BookingDraft, BookingEnquiry, JourneyType } from '../types';
import { BrandLogo } from './BrandLogo';
import {
  BookingFieldErrors,
  BookingFieldName,
  clearBookingDraftFromSession,
  getMaxAllowedBookingStep,
  getTodayLocalIsoDate,
  validateAllBookingSteps,
  validateBookingStep,
} from '../utils/bookingValidation';

const STEPS = [
  'Journey Details',
  'Select Vehicle',
  'Duty Package',
  'Customer Details',
  'Review & Submit',
  'Confirmation',
];

const JOURNEY_TYPES: JourneyType[] = [
  'City Travel',
  'Corporate / Business',
  'Airport Transfer',
  'Outstation',
];

export const BookingModal: React.FC = () => {
  const {
    isBookingModalOpen,
    closeBookingModal,
    bookingModalStep,
    setBookingModalStep,
    bookingDraft,
    setBookingDraft,
    resetBookingDraft,
    vehicles,
    packages,
    submitBookingEnquiry,
    settings,
  } = useApp();

  const [confirmedEnquiry, setConfirmedEnquiry] = useState<BookingEnquiry | null>(null);
  const [fieldErrors, setFieldErrors] = useState<BookingFieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const stepContentRef = useRef<HTMLDivElement | null>(null);
  const stepperRef = useRef<HTMLDivElement | null>(null);
  const pickupDateInputRef = useRef<HTMLInputElement | null>(null);
  const pickupTimeInputRef = useRef<HTMLInputElement | null>(null);

  const openNativePicker = (input: HTMLInputElement | null) => {
    if (!input) return;
    input.focus({ preventScroll: true });
    const pickerInput = input as HTMLInputElement & { showPicker?: () => void };
    if (typeof pickerInput.showPicker === 'function') {
      try {
        pickerInput.showPicker();
      } catch {
        // Fallback: native focus/click handles picker on browsers without showPicker()
      }
    }
  };

  const activeVehicles = vehicles.filter((v) => v.active);
  const activePackages = packages.filter((p) => p.active);

  const selectedVehicle = activeVehicles.find((v) => v.id === bookingDraft.vehicleId);
  const selectedPackage = activePackages.find((p) => p.id === bookingDraft.packageId);
  const maxAllowedStep = getMaxAllowedBookingStep(bookingDraft, activeVehicles, activePackages);
  const todayIso = getTodayLocalIsoDate();

  useEffect(() => {
    if (!isBookingModalOpen) {
      setFieldErrors({});
      setSubmitError(null);
      setIsSubmitting(false);
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeBookingModal();
    };
    window.addEventListener('keydown', onKey);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prevOverflow;
    };
  }, [isBookingModalOpen]);

  useEffect(() => {
    if (!isBookingModalOpen) return;
    if (stepContentRef.current) {
      stepContentRef.current.scrollTop = 0;
    }
    if (stepperRef.current) {
      const activeBtn = stepperRef.current.querySelector<HTMLElement>('[aria-current="step"]');
      if (activeBtn) {
        activeBtn.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
      }
    }
  }, [bookingModalStep, isBookingModalOpen]);

  const focusFirstInvalidField = (errors: BookingFieldErrors) => {
    const firstKey = Object.keys(errors)[0];
    if (!firstKey || !stepContentRef.current) return;
    requestAnimationFrame(() => {
      const target = stepContentRef.current?.querySelector<HTMLElement>(
        `[data-booking-field="${firstKey}"]`
      );
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.focus({ preventScroll: true });
      }
    });
  };

  const updateDraftField = <K extends keyof BookingDraft>(field: K, value: BookingDraft[K]) => {
    const nextDraft = { ...bookingDraft, [field]: value };
    setBookingDraft(nextDraft);
    setSubmitError(null);
    if (fieldErrors[field as BookingFieldName]) {
      const nextStepErrors = validateBookingStep(
        bookingModalStep,
        nextDraft,
        activeVehicles,
        activePackages
      );
      setFieldErrors((prev) => {
        const updated = { ...prev };
        if (nextStepErrors[field as BookingFieldName]) {
          updated[field as BookingFieldName] = nextStepErrors[field as BookingFieldName];
        } else {
          delete updated[field as BookingFieldName];
        }
        return updated;
      });
    }
  };

  const handleClose = () => {
    if (isSubmitting) return;
    closeBookingModal();
    setFieldErrors({});
    setSubmitError(null);
    if (confirmedEnquiry) {
      setConfirmedEnquiry(null);
      resetBookingDraft();
    }
  };

  const handleContinue = () => {
    const errors = validateBookingStep(
      bookingModalStep,
      bookingDraft,
      activeVehicles,
      activePackages
    );
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      focusFirstInvalidField(errors);
      return;
    }
    setFieldErrors({});
    setSubmitError(null);
    setBookingModalStep((s) => Math.min(5, s + 1));
  };

  const handleStepSelect = (targetStep: number) => {
    if (targetStep === bookingModalStep) return;
    if (targetStep < bookingModalStep) {
      setFieldErrors({});
      setSubmitError(null);
      setBookingModalStep(targetStep);
      return;
    }
    if (targetStep <= maxAllowedStep) {
      setFieldErrors({});
      setSubmitError(null);
      setBookingModalStep(targetStep);
      return;
    }
    const errors = validateBookingStep(
      bookingModalStep,
      bookingDraft,
      activeVehicles,
      activePackages
    );
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      focusFirstInvalidField(errors);
    }
  };

  const handleConfirmSubmit = async () => {
    if (isSubmitting) return;
    setSubmitError(null);

    const validation = validateAllBookingSteps(bookingDraft, activeVehicles, activePackages);
    if (!validation.valid && validation.firstInvalidStep !== null) {
      setFieldErrors(validation.errors);
      setBookingModalStep(validation.firstInvalidStep);
      setSubmitError('Please complete all required fields before submitting.');
      return;
    }

    setIsSubmitting(true);
    try {
      const record = await submitBookingEnquiry(bookingDraft);
      clearBookingDraftFromSession();
      setConfirmedEnquiry(record);
      setFieldErrors({});
      setBookingModalStep(6);
    } catch (err) {
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Unable to submit your booking enquiry. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const buildWhatsAppLink = (enq: BookingEnquiry) => {
    if (enq.notifications?.whatsappUrl) return enq.notifications.whatsappUrl;
    const text = `Hello CARINN SERVICES,%0ABooking Enquiry ID: *${enq.id}*%0AName: ${enq.customerName}%0APhone: ${enq.customerMobile}%0APickup: ${enq.pickupLocation}%0ADrop: ${enq.dropLocation}%0ADate & Time: ${enq.pickupDate} ${enq.pickupTime}%0AVehicle: ${enq.vehicleName}%0APackage: ${enq.packageTitle}%0AJourney: ${enq.journeyType}`;
    return `https://wa.me/${settings.whatsappNumber}?text=${text}`;
  };

  const buildMailtoLink = (enq: BookingEnquiry) => {
    if (enq.notifications?.mailtoUrl) return enq.notifications.mailtoUrl;
    const subject = encodeURIComponent(`CARINN Booking Enquiry ${enq.id} - ${enq.customerName}`);
    const body = encodeURIComponent(
      `Booking Enquiry ID: ${enq.id}\nName: ${enq.customerName}\nPhone: ${enq.customerMobile}\nPickup: ${enq.pickupLocation}\nDrop: ${enq.dropLocation}\nDate & Time: ${enq.pickupDate} ${enq.pickupTime}\nVehicle: ${enq.vehicleName}\nPackage: ${enq.packageTitle}`
    );
    return `mailto:${settings.primaryEmail}?cc=${encodeURIComponent(settings.secondaryEmail)}&subject=${subject}&body=${body}`;
  };

  return (
    <AnimatePresence>
      {isBookingModalOpen && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-50 bg-[#211A14]/75 backdrop-blur-md flex items-center justify-center p-3 sm:p-6 overflow-hidden"
          onClick={handleClose}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Booking enquiry"
            initial={{ opacity: 0, scale: 0.96, y: 20 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 20 }}
            transition={{ duration: 0.28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[92dvh] sm:max-h-[90dvh] flex flex-col rounded-3xl bg-[#FAF6F0] border border-[#C49A65]/40 shadow-2xl overflow-hidden my-auto"
          >
            {/* Modal Header */}
            <div className="shrink-0 bg-[#211A14] text-[#FAF6F0] px-5 sm:px-6 py-3.5 sm:py-4 flex items-center justify-between border-b border-[#C49A65]/25">
              <BrandLogo variant="dark" size="sm" showWordmark />
              <button
                type="button"
                onClick={handleClose}
                aria-label="Close booking enquiry"
                className="h-9 w-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Stepper */}
            {bookingModalStep <= 5 && (
              <div className="shrink-0 px-4 sm:px-6 pt-3.5 sm:pt-4 pb-3 border-b border-[#C49A65]/20 bg-white/50">
                <div
                  ref={stepperRef}
                  className="flex items-center justify-between gap-2 overflow-x-auto no-scrollbar"
                >
                  {STEPS.slice(0, 5).map((label, idx) => {
                    const stepNum = idx + 1;
                    const done = bookingModalStep > stepNum;
                    const current = bookingModalStep === stepNum;
                    const canNavigate = stepNum <= bookingModalStep || stepNum <= maxAllowedStep;
                    return (
                      <button
                        key={label}
                        type="button"
                        disabled={!canNavigate}
                        aria-current={current ? 'step' : undefined}
                        aria-disabled={!canNavigate}
                        onClick={() => handleStepSelect(stepNum)}
                        className={`flex items-center gap-2 shrink-0 rounded-full py-1 pr-2 transition-opacity ${
                          canNavigate
                            ? 'cursor-pointer hover:opacity-85'
                            : 'cursor-not-allowed opacity-55'
                        }`}
                      >
                        <span
                          className={`h-6 w-6 rounded-full text-xs font-bold flex items-center justify-center ${
                            done
                              ? 'bg-[#C49A65] text-[#211A14]'
                              : current
                              ? 'bg-[#211A14] text-[#FAF6F0]'
                              : 'bg-[#E9D3B3]/50 text-[#817466]'
                          }`}
                        >
                          {done ? <Check className="w-3.5 h-3.5" /> : stepNum}
                        </span>
                        <span
                          className={`text-xs font-medium ${
                            current ? 'text-[#211A14]' : 'text-[#817466]'
                          }`}
                        >
                          {label}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Step Content */}
            <div
              ref={stepContentRef}
              className="flex-1 min-h-0 overflow-y-auto overscroll-y-contain touch-pan-y p-5 sm:p-8"
            >
              {/* STEP 1: Journey Details */}
              {bookingModalStep === 1 && (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-display font-bold text-2xl text-[#211A14]">
                      Journey Details
                    </h3>
                    <p className="text-sm text-[#817466]">
                      Share your pickup, destination, and schedule for your enquiry. All fields marked * are required.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-[#493323]">Pickup Location *</span>
                      <input
                        type="text"
                        required
                        data-booking-field="pickupLocation"
                        aria-invalid={Boolean(fieldErrors.pickupLocation)}
                        value={bookingDraft.pickupLocation}
                        onChange={(e) => updateDraftField('pickupLocation', e.target.value)}
                        placeholder="City, Airport, or Address"
                        className={`rounded-xl bg-white border px-4 py-3 text-sm focus:outline-none ${
                          fieldErrors.pickupLocation
                            ? 'border-red-500 ring-1 ring-red-500/30'
                            : 'border-[#C49A65]/30 focus:border-[#C49A65]'
                        }`}
                      />
                      {fieldErrors.pickupLocation && (
                        <span className="text-xs font-medium text-red-600">
                          {fieldErrors.pickupLocation}
                        </span>
                      )}
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-[#493323]">Drop Location *</span>
                      <input
                        type="text"
                        required
                        data-booking-field="dropLocation"
                        aria-invalid={Boolean(fieldErrors.dropLocation)}
                        value={bookingDraft.dropLocation}
                        onChange={(e) => updateDraftField('dropLocation', e.target.value)}
                        placeholder="Destination City or Venue"
                        className={`rounded-xl bg-white border px-4 py-3 text-sm focus:outline-none ${
                          fieldErrors.dropLocation
                            ? 'border-red-500 ring-1 ring-red-500/30'
                            : 'border-[#C49A65]/30 focus:border-[#C49A65]'
                        }`}
                      />
                      {fieldErrors.dropLocation && (
                        <span className="text-xs font-medium text-red-600">
                          {fieldErrors.dropLocation}
                        </span>
                      )}
                    </label>
                    <label className="flex flex-col gap-1.5 min-w-0">
                      <span className="text-xs font-semibold text-[#493323]">Pickup Date *</span>
                      <input
                        ref={pickupDateInputRef}
                        type="date"
                        required
                        min={todayIso}
                        data-booking-field="pickupDate"
                        aria-invalid={Boolean(fieldErrors.pickupDate)}
                        value={bookingDraft.pickupDate}
                        onClick={() => openNativePicker(pickupDateInputRef.current)}
                        onChange={(e) => updateDraftField('pickupDate', e.target.value)}
                        className={`block w-full min-w-0 max-w-full appearance-none rounded-xl bg-white border px-4 py-3 text-sm cursor-pointer focus:outline-none ${
                          fieldErrors.pickupDate
                            ? 'border-red-500 ring-1 ring-red-500/30'
                            : 'border-[#C49A65]/30 focus:border-[#C49A65]'
                        }`}
                      />
                      {fieldErrors.pickupDate && (
                        <span className="text-xs font-medium text-red-600">
                          {fieldErrors.pickupDate}
                        </span>
                      )}
                    </label>
                    <label className="flex flex-col gap-1.5 min-w-0">
                      <span className="text-xs font-semibold text-[#493323]">Pickup Time *</span>
                      <input
                        ref={pickupTimeInputRef}
                        type="time"
                        required
                        data-booking-field="pickupTime"
                        aria-invalid={Boolean(fieldErrors.pickupTime)}
                        value={bookingDraft.pickupTime}
                        onClick={() => openNativePicker(pickupTimeInputRef.current)}
                        onChange={(e) => updateDraftField('pickupTime', e.target.value)}
                        className={`block w-full min-w-0 max-w-full appearance-none rounded-xl bg-white border px-4 py-3 text-sm cursor-pointer focus:outline-none ${
                          fieldErrors.pickupTime
                            ? 'border-red-500 ring-1 ring-red-500/30'
                            : 'border-[#C49A65]/30 focus:border-[#C49A65]'
                        }`}
                      />
                      {fieldErrors.pickupTime && (
                        <span className="text-xs font-medium text-red-600">
                          {fieldErrors.pickupTime}
                        </span>
                      )}
                    </label>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold text-[#493323] mb-2">
                      Journey Type *
                    </span>
                    <div
                      data-booking-field="journeyType"
                      tabIndex={-1}
                      className={`grid grid-cols-2 sm:grid-cols-4 gap-2.5 rounded-2xl ${
                        fieldErrors.journeyType ? 'p-2 border border-red-500 bg-red-50/40' : ''
                      }`}
                    >
                      {JOURNEY_TYPES.map((jt) => (
                        <button
                          key={jt}
                          type="button"
                          onClick={() => updateDraftField('journeyType', jt)}
                          className={`py-2.5 px-3 rounded-xl text-xs font-semibold border cursor-pointer transition-all ${
                            bookingDraft.journeyType === jt
                              ? 'bg-[#211A14] text-[#FAF6F0] border-[#211A14]'
                              : 'bg-white text-[#493323] border-[#C49A65]/30 hover:border-[#C49A65]'
                          }`}
                        >
                          {jt}
                        </button>
                      ))}
                    </div>
                    {fieldErrors.journeyType && (
                      <span className="text-xs font-medium text-red-600 mt-1.5 block">
                        {fieldErrors.journeyType}
                      </span>
                    )}
                  </div>
                </div>
              )}

              {/* STEP 2: Vehicle Selection */}
              {bookingModalStep === 2 && (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-display font-bold text-2xl text-[#211A14]">
                      Select Preferred Vehicle *
                    </h3>
                    <p className="text-sm text-[#817466]">
                      Choose from our Sedan & SUV fleet. Availability is confirmed upon enquiry.
                    </p>
                  </div>

                  {selectedVehicle && (
                    <div className="rounded-2xl bg-[#211A14] text-[#FAF6F0] p-3.5 border border-[#C49A65]/50 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={selectedVehicle.image}
                          alt={selectedVehicle.name}
                          className="w-16 h-11 rounded-lg object-cover shrink-0"
                        />
                        <div className="min-w-0">
                          <span className="text-[10px] uppercase tracking-widest font-semibold text-[#E9D3B3] block">
                            Selected Vehicle · {selectedVehicle.category}
                          </span>
                          <p className="font-display font-bold text-sm truncate">
                            {selectedVehicle.name}
                          </p>
                        </div>
                      </div>
                      <span className="text-[11px] font-semibold px-3 py-1 rounded-full bg-[#C49A65] text-[#211A14] shrink-0">
                        Active Selection
                      </span>
                    </div>
                  )}

                  <div
                    data-booking-field="vehicleId"
                    tabIndex={-1}
                    className={`grid grid-cols-1 sm:grid-cols-2 gap-3.5 rounded-2xl ${
                      fieldErrors.vehicleId ? 'p-2.5 border border-red-500 bg-red-50/40' : ''
                    }`}
                  >
                    {activeVehicles.map((v) => {
                      const selected = bookingDraft.vehicleId === v.id;
                      return (
                        <button
                          key={v.id}
                          type="button"
                          onClick={() => updateDraftField('vehicleId', v.id)}
                          className={`text-left rounded-2xl p-3 border transition-all flex items-center gap-3.5 cursor-pointer ${
                            selected
                              ? 'bg-[#211A14] text-[#FAF6F0] border-[#C49A65] shadow-lg'
                              : 'bg-white text-[#211A14] border-[#C49A65]/25 hover:border-[#C49A65]'
                          }`}
                        >
                          <img
                            src={v.image}
                            alt={v.name}
                            loading="eager"
                            decoding="async"
                            className="w-24 h-16 rounded-xl object-cover shrink-0 bg-[#E9D3B3]/25"
                          />
                          <div>
                            <span
                              className={`text-[10px] uppercase tracking-widest font-semibold ${
                                selected ? 'text-[#E9D3B3]' : 'text-[#C49A65]'
                              }`}
                            >
                              {v.category}
                            </span>
                            <p className="font-display font-bold text-sm">{v.name}</p>
                            <p
                              className={`text-[11px] mt-0.5 ${
                                selected ? 'text-[#FAF6F0]/75' : 'text-[#817466]'
                              }`}
                            >
                              {v.passengerPlaceholder}
                            </p>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {fieldErrors.vehicleId && (
                    <span className="text-xs font-medium text-red-600 block">
                      {fieldErrors.vehicleId}
                    </span>
                  )}
                </div>
              )}

              {/* STEP 3: Package Selection */}
              {bookingModalStep === 3 && (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-display font-bold text-2xl text-[#211A14]">
                      Select Duty Package *
                    </h3>
                    <p className="text-sm text-[#817466]">
                      All duty tariffs are shared upon enquiry confirmation.
                    </p>
                  </div>

                  <div
                    data-booking-field="packageId"
                    tabIndex={-1}
                    className={`grid grid-cols-1 gap-3.5 rounded-2xl ${
                      fieldErrors.packageId ? 'p-2.5 border border-red-500 bg-red-50/40' : ''
                    }`}
                  >
                    {activePackages.map((pkg) => {
                      const selected = bookingDraft.packageId === pkg.id;
                      return (
                        <button
                          key={pkg.id}
                          type="button"
                          onClick={() => updateDraftField('packageId', pkg.id)}
                          className={`text-left rounded-2xl p-4 sm:p-5 border transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 cursor-pointer ${
                            selected
                              ? 'bg-[#211A14] text-[#FAF6F0] border-[#C49A65] shadow-lg'
                              : 'bg-white text-[#211A14] border-[#C49A65]/25 hover:border-[#C49A65]'
                          }`}
                        >
                          <div>
                            <span className="text-[11px] uppercase tracking-widest font-semibold text-[#C49A65]">
                              {pkg.code}
                            </span>
                            <h4 className="font-display font-bold text-lg mt-0.5">{pkg.title}</h4>
                            <p
                              className={`text-xs sm:text-sm mt-1 ${
                                selected ? 'text-[#FAF6F0]/80' : 'text-[#817466]'
                              }`}
                            >
                              {pkg.description}
                            </p>
                          </div>
                          <span
                            className={`text-xs font-semibold px-3 py-1.5 rounded-full shrink-0 ${
                              selected
                                ? 'bg-[#C49A65] text-[#211A14]'
                                : 'bg-[#FAF6F0] text-[#493323] border border-[#C49A65]/30'
                            }`}
                          >
                            {pkg.pricingLabel}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  {fieldErrors.packageId && (
                    <span className="text-xs font-medium text-red-600 block">
                      {fieldErrors.packageId}
                    </span>
                  )}
                </div>
              )}

              {/* STEP 4: Customer Details */}
              {bookingModalStep === 4 && (
                <div className="space-y-4">
                  <div>
                    <h3 className="font-display font-bold text-2xl text-[#211A14]">
                      Customer Details
                    </h3>
                    <p className="text-sm text-[#817466]">
                      Provide your contact details so our concierge can confirm your ride. All fields marked * are required.
                    </p>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-[#493323]">Full Name *</span>
                      <input
                        type="text"
                        required
                        data-booking-field="customerName"
                        aria-invalid={Boolean(fieldErrors.customerName)}
                        value={bookingDraft.customerName}
                        onChange={(e) => updateDraftField('customerName', e.target.value)}
                        placeholder="Your full name"
                        className={`rounded-xl bg-white border px-4 py-3 text-sm focus:outline-none ${
                          fieldErrors.customerName
                            ? 'border-red-500 ring-1 ring-red-500/30'
                            : 'border-[#C49A65]/30 focus:border-[#C49A65]'
                        }`}
                      />
                      {fieldErrors.customerName && (
                        <span className="text-xs font-medium text-red-600">
                          {fieldErrors.customerName}
                        </span>
                      )}
                    </label>
                    <label className="flex flex-col gap-1.5">
                      <span className="text-xs font-semibold text-[#493323]">Mobile Number *</span>
                      <input
                        type="tel"
                        required
                        data-booking-field="customerMobile"
                        aria-invalid={Boolean(fieldErrors.customerMobile)}
                        value={bookingDraft.customerMobile}
                        onChange={(e) => updateDraftField('customerMobile', e.target.value)}
                        placeholder="+91 98XXX XXXXX"
                        className={`rounded-xl bg-white border px-4 py-3 text-sm focus:outline-none ${
                          fieldErrors.customerMobile
                            ? 'border-red-500 ring-1 ring-red-500/30'
                            : 'border-[#C49A65]/30 focus:border-[#C49A65]'
                        }`}
                      />
                      {fieldErrors.customerMobile && (
                        <span className="text-xs font-medium text-red-600">
                          {fieldErrors.customerMobile}
                        </span>
                      )}
                    </label>
                  </div>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-[#493323]">Email Address *</span>
                    <input
                      type="email"
                      required
                      data-booking-field="customerEmail"
                      aria-invalid={Boolean(fieldErrors.customerEmail)}
                      value={bookingDraft.customerEmail}
                      onChange={(e) => updateDraftField('customerEmail', e.target.value)}
                      placeholder="you@example.com"
                      className={`rounded-xl bg-white border px-4 py-3 text-sm focus:outline-none ${
                        fieldErrors.customerEmail
                          ? 'border-red-500 ring-1 ring-red-500/30'
                          : 'border-[#C49A65]/30 focus:border-[#C49A65]'
                      }`}
                    />
                    {fieldErrors.customerEmail && (
                      <span className="text-xs font-medium text-red-600">
                        {fieldErrors.customerEmail}
                      </span>
                    )}
                  </label>

                  <label className="flex flex-col gap-1.5">
                    <span className="text-xs font-semibold text-[#493323]">
                      Special Requirements (Optional)
                    </span>
                    <textarea
                      rows={3}
                      data-booking-field="specialRequirements"
                      value={bookingDraft.specialRequirements}
                      onChange={(e) => updateDraftField('specialRequirements', e.target.value)}
                      placeholder="Flight number, multiple stops, corporate billing instructions..."
                      className="rounded-xl bg-white border border-[#C49A65]/30 focus:border-[#C49A65] px-4 py-3 text-sm resize-none focus:outline-none"
                    />
                  </label>
                </div>
              )}

              {/* STEP 5: Review & Submit */}
              {bookingModalStep === 5 && (
                <div className="space-y-5">
                  <div>
                    <h3 className="font-display font-bold text-2xl text-[#211A14]">
                      Review Your Enquiry
                    </h3>
                    <p className="text-sm text-[#817466]">
                      Please verify your details. Note: This submits a booking enquiry; final availability and pricing are confirmed by our team.
                    </p>
                  </div>

                  {submitError && (
                    <div
                      role="alert"
                      className="rounded-2xl bg-red-50 border border-red-300 px-4 py-3 text-xs sm:text-sm text-red-700 flex items-center gap-2.5"
                    >
                      <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
                      <span>{submitError}</span>
                    </div>
                  )}

                  <div className="rounded-2xl bg-white border border-[#C49A65]/30 p-5 space-y-3 text-sm">
                    <div className="flex justify-between gap-4">
                      <span className="text-[#817466]">Route</span>
                      <span className="font-semibold text-right text-[#211A14]">
                        {bookingDraft.pickupLocation} → {bookingDraft.dropLocation}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-[#817466]">Schedule</span>
                      <span className="font-semibold text-[#211A14]">
                        {bookingDraft.pickupDate} · {bookingDraft.pickupTime}
                      </span>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-[#817466]">Journey Type</span>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-[#211A14]">{bookingDraft.journeyType}</span>
                        <button
                          type="button"
                          onClick={() => handleStepSelect(1)}
                          className="text-xs font-semibold text-[#C49A65] hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                    <div className="flex justify-between gap-4 pt-2 border-t border-[#C49A65]/15">
                      <span className="text-[#817466]">Preferred Vehicle</span>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-right text-[#211A14]">
                          {selectedVehicle
                            ? `${selectedVehicle.name} (${selectedVehicle.category})`
                            : 'Not Selected'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStepSelect(2)}
                          className="text-xs font-semibold text-[#C49A65] hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                    <div className="flex justify-between gap-4">
                      <span className="text-[#817466]">Duty Package</span>
                      <div className="flex items-center gap-3">
                        <span className="font-semibold text-right text-[#211A14]">
                          {selectedPackage ? selectedPackage.title : 'Not Selected'}
                        </span>
                        <button
                          type="button"
                          onClick={() => handleStepSelect(3)}
                          className="text-xs font-semibold text-[#C49A65] hover:underline cursor-pointer"
                        >
                          Edit
                        </button>
                      </div>
                    </div>
                    <div className="pt-3 border-t border-[#C49A65]/20 space-y-2">
                      <div className="flex justify-between gap-4">
                        <span className="text-[#817466]">Customer</span>
                        <div className="flex items-center gap-3">
                          <span className="font-semibold text-right text-[#211A14]">
                            {bookingDraft.customerName} · {bookingDraft.customerMobile}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleStepSelect(4)}
                            className="text-xs font-semibold text-[#C49A65] hover:underline cursor-pointer"
                          >
                            Edit
                          </button>
                        </div>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-[#817466]">Email</span>
                        <span className="font-semibold text-right text-[#211A14]">
                          {bookingDraft.customerEmail}
                        </span>
                      </div>
                      <div className="flex justify-between gap-4">
                        <span className="text-[#817466]">Special Requirements</span>
                        <span className="font-semibold text-right text-[#211A14] max-w-xs break-words">
                          {bookingDraft.specialRequirements.trim() || 'None provided'}
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* STEP 6: Confirmation */}
              {bookingModalStep === 6 && confirmedEnquiry && (
                <div className="text-center py-4 space-y-5">
                  <motion.div
                    initial={{ scale: 0.7, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: 'spring', stiffness: 220, damping: 18 }}
                    className="inline-flex flex-col items-center gap-3"
                  >
                    <BrandLogo variant="light" size="lg" showWordmark={false} />
                    <div className="h-12 w-12 rounded-full bg-[#C49A65]/20 flex items-center justify-center">
                      <CheckCircle2 className="w-7 h-7 text-[#C49A65]" />
                    </div>
                  </motion.div>

                  <div>
                    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#C49A65]">
                      Enquiry Submitted Successfully
                    </p>
                    <h3 className="font-display font-bold text-2xl sm:text-3xl text-[#211A14] mt-1">
                      Reference: {confirmedEnquiry.id}
                    </h3>
                    <p className="text-sm text-[#817466] mt-2 max-w-md mx-auto">
                      Thank you, {confirmedEnquiry.customerName || 'Valued Guest'}. Our PAN India concierge will confirm vehicle availability and tariff shortly.
                    </p>
                  </div>

                  <div className="rounded-2xl bg-white border border-[#C49A65]/30 p-4 text-left text-xs sm:text-sm space-y-1.5 max-w-md mx-auto">
                    <p><span className="text-[#817466]">Vehicle:</span> <strong>{confirmedEnquiry.vehicleName}</strong></p>
                    <p><span className="text-[#817466]">Package:</span> <strong>{confirmedEnquiry.packageTitle}</strong></p>
                    <p><span className="text-[#817466]">Route:</span> <strong>{confirmedEnquiry.pickupLocation || 'TBD'} → {confirmedEnquiry.dropLocation || 'TBD'}</strong></p>
                  </div>

                  <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
                    <a
                      href={buildWhatsAppLink(confirmedEnquiry)}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="gold-glow-btn w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#211A14] text-[#FAF6F0] text-sm font-semibold"
                    >
                      <MessageCircle className="w-4 h-4 text-[#C49A65]" />
                      <span>Send via WhatsApp</span>
                    </a>
                    <a
                      href={buildMailtoLink(confirmedEnquiry)}
                      className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3 rounded-full bg-[#C49A65] text-[#211A14] text-sm font-semibold"
                    >
                      <Mail className="w-4 h-4" />
                      <span>Send via Email</span>
                    </a>
                    <button
                      type="button"
                      onClick={handleClose}
                      className="w-full sm:w-auto px-6 py-3 rounded-full border border-[#C49A65]/40 text-[#211A14] text-sm font-semibold cursor-pointer"
                    >
                      Done
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Footer Controls */}
            {bookingModalStep <= 5 && (
              <div className="shrink-0 px-5 sm:px-6 py-3.5 sm:py-4 bg-white/70 border-t border-[#C49A65]/20 flex items-center justify-between gap-3">
                <button
                  type="button"
                  disabled={isSubmitting}
                  onClick={() => {
                    setFieldErrors({});
                    setSubmitError(null);
                    if (bookingModalStep > 1) {
                      setBookingModalStep((s) => s - 1);
                    } else {
                      handleClose();
                    }
                  }}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-sm font-medium text-[#493323] hover:bg-[#E9D3B3]/30 disabled:opacity-50 cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                  <span>{bookingModalStep > 1 ? 'Back' : 'Cancel'}</span>
                </button>

                {bookingModalStep < 5 ? (
                  <button
                    type="button"
                    onClick={handleContinue}
                    className="gold-glow-btn inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#211A14] hover:bg-[#493323] text-[#FAF6F0] text-sm font-semibold cursor-pointer"
                  >
                    <span>Continue</span>
                    <ArrowRight className="w-4 h-4 text-[#C49A65]" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleConfirmSubmit}
                    disabled={isSubmitting}
                    className="gold-glow-btn inline-flex items-center gap-2 px-7 py-2.5 rounded-xl bg-[#C49A65] hover:bg-[#d3aa74] disabled:opacity-50 disabled:cursor-not-allowed text-[#211A14] text-sm font-semibold cursor-pointer"
                  >
                    <span>{isSubmitting ? 'Submitting...' : 'Submit Booking Enquiry'}</span>
                    <Check className="w-4 h-4" />
                  </button>
                )}
              </div>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

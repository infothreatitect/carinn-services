import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Briefcase, CheckCircle2, Phone, Users, X } from 'lucide-react';
import { useApp } from '../context/AppContext';

export const VehicleDetailsModal: React.FC = () => {
  const {
    selectedVehicleForDetails,
    setSelectedVehicleForDetails,
    openBookingModal,
    settings,
  } = useApp();

  useEffect(() => {
    if (!selectedVehicleForDetails) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setSelectedVehicleForDetails(null);
    };
    window.addEventListener('keydown', onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      window.removeEventListener('keydown', onKey);
      document.body.style.overflow = prev;
    };
  }, [selectedVehicleForDetails, setSelectedVehicleForDetails]);

  return (
    <AnimatePresence>
      {selectedVehicleForDetails && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          className="fixed inset-0 z-[80] bg-[#211A14]/70 backdrop-blur-md flex items-center justify-center p-3 sm:p-4"
          onClick={() => setSelectedVehicleForDetails(null)}
        >
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-label="Vehicle details"
            initial={{ opacity: 0, scale: 0.96, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 16 }}
            transition={{ duration: 0.28 }}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] flex flex-col rounded-3xl bg-[#FAF6F0] border border-[#C49A65]/35 shadow-2xl overflow-hidden"
          >
            <div className="relative aspect-[16/9] shrink-0 bg-[#211A14]">
              <img
                src={selectedVehicleForDetails.image}
                alt={selectedVehicleForDetails.name}
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-[#211A14]/80 via-transparent to-transparent" />
              <button
                type="button"
                onClick={() => setSelectedVehicleForDetails(null)}
                aria-label="Close vehicle details"
                className="absolute top-4 right-4 h-10 w-10 rounded-full bg-[#211A14]/75 text-[#FAF6F0] hover:bg-[#211A14] flex items-center justify-center border border-[#C49A65]/40 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
              <div className="absolute bottom-5 left-6 right-6 flex items-end justify-between gap-4">
                <div>
                  <span className="inline-block px-3 py-1 rounded-full text-[11px] font-semibold uppercase tracking-[0.18em] bg-[#C49A65] text-[#211A14] mb-2">
                    {selectedVehicleForDetails.category}
                  </span>
                  <h3 className="font-display font-bold text-2xl sm:text-3xl text-[#FAF6F0]">
                    {selectedVehicleForDetails.name}
                  </h3>
                </div>
              </div>
            </div>

            <div className="p-6 sm:p-8 overflow-y-auto overscroll-contain">
              <p className="text-[#493323] text-sm sm:text-base leading-relaxed">
                {selectedVehicleForDetails.summary}
              </p>

              <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-4 rounded-2xl bg-white border border-[#C49A65]/25 flex items-center gap-3">
                  <Users className="w-5 h-5 text-[#C49A65]" />
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-[#817466]">
                      Passenger Capacity
                    </p>
                    <p className="font-semibold text-sm text-[#211A14]">
                      {selectedVehicleForDetails.passengerPlaceholder}
                    </p>
                  </div>
                </div>
                <div className="p-4 rounded-2xl bg-white border border-[#C49A65]/25 flex items-center gap-3">
                  <Briefcase className="w-5 h-5 text-[#C49A65]" />
                  <div>
                    <p className="text-[11px] uppercase tracking-wider text-[#817466]">
                      Luggage Capacity
                    </p>
                    <p className="font-semibold text-sm text-[#211A14]">
                      {selectedVehicleForDetails.luggagePlaceholder}
                    </p>
                  </div>
                </div>
              </div>

              <div className="mt-6 flex flex-wrap gap-2.5">
                {selectedVehicleForDetails.highlights.map((item) => (
                  <span
                    key={item}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[#E9D3B3]/35 text-[#493323] text-xs font-medium"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5 text-[#C49A65]" />
                    {item}
                  </span>
                ))}
              </div>

              <p className="mt-5 text-xs text-[#817466]">
                Availability, exact seating configuration, and duty tariffs are confirmed directly upon enquiry.
              </p>

              <div className="mt-6 flex flex-col sm:flex-row gap-3">
                <button
                  type="button"
                  onClick={() => {
                    const id = selectedVehicleForDetails.id;
                    setSelectedVehicleForDetails(null);
                    openBookingModal({ vehicleId: id }, 1);
                  }}
                  className="gold-glow-btn flex-1 py-3.5 px-6 rounded-xl bg-[#211A14] hover:bg-[#493323] text-[#FAF6F0] font-semibold text-sm cursor-pointer transition-colors"
                >
                  Enquire & Book This Vehicle
                </button>
                <a
                  href={`tel:+91${settings.phone.replace(/^0/, '')}`}
                  className="inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-xl border border-[#C49A65]/45 text-[#211A14] hover:bg-[#C49A65]/15 font-semibold text-sm transition-colors"
                >
                  <Phone className="w-4 h-4 text-[#C49A65]" />
                  <span>Call {settings.phone}</span>
                </a>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};

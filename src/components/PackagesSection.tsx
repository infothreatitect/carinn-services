import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowRight, Briefcase, Clock, Compass } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { DutyPackage } from '../types';

const ICON_MAP: Record<DutyPackage['iconName'], React.ReactNode> = {
  clock: <Clock className="w-6 h-6 text-[#C49A65]" />,
  briefcase: <Briefcase className="w-6 h-6 text-[#C49A65]" />,
  compass: <Compass className="w-6 h-6 text-[#C49A65]" />,
};

export const PackagesSection: React.FC = () => {
  const { packages, openBookingModal } = useApp();
  const prefersReduced = useReducedMotion();

  const activePackages = packages.filter((p) => p.active);

  return (
    <section id="packages" className="py-20 sm:py-28 bg-gradient-to-b from-[#FAF6F0] to-[#F3ECE1]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.6 }}
          className="text-center max-w-2xl mx-auto mb-14"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#C49A65] mb-3">
            Tailored Duty Structures
          </p>
          <h2 className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl text-[#211A14] tracking-tight">
            Our Duty Packages
          </h2>
          <p className="mt-3 text-[#817466] text-sm sm:text-base">
            Flexible chauffeur-driven packages structured for short city errands, full-day business schedules, and outstation journeys.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-7">
          {activePackages.map((pkg, idx) => (
            <motion.div
              key={pkg.id}
              initial={prefersReduced ? false : { opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.5, delay: idx * 0.1 }}
              whileHover={prefersReduced ? undefined : { y: -6 }}
              className="glass-card-light rounded-3xl p-7 sm:p-8 flex flex-col justify-between relative overflow-hidden"
            >
              <div className="absolute -right-8 -top-8 w-28 h-28 rounded-full bg-[#C49A65]/10 pointer-events-none" />

              <div>
                <div className="flex items-center justify-between mb-6">
                  <div className="h-12 w-12 rounded-2xl bg-[#211A14] flex items-center justify-center shadow-md border border-[#C49A65]/40">
                    {ICON_MAP[pkg.iconName]}
                  </div>
                  <span className="text-[11px] font-semibold tracking-[0.2em] uppercase text-[#C49A65]">
                    {pkg.code}
                  </span>
                </div>

                <h3 className="font-display font-bold text-2xl text-[#211A14] tracking-tight">
                  {pkg.title}
                </h3>

                <p className="mt-3 text-sm sm:text-base text-[#817466] leading-relaxed">
                  {pkg.description}
                </p>
              </div>

              <div className="mt-8 pt-5 border-t border-[#C49A65]/25">
                <div className="flex items-center justify-between mb-5">
                  <span className="text-xs uppercase tracking-wider text-[#817466]">Tariff</span>
                  <span className="text-sm font-semibold text-[#493323]">
                    {pkg.pricingLabel}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => openBookingModal({ packageId: pkg.id }, 1)}
                  className="gold-glow-btn w-full inline-flex items-center justify-center gap-2 py-3 px-5 rounded-xl bg-[#211A14] hover:bg-[#493323] text-[#FAF6F0] font-semibold text-sm cursor-pointer transition-colors"
                >
                  <span>Enquire Now</span>
                  <ArrowRight className="w-4 h-4 text-[#C49A65]" />
                </button>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

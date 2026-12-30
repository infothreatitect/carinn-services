import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Building2, CheckCircle2, MapPin } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useApp } from '../context/AppContext';

export const AboutSection: React.FC = () => {
  const { settings, openBookingModal } = useApp();
  const prefersReduced = useReducedMotion();

  const pillars = [
    'Specializing in Sedan & SUV vehicles across PAN India',
    'Dedicated support for individual, corporate & partnership requirements',
    'High-quality, well-maintained vehicles tailored to diverse travel needs',
    'Customer-first coordination from enquiry to journey completion',
  ];

  return (
    <section id="about" className="py-20 sm:py-28 bg-[#FAF6F0]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-14 items-start">
          {/* Editorial Brand Card + Mission & Vision */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, x: -24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.65 }}
            className="lg:col-span-5 space-y-4"
          >
            <div className="relative rounded-3xl bg-[#211A14] p-8 sm:p-10 text-[#FAF6F0] overflow-hidden shadow-2xl border border-[#C49A65]/30">
              <div className="absolute -right-14 -bottom-14 w-52 h-52 rounded-full bg-[#C49A65]/15 blur-2xl pointer-events-none" />

              <BrandLogo variant="dark" size="lg" showWordmark={false} />

              <p className="mt-6 text-xs font-semibold uppercase tracking-[0.24em] text-[#C49A65]">
                {settings.coverage} Coverage
              </p>
              <h3 className="mt-2 font-display font-bold text-2xl sm:text-3xl leading-snug">
                {settings.brandName}
              </h3>
              <p className="mt-1 text-xs tracking-[0.24em] uppercase text-[#E9D3B3]">
                {settings.tagline}
              </p>

              <div className="mt-8 pt-6 border-t border-[#C49A65]/25 space-y-3 text-sm text-[#FAF6F0]/80">
                <div className="flex items-center gap-3">
                  <MapPin className="w-4 h-4 text-[#C49A65] shrink-0" />
                  <span>Serving Corporate & Personal Mobility — {settings.coverage}</span>
                </div>
                <div className="flex items-center gap-3">
                  <Building2 className="w-4 h-4 text-[#C49A65] shrink-0" />
                  <span>Sedan & SUV Fleet Solutions & Partnerships</span>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
              <div className="rounded-3xl bg-[#211A14] border border-[#C49A65]/30 p-6 text-[#FAF6F0] shadow-xl">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C49A65] mb-2">
                  Our Mission
                </p>
                <p className="text-sm text-[#FAF6F0]/85 leading-relaxed">
                  {(settings as { mission?: string }).mission ||
                    'To support busy professionals and partner businesses with punctual, well-kept vehicles and dependable service that keeps schedules on track.'}
                </p>
              </div>
              <div className="rounded-3xl bg-[#211A14] border border-[#C49A65]/30 p-6 text-[#FAF6F0] shadow-xl">
                <p className="text-[11px] font-semibold uppercase tracking-[0.22em] text-[#C49A65] mb-2">
                  Our Vision
                </p>
                <p className="text-sm text-[#FAF6F0]/85 leading-relaxed">
                  {(settings as { vision?: string }).vision ||
                    'To Become the most trusted and preferred mobility partner, making every journey safer, simple and most convenient to everyone.'}
                </p>
              </div>
            </div>
          </motion.div>

          {/* Company Introduction */}
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, x: 24 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.65 }}
            className="lg:col-span-7"
          >
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#C49A65] mb-3">
              About CARINN SERVICES
            </p>
            <h2 className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl text-[#211A14] tracking-tight leading-tight">
              Thoughtful Mobility, Built Around Every Customer.
            </h2>

            <div className="mt-6 space-y-4 text-[#493323]/90 text-sm sm:text-base leading-relaxed">
              <p>
                CARINN SERVICES is a leading car vendor specializing in Sedan and SUV vehicles across PAN India. We pride ourselves on providing high-quality vehicles that meet the diverse mobility needs of our customers.
              </p>
              <p>
                With a strong commitment to customer satisfaction, our team is dedicated to delivering exceptional service and seamless support—whether you are arranging executive city travel, outstation duties, or long-term partnership solutions.
              </p>
            </div>

            <ul className="mt-7 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              {pillars.map((pillar) => (
                <li
                  key={pillar}
                  className="flex items-start gap-2.5 text-sm text-[#211A14] bg-white/75 border border-[#C49A65]/20 rounded-2xl p-3.5"
                >
                  <CheckCircle2 className="w-4 h-4 text-[#C49A65] shrink-0 mt-0.5" />
                  <span>{pillar}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8">
              <button
                type="button"
                onClick={() => openBookingModal({}, 1)}
                className="gold-glow-btn px-7 py-3.5 rounded-full bg-[#211A14] hover:bg-[#493323] text-[#FAF6F0] font-semibold text-sm tracking-wide cursor-pointer transition-colors"
              >
                Start a Booking Enquiry
              </button>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
};

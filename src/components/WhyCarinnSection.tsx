import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { Award, Car, Globe, HeartHandshake, ShieldCheck } from 'lucide-react';
import { WHY_CARINN_FEATURES } from '../data/brandData';

const FEATURE_ICONS = [
  <Car className="w-6 h-6 text-[#C49A65]" key="car" />,
  <Award className="w-6 h-6 text-[#C49A65]" key="award" />,
  <Globe className="w-6 h-6 text-[#C49A65]" key="globe" />,
  <ShieldCheck className="w-6 h-6 text-[#C49A65]" key="shield" />,
  <HeartHandshake className="w-6 h-6 text-[#C49A65]" key="heart" />,
];

export const WhyCarinnSection: React.FC = () => {
  const prefersReduced = useReducedMotion();

  return (
    <section className="py-20 sm:py-28 bg-[#211A14] text-[#FAF6F0] relative overflow-hidden">
      {/* Subtle radial champagne glow */}
      <div className="absolute top-0 left-1/2 -translate-x-1/2 w-[720px] h-[360px] bg-[#C49A65]/10 blur-[120px] pointer-events-none" />

      <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8">
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 20 }}
          whileInView={{ opacity: 1, y: 0 }}
          viewport={{ once: true, margin: '-80px' }}
          transition={{ duration: 0.6 }}
          className="max-w-2xl mb-14"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#C49A65] mb-3">
            The CARINN Standard
          </p>
          <h2 className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl tracking-tight text-[#FAF6F0]">
            Care For Every Ride
          </h2>
          <p className="mt-3 text-[#E9D3B3]/75 text-sm sm:text-base">
            Every journey is backed by attentive service, disciplined operations, and a fleet selected for comfort.
          </p>
        </motion.div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
          {WHY_CARINN_FEATURES.map((feat, idx) => (
            <motion.div
              key={feat.title}
              initial={prefersReduced ? false : { opacity: 0, y: 22 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.5, delay: idx * 0.08 }}
              className="glass-dark rounded-3xl p-6 flex flex-col gap-4 hover:border-[#C49A65]/55 transition-colors"
            >
              <div className="h-12 w-12 rounded-2xl bg-[#493323]/70 border border-[#C49A65]/35 flex items-center justify-center">
                {FEATURE_ICONS[idx]}
              </div>
              <div>
                <h3 className="font-display font-semibold text-lg text-[#FAF6F0]">
                  {feat.title}
                </h3>
                <p className="mt-2 text-xs sm:text-sm text-[#E9D3B3]/75 leading-relaxed">
                  {feat.description}
                </p>
              </div>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
};

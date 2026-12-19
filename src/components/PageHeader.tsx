import React from 'react';
import { motion, useReducedMotion } from 'framer-motion';

interface PageHeaderProps {
  eyebrow: string;
  title: string;
  subtitle: string;
}

export const PageHeader: React.FC<PageHeaderProps> = ({ eyebrow, title, subtitle }) => {
  const prefersReduced = useReducedMotion();

  return (
    <section className="bg-[#211A14] text-[#FAF6F0] pt-32 sm:pt-36 pb-14 sm:pb-16 relative overflow-hidden border-b border-[#C49A65]/25">
      <div className="absolute top-0 right-0 w-[420px] h-[280px] bg-[#C49A65]/10 blur-[100px] pointer-events-none" />
      <div className="relative z-10 max-w-7xl mx-auto px-5 sm:px-8">
        <motion.div
          initial={prefersReduced ? false : { opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="max-w-2xl"
        >
          <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#C49A65] mb-2.5">
            {eyebrow}
          </p>
          <h1 className="font-display font-bold text-3xl sm:text-5xl tracking-tight text-[#FAF6F0]">
            {title}
          </h1>
          <p className="mt-3 text-sm sm:text-base text-[#E9D3B3]/80 leading-relaxed">
            {subtitle}
          </p>
        </motion.div>
      </div>
    </section>
  );
};

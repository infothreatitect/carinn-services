import React, { useState } from 'react';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowUpRight, Briefcase, Users } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { VehicleCategory } from '../types';

type FilterOption = 'All' | VehicleCategory;

export const FleetSection: React.FC = () => {
  const { vehicles, openBookingModal, setSelectedVehicleForDetails } = useApp();
  const [activeFilter, setActiveFilter] = useState<FilterOption>('All');
  const prefersReduced = useReducedMotion();

  const activeVehicles = vehicles.filter((v) => v.active);
  const filteredVehicles =
    activeFilter === 'All'
      ? activeVehicles
      : activeVehicles.filter((v) => v.category === activeFilter);

  const filters: FilterOption[] = ['All', 'Sedan', 'SUV'];

  return (
    <section id="fleet" className="py-20 sm:py-28 bg-[#FAF6F0]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 mb-12">
          <motion.div
            initial={prefersReduced ? false : { opacity: 0, y: 20 }}
            whileInView={{ opacity: 1, y: 0 }}
            viewport={{ once: true, margin: '-80px' }}
            transition={{ duration: 0.6 }}
          >
            <p className="text-xs font-semibold uppercase tracking-[0.24em] text-[#C49A65] mb-3">
              Curated PAN India Fleet
            </p>
            <h2 className="font-display font-bold text-3xl sm:text-4xl lg:text-5xl text-[#211A14] tracking-tight">
              Explore Our Premium Fleet
            </h2>
            <p className="mt-3 text-[#817466] max-w-xl text-sm sm:text-base">
              Chauffeur-driven Sedan and SUV models maintained to exacting standards for corporate, city, and outstation travel.
            </p>
          </motion.div>

          {/* Category Filter Pills */}
          <div className="inline-flex p-1.5 rounded-full bg-white/80 border border-[#C49A65]/25 shadow-sm self-start">
            {filters.map((filter) => {
              const isActive = activeFilter === filter;
              return (
                <button
                  key={filter}
                  type="button"
                  onClick={() => setActiveFilter(filter)}
                  className={`px-5 py-2 rounded-full text-xs sm:text-sm font-semibold transition-all duration-300 cursor-pointer ${
                    isActive
                      ? 'bg-[#211A14] text-[#FAF6F0] shadow-md'
                      : 'text-[#817466] hover:text-[#211A14]'
                  }`}
                >
                  {filter}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {filteredVehicles.map((vehicle, index) => (
            <motion.article
              key={vehicle.id}
              layout={!prefersReduced}
              initial={prefersReduced ? false : { opacity: 0, y: 24 }}
              whileInView={{ opacity: 1, y: 0 }}
              viewport={{ once: true, margin: '-40px' }}
              transition={{ duration: 0.5, delay: Math.min(index * 0.06, 0.25) }}
              whileHover={prefersReduced ? undefined : { y: -6 }}
              className="group glass-card-light rounded-3xl overflow-hidden flex flex-col transition-shadow duration-300 hover:shadow-[0_24px_60px_-15px_rgba(33,26,20,0.18)]"
            >
              {/* Vehicle Image */}
              <div className="relative aspect-[16/10] bg-[#211A14]/5 overflow-hidden">
                <img
                  src={vehicle.image}
                  alt={vehicle.name}
                  loading="lazy"
                  className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#211A14]/45 via-transparent to-transparent" />
                <span className="absolute top-4 left-4 px-3.5 py-1 rounded-full text-[11px] font-semibold uppercase tracking-[0.16em] bg-[#211A14]/80 text-[#E9D3B3] backdrop-blur-md border border-[#C49A65]/35">
                  {vehicle.category}
                </span>
              </div>

              {/* Card Body */}
              <div className="p-6 flex-1 flex flex-col justify-between">
                <div>
                  <h3 className="font-display font-bold text-xl text-[#211A14] tracking-tight">
                    {vehicle.name}
                  </h3>
                  <p className="mt-2 text-sm text-[#817466] leading-relaxed line-clamp-2">
                    {vehicle.summary}
                  </p>

                  {/* Placeholders per brand rules */}
                  <div className="mt-5 pt-4 border-t border-[#C49A65]/20 grid grid-cols-2 gap-3 text-xs">
                    <div className="flex items-center gap-2 text-[#493323]">
                      <Users className="w-4 h-4 text-[#C49A65] shrink-0" />
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#817466]">
                          Passengers
                        </span>
                        <span className="font-medium">{vehicle.passengerPlaceholder}</span>
                      </div>
                    </div>
                    <div className="flex items-center gap-2 text-[#493323]">
                      <Briefcase className="w-4 h-4 text-[#C49A65] shrink-0" />
                      <div>
                        <span className="block text-[10px] uppercase tracking-wider text-[#817466]">
                          Luggage
                        </span>
                        <span className="font-medium">{vehicle.luggagePlaceholder}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* CTAs */}
                <div className="mt-6 flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => openBookingModal({ vehicleId: vehicle.id }, 1)}
                    className="gold-glow-btn flex-1 py-2.5 px-4 rounded-xl bg-[#211A14] hover:bg-[#493323] text-[#FAF6F0] text-xs sm:text-sm font-semibold tracking-wide cursor-pointer transition-colors"
                  >
                    Book Now
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedVehicleForDetails(vehicle)}
                    className="inline-flex items-center justify-center gap-1 py-2.5 px-4 rounded-xl border border-[#C49A65]/40 text-[#493323] hover:bg-[#C49A65]/12 text-xs sm:text-sm font-semibold cursor-pointer transition-colors"
                  >
                    <span>View Details</span>
                    <ArrowUpRight className="w-3.5 h-3.5 text-[#C49A65]" />
                  </button>
                </div>
              </div>
            </motion.article>
          ))}
        </div>
      </div>
    </section>
  );
};

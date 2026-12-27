import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Menu, Phone, Smartphone, X } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useApp } from '../context/AppContext';

export type DesktopPage = 'home' | 'fleet' | 'packages' | 'about' | 'contact';

interface NavbarProps {
  currentPage: DesktopPage;
  onNavigate: (page: DesktopPage) => void;
  onSwitchToMobileApp: () => void;
}

const BASE_URL = import.meta.env.BASE_URL;

const NAV_LINKS: { label: string; page: DesktopPage; href: string }[] = [
  { label: 'Home', page: 'home', href: BASE_URL },
  { label: 'Fleet', page: 'fleet', href: `${BASE_URL}fleet` },
  { label: 'Packages', page: 'packages', href: `${BASE_URL}packages` },
  { label: 'About', page: 'about', href: `${BASE_URL}about` },
  { label: 'Contact', page: 'contact', href: `${BASE_URL}contact` },
];

export const Navbar: React.FC<NavbarProps> = ({
  currentPage,
  onNavigate,
  onSwitchToMobileApp,
}) => {
  const { settings } = useApp();
  const [scrolled, setScrolled] = useState(false);
  const [tabletMenuOpen, setTabletMenuOpen] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 36);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    setTabletMenuOpen(false);
  }, [currentPage]);

  return (
    <header
      className={`fixed top-0 inset-x-0 z-40 transition-colors duration-200 ${
        scrolled
          ? 'bg-[#211A14]/95 backdrop-blur-xl border-b border-[#C49A65]/25 py-3 shadow-[0_12px_36px_rgba(0,0,0,0.28)]'
          : 'bg-gradient-to-b from-[#211A14]/75 via-[#211A14]/40 to-transparent py-4 sm:py-5'
      }`}
    >
      <div className="max-w-7xl mx-auto px-3 min-[375px]:px-4 sm:px-8 flex items-center justify-between gap-2 sm:gap-4">
        <a
          href={BASE_URL}
          onClick={(e) => {
            e.preventDefault();
            onNavigate('home');
          }}
          className="focus:outline-none"
        >
          <BrandLogo variant="dark" size="md" showWordmark />
        </a>

        <nav className="hidden lg:flex items-center gap-8" aria-label="Primary">
          {NAV_LINKS.map((link) => {
            const active = currentPage === link.page;
            return (
              <a
                key={link.page}
                href={link.href}
                onClick={(e) => {
                  e.preventDefault();
                  onNavigate(link.page);
                }}
                className={`text-sm font-medium tracking-wide transition-colors relative py-1 after:absolute after:bottom-0 after:left-0 after:h-[1.5px] after:bg-[#C49A65] after:transition-all after:duration-300 ${
                  active
                    ? 'text-[#E9D3B3] after:w-full'
                    : 'text-[#FAF6F0]/85 hover:text-[#E9D3B3] after:w-0 hover:after:w-full'
                }`}
              >
                {link.label}
              </a>
            );
          })}
        </nav>

        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            type="button"
            onClick={onSwitchToMobileApp}
            className="hidden sm:inline-flex items-center gap-1.5 px-3 py-2 rounded-full text-xs font-medium text-[#E9D3B3] border border-[#C49A65]/35 hover:bg-[#C49A65]/15 transition-colors cursor-pointer"
            title="Preview Dedicated Mobile App Experience"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Mobile App</span>
          </button>

          <a
            href={`tel:+91${settings.phone.replace(/^0/, '')}`}
            className="gold-glow-btn inline-flex items-center gap-1.5 sm:gap-2 px-2.5 min-[375px]:px-3 sm:px-5 py-1.5 sm:py-2.5 rounded-full bg-[#C49A65] hover:bg-[#d3aa74] text-[#211A14] font-semibold text-[11px] min-[375px]:text-xs sm:text-sm tracking-wide whitespace-nowrap shrink-0"
          >
            <Phone className="w-3.5 h-3.5 shrink-0" />
            <span>
              Call<span className="hidden min-[360px]:inline"> Now</span>
            </span>
          </a>

          <button
            type="button"
            onClick={() => setTabletMenuOpen((o) => !o)}
            aria-label="Toggle navigation menu"
            className="lg:hidden inline-flex items-center justify-center h-9 w-9 sm:h-10 sm:w-10 rounded-full border border-[#C49A65]/40 bg-[#211A14]/60 text-[#FAF6F0] cursor-pointer shrink-0"
          >
            {tabletMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Tablet / Compact Drawer Menu */}
      <AnimatePresence>
        {tabletMenuOpen && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="lg:hidden overflow-hidden bg-[#211A14]/95 backdrop-blur-xl border-t border-[#C49A65]/25 mt-3"
          >
            <div className="max-w-7xl mx-auto px-5 sm:px-8 py-4 flex flex-col gap-2">
              {NAV_LINKS.map((link) => {
                const active = currentPage === link.page;
                return (
                  <a
                    key={link.page}
                    href={link.href}
                    onClick={(e) => {
                      e.preventDefault();
                      setTabletMenuOpen(false);
                      onNavigate(link.page);
                    }}
                    className={`px-4 py-2.5 rounded-xl text-sm font-medium transition-colors ${
                      active
                        ? 'bg-[#C49A65]/20 text-[#E9D3B3]'
                        : 'text-[#FAF6F0]/85 hover:bg-white/10'
                    }`}
                  >
                    {link.label}
                  </a>
                );
              })}
              <button
                type="button"
                onClick={() => {
                  setTabletMenuOpen(false);
                  onSwitchToMobileApp();
                }}
                className="sm:hidden mt-1 px-4 py-2.5 rounded-xl text-left text-sm font-medium text-[#E9D3B3] border border-[#C49A65]/35 cursor-pointer"
              >
                Switch to Mobile App View
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
};

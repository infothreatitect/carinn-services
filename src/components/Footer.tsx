import React from 'react';
import { Mail, MapPin, Phone } from 'lucide-react';
import { BrandLogo } from './BrandLogo';
import { useApp } from '../context/AppContext';

import { DesktopPage } from './Navbar';

interface FooterProps {
  onNavigate: (page: DesktopPage) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  const { settings } = useApp();

  const base = import.meta.env.BASE_URL;
  const links: { label: string; page: DesktopPage; href: string }[] = [
    { label: 'Home', page: 'home', href: base },
    { label: 'Fleet', page: 'fleet', href: `${base}fleet` },
    { label: 'Duty Packages', page: 'packages', href: `${base}packages` },
    { label: 'About Us', page: 'about', href: `${base}about` },
    { label: 'Contact', page: 'contact', href: `${base}contact` },
  ];

  return (
    <footer className="bg-[#211A14] text-[#FAF6F0] border-t border-[#C49A65]/25">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 py-14">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-10">
          <div>
            <BrandLogo variant="dark" size="lg" showWordmark />
            <p className="mt-4 text-sm text-[#E9D3B3]/75 max-w-xs leading-relaxed">
              Premium car rental & mobility services specializing in Sedan and SUV vehicles across {settings.coverage}.
            </p>
          </div>

          <div>
            <h4 className="font-display font-semibold text-sm uppercase tracking-[0.2em] text-[#C49A65] mb-4">
              Navigation
            </h4>
            <ul className="space-y-2.5 text-sm text-[#FAF6F0]/80">
              {links.map((item) => (
                <li key={item.page}>
                  <a
                    href={item.href}
                    onClick={(e) => {
                      e.preventDefault();
                      onNavigate(item.page);
                    }}
                    className="hover:text-[#E9D3B3] transition-colors"
                  >
                    {item.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="font-display font-semibold text-sm uppercase tracking-[0.2em] text-[#C49A65] mb-4">
              Concierge Contact
            </h4>
            <ul className="space-y-3 text-sm text-[#FAF6F0]/85">
              <li className="flex items-center gap-2.5">
                <Phone className="w-4 h-4 text-[#C49A65]" />
                <a href={`tel:+91${settings.phone.replace(/^0/, '')}`} className="hover:text-[#E9D3B3]">
                  {settings.phone}
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#C49A65]" />
                <a href={`mailto:${settings.primaryEmail}`} className="hover:text-[#E9D3B3]">
                  {settings.primaryEmail}
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <Mail className="w-4 h-4 text-[#C49A65]" />
                <a href={`mailto:${settings.secondaryEmail}`} className="hover:text-[#E9D3B3]">
                  {settings.secondaryEmail}
                </a>
              </li>
              <li className="flex items-center gap-2.5">
                <MapPin className="w-4 h-4 text-[#C49A65]" />
                <span>{settings.coverage} Service Coverage</span>
              </li>
            </ul>
          </div>
        </div>

        <div className="mt-12 pt-6 border-t border-white/10 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-[#E9D3B3]/60">
          <p>© {new Date().getFullYear()} {settings.brandName}. All rights reserved.</p>
          <p className="tracking-[0.18em] uppercase">{settings.tagline}</p>
        </div>
      </div>
    </footer>
  );
};

import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { AppProvider } from './context/AppContext';
import { DesktopPage, Navbar } from './components/Navbar';
import { PageHeader } from './components/PageHeader';
import { HeroSection } from './components/HeroSection';
import { FleetSection } from './components/FleetSection';
import { PackagesSection } from './components/PackagesSection';
import { WhyCarinnSection } from './components/WhyCarinnSection';
import { AboutSection } from './components/AboutSection';
import { ContactSection } from './components/ContactSection';
import { Footer } from './components/Footer';
import { BookingModal } from './components/BookingModal';
import { VehicleDetailsModal } from './components/VehicleDetailsModal';
import { MobileAppShell } from './components/mobile/MobileAppShell';
import { AdminPortal } from './components/admin/AdminPortal';

type ViewMode = 'desktop' | 'mobile' | 'admin';

const PAGE_PATHS: Record<DesktopPage, string> = {
  home: '/',
  fleet: '/fleet',
  packages: '/packages',
  about: '/about',
  contact: '/contact',
};

const BASE_PATH = import.meta.env.BASE_URL.replace(/\/+$/, '');

function toAppPath(route: string): string {
  if (route === '/') {
    return BASE_PATH ? `${BASE_PATH}/` : '/';
  }
  return `${BASE_PATH}${route}`;
}

function getNormalizedRoutePath(): string {
  if (typeof window === 'undefined') return '/';
  let path = window.location.pathname;
  if (BASE_PATH && path.startsWith(BASE_PATH)) {
    path = path.slice(BASE_PATH.length);
  }
  return path.replace(/\/+$/, '') || '/';
}

function isAdminPath(): boolean {
  if (typeof window === 'undefined') return false;
  const path = getNormalizedRoutePath();
  return path === '/admin' || window.location.hash === '#admin';
}

function getDesktopPageFromPath(): DesktopPage {
  const path = getNormalizedRoutePath();
  if (path === '/fleet') return 'fleet';
  if (path === '/packages') return 'packages';
  if (path === '/about') return 'about';
  if (path === '/contact') return 'contact';
  return 'home';
}

const MainRouter: React.FC = () => {
  const [viewMode, setViewMode] = useState<ViewMode>(() => {
    if (isAdminPath()) return 'admin';
    return 'desktop';
  });

  const [currentPage, setCurrentPage] = useState<DesktopPage>(() => getDesktopPageFromPath());

  useEffect(() => {
    const syncRoute = () => {
      if (isAdminPath()) {
        setViewMode('admin');
      } else {
        setCurrentPage(getDesktopPageFromPath());
        setViewMode('desktop');
      }
    };
    window.addEventListener('popstate', syncRoute);
    window.addEventListener('hashchange', syncRoute);
    return () => {
      window.removeEventListener('popstate', syncRoute);
      window.removeEventListener('hashchange', syncRoute);
    };
  }, []);

  const navigateTo = (page: DesktopPage) => {
    const targetPath = toAppPath(PAGE_PATHS[page]);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setCurrentPage(page);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  if (viewMode === 'admin') {
    return (
      <AdminPortal
        onExit={() => {
          window.history.pushState({}, '', toAppPath('/'));
          setCurrentPage('home');
          setViewMode('desktop');
        }}
      />
    );
  }

  if (viewMode === 'mobile') {
    return (
      <MobileAppShell
        onSwitchToDesktop={() => {
          setViewMode('desktop');
        }}
      />
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[#FAF6F0] text-[#211A14] overflow-x-hidden">
      <Navbar
        currentPage={currentPage}
        onNavigate={navigateTo}
        onSwitchToMobileApp={() => {
          setViewMode('mobile');
        }}
      />

      <main className="flex-1">
        <AnimatePresence mode="wait" onExitComplete={() => window.scrollTo(0, 0)}>
          {currentPage === 'home' && (
            <motion.div
              key="page-home"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              <HeroSection onExploreFleet={() => navigateTo('fleet')} />
              <FleetSection />
              <PackagesSection />
              <WhyCarinnSection />
              <AboutSection />
              <ContactSection />
            </motion.div>
          )}

          {currentPage === 'fleet' && (
            <motion.div
              key="page-fleet"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              <PageHeader
                eyebrow="PAN India Fleet"
                title="Our Premium Fleet"
                subtitle="Explore our curated Sedan and SUV vehicles maintained for executive, city, and outstation journeys."
              />
              <FleetSection />
              <WhyCarinnSection />
            </motion.div>
          )}

          {currentPage === 'packages' && (
            <motion.div
              key="page-packages"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              <PageHeader
                eyebrow="Duty Structures"
                title="Duty Packages"
                subtitle="Structured city and outstation duty packages tailored around your schedule."
              />
              <PackagesSection />
              <WhyCarinnSection />
            </motion.div>
          )}

          {currentPage === 'about' && (
            <motion.div
              key="page-about"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              <PageHeader
                eyebrow="Our Story & Promise"
                title="About CARINN SERVICES"
                subtitle="Care For Every Ride — PAN India Sedan & SUV mobility solutions."
              />
              <AboutSection />
              <WhyCarinnSection />
            </motion.div>
          )}

          {currentPage === 'contact' && (
            <motion.div
              key="page-contact"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.25 }}
            >
              <PageHeader
                eyebrow="Concierge Support"
                title="Contact Us"
                subtitle="Reach our PAN India desk by phone, WhatsApp, or email for ride enquiries and partnerships."
              />
              <ContactSection />
            </motion.div>
          )}
        </AnimatePresence>
      </main>

      <Footer onNavigate={navigateTo} />
      <BookingModal />
      <VehicleDetailsModal />
    </div>
  );
};

export function App() {
  return (
    <AppProvider>
      <MainRouter />
    </AppProvider>
  );
}

export default App;

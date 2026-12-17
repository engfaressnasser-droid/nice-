import { useState } from 'react';
import { CafeProvider, useCafe } from './context/CafeContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { TopNav } from './components/TopNav';
import { CustomerBottomNav } from './components/CustomerBottomNav';
import { CustomerStorefront } from './components/CustomerStorefront';
import { CartDrawer } from './components/CartDrawer';
import { OrderTracker } from './components/OrderTracker';
import { StaffDashboard } from './components/StaffDashboard';
import { AdminDashboard } from './components/AdminDashboard';

function AppShell() {
  const { route, navigate } = useCafe();
  const [cartOpen, setCartOpen] = useState(false);
  const [activeSection, setActiveSection] = useState<'home' | 'menu'>(() =>
    typeof window !== 'undefined' &&
    (window.location.pathname.startsWith('/menu') ||
      window.location.pathname.startsWith('/table'))
      ? 'menu'
      : 'home'
  );

  const handleSelectHome = () => {
    setActiveSection('home');
    if (route !== 'customer') {
      navigate('customer');
      return;
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSelectMenu = () => {
    setActiveSection('menu');
    if (route !== 'customer') {
      navigate('customer');
      setTimeout(() => {
        document
          .getElementById('menu-section')
          ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      }, 120);
      return;
    }
    document
      .getElementById('menu-section')
      ?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  // Dedicated Desktop-First Cashier Dashboard layout (completely separate from Customer Website)
  if (route === 'staff') {
    return <StaffDashboard />;
  }

  return (
    <div className="min-h-screen bg-[#FAF6F0] text-[#1E130D]">
      <TopNav
        activeSection={activeSection}
        onSelectHome={handleSelectHome}
        onSelectMenu={handleSelectMenu}
        onOpenCart={() => setCartOpen(true)}
      />

      {route === 'customer' && (
        <CustomerStorefront
          onOpenCart={() => setCartOpen(true)}
          onExploreMenu={handleSelectMenu}
        />
      )}
      {route === 'tracking' && <OrderTracker />}
      {route === 'admin' && <AdminDashboard />}

      {(route === 'customer' || route === 'tracking') && (
        <>
          <CartDrawer open={cartOpen} onClose={() => setCartOpen(false)} />
          <CustomerBottomNav
            activeSection={activeSection}
            onSelectHome={handleSelectHome}
            onSelectMenu={handleSelectMenu}
            onOpenCart={() => setCartOpen(true)}
          />
        </>
      )}
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CafeProvider>
        <AppShell />
      </CafeProvider>
    </ErrorBoundary>
  );
}

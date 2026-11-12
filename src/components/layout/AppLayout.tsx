import { useState } from 'react';
import { Outlet } from 'react-router-dom';
import { DesktopSidebar } from './DesktopSidebar';
import { Header } from './Header';
import { MobileNav } from './MobileNav';

export function AppLayout() {
  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false);

  return (
    <div className="min-h-screen bg-slate-50 flex print:bg-white print:min-h-0">
      {/* Desktop Collapsible Sidebar */}
      <DesktopSidebar />

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        <Header onOpenMobileMenu={() => setMobileDrawerOpen(true)} />

        <main className="flex-1 p-4 md:p-6 pb-20 md:pb-8 max-w-7xl w-full mx-auto print:max-w-none print:p-0 print:m-0">
          <Outlet />
        </main>

        {/* Mobile Navigation & Drawer */}
        <MobileNav
          drawerOpen={mobileDrawerOpen}
          onCloseDrawer={() => setMobileDrawerOpen(false)}
          onOpenDrawer={() => setMobileDrawerOpen(true)}
        />
      </div>
    </div>
  );
}

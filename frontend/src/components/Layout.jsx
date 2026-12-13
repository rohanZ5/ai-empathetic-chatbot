import React, { useCallback, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import { NeedHelpButton, NeedHelpDialog } from './NeedHelp';

const Layout = () => {
  const location = useLocation();
  // "Need help now?" is available on every page and works without the AI service.
  const [helpOpen, setHelpOpen] = useState(false);
  const openHelp = useCallback(() => setHelpOpen(true), []);
  const closeHelp = useCallback(() => setHelpOpen(false), []);

  return (
    <div className="app-container">
      <Sidebar onNeedHelp={openHelp} />
      <main className="main-content page-enter-active" key={location.pathname}>
        <header className="mobile-header">
          <span className="mobile-header-logo">SereneMind</span>
          <NeedHelpButton onClick={openHelp} />
        </header>
        <Outlet />
      </main>
      <NeedHelpDialog open={helpOpen} onClose={closeHelp} />
    </div>
  );
};

export default Layout;

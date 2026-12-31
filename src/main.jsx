import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { PresenceProvider } from './context/PresenceContext.jsx';
import { BadgeProvider } from './context/BadgeContext.jsx';
import { LanguageProvider } from './i18n/LanguageContext.jsx';
import Splash from './components/layout/Splash.jsx';
import ErrorBoundary from './components/common/ErrorBoundary.jsx';
import { applyNyTheme } from './lib/newYear.js';
import { captureReferral } from './lib/referral.js';
import './index.css';

applyNyTheme();
captureReferral();

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <LanguageProvider>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <PresenceProvider>
            <BadgeProvider>
              <ErrorBoundary>
                <App />
              </ErrorBoundary>
              <Splash />
            </BadgeProvider>
            </PresenceProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
      </LanguageProvider>
    </BrowserRouter>
  </React.StrictMode>
);

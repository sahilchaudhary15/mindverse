import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './App.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { BadgeProvider } from './context/BadgeContext.jsx';
import { LanguageProvider } from './i18n/LanguageContext.jsx';
import Splash from './components/layout/Splash.jsx';
import ErrorBoundary from './components/common/ErrorBoundary.jsx';
import './index.css';

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <LanguageProvider>
      <ThemeProvider>
        <ToastProvider>
          <AuthProvider>
            <BadgeProvider>
              <ErrorBoundary>
                <App />
              </ErrorBoundary>
              <Splash />
            </BadgeProvider>
          </AuthProvider>
        </ToastProvider>
      </ThemeProvider>
      </LanguageProvider>
    </BrowserRouter>
  </React.StrictMode>
);

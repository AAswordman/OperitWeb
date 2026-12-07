import React, { useState, useEffect } from 'react';
import { HashRouter as Router } from 'react-router-dom';
import { ConfigProvider, theme } from 'antd';
import AppRoutes from './routing/AppRoutes';
import SiteMetadata from './components/SiteMetadata';
import { browserLanguage, isLanguage, languages, type LanguagePreference } from './config/languages';

function getLanguagePreference(): LanguagePreference {
  const linkLanguage = new URLSearchParams(window.location.search).get('lang');
  if (isLanguage(linkLanguage)) return linkLanguage;
  const savedLanguage = localStorage.getItem('language');
  return isLanguage(savedLanguage) ? savedLanguage : 'auto';
}

function detectBrowserLanguage() {
  return browserLanguage(navigator.languages?.length ? navigator.languages : [navigator.language]);
}

const App: React.FC = () => {
  const [darkMode, setDarkMode] = useState(() => {
    // The midnight redesign defaults to dark, independently of the legacy theme.
    // Subsequent explicit theme choices remain persistent.
    return localStorage.getItem('operit-theme-v2') !== 'light';
  });
  const [languagePreference, setLanguagePreference] = useState(getLanguagePreference);
  const [systemLanguage, setSystemLanguage] = useState(detectBrowserLanguage);
  const language = languagePreference === 'auto' ? systemLanguage : languagePreference;

  function setLanguage(value: LanguagePreference) {
    const url = new URL(window.location.href);
    if (value === 'auto') {
      url.searchParams.delete('lang');
      localStorage.removeItem('language');
    } else {
      url.searchParams.set('lang', value);
      localStorage.setItem('language', value);
    }
    window.history.replaceState(window.history.state, '', url);
    setLanguagePreference(value);
  }
  const [dpi, setDpi] = useState<number>(() => {
    const savedDpi = localStorage.getItem('dpi');
    const initialDpi = savedDpi ? parseFloat(savedDpi) : 100;
    // 立即应用DPI设置
    document.documentElement.style.zoom = `${initialDpi / 100}`;
    return initialDpi;
  });

  useEffect(() => {
    localStorage.setItem('darkMode', JSON.stringify(darkMode));
    localStorage.setItem('operit-theme-v2', darkMode ? 'dark' : 'light');
    if (darkMode) {
      document.documentElement.setAttribute('data-theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
    }
  }, [darkMode]);

  useEffect(() => {
    const onLanguageChange = () => setSystemLanguage(detectBrowserLanguage());
    const onPopState = () => setLanguagePreference(getLanguagePreference());
    const onStorage = (event: StorageEvent) => {
      if (event.storageArea === localStorage && (event.key === 'language' || event.key === null)) onPopState();
    };
    window.addEventListener('languagechange', onLanguageChange);
    window.addEventListener('popstate', onPopState);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('languagechange', onLanguageChange);
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('dpi', dpi.toString());
    const root = document.documentElement;
    const scale = dpi / 100;
    root.style.zoom = `${scale}`;
    // CSS viewport units do not shrink with root CSS zoom. Express the
    // visible height in the same logical pixels as the scaled sidebar.
    const updateViewport = () => {
      const height = window.visualViewport?.height ?? window.innerHeight;
      root.style.setProperty('--site-viewport-height', `${height / scale}px`);
    };
    updateViewport();
    window.addEventListener('resize', updateViewport);
    window.visualViewport?.addEventListener('resize', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.visualViewport?.removeEventListener('resize', updateViewport);
    };
  }, [dpi]);

  return (
    <ConfigProvider
      locale={languages[language].antd}
      theme={{
        algorithm: darkMode ? theme.darkAlgorithm : theme.defaultAlgorithm,
        token: {
          colorPrimary: '#4285ff',
          colorInfo: '#4285ff',
          borderRadius: 10,
          fontFamily: "Inter, 'Segoe UI', 'PingFang SC', 'Microsoft YaHei', sans-serif",
          ...(darkMode ? {
            colorBgBase: '#0b0c0f',
            colorBgContainer: '#121418',
            colorBgElevated: '#1a1c22',
            colorBorder: '#292c33',
            colorBorderSecondary: '#22252d',
            colorText: '#f0f1f3',
            colorTextSecondary: '#9499a4',
          } : {}),
        },
      }}
    >
      <Router>
        <SiteMetadata language={language} />
        <AppRoutes
          darkMode={darkMode} setDarkMode={setDarkMode}
          language={language} languagePreference={languagePreference} setLanguage={setLanguage}
          dpi={dpi} setDpi={setDpi}
        />
      </Router>
    </ConfigProvider>
  );
}

export default App; 



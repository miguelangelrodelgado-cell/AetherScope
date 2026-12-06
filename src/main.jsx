import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import { I18nProvider } from './i18n/index.jsx';
import './styles/tokens.css';
import './styles/base.css';
import './styles/wordmark.css';
import './styles/intro.css';
import './styles/layout.css';
import './styles/modules.css';
import './styles/charts.css';
import './styles/sections.css';
import './styles/help.css';
import './styles/evaluation.css';
import './styles/map.css';
import './styles/i18n.css';
import './styles/news.css';
import './styles/biodiversity.css';

createRoot(document.getElementById('root')).render(
  <React.StrictMode><I18nProvider><App /></I18nProvider></React.StrictMode>
);

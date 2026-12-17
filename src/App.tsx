import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { PlatformProvider } from './context/PlatformContext';
import { HomePage } from './pages/HomePage';
import { RecordsPage } from './pages/RecordsPage';
import { GameRoutePage } from './pages/GameRoutePage';

export const App: React.FC = () => {
  return (
    <PlatformProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<HomePage />} />
          <Route path="/records" element={<RecordsPage />} />
          <Route path="/play/:slug" element={<GameRoutePage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </PlatformProvider>
  );
};

export default App;

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { APP_NAME } from './config'
import './index.css'
import { DevPage } from './pages/DevPage'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <title>{APP_NAME}</title>
    <BrowserRouter>
      <Routes>
        <Route path="/dev" element={<DevPage />} />
        {/* Until Phase 3 adds the home page */}
        <Route path="*" element={<Navigate to="/dev" replace />} />
      </Routes>
    </BrowserRouter>
  </StrictMode>,
)

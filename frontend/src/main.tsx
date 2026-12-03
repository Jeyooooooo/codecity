import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter, Route, Routes } from 'react-router'
import { ErrorBoundary } from './components/ErrorBoundary'
import { ScrollToTop } from './components/ScrollToTop'
import './index.css'
import Home from './pages/Home'
import { NotFound } from './pages/NotFound'

const CityPage = lazy(() => import('./pages/CityPage'))
const About = lazy(() => import('./pages/About'))
// Left out of production builds, because the import is never reached there.
const DevPage = import.meta.env.DEV ? lazy(() => import('./pages/DevPage')) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <BrowserRouter>
        <ScrollToTop />
        <Suspense>
          <Routes>
            <Route path="/" element={<Home />} />
            <Route path="/city/:owner/:name" element={<CityPage />} />
            <Route path="/about" element={<About />} />
            {DevPage && <Route path="/dev" element={<DevPage />} />}
            <Route path="*" element={<NotFound />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)

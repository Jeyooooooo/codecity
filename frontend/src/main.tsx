import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, Outlet, ScrollRestoration } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { CrashMessage, ErrorBoundary } from './components/ErrorBoundary'
import './index.css'
import Home from './pages/Home'
import { NotFound } from './pages/NotFound'

/** What all pages have in common. */
const Root = () => (
  <>
    <ScrollRestoration />
    <Outlet />
    <div aria-hidden className="tide" />
  </>
)

const router = createBrowserRouter([
  {
    element: <Root />,
    errorElement: <CrashMessage />,
    hydrateFallbackElement: <></>, // while the code of the first page loads
    children: [
      { path: '/', element: <Home /> },
      {
        path: '/city/:owner/:name',
        lazy: async () => ({ Component: (await import('./pages/CityPage')).default }),
      },
      {
        path: '/about',
        lazy: async () => ({ Component: (await import('./pages/About')).default }),
      },
      // Left out of production builds, because the import is never reached there.
      ...(import.meta.env.DEV
        ? [
            {
              path: '/dev',
              lazy: async () => ({ Component: (await import('./pages/DevPage')).default }),
            },
          ]
        : []),
      { path: '*', element: <NotFound /> },
    ],
  },
])

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
      <RouterProvider router={router} />
    </ErrorBoundary>
  </StrictMode>,
)

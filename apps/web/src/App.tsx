import { Routes, Route, Navigate } from 'react-router-dom'
import { useState, useEffect, type ReactNode, useCallback } from 'react'
import { SignIn } from './pages/SignIn'
import { SignUp } from './pages/SignUp'
import { Dashboard } from './pages/Dashboard'
import { Studio } from './pages/Studio'
import { Settings } from './pages/Settings'
import { useAuth } from './hooks/useAuth'
import Landing from './pages/Landing'
import { Analytics } from './pages/Analytics'
import { PlayPage }     from './pages/PlayPage'
import { LevelEditor }  from './pages/LevelEditor'
import { Legal }        from './pages/Legal'
import { ConsentGate }  from './components/consent/ConsentGate'
import { ConsentManager } from './lib/consentManager'
import { Marketplace }   from './pages/Marketplace'
import { AdminDashboard } from './pages/AdminDashboard'

function ProtectedRoute({ children }: { children: ReactNode }) {
  const { user, isLoading } = useAuth()
  if (isLoading) return (
    <div className="min-h-screen bg-gray-950 flex items-center justify-center">
      <div className="w-8 h-8 border-2 border-violet-500 border-t-transparent rounded-full animate-spin" />
    </div>
  )
  if (!user) return <Navigate to="/signin" replace />
  return <>{children}</>
}

export default function App() {
  const [showConsent, setShowConsent] = useState(false);
  const [offline, setOffline]         = useState(!navigator.onLine);

  useEffect(() => {
    // Show consent gate for EU / unknown regions on first visit
    if (ConsentManager.needsConsentGate()) setShowConsent(true);
  }, []);

  useEffect(() => {
    const goOffline = () => setOffline(true);
    const goOnline  = () => setOffline(false);
    window.addEventListener('offline', goOffline);
    window.addEventListener('online',  goOnline);
    return () => {
      window.removeEventListener('offline', goOffline);
      window.removeEventListener('online',  goOnline);
    };
  }, []);

  return (
    <>
      {/* Accessibility: skip navigation for keyboard users */}
      <a href="#main-content" className="skip-link">Skip to main content</a>

      {/* Offline indicator */}
      {offline && (
        <div className="offline-banner" role="status" aria-live="polite">
          ⚠️ You're offline — scores and saves will sync when reconnected
        </div>
      )}

      {showConsent && (
        <ConsentGate onResolved={() => setShowConsent(false)} />
      )}
      <main id="main-content">
      <Routes>
        <Route path="/signin" element={<SignIn />} />
        <Route path="/signup" element={<SignUp />} />
        <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
        <Route path="/studio" element={<ProtectedRoute><Studio /></ProtectedRoute>} />
        <Route path="/studio/:id" element={<ProtectedRoute><Studio /></ProtectedRoute>} />
        <Route path="/settings"  element={<ProtectedRoute><Settings /></ProtectedRoute>} />
        <Route path="/analytics" element={<ProtectedRoute><Analytics /></ProtectedRoute>} />
        <Route path="/studio/:projectId/levels" element={<ProtectedRoute><LevelEditor /></ProtectedRoute>} />
        <Route path="/"         element={<Landing />} />
        <Route path="/play/:id" element={<PlayPage />} />
        <Route path="/marketplace" element={<Marketplace />} />
        <Route path="/admin"       element={<ProtectedRoute><AdminDashboard /></ProtectedRoute>} />
        <Route path="/privacy"  element={<Legal />} />
        <Route path="/terms"    element={<Legal />} />
        <Route path="*"        element={<Navigate to="/" replace />} />
      </Routes>
      </main>
    </>
  )
}




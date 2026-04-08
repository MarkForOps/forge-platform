import { Routes, Route, Navigate } from 'react-router-dom'
import { useState, useEffect, type ReactNode } from 'react'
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

  useEffect(() => {
    // Show consent gate for EU / unknown regions on first visit
    if (ConsentManager.needsConsentGate()) setShowConsent(true);
  }, []);

  return (
    <>
      {showConsent && (
        <ConsentGate onResolved={() => setShowConsent(false)} />
      )}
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
        <Route path="/privacy"  element={<Legal />} />
        <Route path="/terms"    element={<Legal />} />
        <Route path="*"        element={<Navigate to="/" replace />} />
      </Routes>
    </>
  )
}




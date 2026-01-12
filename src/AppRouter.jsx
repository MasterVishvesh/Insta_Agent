import React, { useState } from 'react'
import { useAuth } from './context/AuthContext'
import Login from './components/Login'
import SignUp from './components/SignUp'
import Dashboard from './components/Dashboard'

function AppRouter() {
  const { isAuthenticated, isLoading } = useAuth()
  const [showSignUp, setShowSignUp] = useState(false)

  // Show loading state while checking authentication
  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-100 dark:bg-gray-900">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-purple-500 mx-auto mb-4"></div>
          <p className="text-gray-600 dark:text-gray-400">Loading...</p>
        </div>
      </div>
    )
  }

  // Show dashboard if authenticated
  if (isAuthenticated) {
    return <Dashboard />
  }

  // Show login/signup if not authenticated
  return (
    <div className="min-h-screen bg-gray-100 dark:bg-gray-900 transition-colors duration-200">
      {showSignUp ? (
        <SignUp onSwitchToLogin={() => setShowSignUp(false)} />
      ) : (
        <Login onSwitchToSignUp={() => setShowSignUp(true)} />
      )}
    </div>
  )
}

export default AppRouter


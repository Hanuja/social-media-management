import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { Toaster } from 'react-hot-toast'
import App from './App'
import { AuthProvider } from './context/AuthContext'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <AuthProvider>
        <App />
        <Toaster
          position="top-right"
          toastOptions={{
            className: 'app-toast',
            success: { iconTheme: { primary: 'var(--color-primary)', secondary: 'var(--color-surface)' } },
            error: { iconTheme: { primary: 'var(--color-ink-1)', secondary: 'var(--color-surface)' } },
            loading: { iconTheme: { primary: 'var(--color-primary)', secondary: 'var(--color-line)' } },
          }}
        />
      </AuthProvider>
    </BrowserRouter>
  </React.StrictMode>,
)

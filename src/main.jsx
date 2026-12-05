import { StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { installModalFocus } from './utils/modalFocus.js'
import { StaffDataProvider } from './pages/staff/StaffDataContext.jsx'

installModalFocus()

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <StaffDataProvider>
      {/* Pages load on demand (see App.jsx), so the login page ships only its own code. */}
      <Suspense fallback={null}>
        <App />
      </Suspense>
    </StaffDataProvider>
  </StrictMode>,
)

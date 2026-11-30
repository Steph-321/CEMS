import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { StaffDataProvider } from './pages/staff/StaffDataContext.jsx'

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <StaffDataProvider>
      <App />
    </StaffDataProvider>
  </StrictMode>,
)

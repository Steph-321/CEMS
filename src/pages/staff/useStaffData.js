import { useContext } from 'react'
import StaffDataContext from './staffDataContext.js'

export function useStaffData() {
  const context = useContext(StaffDataContext)
  if (!context) throw new Error('useStaffData must be used within a StaffDataProvider.')
  return context
}

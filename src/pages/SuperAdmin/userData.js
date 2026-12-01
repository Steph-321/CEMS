import { initialUsers } from './adminData.jsx'
import { getDeletedLocalAccountIds } from '../auth/localAuth.js'

export function readUsers() {
  try {
    const saved = JSON.parse(localStorage.getItem('cems-admin-users') || '[]')
    if (!Array.isArray(saved)) throw new Error('Saved user accounts are not in the expected format.')
    const savedById = new Map(saved.map((user) => [user.id, user]))
    const defaultIds = new Set(initialUsers.map((user) => user.id))
    const deletedIds = new Set(getDeletedLocalAccountIds())
    const customUsers = saved.filter((user) => !defaultIds.has(user.id) && !deletedIds.has(user.id))
    const defaultUsers = initialUsers
      .filter((user) => !deletedIds.has(user.id))
      .map((user) => ({ ...user, ...savedById.get(user.id) }))
    return [...customUsers, ...defaultUsers]
  } catch (loadError) {
    console.error('Unable to read saved user accounts.', loadError)
    return initialUsers
  }
}

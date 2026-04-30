const STORAGE_KEY = 'mk_user'

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

export function storeUser(user) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(user))
  window.dispatchEvent(new Event('mk_user_changed'))
}

export function clearUser() {
  localStorage.removeItem(STORAGE_KEY)
  window.dispatchEvent(new Event('mk_user_changed'))
}

export function getInitials(firstName, lastName) {
  const a = (firstName || '').trim().charAt(0).toUpperCase()
  const b = (lastName || '').trim().charAt(0).toUpperCase()
  return (a + b) || '?'
}

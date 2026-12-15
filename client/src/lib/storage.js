// Storage can throw (private mode, blocked cookies) or hold junk from an older build.
export function load(key, fallback, valid = () => true) {
  try {
    const value = JSON.parse(localStorage.getItem(key))
    return value != null && valid(value) ? value : fallback
  } catch {
    return fallback
  }
}

export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Keep working for this visit without persistence.
  }
}

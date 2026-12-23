// Storage can throw (private mode, blocked cookies) or hold junk from an older build.
export function load(key, fallback, valid = () => true) {
  try {
    const value = JSON.parse(localStorage.getItem(key))
    return value != null && valid(value) ? value : fallback
  } catch {
    return fallback
  }
}

// A list whose entries are all objects; one stray null would otherwise break the page that reads it.
export const isList = (value) =>
  Array.isArray(value) && value.every((item) => item && typeof item === 'object')

export function save(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Keep working for this visit without persistence.
  }
}

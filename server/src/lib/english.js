// The app is English only, so Chinese characters are taken out of names from outside sources.
export const english = (text) =>
  text
    ?.replace(/[⺀-鿿豈-﫿＀-￯]+/g, '')
    .replace(/\s+/g, ' ')
    .trim()

// Commas left with nothing between them once the Chinese has gone.
export const tidyAddress = (text) =>
  (english(text) ?? '')
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean)
    .join(', ')

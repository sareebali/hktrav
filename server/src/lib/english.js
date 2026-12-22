// Chinese characters and full-width forms, which the English wording leaves out.
export const CJK = /[⺀-鿿豈-﫿＀-￯]/

// Names from outside sources, with the Chinese taken out for the English interface.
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

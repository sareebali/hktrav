export const LANGS = ['en', 'tc', 'sc']

export const langOf = (req) => (LANGS.includes(req.query.lang) ? req.query.lang : 'en')

// SQL for a name column in a language, with English where an operator gave no such name.
// Only ever called with a value from LANGS.
export const named = (lang, field) =>
  lang === 'en' ? `${field}_en` : `COALESCE(NULLIF(${field}_${lang}, ''), ${field}_en)`

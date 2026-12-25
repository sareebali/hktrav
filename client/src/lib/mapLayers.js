// The map draws on a canvas, so it needs the palette from tokens.css as plain colours.
const PALETTE = {
  light: {
    accent: '#0a6b6b',
    casing: '#064545',
    ink: '#0b1f33',
    muted: '#435769',
    surface: '#ffffff',
  },
  dark: {
    accent: '#4fd1c5',
    casing: '#03201d',
    ink: '#eef6f7',
    muted: '#a6bac7',
    surface: '#0e1f30',
  },
}
const YOU = '#1a73e8'

export const styleUrl = (theme) =>
  `https://tiles.openfreemap.org/styles/${theme === 'dark' ? 'dark' : 'positron'}`

// Map labels in the language chosen; a place with no name in it keeps its own name.
const LABEL_NAMES = {
  en: ['name:en', 'name:latin'],
  tc: ['name:zh-Hant', 'name:zh'],
  sc: ['name:zh-Hans', 'name:zh'],
}
export const labelField = (lang) => [
  'coalesce',
  ...LABEL_NAMES[lang].map((name) => ['get', name]),
  ['get', 'name'],
]

const flip = (points) => points.map(([lat, lng]) => [Number(lng), Number(lat)])

const collection = (features) => ({ type: 'FeatureCollection', features })
const path = (points) => ({
  type: 'Feature',
  properties: {},
  geometry: { type: 'LineString', coordinates: flip(points) },
})

export function toFeatures({ lines = [], walks = [], dots = [] }) {
  return {
    lines: collection(lines.map(path)),
    walks: collection(walks.map(path)),
    dots: collection(
      dots.map((d) => ({
        type: 'Feature',
        properties: {
          key: d.key,
          label: d.label,
          kind: d.kind ?? 'stop',
          focused: Boolean(d.focused),
        },
        geometry: { type: 'Point', coordinates: [Number(d.lng), Number(d.lat)] },
      })),
    ),
  }
}

export function fitPoints({ lines = [], walks = [], dots = [] }) {
  const paths = [...lines, ...walks]
  return paths.length ? flip(paths.flat()) : flip(dots.map((d) => [d.lat, d.lng]))
}

// The circle-radius for an accuracy of so many metres, as pixels at each zoom (512-pixel tiles).
export function accuracyRadius(lat, metres) {
  const ground = (40075016.686 * Math.cos((lat * Math.PI) / 180)) / 512
  return [
    'interpolate',
    ['exponential', 2],
    ['zoom'],
    0,
    metres / ground,
    24,
    (metres / ground) * 2 ** 24,
  ]
}

export function layers(theme) {
  const c = PALETTE[theme] ?? PALETTE.light
  const round = { 'line-cap': 'round', 'line-join': 'round' }
  const kind = (end, start, stop) => [
    'case',
    ['any', ['get', 'focused'], ['==', ['get', 'kind'], 'end']],
    end,
    ['==', ['get', 'kind'], 'start'],
    start,
    stop,
  ]
  return [
    {
      id: 'me-accuracy',
      type: 'circle',
      source: 'me',
      paint: {
        'circle-radius': 0,
        'circle-color': YOU,
        'circle-opacity': 0.12,
        'circle-stroke-color': YOU,
        'circle-stroke-opacity': 0.3,
        'circle-stroke-width': 1,
      },
    },
    {
      id: 'walk',
      type: 'line',
      source: 'walks',
      layout: round,
      paint: { 'line-color': c.muted, 'line-width': 4, 'line-dasharray': [0, 2] },
    },
    {
      id: 'bus-casing',
      type: 'line',
      source: 'lines',
      layout: round,
      paint: { 'line-color': c.casing, 'line-width': 9 },
    },
    {
      id: 'bus',
      type: 'line',
      source: 'lines',
      layout: round,
      paint: { 'line-color': c.accent, 'line-width': 5 },
    },
    {
      id: 'dots',
      type: 'circle',
      source: 'dots',
      paint: {
        'circle-radius': [
          'interpolate',
          ['linear'],
          ['zoom'],
          12,
          kind(8, 6, 3),
          16,
          kind(8, 6, 6),
        ],
        'circle-color': kind(c.accent, c.surface, c.surface),
        'circle-stroke-color': kind(c.surface, c.ink, c.ink),
        'circle-stroke-width': kind(3, 3, 2),
      },
    },
  ]
}

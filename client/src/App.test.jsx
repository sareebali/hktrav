import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import App from './App.jsx'

test('offers search and the two tabs', () => {
  render(<App />)
  expect(screen.getByRole('link', { name: /search route, place or stop/i })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Nearby' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: 'Saved' })).toBeInTheDocument()
})

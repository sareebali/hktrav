import { render, screen } from '@testing-library/react'
import { expect, test } from 'vitest'
import App from './App.jsx'

test('offers search and the two tabs', () => {
  render(<App />)
  expect(screen.getByRole('link', { name: /search route, place or stop/i })).toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Nearby' })).toHaveAttribute('aria-current', 'page')
  expect(screen.getByRole('link', { name: 'Saved' })).toBeInTheDocument()
})

test('shows a message for an unknown address', () => {
  window.history.pushState({}, '', '/nope')
  render(<App />)
  expect(screen.getByText(/page doesn’t exist/i)).toBeInTheDocument()
  window.history.pushState({}, '', '/')
})

test('opens with corrupt saved data in the browser', () => {
  localStorage.setItem('nearby:v1', '{bad')
  localStorage.setItem('routes:v2', '{bad')
  localStorage.setItem('theme:v1', '{bad')
  render(<App />)
  expect(screen.getByRole('link', { name: 'Saved' })).toBeInTheDocument()
})

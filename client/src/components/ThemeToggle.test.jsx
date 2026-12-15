import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import ThemeToggle from './ThemeToggle.jsx'

afterEach(() => document.documentElement.removeAttribute('data-theme'))

const button = () => screen.getByRole('button', { name: /^Theme/ })
const theme = () => document.documentElement.dataset.theme

test('cycles system, light, dark and remembers the choice', () => {
  const view = render(<ThemeToggle />)
  expect(button()).toHaveAccessibleName('Theme: system. Switch to light')
  expect(theme()).toBeUndefined()

  fireEvent.click(button())
  expect(theme()).toBe('light')
  expect(button()).toHaveAccessibleName('Theme: light. Switch to dark')

  fireEvent.click(button())
  expect(theme()).toBe('dark')
  expect(localStorage.getItem('theme:v1')).toBe('dark')

  view.unmount()
  render(<ThemeToggle />)
  expect(theme()).toBe('dark')

  fireEvent.click(button())
  expect(theme()).toBeUndefined()
  expect(localStorage.getItem('theme:v1')).toBe('system')
})

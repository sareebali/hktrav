import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, test } from 'vitest'
import { getLang, setLang } from '../i18n/index.js'
import SettingsMenu from './SettingsMenu.jsx'

afterEach(() => {
  document.documentElement.removeAttribute('data-theme')
  setLang('en')
})

const theme = () => document.documentElement.dataset.theme
const open = () => fireEvent.click(screen.getByRole('button', { name: /^Settings|設定|设置/ }))

test('stays shut until opened, and closes on Escape or a tap outside', () => {
  render(<SettingsMenu />)
  expect(screen.queryByRole('button', { name: 'English' })).not.toBeInTheDocument()
  open()
  expect(screen.getByRole('button', { name: 'English' })).toBeInTheDocument()
  fireEvent.keyDown(document, { key: 'Escape' })
  expect(screen.queryByRole('button', { name: 'English' })).not.toBeInTheDocument()
  open()
  fireEvent.pointerDown(document.body)
  expect(screen.queryByRole('button', { name: 'English' })).not.toBeInTheDocument()
})

test('picks light, dark or the system theme and remembers it', () => {
  const view = render(<SettingsMenu />)
  open()
  expect(screen.getByRole('button', { name: 'System' })).toHaveAttribute('aria-pressed', 'true')
  expect(theme()).toBeUndefined()

  fireEvent.click(screen.getByRole('button', { name: 'Dark' }))
  expect(theme()).toBe('dark')
  expect(localStorage.getItem('theme:v1')).toBe('dark')

  view.unmount()
  render(<SettingsMenu />)
  expect(theme()).toBe('dark')
  open()
  expect(screen.getByRole('button', { name: 'Dark' })).toHaveAttribute('aria-pressed', 'true')

  fireEvent.click(screen.getByRole('button', { name: 'System' }))
  expect(theme()).toBeUndefined()
  expect(localStorage.getItem('theme:v1')).toBe('system')
})

test('offers each language by its own name and switches to it', () => {
  render(<SettingsMenu />)
  open()
  expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true')
  const traditional = screen.getByRole('button', { name: '繁體中文' })
  expect(traditional).toHaveAttribute('lang', 'zh-HK')
  fireEvent.click(traditional)
  expect(getLang()).toBe('tc')
  expect(screen.getByRole('button', { name: '简体中文' })).toHaveAttribute('lang', 'zh-CN')
})

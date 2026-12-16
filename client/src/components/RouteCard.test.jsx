import { fireEvent, render, screen } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { expect, test } from 'vitest'
import RouteCard from './RouteCard.jsx'

const card = { co: 'KMB', route: '1', bound: 'O', serviceType: 1, seq: 4, destination: 'STAR FERRY', operator: 'KMB' }
const eta = (minutes, remark = '') => ({
  eta: new Date(Date.now() + minutes * 60000).toISOString(),
  remark,
})
const show = (etas) =>
  render(
    <MemoryRouter>
      <RouteCard card={card} etas={etas} />
    </MemoryRouter>,
  )

test('explains which times come from the timetable, on tap or hover', () => {
  show([eta(3), eta(12, 'Scheduled Bus')])
  const tag = screen.getByRole('button', { name: 'Scheduled: 12 min' })
  expect(screen.queryByRole('note')).not.toBeInTheDocument()
  fireEvent.click(tag)
  expect(screen.getByRole('note')).toHaveTextContent('not a tracked bus')
  fireEvent.click(tag)
  expect(screen.queryByRole('note')).not.toBeInTheDocument()
  fireEvent.pointerEnter(tag.parentElement, { pointerType: 'mouse' })
  expect(screen.getByRole('note')).toBeInTheDocument()
})

test('says nothing for live times', () => {
  show([eta(3), eta(12)])
  expect(screen.queryByRole('button')).not.toBeInTheDocument()
})

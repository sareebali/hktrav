import { act, render, screen } from '@testing-library/react'
import { expect, test, vi } from 'vitest'
import { ApproachLine, Countdown } from './Countdown.jsx'

const inMinutes = (m) => ({ eta: new Date(Date.now() + m * 60000).toISOString(), remark: '' })

test('ticks down every 15 seconds without new data', () => {
  vi.useFakeTimers()
  const { container } = render(<Countdown eta={inMinutes(2)} />)
  expect(container).toHaveTextContent('2 min')
  act(() => vi.advanceTimersByTime(75000))
  expect(container).toHaveTextContent('1 min')
})

test('shows the remark when there is no time', () => {
  render(<Countdown eta={{ eta: null, remark: 'Final bus has departed' }} />)
  expect(screen.getByText('Final bus has departed')).toBeInTheDocument()
})

test('marks only timed buses on the approach line, on a 20 minute scale', () => {
  const { container } = render(
    <ApproachLine etas={[inMinutes(5), inMinutes(40), { eta: null, remark: '' }]} />,
  )
  const marks = [...container.querySelectorAll('.approach-mark')]
  expect(marks.map((m) => m.style.left)).toEqual(['25%', '100%'])
})

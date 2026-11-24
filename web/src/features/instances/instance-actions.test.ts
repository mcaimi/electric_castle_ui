import { availableActions } from './instance-actions'

describe('availableActions', () => {
  it.each([
    ['running', 'running', { start: false, stop: true, restart: true }],
    ['failed', 'running', { start: true, stop: true, restart: false }],
    ['pending', 'running', { start: false, stop: true, restart: false }],
    ['stopped', 'stopped', { start: true, stop: false, restart: false }],
    ['stopping', 'stopped', { start: true, stop: false, restart: false }],
  ] as const)('%s (desired %s)', (status, desired_state, expected) => {
    expect(availableActions({ status, desired_state })).toEqual(expected)
  })
})

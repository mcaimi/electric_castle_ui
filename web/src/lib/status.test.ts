import { instancePollMs, STATUS_STYLES } from './status'

describe('status styles', () => {
  it('covers every backend status', () => {
    expect(Object.keys(STATUS_STYLES).sort()).toEqual(
      ['backoff', 'failed', 'pending', 'running', 'scheduled', 'starting', 'stopped', 'stopping', 'unhealthy'],
    )
  })

  it('polls faster while transitional', () => {
    expect(instancePollMs('starting')).toBe(2_000)
    expect(instancePollMs('running')).toBe(5_000)
    expect(instancePollMs(undefined)).toBe(5_000)
  })
})

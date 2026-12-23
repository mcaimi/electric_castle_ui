import type { InstanceMetrics } from '@/api/types'
import { omniOutputs, reportsTokens } from './instance-metrics'

const metrics = (over: Partial<InstanceMetrics> = {}): InstanceMetrics => ({
  instance_id: 'i',
  name: 'n',
  model: 'm',
  status: 'running',
  ...over,
})

describe('omniOutputs', () => {
  it('is null when neither counter is reported', () => {
    expect(omniOutputs(null)).toBeNull()
    expect(omniOutputs({ images_generated_total: null, audio_seconds_total: null })).toBeNull()
  })
  it('keeps a missing counter as null next to a reported one', () => {
    expect(omniOutputs({ images_generated_total: 4, audio_seconds_total: null })).toEqual({
      images: 4,
      audioSeconds: null,
    })
    expect(omniOutputs({ images_generated_total: 0, audio_seconds_total: 12.5 })).toEqual({
      images: 0,
      audioSeconds: 12.5,
    })
  })
})

describe('reportsTokens', () => {
  it('is false when every token value is null', () => {
    expect(reportsTokens(metrics({ vllm: { requests_running: 1 } }))).toBe(false)
  })
  it('is true when any token value is reported, including 0', () => {
    expect(reportsTokens(metrics({ generation_tokens_per_s: 0 }))).toBe(true)
    expect(reportsTokens(metrics({ vllm: { prompt_tokens_total: 10 } }))).toBe(true)
  })
})

import { ApiError } from '@/api/client'
import { mapServerError } from './server-errors'

describe('mapServerError', () => {
  it('maps name_taken to the name field', () => {
    const r = mapServerError(new ApiError(409, { code: 'name_taken', message: 'taken', details: {} }))
    expect(r.fields).toEqual([{ path: 'name', message: expect.any(String) }])
  })

  it('maps validation errors by loc', () => {
    const r = mapServerError(
      new ApiError(422, {
        code: 'validation_error',
        message: 'request validation failed',
        details: {
          errors: [
            { loc: ['body', 'extra_args'], msg: 'Value error, flags set by electric_castle: --port' },
            { loc: ['body', 'gpu', 'memory_fraction'], msg: 'too big' },
          ],
        },
      }),
    )
    expect(r.fields).toEqual([
      { path: 'extra_args', message: 'flags set by electric_castle: --port' },
      { path: 'gpu.memory_fraction', message: 'too big' },
    ])
    expect(r.general).toBeNull()
  })

  describe('unsupported_by_engine', () => {
    const err = (problems: unknown) =>
      new ApiError(422, {
        code: 'unsupported_by_engine',
        message: problems instanceof Array ? problems.join('; ') : 'unsupported',
        details: { runtime_profile: 'omni', engine: 'vllm-omni', problems },
      })

    it('maps each problem to its field', () => {
      const r = mapServerError(
        err([
          'flags set by electric_castle or by spec fields: --num-gpus',
          'omni options need a vllm-omni runtime profile',
          'multi-stage omni models need dedicated GPUs: set gpu.mode = "whole"',
        ]),
      )
      expect(r.fields).toEqual([
        { path: 'extra_args', message: 'Flags set by electric_castle or by spec fields: --num-gpus' },
        { path: 'runtime_profile', message: 'Omni options need a vllm-omni runtime profile' },
        { path: 'omni_stages', message: 'Multi-stage omni models need dedicated GPUs: set gpu.mode = "whole"' },
      ])
      expect(r.general).toBeNull()
    })

    it('joins problems for the same field', () => {
      const r = mapServerError(
        err(['flags set by electric_castle or by spec fields: --omni', '--parallel-stage-init needs gpu.mode = "whole"']),
      )
      expect(r.fields).toEqual([
        {
          path: 'extra_args',
          message: 'Flags set by electric_castle or by spec fields: --omni; --parallel-stage-init needs gpu.mode = "whole"',
        },
      ])
    })

    it('keeps unknown problems as a general message', () => {
      const r = mapServerError(err(['something new', 'omni options need a vllm-omni runtime profile']))
      expect(r.fields).toHaveLength(1)
      expect(r.general).toBe('something new')
    })

    it('falls back to the message without problems', () => {
      expect(mapServerError(err(undefined))).toEqual({ fields: [], general: 'unsupported' })
    })
  })

  it('falls back to a general message', () => {
    expect(mapServerError(new Error('boom'))).toEqual({ fields: [], general: 'boom' })
  })
})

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

  it('falls back to a general message', () => {
    expect(mapServerError(new Error('boom'))).toEqual({ fields: [], general: 'boom' })
  })
})

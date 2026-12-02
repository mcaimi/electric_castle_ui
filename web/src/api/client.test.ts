import { describe, expect, it } from 'vitest'
import { ApiError, parseErrorBody } from './client'

describe('parseErrorBody', () => {
  it('reads the electric_castle envelope', () => {
    const body = parseErrorBody({ error: { code: 'gateway_unreachable', message: 'down', details: { gateway_id: 'g' } } })
    const e = new ApiError(502, body)
    expect([e.code, e.message, e.details]).toEqual(['gateway_unreachable', 'down', { gateway_id: 'g' }])
  })

  it('reads the OpenAI envelope, falling back to type when code is null', () => {
    const e = new ApiError(
      409,
      parseErrorBody({ error: { message: 'name taken', type: 'conflict_error', code: null, param: 'name' } }),
    )
    expect([e.code, e.message, e.details]).toEqual(['conflict_error', 'name taken', { param: 'name' }])
  })

  it('tolerates unknown bodies', () => {
    expect(parseErrorBody(undefined)).toBeUndefined()
    expect(parseErrorBody({ detail: 'x' })).toBeUndefined()
    expect(new ApiError(500, undefined).message).toBe('HTTP 500')
  })
})

import { describe, expect, it } from 'vitest'
import { canon } from './diff'

describe('canon', () => {
  it('ignores object key order', () => {
    expect(canon({ a: 1, b: 2 })).toBe(canon({ b: 2, a: 1 }))
  })

  it('drops null fields', () => {
    expect(canon({ a: 1, b: null })).toBe(canon({ a: 1 }))
  })

  it('sorts keys inside nested objects and array elements', () => {
    expect(canon({ g: { b: 1, a: 2 } })).toBe(canon({ g: { a: 2, b: 1 } }))
    expect(canon([{ b: 1, a: 2 }])).toBe(canon([{ a: 2, b: 1 }]))
  })

  it('keeps array order meaningful', () => {
    expect(canon(['x', 'y'])).not.toBe(canon(['y', 'x']))
  })

  it('matches JSON.stringify for primitives', () => {
    expect(canon(5)).toBe('5')
    expect(canon(null)).toBe('null')
    expect(canon('s')).toBe('"s"')
    expect(canon(undefined)).toBeUndefined()
  })
})

import { describe, expect, it } from 'vitest'
import { parseVideoPosition, youtubeFallbackEmbedUrl } from './MatchReviewVideoSection'

describe('parseVideoPosition', () => {
  it('accepts seconds and mm:ss without accepting a game-clock value', () => {
    expect(parseVideoPosition('83')).toBe(83)
    expect(parseVideoPosition('01:23')).toBe(83)
  })

  it('rejects negative and invalid video positions', () => {
    expect(parseVideoPosition('-1')).toBeNull()
    expect(parseVideoPosition('01:60')).toBeNull()
    expect(parseVideoPosition('')).toBeNull()
  })
})

describe('youtubeFallbackEmbedUrl', () => {
  it('uses the official player without the IFrame API and keeps the current position', () => {
    expect(youtubeFallbackEmbedUrl('JLSMyQLkGFE', 24.9)).toBe('https://www.youtube.com/embed/JLSMyQLkGFE?playsinline=1&start=24')
  })
})

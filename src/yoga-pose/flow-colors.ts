import { mix, type Tones } from './figure'
import type { BodyRegion } from './geometry'
import type { Movement } from './flow-analysis'

export const palette: Record<BodyRegion, string> = {
  Arms: '#D83E78',
  Legs: '#167D83',
  Torso: '#B57A18',
  Head: '#7862BD',
}

export const markerColor = (region: BodyRegion | null) => (region ? palette[region] : '#596573')

export function movementTones(a: Movement, b: Movement, t: number): Record<BodyRegion, Tones> {
  function tones(region: BodyRegion) {
    const share = a.dominant ? a.shares[region] * (1 - t) + b.shares[region] * t : 0
    const near = mix('#98a2ad', palette[region], Math.sqrt(share))
    return { near, far: mix(near, '#ffffff', 0.42) }
  }
  return { Arms: tones('Arms'), Legs: tones('Legs'), Torso: tones('Torso'), Head: tones('Head') }
}

import { getBlockHeader, getBlockHeaderRange } from './api'
import { slotAt, type SlotClock } from './consensus'

/** One header by the range call, which the node rations far less than /get_block; that one if it has no range call. */
const slotOf = (h: number) =>
  getBlockHeaderRange(h, 1)
    .then((b) => b[0]?.slot ?? null)
    .catch(() => getBlockHeader(h).then((b) => b?.slot ?? null))

/**
 * The newest block made at or before a moment. Heights and slots run almost in step (a missed slot
 * is the only thing between them), so each guess lands close and a handful of reads settle it.
 */
export async function findBlockAt(clock: SlotClock, ms: number, tip: number): Promise<number> {
  const target = slotAt(clock, ms)
  let lo = 0
  let hi = tip
  let guess = Math.min(tip, target)
  for (let i = 0; i < 24 && lo < hi; i++) {
    guess = Math.min(hi, Math.max(lo + 1, guess))
    const slot = await slotOf(guess)
    if (slot == null) throw new Error(`Block #${guess} could not be read`)
    if (slot === target) return guess
    if (slot < target) {
      lo = guess
      guess += Math.max(1, target - slot)
    } else {
      hi = guess - 1
      // At least this many blocks back: no slot holds two.
      guess -= Math.max(1, Math.min(slot - target, guess - lo - 1))
    }
    // Interpolation creeps when the misses are uneven: halve instead.
    if (i > 6) guess = Math.ceil((lo + hi) / 2)
  }
  return lo
}

const WRAP = 0x200000000 // 2^33
const HALF = 0x100000000 // 2^32

/**
 * Extends a 33-bit PTS or DTS past the rollover, by RFC 826 contract rule 7.
 * Adds or subtracts 2^33 until the result is within 2^32 of `reference`.
 *
 * With no `reference`, the result is `timestamp`. That case is the first timestamp after `reset()` with no argument.
 * After `reset(expectedTime)`, the caller passes `expectedTime` as the reference of the first timestamp.
 * The result can be below 0.
 *
 * @param timestamp - The 33-bit timestamp of the PES header.
 * @param reference - The previous extended timestamp of the same stream, or the `expectedTime` of `reset`.
 *
 * @internal
 */
export function extendTimestamp(timestamp: number, reference: number | undefined): number {
	if (reference === undefined) {
		return timestamp
	}

	const difference = timestamp - reference

	if (difference > HALF) {
		return timestamp - Math.ceil((difference - HALF) / WRAP) * WRAP
	}
	if (difference < -HALF) {
		return timestamp + Math.ceil((-difference - HALF) / WRAP) * WRAP
	}

	return timestamp
}

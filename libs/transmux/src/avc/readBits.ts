import type { BitReader } from './BitReader.ts'

/**
 * Read an unsigned integer of `count` bits, most significant bit first. This is
 * the `u(n)` descriptor of H.264.
 *
 * If fewer than `count` bits remain, the function sets `reader.error`, moves the
 * position to the end, and returns 0.
 *
 * @param reader - The bit reader.
 * @param count - The number of bits, from 0 to 32.
 * @returns The value, from 0 to 2^count - 1.
 *
 * @internal
 */
export function readBits(reader: BitReader, count: number): number {
	const data = reader.data
	const end = data.length * 8
	if (reader.error || reader.position + count > end) {
		reader.error = true
		reader.position = end
		return 0
	}

	let value = 0
	let position = reader.position
	for (let n = 0; n < count; n++) {
		const byte = data[Math.floor(position / 8)]
		// Multiplication keeps values of 32 bits positive.
		value = value * 2 + ((byte >> (7 - (position % 8))) & 1)
		position++
	}
	reader.position = position
	return value
}

import type { BitReader } from './BitReader.ts'
import { readBits } from './readBits.ts'

/**
 * Read an unsigned Exp-Golomb code. This is the `ue(v)` descriptor of H.264.
 *
 * A code with more than 31 leading zero bits is invalid. For an invalid code or
 * a read past the end, the function sets `reader.error` and returns 0.
 *
 * Source: ITU-T H.264 (03/2010), clause 9.1.
 *
 * @param reader - The bit reader.
 * @returns The value, from 0 to 2^32 - 2.
 *
 * @internal
 */
export function readUe(reader: BitReader): number {
	let leadingZeroBits = 0
	while (readBits(reader, 1) === 0) {
		if (reader.error) {
			return 0
		}
		leadingZeroBits++
		if (leadingZeroBits > 31) {
			reader.error = true
			return 0
		}
	}

	const suffix = readBits(reader, leadingZeroBits)
	if (reader.error) {
		return 0
	}
	return Math.pow(2, leadingZeroBits) - 1 + suffix
}

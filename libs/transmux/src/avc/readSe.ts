import type { BitReader } from './BitReader.ts'
import { readUe } from './readUe.ts'

/**
 * Read a signed Exp-Golomb code. This is the `se(v)` descriptor of H.264.
 * The codes 0, 1, 2, 3, 4 map to the values 0, 1, -1, 2, -2.
 *
 * For an invalid code or a read past the end, the function sets
 * `reader.error` and returns 0.
 *
 * Source: ITU-T H.264 (03/2010), clause 9.1.1.
 *
 * @param reader - The bit reader.
 * @returns The value, from -(2^31 - 1) to 2^31 - 1.
 *
 * @internal
 */
export function readSe(reader: BitReader): number {
	const codeNum = readUe(reader)
	return codeNum % 2 === 1 ? (codeNum + 1) / 2 : 0 - codeNum / 2
}

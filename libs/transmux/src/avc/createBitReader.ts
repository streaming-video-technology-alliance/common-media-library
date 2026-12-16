import type { BitReader } from './BitReader.ts'

/**
 * Create a bit reader over `data`.
 *
 * @param data - The bytes to read, with no emulation prevention bytes.
 * @param position - The position of the first bit to read. The default is 0.
 * @returns A new bit reader.
 *
 * @internal
 */
export function createBitReader(data: Uint8Array, position: number = 0): BitReader {
	return { data, position, error: false }
}

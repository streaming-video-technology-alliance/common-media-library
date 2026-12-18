// The polynomial A-1, without the term of x to the power of 32.
const POLYNOMIAL = 0x04c11db7

/**
 * Returns `true` if the CRC decoder gives zero for a PSI section.
 *
 * Each register of the decoder starts at 1. The decoder reads each byte of the section, with the most significant bit first.
 * The last 4 bytes are the CRC_32. A section with no error gives zero in each register.
 *
 * Source: ITU-T H.222.0 (08/2023), which is also ISO/IEC 13818-1:2023, Annex A.
 *
 * @param section - The section, from its table_id.
 * @param end - The offset after the CRC_32.
 *
 * @internal
 */
export function isCrc32Valid(section: Uint8Array, end: number): boolean {
	let registers = -1

	for (let i = 0; i < end; i++) {
		registers ^= section[i] << 24

		for (let bit = 0; bit < 8; bit++) {
			registers = registers < 0 ? (registers << 1) ^ POLYNOMIAL : registers << 1
		}
	}

	return registers === 0
}

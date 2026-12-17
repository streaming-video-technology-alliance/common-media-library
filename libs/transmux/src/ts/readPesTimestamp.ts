/**
 * Reads a 33-bit PTS or DTS from its 5-byte field at `offset`, with no rollover extension.
 *
 * The field holds bits 32 to 30, bits 29 to 15, and bits 14 to 0, each group followed by a marker bit.
 * The result can exceed 2^32, so the top 3 bits use a multiplication and not a bitwise operator.
 * The marker bits are not checked.
 *
 * The 4 bits before bits 32 to 30 are not checked either.
 *
 * Source: ITU-T H.222.0 (08/2023), which is also ISO/IEC 13818-1:2023, Table 2-21 of clause 2.4.3.6.
 *
 * @internal
 */
export function readPesTimestamp(data: Uint8Array, offset: number): number {
	const high = (data[offset] >> 1) & 0x07
	const low =
		(data[offset + 1] << 22) |
		((data[offset + 2] >> 1) << 15) |
		(data[offset + 3] << 7) |
		(data[offset + 4] >> 1)

	return high * 0x40000000 + low
}

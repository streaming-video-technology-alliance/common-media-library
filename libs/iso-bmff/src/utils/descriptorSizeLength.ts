/**
 * Returns the least number of bytes for the size of a descriptor, with 7 bits in each byte.
 *
 * ISO/IEC 14496-1:2010 - 8.3.3
 *
 * @internal
 */
export function descriptorSizeLength(size: number): number {
	return size < 0x80 ? 1 : size < 0x4000 ? 2 : size < 0x200000 ? 3 : 4
}

/**
 * Read the `nal_unit_type` of a NAL unit: the low 5 bits of its first byte.
 *
 * @param nalUnit - One NAL unit with its header and no start code. The unit must not be empty.
 * @returns The `nal_unit_type`, from 0 to 31.
 *
 * @internal
 */
export function readNalUnitType(nalUnit: Uint8Array): number {
	return nalUnit[0] & 0x1f
}

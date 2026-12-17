import { createBitReader } from './createBitReader.ts'
import { readUe } from './readUe.ts'

/**
 * Read the `pic_parameter_set_id` of an H.264 picture parameter set (PPS).
 *
 * Source: ITU-T H.264 (03/2010), clauses 7.3.2.2 and 7.4.2.2.
 *
 * @param nalUnit - One PPS NAL unit, with its 1-byte header and no start code.
 * @returns The id, from 0 to 255, or -1 if the unit has no valid id.
 *
 * @internal
 */
export function readAvcPpsId(nalUnit: Uint8Array): number {
	// The id is the first field. A valid id needs at most 17 bits, so no emulation prevention byte comes before its end.
	const reader = createBitReader(nalUnit, 8)
	const id = readUe(reader)

	return reader.error || id > 255 ? -1 : id
}

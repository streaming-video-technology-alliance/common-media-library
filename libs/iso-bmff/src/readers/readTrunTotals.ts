import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readUint24 } from '../cursor/readUint24.ts'
import { readUint32 } from '../cursor/readUint32.ts'

/**
 * The number of samples of a `trun` box and the total of its sample durations.
 *
 * The type is not a box type. It has no `type` field, so `readTrunTotals` is not a reader of the `readers` map.
 *
 * @public
 */
export type TrackRunTotals = {
	/** The number of samples, from `sample_count`. */
	sampleCount: number
	/**
	 * The sum of the `sample_duration` field of every sample record.
	 * The field is `undefined` for a box with no flag 0x000100. The duration of each sample is then the default of the `tfhd` box. If the `tfhd` box has no default, the duration is the default of the `trex` box.
	 */
	totalSampleDuration: number | undefined
}

/**
 * Reads the number of samples of a `trun` box and the total of its sample durations, with no object for each sample.
 *
 * ISO/IEC 14496-12:2015 - 8.8.8
 *
 * Use the function for the number of samples and the duration of a `trun` box.
 * The function reads no field of one sample.
 * `readTrun` creates one object for each sample. This function creates one object for the box.
 *
 * The total uses only the values of the sample records. The function applies no default.
 * For a box with no sample durations, multiply `sampleCount` by the default sample duration.
 * That default comes from the `tfhd` box. If the `tfhd` box has no default, it comes from the `trex` box.
 *
 * The function moves the cursor to the first byte after the sample records, as `readTrun` does.
 * If the cursor is then before `cursor.end`, the box has bytes after its fields. The total is a `number`.
 * A total above 2^53 - 1 loses precision. Each duration is at most 2^32 - 1.
 * So only a box with more than 2^21 samples can have a total above 2^53 - 1.
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns The number of samples and the total of the sample durations
 *
 * @throws RangeError if the sample records of `sample_count` pass the end of the box. The message is the same as in `readTrun`.
 *
 * @throws RangeError if a header field passes the end of the box.
 *
 * @example
 * {@includeCode ../../test/readers/readTrunTotals.test.ts#example}
 *
 * @public
 */
export function readTrunTotals(cursor: IsoBoxReadCursor<IsoInt64>): TrackRunTotals {
	cursor.pos += 1 // version
	const flags = readUint24(cursor)
	const sampleCount = readUint32(cursor)

	if (flags & 0x1) {
		readUint32(cursor) // data_offset
	}

	if (flags & 0x4) {
		readUint32(cursor) // first_sample_flags
	}

	const hasDuration = (flags & 0x100) !== 0
	const recordSize =
		(hasDuration ? 4 : 0) +
		(flags & 0x200 ? 4 : 0) +
		(flags & 0x400 ? 4 : 0) +
		(flags & 0x800 ? 4 : 0)
	const { view, pos } = cursor
	const left = cursor.end - pos
	const end = pos + sampleCount * recordSize
	let totalSampleDuration: number | undefined

	if (sampleCount * recordSize > left) {
		throw new RangeError(
			`readTrun: sample_count must be at most ${Math.floor(left / recordSize)} for the ${left} bytes of sample records in the box, received ${sampleCount}`,
		)
	}

	if (hasDuration) {
		totalSampleDuration = 0

		// The duration is the first field of each sample record.
		for (let at = pos; at < end; at += recordSize) {
			totalSampleDuration += view.getUint32(at)
		}
	}

	cursor.pos = end

	return { sampleCount, totalSampleDuration }
}

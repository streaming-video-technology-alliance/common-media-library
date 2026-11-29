import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readInt32 } from '../cursor/readInt32.ts'
import { readUint24 } from '../cursor/readUint24.ts'
import { readUint32 } from '../cursor/readUint32.ts'
import { readUint8 } from '../cursor/readUint8.ts'

/**
 * The header fields of a `trun` box and the totals of its sample records.
 *
 * The type is not a box type. It has no `type` field, so `readTrunTotals` is not a reader of the `readers` map.
 *
 * @public
 */
export type TrackRunTotals = {
	/** The version of the box. */
	version: number
	/** The flags of the box. */
	flags: number
	/** The number of samples, from `sample_count`. */
	sampleCount: number
	/** The data offset. Flag 0x000001 marks the field. */
	dataOffset: number | undefined
	/** The flags of the first sample. Flag 0x000004 marks the field. */
	firstSampleFlags: number | undefined
	/**
	 * The sum of the `sample_duration` field of every sample record.
	 * The field is `undefined` for a box with no flag 0x000100. The duration of each sample is then the default of the `tfhd` box. If the `tfhd` box has no default, the duration is the default of the `trex` box.
	 */
	totalSampleDuration: number | undefined
	/**
	 * The sum of the `sample_size` field of every sample record.
	 * The field is `undefined` for a box with no flag 0x000200. The size of each sample is then the default of the `tfhd` box. If the `tfhd` box has no default, the size is the default of the `trex` box.
	 */
	totalSampleSize: number | undefined
}

/**
 * Reads the header fields of a `trun` box and the totals of its sample records, with no object for each sample.
 *
 * ISO/IEC 14496-12:2015 - 8.8.8
 *
 * Use the function for the number of samples, the duration, or the size of a `trun` box.
 * The function reads no field of one sample.
 * `readTrun` creates one object for each sample. This function creates one object for the box.
 *
 * The totals use only the values of the sample records. The function applies no default.
 * For a box with no sample durations, multiply `sampleCount` by the default sample duration.
 * That default comes from the `tfhd` box. If the `tfhd` box has no default, it comes from the `trex` box.
 *
 * The function moves the cursor past the sample records. A total is a `number`.
 * A total above 2^53 - 1 loses precision. Each field is at most 2^32 - 1.
 * So only a box with more than 2^21 samples can have a total above 2^53 - 1.
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns The header fields and the totals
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
	const version = readUint8(cursor)
	const flags = readUint24(cursor)
	const sampleCount = readUint32(cursor)
	const dataOffset = flags & 0x1 ? readInt32(cursor) : undefined
	const firstSampleFlags = flags & 0x4 ? readUint32(cursor) : undefined
	const hasDuration = (flags & 0x100) !== 0
	const hasSize = (flags & 0x200) !== 0
	const recordSize =
		(hasDuration ? 4 : 0) + (hasSize ? 4 : 0) + (flags & 0x400 ? 4 : 0) + (flags & 0x800 ? 4 : 0)
	const { view, pos } = cursor
	const left = cursor.end - pos
	const end = pos + sampleCount * recordSize
	let totalSampleDuration: number | undefined
	let totalSampleSize: number | undefined

	if (sampleCount * recordSize > left) {
		throw new RangeError(
			`readTrun: sample_count must be at most ${Math.floor(left / recordSize)} for the ${left} bytes of sample records in the box, received ${sampleCount}`,
		)
	}

	if (hasDuration) {
		totalSampleDuration = 0

		for (let at = pos; at < end; at += recordSize) {
			totalSampleDuration += view.getUint32(at)
		}
	}

	if (hasSize) {
		totalSampleSize = 0

		for (let at = pos + (hasDuration ? 4 : 0); at < end; at += recordSize) {
			totalSampleSize += view.getUint32(at)
		}
	}

	cursor.pos = end

	return {
		version,
		flags,
		sampleCount,
		dataOffset,
		firstSampleFlags,
		totalSampleDuration,
		totalSampleSize,
	}
}

import type { TrackRunBox } from '../boxes/TrackRunBox.ts'
import type { TrackRunSample } from '../boxes/TrackRunSample.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readUint8 } from '../cursor/readUint8.ts'
import { readUint24 } from '../cursor/readUint24.ts'
import { readUint32 } from '../cursor/readUint32.ts'
import { readInt32 } from '../cursor/readInt32.ts'

/**
 * Read the `trun` box (`TrackRunBox`).
 *
 * ISO/IEC 14496-12:2015 - 8.8.8
 *
 * If the box sets at least one of the flags 0x000100 to 0x000800, the reader creates one object for each sample of `sample_count`.
 * Each object has the four sample fields in the same order. A field that the flags exclude is `undefined`.
 * If the box sets none of these flags, the sample records have 0 bytes.
 * The reader then returns `sample_count` as `sampleCount` and creates no sample objects.
 *
 * The reader moves the cursor to the first byte after the last field of the box.
 * If the cursor is then before `cursor.end`, the box has bytes after its fields.
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns A parsed `TrackRunBox`
 *
 * @throws RangeError if the sample records of `sample_count` pass the end of the box. The reader checks the count before it creates the objects.
 *
 * @public
 */
export function readTrun(cursor: IsoBoxReadCursor<IsoInt64>): TrackRunBox {
	const version = readUint8(cursor)
	const flags = readUint24(cursor)
	const sampleCount = readUint32(cursor)
	const dataOffset = flags & 0x1 ? readInt32(cursor) : undefined
	const firstSampleFlags = flags & 0x4 ? readUint32(cursor) : undefined
	const hasDuration = (flags & 0x100) !== 0
	const hasSize = (flags & 0x200) !== 0
	const hasFlags = (flags & 0x400) !== 0
	const hasOffset = (flags & 0x800) !== 0
	const readOffset = version === 0 ? readUint32 : readInt32
	const recordSize =
		(hasDuration ? 4 : 0) + (hasSize ? 4 : 0) + (hasFlags ? 4 : 0) + (hasOffset ? 4 : 0)
	let samples: TrackRunSample[] | undefined

	if (recordSize) {
		const left = cursor.end - cursor.pos

		if (sampleCount * recordSize > left) {
			throw new RangeError(
				`readTrun: sample_count must be at most ${Math.floor(left / recordSize)} for the ${left} bytes of sample records in the box, received ${sampleCount}`,
			)
		}

		samples = new Array<TrackRunSample>(sampleCount)

		for (let i = 0; i < sampleCount; i++) {
			samples[i] = {
				sampleDuration: hasDuration ? readUint32(cursor) : undefined,
				sampleSize: hasSize ? readUint32(cursor) : undefined,
				sampleFlags: hasFlags ? readUint32(cursor) : undefined,
				sampleCompositionTimeOffset: hasOffset ? readOffset(cursor) : undefined,
			}
		}
	}

	return {
		type: 'trun',
		version,
		flags,
		dataOffset,
		firstSampleFlags,
		sampleCount: samples ? undefined : sampleCount,
		samples,
	} as TrackRunBox
}

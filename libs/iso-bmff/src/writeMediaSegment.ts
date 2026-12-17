import { beginIsoBox } from './beginIsoBox.ts'
import { beginIsoFullBox } from './beginIsoFullBox.ts'
import { checkInteger } from './cursor/checkInteger.ts'
import { failInteger } from './cursor/failInteger.ts'
import { failRange } from './cursor/failRange.ts'
import { writeBytes } from './cursor/writeBytes.ts'
import { writeInt32 } from './cursor/writeInt32.ts'
import { writeUint32 } from './cursor/writeUint32.ts'
import { writeWideUint } from './cursor/writeWideUint.ts'
import { createIsoBoxWriteCursor } from './createIsoBoxWriteCursor.ts'
import { endIsoBox } from './endIsoBox.ts'
import type { IsoBoxWriteCursor } from './IsoBoxWriteCursor.ts'
import type { MediaSegment } from './MediaSegment.ts'

function writeLength(cursor: IsoBoxWriteCursor, length: number, size: number): void {
	const pos = cursor.pos

	cursor.pos += size

	if (size === 4) {
		cursor.view.setUint32(pos, length)
	} else if (size === 2) {
		cursor.view.setUint16(pos, length)
	} else {
		cursor.view.setUint8(pos, length)
	}
}

/**
 * Write a media segment: a `moof` box with one `traf` box, then an `mdat` box.
 *
 * The `traf` box has a `tfhd` box, a `tfdt` box of version 1, and one `trun` box of version 1. The `tfhd` box has the
 * flag `default-base-is-moof`, and one default value for each field that is equal in every sample. The default
 * value of the sample flags is also in the `tfhd` box if only the flags of the first sample differ. The `trun` box
 * then has `first_sample_flags`. The `trun` box has a `sample_composition_time_offset` for each sample if one sample
 * has an offset other than 0. The function writes no `sdtp` box.
 *
 * The `mdat` box has the data of each sample, in the order of `samples`. The function copies each byte array one time.
 * With `nalUnitLengthSize`, the function writes the length of each byte array before that byte array.
 *
 * The function calculates the size of the result before the write. The result is one allocation. The function keeps
 * no state, so the caller supplies `sequenceNumber` and `baseMediaDecodeTime` for each media segment.
 *
 * @param segment - The media segment
 *
 * @returns The bytes of the media segment. The result owns its buffer and shares no memory with the input.
 *
 * @throws RangeError if a field of the segment is outside its range: `trackId` from 1 to 2^32 - 1, `sequenceNumber`
 * from 0 to 2^32 - 1, `baseMediaDecodeTime` from 0 to 2^53 - 1, and `nalUnitLengthSize` 1, 2, 4, or `undefined`. The
 * function checks these fields before the allocation. The function also throws a `RangeError` if a value of a sample
 * does not fit its field, if a byte array is too long for the length field of `nalUnitLengthSize`, or if the `mdat`
 * box has more than 2^32 - 1 bytes.
 *
 * @example
 * {@includeCode ../test/writeMediaSegment.test.ts#example}
 *
 * @public
 */
export function writeMediaSegment(segment: MediaSegment): Uint8Array<ArrayBuffer> {
	const { samples, nalUnitLengthSize } = segment
	const count = samples.length
	const lengthSize = nalUnitLengthSize ?? 0
	const maxLength = 2 ** (8 * lengthSize) - 1
	const sizes: number[] = []
	let payload = 0
	let sameDuration = true
	let sameSize = true
	let sameFlags = true
	let sameLaterFlags = true
	let offsets = false

	checkInteger('trackId', segment.trackId, 1, 0xffffffff)
	checkInteger('sequenceNumber', segment.sequenceNumber, 0, 0xffffffff)
	checkInteger('baseMediaDecodeTime', segment.baseMediaDecodeTime, 0, Number.MAX_SAFE_INTEGER)

	if (nalUnitLengthSize !== undefined && lengthSize !== 1 && lengthSize !== 2 && lengthSize !== 4) {
		failRange('nalUnitLengthSize', '1, 2, 4, or undefined', nalUnitLengthSize)
	}

	for (let i = 0; i < count; i++) {
		const sample = samples[i]
		const { data } = sample
		const single = ArrayBuffer.isView(data)
		const n = single ? 1 : data.length
		let size = 0

		for (let j = 0; j < n; j++) {
			const length = (single ? data : data[j]).length

			if (lengthSize && length > maxLength) {
				failInteger('data length', length, 0, maxLength)
			}

			size += length + lengthSize
		}

		sizes.push(size)
		payload += size

		if (i > 0) {
			sameDuration &&= sample.sampleDuration === samples[0].sampleDuration
			sameSize &&= size === sizes[0]
			sameFlags &&= sample.sampleFlags === samples[0].sampleFlags
			sameLaterFlags &&= i === 1 || sample.sampleFlags === samples[1].sampleFlags
		}

		offsets ||= (sample.sampleCompositionTimeOffset ?? 0) !== 0
	}

	if (payload + 8 > 0xffffffff) {
		throw new RangeError(`The box mdat has ${payload + 8} bytes, above the limit of 2^32 - 1 bytes`)
	}

	const any = count > 0
	const firstFlags = !sameFlags && sameLaterFlags
	const defaultDuration = any && sameDuration
	const defaultSize = any && sameSize
	const defaultFlags = any && (sameFlags || firstFlags)
	const perDuration = any && !sameDuration
	const perSize = any && !sameSize
	const perFlags = any && !defaultFlags
	const fields = +perDuration + +perSize + +perFlags + +offsets
	const moofSize =
		88 +
		4 * (+defaultDuration + +defaultSize + +defaultFlags) +
		4 * +firstFlags +
		4 * fields * count
	const cursor = createIsoBoxWriteCursor({ capacity: moofSize + 8 + payload })
	const moof = beginIsoBox(cursor, 'moof')
	const mfhd = beginIsoFullBox(cursor, 'mfhd', 0, 0)

	writeUint32(cursor, segment.sequenceNumber)
	endIsoBox(cursor, mfhd)

	const traf = beginIsoBox(cursor, 'traf')
	const tfhd = beginIsoFullBox(
		cursor,
		'tfhd',
		0,
		0x020000 | (defaultDuration ? 0x08 : 0) | (defaultSize ? 0x10 : 0) | (defaultFlags ? 0x20 : 0),
	)

	writeUint32(cursor, segment.trackId)

	if (defaultDuration) {
		writeUint32(cursor, samples[0].sampleDuration)
	}

	if (defaultSize) {
		writeUint32(cursor, sizes[0])
	}

	if (defaultFlags) {
		writeUint32(cursor, samples[firstFlags ? 1 : 0].sampleFlags)
	}

	endIsoBox(cursor, tfhd)

	const tfdt = beginIsoFullBox(cursor, 'tfdt', 1, 0)

	writeWideUint(cursor, segment.baseMediaDecodeTime, 8)
	endIsoBox(cursor, tfdt)

	const trun = beginIsoFullBox(
		cursor,
		'trun',
		1,
		0x000001 |
			(firstFlags ? 0x004 : 0) |
			(perDuration ? 0x100 : 0) |
			(perSize ? 0x200 : 0) |
			(perFlags ? 0x400 : 0) |
			(offsets ? 0x800 : 0),
	)

	writeUint32(cursor, count)
	writeInt32(cursor, moofSize + 8)

	if (firstFlags) {
		writeUint32(cursor, samples[0].sampleFlags)
	}

	if (fields) {
		for (let i = 0; i < count; i++) {
			const sample = samples[i]

			if (perDuration) {
				writeUint32(cursor, sample.sampleDuration)
			}

			if (perSize) {
				writeUint32(cursor, sizes[i])
			}

			if (perFlags) {
				writeUint32(cursor, sample.sampleFlags)
			}

			if (offsets) {
				writeInt32(cursor, sample.sampleCompositionTimeOffset ?? 0)
			}
		}
	}

	endIsoBox(cursor, trun)
	endIsoBox(cursor, traf)
	endIsoBox(cursor, moof)

	const mdat = beginIsoBox(cursor, 'mdat')

	for (let i = 0; i < count; i++) {
		const { data } = samples[i]
		const single = ArrayBuffer.isView(data)
		const n = single ? 1 : data.length

		for (let j = 0; j < n; j++) {
			const bytes = single ? data : data[j]

			if (lengthSize) {
				writeLength(cursor, bytes.length, lengthSize)
			}

			writeBytes(cursor, bytes)
		}
	}

	endIsoBox(cursor, mdat)

	return cursor.bytes
}

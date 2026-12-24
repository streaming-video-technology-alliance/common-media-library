import type { EsdBox } from '../boxes/EsdBox.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readBytes } from '../cursor/readBytes.ts'
import { readUint16 } from '../cursor/readUint16.ts'
import { readUint24 } from '../cursor/readUint24.ts'
import { readUint32 } from '../cursor/readUint32.ts'
import { readUint8 } from '../cursor/readUint8.ts'
import { descriptorSizeLength } from '../utils/descriptorSizeLength.ts'

/**
 * Read the `esds` box (`EsdBox`).
 *
 * ISO/IEC 14496-14:2020 - 6.7.2, with the descriptors of ISO/IEC 14496-1:2010 - 7.2.6.5 to 7.2.6.7
 *
 * The reader reads an `ES_Descriptor` with a `DecoderConfigDescriptor`, an optional `DecoderSpecificInfo`, and an `SLConfigDescriptor` with the `predefined` value 2.
 * `decSpecificInfo` is a view of the input. The reader does not read its content.
 * The reader accepts both values of the reserved bit after `upStream`. `writeEsds` writes that bit as 1.
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns A parsed `EsdBox`. The result is `undefined` for a `version` other than 0 and for a descriptor that the type does not hold.
 * The result is also `undefined` for descriptor sizes of different lengths, if one of them is not the least.
 * An `ES_Descriptor` that does not end at the end of the box also gives `undefined`.
 *
 * @throws RangeError if the box ends inside a field.
 *
 * @example
 * {@includeCode ../../test/readers/readEsds.test.ts#example}
 *
 * @public
 */
export function readEsds(cursor: IsoBoxReadCursor<IsoInt64>): EsdBox | undefined {
	// The number of bytes of each size. The value is 0 before the first size, and -1 for sizes of different lengths.
	let sizeLength = 0
	let isLeast = true

	// Returns -1 for a size of more than 4 bytes.
	const readSize = (): number => {
		let size = 0

		for (let i = 1; i <= 4; i++) {
			const byte = readUint8(cursor)

			size = (size << 7) | (byte & 0x7f)

			if (byte < 0x80) {
				sizeLength = sizeLength === 0 || sizeLength === i ? i : -1
				isLeast &&= descriptorSizeLength(size) === i

				return size
			}
		}

		return -1
	}

	const version = readUint8(cursor)

	if (version) {
		return
	}

	const flags = readUint24(cursor)

	// The tag of an `ES_Descriptor` is 3.
	if (readUint8(cursor) !== 3 || readSize() + cursor.pos !== cursor.end) {
		return
	}

	const esId = readUint16(cursor)
	const streamPriority = readUint8(cursor)

	// The three high bits select optional fields. The tag of a `DecoderConfigDescriptor` is 4.
	if (streamPriority > 0x1f || cursor.pos === cursor.end || readUint8(cursor) !== 4) {
		return
	}

	const configEnd = readSize() + cursor.pos
	const objectTypeIndication = readUint8(cursor)
	const packed = readUint8(cursor)
	const box: EsdBox = {
		type: 'esds',
		version,
		flags,
		esId,
		streamPriority,
		objectTypeIndication,
		streamType: packed >> 2,
		upStream: (packed >> 1) & 1,
		bufferSizeDb: readUint24(cursor),
		maxBitrate: readUint32(cursor),
		avgBitrate: readUint32(cursor),
		decSpecificInfo: undefined,
		sizeLength: undefined,
	}

	if (cursor.pos < configEnd) {
		// The tag of a `DecoderSpecificInfo` is 5.
		if (readUint8(cursor) !== 5) {
			return
		}

		const size = readSize()

		if (size < 0 || cursor.pos + size !== configEnd) {
			return
		}

		box.decSpecificInfo = readBytes(cursor, size)
	}

	if (cursor.pos !== configEnd || cursor.pos === cursor.end) {
		return
	}

	// The tag of an `SLConfigDescriptor` is 6.
	if (
		readUint8(cursor) !== 6 ||
		readSize() !== 1 ||
		readUint8(cursor) !== 2 ||
		cursor.pos !== cursor.end
	) {
		return
	}

	if (!isLeast) {
		if (sizeLength !== 2 && sizeLength !== 3 && sizeLength !== 4) {
			return
		}

		box.sizeLength = sizeLength
	}

	return box
}

import type { EsdBox } from '../boxes/EsdBox.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readBytes } from '../cursor/readBytes.ts'
import { readUint8 } from '../cursor/readUint8.ts'
import { readUint16 } from '../cursor/readUint16.ts'
import { readUint24 } from '../cursor/readUint24.ts'
import { readUint32 } from '../cursor/readUint32.ts'

// Reads the tag and the length of a descriptor, and returns the position after the descriptor.
// Returns -1 at the end of the parent, for another tag, for a length of more than 4 bytes, and for a descriptor that passes `end`.
function readDescriptor(cursor: IsoBoxReadCursor<IsoInt64>, tag: number, end: number): number {
	if (cursor.pos >= end || readUint8(cursor) !== tag) {
		return -1
	}

	let length = 0

	for (let i = 0; i < 4; i++) {
		const byte = readUint8(cursor)

		length = (length << 7) | (byte & 0x7f)

		if (byte < 0x80) {
			const descriptorEnd = cursor.pos + length

			return descriptorEnd > end ? -1 : descriptorEnd
		}
	}

	return -1
}

// Returns the size of the length field of a descriptor. `start` is the position of the tag, and `cursor.pos` is the first
// byte after the length field.
function fieldSize(cursor: IsoBoxReadCursor<IsoInt64>, start: number): number {
	return cursor.pos - start - 1
}

// Returns true if a length field has more bytes than its value needs.
function isPadded(length: number, size: number): boolean {
	return size > 1 && length >>> (7 * (size - 1)) === 0
}

/**
 * Read the `esds` box (`EsdBox`).
 *
 * ISO/IEC 14496-14 defines the box, and ISO/IEC 14496-1 defines the descriptors. The layout follows `ESDAtom.c`
 * and the descriptor files of the MPEG reference software.
 *
 * The reader accepts a descriptor length of 1 to 4 bytes, and both values of the reserved bit of the
 * DecoderConfigDescriptor. `decoderSpecificInfo` is a view of the input. The reader does not read its content.
 * If a length field has more bytes than its value needs, the reader sets `descriptorLengthSize`, so `writeEsds` writes
 * the same bytes.
 *
 * The reader returns `undefined` for a box that `EsdBox` cannot hold. `readIsoBoxes` then keeps the box as a raw box.
 * `EsdBox` cannot hold these boxes:
 *
 * - An ES_Descriptor with the flag for a dependent stream, for a URL, or for an OCR stream
 * - A descriptor other than the ES_Descriptor, the DecoderConfigDescriptor, the DecoderSpecificInfo, and the SLConfigDescriptor
 * - An SLConfigDescriptor that is missing or has a value other than 2
 * - A box in which the descriptors have another order, or a length that does not match their content
 * - A box with bytes after the last descriptor
 * - A box with no ES_Descriptor, such as a box that ends right after `flags`
 * - A box with an ES_Descriptor length that passes the end of the box
 * - A box with a length field that has more bytes than its value needs, and length fields of different sizes
 *
 * `createDefaultReaderConfig` has `readEsds` under the key `esds`.
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns A parsed `EsdBox`, or `undefined` for a version other than 0 and for a box that `EsdBox` cannot hold
 *
 * @throws RangeError if a fixed field of a descriptor passes the end of the box.
 *
 * @example
 * {@includeCode ../../test/readers/readEsds.test.ts#example}
 *
 * @public
 */
export function readEsds(cursor: IsoBoxReadCursor<IsoInt64>): EsdBox | undefined {
	const version = readUint8(cursor)

	if (version !== 0) {
		return
	}

	const flags = readUint24(cursor)
	let start = cursor.pos
	const esEnd = readDescriptor(cursor, 3, cursor.end)

	if (esEnd !== cursor.end) {
		return
	}

	const size = fieldSize(cursor, start)
	let mixed = false
	let padded = isPadded(esEnd - cursor.pos, size)

	const esId = readUint16(cursor)
	const esFlags = readUint8(cursor)

	if (esFlags > 0x1f) {
		return
	}

	start = cursor.pos
	const configEnd = readDescriptor(cursor, 4, esEnd)

	if (configEnd < 0) {
		return
	}

	mixed ||= fieldSize(cursor, start) !== size
	padded ||= isPadded(configEnd - cursor.pos, fieldSize(cursor, start))

	const objectTypeIndication = readUint8(cursor)
	const streamFlags = readUint8(cursor)
	const bufferSizeDb = readUint24(cursor)
	const maxBitrate = readUint32(cursor)
	const avgBitrate = readUint32(cursor)

	if (cursor.pos > configEnd) {
		return
	}

	let decoderSpecificInfo: Uint8Array | undefined

	if (cursor.pos < configEnd) {
		start = cursor.pos
		const infoEnd = readDescriptor(cursor, 5, configEnd)

		if (infoEnd !== configEnd) {
			return
		}

		mixed ||= fieldSize(cursor, start) !== size
		padded ||= isPadded(infoEnd - cursor.pos, fieldSize(cursor, start))

		decoderSpecificInfo = readBytes(cursor, infoEnd - cursor.pos)
	}

	start = cursor.pos
	const slEnd = readDescriptor(cursor, 6, esEnd)

	if (slEnd !== esEnd || slEnd - cursor.pos !== 1) {
		return
	}

	mixed ||= fieldSize(cursor, start) !== size
	padded ||= isPadded(1, fieldSize(cursor, start))

	if (readUint8(cursor) !== 2 || (padded && mixed)) {
		return
	}

	return {
		type: 'esds',
		version,
		flags,
		esId,
		streamPriority: esFlags,
		objectTypeIndication,
		streamType: streamFlags >> 2,
		upStream: (streamFlags >> 1) & 1,
		bufferSizeDb,
		maxBitrate,
		avgBitrate,
		decoderSpecificInfo,
		descriptorLengthSize: padded ? size : undefined,
	}
}

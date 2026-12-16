import type { EsdBox } from '../boxes/EsdBox.ts'
import type { IsoBoxWriteCursor } from '../IsoBoxWriteCursor.ts'
import { beginIsoFullBox } from '../beginIsoFullBox.ts'
import { checkUint } from '../cursor/checkUint.ts'
import { writeBytes } from '../cursor/writeBytes.ts'
import { writeUint8 } from '../cursor/writeUint8.ts'
import { writeUint16 } from '../cursor/writeUint16.ts'
import { writeUint24 } from '../cursor/writeUint24.ts'
import { writeUint32 } from '../cursor/writeUint32.ts'
import { endIsoBox } from '../endIsoBox.ts'

// The number of bytes of a descriptor length field, with 7 bits in each byte.
function lengthSize(length: number): number {
	return length < 0x80 ? 1 : length < 0x4000 ? 2 : length < 0x200000 ? 3 : 4
}

// Writes the tag and the shortest length field of a descriptor.
function writeDescriptorHeader(cursor: IsoBoxWriteCursor, tag: number, length: number): void {
	writeUint8(cursor, tag)

	for (let i = lengthSize(length) - 1; i > 0; i--) {
		writeUint8(cursor, ((length >>> (7 * i)) & 0x7f) | 0x80)
	}

	writeUint8(cursor, length & 0x7f)
}

/**
 * Write the `esds` box (`EsdBox`).
 *
 * ISO/IEC 14496-14 defines the box, and ISO/IEC 14496-1 defines the descriptors. The layout follows `ESDAtom.c`
 * and the descriptor files of the MPEG reference software.
 *
 * The writer writes one ES_Descriptor with no optional field. The ES_Descriptor holds a DecoderConfigDescriptor, then
 * an SLConfigDescriptor with the value 2. The reference software names that value `SLConfigPredefinedMP4`.
 * The writer writes a DecoderSpecificInfo only if `decoderSpecificInfo` is not `undefined`, and does not read its content.
 * Each descriptor length field has the fewest bytes. The writer writes 1 in the reserved bit of the DecoderConfigDescriptor.
 *
 * `createDefaultWriterConfig` has no writer for `esds`. Add `writeEsds` to the `writers` map.
 *
 * @param cursor - The write cursor
 * @param box - The `EsdBox` fields to write
 *
 * @throws RangeError if a value of the box does not fit its field.
 * @throws RangeError if `decoderSpecificInfo` is too long for the length field of the ES_Descriptor.
 *
 * @example
 * {@includeCode ../../test/writers/writeEsds.test.ts#example}
 *
 * @public
 */
export function writeEsds(cursor: IsoBoxWriteCursor, box: EsdBox): void {
	const { decoderSpecificInfo } = box
	// The largest payload of the DecoderSpecificInfo that keeps the ES_Descriptor length below 2^28.
	const infoLength = decoderSpecificInfo
		? checkUint('esds decoderSpecificInfo.length', decoderSpecificInfo.length, 0x0fffffff - 29)
		: -1
	const infoSize = infoLength < 0 ? 0 : 1 + lengthSize(infoLength) + infoLength
	const configLength = 13 + infoSize
	const esLength = 3 + 1 + lengthSize(configLength) + configLength + 3
	const start = beginIsoFullBox(cursor, 'esds', box.version, box.flags)

	writeDescriptorHeader(cursor, 3, esLength)
	writeUint16(cursor, box.esId)
	writeUint8(cursor, checkUint('streamPriority', box.streamPriority, 0x1f))

	writeDescriptorHeader(cursor, 4, configLength)
	writeUint8(cursor, box.objectTypeIndication)
	writeUint8(
		cursor,
		(checkUint('streamType', box.streamType, 0x3f) << 2) |
			(checkUint('upStream', box.upStream ?? 0, 1) << 1) |
			1,
	)
	writeUint24(cursor, box.bufferSizeDb)
	writeUint32(cursor, box.maxBitrate)
	writeUint32(cursor, box.avgBitrate)

	if (decoderSpecificInfo) {
		writeDescriptorHeader(cursor, 5, infoLength)
		writeBytes(cursor, decoderSpecificInfo)
	}

	writeDescriptorHeader(cursor, 6, 1)
	writeUint8(cursor, 2)
	endIsoBox(cursor, start)
}

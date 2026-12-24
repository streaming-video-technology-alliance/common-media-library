import type { EsdBox } from '../boxes/EsdBox.ts'
import type { IsoBoxWriteCursor } from '../IsoBoxWriteCursor.ts'
import { beginIsoFullBox } from '../beginIsoFullBox.ts'
import { checkUint } from '../cursor/checkUint.ts'
import { failRange } from '../cursor/failRange.ts'
import { writeBytes } from '../cursor/writeBytes.ts'
import { writeUint16 } from '../cursor/writeUint16.ts'
import { writeUint24 } from '../cursor/writeUint24.ts'
import { writeUint32 } from '../cursor/writeUint32.ts'
import { writeUint8 } from '../cursor/writeUint8.ts'
import { endIsoBox } from '../endIsoBox.ts'
import { descriptorSizeLength } from '../utils/descriptorSizeLength.ts'

/**
 * Write the `esds` box (`EsdBox`).
 *
 * ISO/IEC 14496-14:2020 - 6.7.2, with the descriptors of ISO/IEC 14496-1:2010 - 7.2.6.5 to 7.2.6.8
 *
 * The writer writes an `ES_Descriptor` with a `DecoderConfigDescriptor` and an `SLConfigDescriptor` with the `predefined` value 2.
 * With `decSpecificInfo`, the writer also writes a `DecoderSpecificInfo`. It does not read the content of that descriptor.
 * The writer writes the reserved bit after `upStream` as 1.
 *
 * @param cursor - The write cursor
 * @param box - The `EsdBox` fields to write
 *
 * @throws RangeError if a value of the box does not fit its field, or `version` is not 0.
 * @throws RangeError if `sizeLength` is not 2, 3, or 4, or a descriptor size does not fit that number of bytes.
 *
 * @example
 * {@includeCode ../../test/writers/writeEsds.test.ts#example}
 *
 * @public
 */
export function writeEsds(cursor: IsoBoxWriteCursor, box: EsdBox): void {
	const { version, sizeLength, decSpecificInfo } = box

	if (version !== 0) {
		failRange('version', '0', version)
	}

	if (sizeLength !== undefined && sizeLength !== 2 && sizeLength !== 3 && sizeLength !== 4) {
		failRange('sizeLength', '2, 3, or 4', sizeLength)
	}

	const lengthOf = (size: number): number => {
		const least = descriptorSizeLength(size)

		if (sizeLength !== undefined && least > sizeLength) {
			failRange('sizeLength', `at least ${least} for a descriptor of ${size} bytes`, sizeLength)
		}

		return sizeLength ?? least
	}

	const writeSize = (size: number): void => {
		for (let shift = 7 * (lengthOf(size) - 1); shift > 0; shift -= 7) {
			writeUint8(cursor, 0x80 | ((size >>> shift) & 0x7f))
		}

		writeUint8(cursor, size & 0x7f)
	}

	// The size of an `ES_Descriptor` has 28 bits. The other fields of the descriptor use at most 32 bytes.
	const infoLength = checkUint('decSpecificInfo.length', decSpecificInfo?.length ?? 0, 0xfffffdf)
	const infoSize = decSpecificInfo ? 1 + lengthOf(infoLength) + infoLength : 0
	const configSize = 13 + infoSize
	const start = beginIsoFullBox(cursor, 'esds', 0, box.flags)

	// `ES_Descriptor`
	writeUint8(cursor, 3)
	writeSize(3 + 1 + lengthOf(configSize) + configSize + 2 + lengthOf(1))
	writeUint16(cursor, checkUint('esId', box.esId ?? 0, 0xffff))
	writeUint8(cursor, checkUint('streamPriority', box.streamPriority ?? 0, 0x1f))

	// `DecoderConfigDescriptor`
	writeUint8(cursor, 4)
	writeSize(configSize)
	writeUint8(cursor, checkUint('objectTypeIndication', box.objectTypeIndication, 0xff))
	writeUint8(
		cursor,
		(checkUint('streamType', box.streamType, 0x3f) << 2) |
			(checkUint('upStream', box.upStream ?? 0, 1) << 1) |
			1,
	)
	writeUint24(cursor, checkUint('bufferSizeDb', box.bufferSizeDb, 0xffffff))
	writeUint32(cursor, checkUint('maxBitrate', box.maxBitrate, 0xffffffff))
	writeUint32(cursor, checkUint('avgBitrate', box.avgBitrate, 0xffffffff))

	if (decSpecificInfo) {
		writeUint8(cursor, 5)
		writeSize(infoLength)
		writeBytes(cursor, decSpecificInfo)
	}

	// `SLConfigDescriptor`
	writeUint8(cursor, 6)
	writeSize(1)
	writeUint8(cursor, 2)

	endIsoBox(cursor, start)
}

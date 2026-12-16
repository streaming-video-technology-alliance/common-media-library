import type { AvcConfigurationBox } from '../boxes/AvcConfigurationBox.ts'
import type { IsoBoxWriteCursor } from '../IsoBoxWriteCursor.ts'
import { beginIsoBox } from '../beginIsoBox.ts'
import { checkUint } from '../cursor/checkUint.ts'
import { writeBytes } from '../cursor/writeBytes.ts'
import { writeUint8 } from '../cursor/writeUint8.ts'
import { writeUint16 } from '../cursor/writeUint16.ts'
import { endIsoBox } from '../endIsoBox.ts'

function writeNalUnits(cursor: IsoBoxWriteCursor, units: Uint8Array[]): void {
	for (const unit of units) {
		writeUint16(cursor, unit.length)
		writeBytes(cursor, unit)
	}
}

/**
 * Write the `avcC` box (`AvcConfigurationBox`).
 *
 * ISO/IEC 14496-15 defines the box. The layout follows `VCConfigAtom.c` of the MPEG reference software.
 *
 * The writer writes `chromaFormat`, the two bit depth fields, and `sequenceParameterSetExts` only if `chromaFormat`
 * is not `undefined`. The writer writes 1 in each reserved bit. The writer does not read the content of a parameter set.
 * The caller supplies the profile fields and the level field.
 *
 * `createDefaultWriterConfig` has no writer for `avcC`. Add `writeAvcC` to the `writers` map.
 *
 * @param cursor - The write cursor
 * @param box - The `AvcConfigurationBox` fields to write
 *
 * @throws RangeError if a value of the box does not fit its field, or a list is too long for its count field.
 * @throws RangeError if `avcProfileIndication` is 100, 110, 122, or 144 and `chromaFormat` is `undefined`.
 * @throws RangeError if `chromaFormat` is not `undefined` and a bit depth field is `undefined`.
 *
 * @example
 * {@includeCode ../../test/writers/writeAvcC.test.ts#example}
 *
 * @public
 */
export function writeAvcC(cursor: IsoBoxWriteCursor, box: AvcConfigurationBox): void {
	const { avcProfileIndication, sequenceParameterSets, pictureParameterSets, chromaFormat } = box
	const extended =
		chromaFormat !== undefined ||
		avcProfileIndication === 100 ||
		avcProfileIndication === 110 ||
		avcProfileIndication === 122 ||
		avcProfileIndication === 144
	const start = beginIsoBox(cursor, 'avcC')

	writeUint8(cursor, box.configurationVersion)
	writeUint8(cursor, avcProfileIndication)
	writeUint8(cursor, box.profileCompatibility)
	writeUint8(cursor, box.avcLevelIndication)
	writeUint8(cursor, 0xfc | checkUint('lengthSizeMinusOne', box.lengthSizeMinusOne, 3))
	writeUint8(
		cursor,
		0xe0 | checkUint('avcC sequenceParameterSets.length', sequenceParameterSets.length, 31),
	)
	writeNalUnits(cursor, sequenceParameterSets)
	writeUint8(
		cursor,
		checkUint('avcC pictureParameterSets.length', pictureParameterSets.length, 0xff),
	)
	writeNalUnits(cursor, pictureParameterSets)

	if (extended) {
		const exts = box.sequenceParameterSetExts ?? []

		writeUint8(cursor, 0xfc | checkUint('chromaFormat', chromaFormat, 3))
		writeUint8(cursor, 0xf8 | checkUint('bitDepthLumaMinus8', box.bitDepthLumaMinus8, 7))
		writeUint8(cursor, 0xf8 | checkUint('bitDepthChromaMinus8', box.bitDepthChromaMinus8, 7))
		writeUint8(cursor, checkUint('avcC sequenceParameterSetExts.length', exts.length, 0xff))
		writeNalUnits(cursor, exts)
	}

	endIsoBox(cursor, start)
}

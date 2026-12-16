import type { AvcConfigurationBox } from '../boxes/AvcConfigurationBox.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readBytes } from '../cursor/readBytes.ts'
import { readUint8 } from '../cursor/readUint8.ts'
import { readUint16 } from '../cursor/readUint16.ts'

function readNalUnits(cursor: IsoBoxReadCursor<IsoInt64>, count: number): Uint8Array[] {
	const units: Uint8Array[] = []

	for (let i = 0; i < count; i++) {
		units.push(readBytes(cursor, readUint16(cursor)))
	}

	return units
}

/**
 * Read the `avcC` box (`AvcConfigurationBox`).
 *
 * ISO/IEC 14496-15 defines the box. The layout follows `VCConfigAtom.c` of the MPEG reference software.
 *
 * The reader reads `chromaFormat`, the two bit depth fields, and `sequenceParameterSetExts` only if the box has
 * bytes after the picture parameter sets. The rule applies to every profile. Each parameter set is a view of the input.
 * The reader does not read the content of a parameter set.
 *
 * The reader accepts both values of each reserved bit. `writeAvcC` writes 1 in each reserved bit.
 *
 * `createDefaultReaderConfig` has no reader for `avcC`. Add `readAvcC` to the `readers` map.
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns A parsed `AvcConfigurationBox`, or `undefined` if `configurationVersion` is not 1 or the box has bytes after
 * `sequenceParameterSetExts`
 *
 * @throws RangeError if a field passes the end of the box.
 *
 * @example
 * {@includeCode ../../test/readers/readAvcC.test.ts#example}
 *
 * @public
 */
export function readAvcC(cursor: IsoBoxReadCursor<IsoInt64>): AvcConfigurationBox | undefined {
	const configurationVersion = readUint8(cursor)

	if (configurationVersion !== 1) {
		return
	}

	const avcProfileIndication = readUint8(cursor)
	const profileCompatibility = readUint8(cursor)
	const avcLevelIndication = readUint8(cursor)
	const lengthSizeMinusOne = readUint8(cursor) & 3
	const sequenceParameterSets = readNalUnits(cursor, readUint8(cursor) & 0x1f)
	const pictureParameterSets = readNalUnits(cursor, readUint8(cursor))
	const box: AvcConfigurationBox = {
		type: 'avcC',
		configurationVersion,
		avcProfileIndication,
		profileCompatibility,
		avcLevelIndication,
		lengthSizeMinusOne,
		sequenceParameterSets,
		pictureParameterSets,
		chromaFormat: undefined,
		bitDepthLumaMinus8: undefined,
		bitDepthChromaMinus8: undefined,
		sequenceParameterSetExts: undefined,
	}

	if (cursor.pos < cursor.end) {
		box.chromaFormat = readUint8(cursor) & 3
		box.bitDepthLumaMinus8 = readUint8(cursor) & 7
		box.bitDepthChromaMinus8 = readUint8(cursor) & 7
		box.sequenceParameterSetExts = readNalUnits(cursor, readUint8(cursor))

		if (cursor.pos < cursor.end) {
			return
		}
	}

	return box
}

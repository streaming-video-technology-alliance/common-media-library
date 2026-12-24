import type { AvcConfigurationBox } from '../boxes/AvcConfigurationBox.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readBytes } from '../cursor/readBytes.ts'
import { readUint16 } from '../cursor/readUint16.ts'
import { readUint8 } from '../cursor/readUint8.ts'
import { isAvcProfileWithoutChroma } from '../utils/isAvcProfileWithoutChroma.ts'

// Returns `undefined` for a list that passes the end of the box, if `strict` is `true`.
function readNalUnits(
	cursor: IsoBoxReadCursor<IsoInt64>,
	count: number,
	strict?: boolean,
): Uint8Array[] | undefined {
	const units: Uint8Array[] = []

	for (let i = 0; i < count; i++) {
		if (strict && cursor.pos + 2 > cursor.end) {
			return
		}

		const length = readUint16(cursor)

		if (strict && cursor.pos + length > cursor.end) {
			return
		}

		units.push(readBytes(cursor, length))
	}

	return units
}

/**
 * Read the `avcC` box (`AvcConfigurationBox`).
 *
 * ISO/IEC 14496-15:2004 - 5.2.4.1.1 and 5.3.4.1.2
 *
 * Each parameter set is a view of the input. The reader does not read the content of a parameter set.
 * The reader accepts both values of each reserved bit. `writeAvcC` writes each reserved bit as 1.
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns A parsed `AvcConfigurationBox`. The result is `undefined` for a `configurationVersion` other than 1.
 * The result is also `undefined` for bytes after the picture parameter sets that the fields of the type do not hold.
 *
 * @throws RangeError if the box ends before the end of the picture parameter sets.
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
	const box: AvcConfigurationBox = {
		type: 'avcC',
		configurationVersion,
		avcProfileIndication,
		profileCompatibility: readUint8(cursor),
		avcLevelIndication: readUint8(cursor),
		lengthSizeMinusOne: readUint8(cursor) & 3,
		sequenceParameterSetNalUnit: readNalUnits(cursor, readUint8(cursor) & 0x1f) ?? [],
		pictureParameterSetNalUnit: readNalUnits(cursor, readUint8(cursor)) ?? [],
		chromaFormat: undefined,
		bitDepthLumaMinus8: undefined,
		bitDepthChromaMinus8: undefined,
		sequenceParameterSetExtNalUnit: undefined,
	}

	if (cursor.pos < cursor.end) {
		if (isAvcProfileWithoutChroma(avcProfileIndication) || cursor.pos + 4 > cursor.end) {
			return
		}

		box.chromaFormat = readUint8(cursor) & 3
		box.bitDepthLumaMinus8 = readUint8(cursor) & 7
		box.bitDepthChromaMinus8 = readUint8(cursor) & 7
		box.sequenceParameterSetExtNalUnit = readNalUnits(cursor, readUint8(cursor), true)

		if (!box.sequenceParameterSetExtNalUnit || cursor.pos !== cursor.end) {
			return
		}
	}

	return box
}

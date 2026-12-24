import type { AvcConfigurationBox } from '../boxes/AvcConfigurationBox.ts'
import type { IsoBoxWriteCursor } from '../IsoBoxWriteCursor.ts'
import { beginIsoBox } from '../beginIsoBox.ts'
import { checkUint } from '../cursor/checkUint.ts'
import { failRange } from '../cursor/failRange.ts'
import { writeBytes } from '../cursor/writeBytes.ts'
import { writeUint16 } from '../cursor/writeUint16.ts'
import { writeUint8 } from '../cursor/writeUint8.ts'
import { endIsoBox } from '../endIsoBox.ts'
import { isAvcProfileWithoutChroma } from '../utils/isAvcProfileWithoutChroma.ts'

function writeNalUnits(cursor: IsoBoxWriteCursor, name: string, units: Uint8Array[]): void {
	for (const unit of units) {
		writeUint16(cursor, checkUint(`${name}: length of a NAL unit`, unit.length, 0xffff))
		writeBytes(cursor, unit)
	}
}

// Returns the `ue(v)` value at the byte `skip` of a NAL unit, with no emulation prevention byte.
function readParameterSetId(unit: Uint8Array, skip: number): number {
	const bytes: number[] = []
	let zeros = 0

	for (let i = 0; i < unit.length && bytes.length < skip + 3; i++) {
		const byte = unit[i]

		if (zeros >= 2 && byte === 3) {
			zeros = 0
		} else {
			zeros = byte ? 0 : zeros + 1
			bytes.push(byte)
		}
	}

	const bits = ((bytes[skip] ?? 0) << 16) | ((bytes[skip + 1] ?? 0) << 8) | (bytes[skip + 2] ?? 0)
	const lead = Math.clz32(bits) - 8

	return lead > 8 ? -1 : (bits >>> (23 - 2 * lead)) - 1
}

// ISO/IEC 14496-15:2004 - 5.2.4.1.2
function checkOrder(name: string, units: Uint8Array[], skip: number): void {
	let last = -1

	for (const unit of units) {
		const id = readParameterSetId(unit, skip)

		if (id < last) {
			failRange(name, 'a list in the ascending order of the identifiers', `${id} after ${last}`)
		}

		last = id
	}
}

/**
 * Write the `avcC` box (`AvcConfigurationBox`).
 *
 * ISO/IEC 14496-15:2004 - 5.2.4.1.1 and 5.3.4.1.2
 *
 * The writer writes each reserved bit as 1. It writes no byte after the picture parameter sets if `chromaFormat` is missing.
 * The writer reads the identifier of each parameter set and no other content.
 *
 * @param cursor - The write cursor
 * @param box - The `AvcConfigurationBox` fields to write
 *
 * @throws RangeError if a value of the box does not fit its field, or a list is too long for its count field.
 * @throws RangeError if `configurationVersion` is not 1, or `lengthSizeMinusOne` is not 0, 1, or 3.
 * @throws RangeError if a parameter set has an identifier below the identifier of the set before it.
 * @throws RangeError if only some of `chromaFormat`, `bitDepthLumaMinus8`, and `bitDepthChromaMinus8` are present.
 * @throws RangeError if `chromaFormat` is present for the profile 66, 77, or 88, or missing in a box with `sequenceParameterSetExtNalUnit`.
 *
 * @example
 * {@includeCode ../../test/writers/writeAvcC.test.ts#example}
 *
 * @public
 */
export function writeAvcC(cursor: IsoBoxWriteCursor, box: AvcConfigurationBox): void {
	const {
		configurationVersion,
		lengthSizeMinusOne,
		sequenceParameterSetNalUnit: sps,
		pictureParameterSetNalUnit: pps,
		chromaFormat,
		bitDepthLumaMinus8,
		bitDepthChromaMinus8,
		sequenceParameterSetExtNalUnit: ext,
	} = box

	if (configurationVersion !== 1) {
		failRange('configurationVersion', '1', configurationVersion)
	}

	if (lengthSizeMinusOne !== 0 && lengthSizeMinusOne !== 1 && lengthSizeMinusOne !== 3) {
		failRange('lengthSizeMinusOne', '0, 1, or 3', lengthSizeMinusOne)
	}

	const hasChroma = chromaFormat !== undefined

	if (
		(bitDepthLumaMinus8 !== undefined) !== hasChroma ||
		(bitDepthChromaMinus8 !== undefined) !== hasChroma
	) {
		failRange(
			'chromaFormat',
			'present with both bit depth fields, or missing with both',
			chromaFormat,
		)
	}

	if (!hasChroma && ext) {
		failRange(
			'sequenceParameterSetExtNalUnit',
			'missing in a box with no chromaFormat',
			`${ext.length} NAL units`,
		)
	}

	if (hasChroma && isAvcProfileWithoutChroma(box.avcProfileIndication)) {
		failRange('chromaFormat', 'missing for the profiles 66, 77, and 88', chromaFormat)
	}

	checkOrder('sequenceParameterSetNalUnit', sps, 4)
	checkOrder('pictureParameterSetNalUnit', pps, 1)

	const start = beginIsoBox(cursor, 'avcC')

	writeUint8(cursor, 1)
	writeUint8(cursor, checkUint('avcProfileIndication', box.avcProfileIndication, 0xff))
	writeUint8(cursor, checkUint('profileCompatibility', box.profileCompatibility, 0xff))
	writeUint8(cursor, checkUint('avcLevelIndication', box.avcLevelIndication, 0xff))
	writeUint8(cursor, 0xfc | lengthSizeMinusOne)
	writeUint8(cursor, 0xe0 | checkUint('sequenceParameterSetNalUnit.length', sps.length, 31))
	writeNalUnits(cursor, 'sequenceParameterSetNalUnit', sps)
	writeUint8(cursor, checkUint('pictureParameterSetNalUnit.length', pps.length, 0xff))
	writeNalUnits(cursor, 'pictureParameterSetNalUnit', pps)

	if (hasChroma) {
		const units = ext ?? []

		writeUint8(cursor, 0xfc | checkUint('chromaFormat', chromaFormat, 3))
		writeUint8(cursor, 0xf8 | checkUint('bitDepthLumaMinus8', bitDepthLumaMinus8, 4))
		writeUint8(cursor, 0xf8 | checkUint('bitDepthChromaMinus8', bitDepthChromaMinus8, 4))
		writeUint8(cursor, checkUint('sequenceParameterSetExtNalUnit.length', units.length, 0xff))
		writeNalUnits(cursor, 'sequenceParameterSetExtNalUnit', units)
	}

	endIsoBox(cursor, start)
}

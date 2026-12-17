import type { PmtStream } from './PmtStream.ts'
import { readPsiSectionEnd } from './readPsiSectionEnd.ts'

const PMT_TABLE_ID = 0x02

/**
 * Returns the elementary streams of the PMT section of one program, in the order of the section, or `undefined`.
 *
 * The result is `undefined` in each of these cases:
 * - a check of `readPsiSectionEnd` fails
 * - the program_number is not `programNumber`
 * - the first two bits of the program_info_length or of an ES_info_length are not '00'
 * - the program descriptors or a stream entry pass the end of the section
 *
 * A section with no stream entry gives an empty list.
 *
 * Source: ITU-T H.222.0 (08/2023), which is also ISO/IEC 13818-1:2023, clauses 2.4.4.9 and 2.4.4.10.
 *
 * @param section - One complete section, from its table_id to the end of its CRC_32.
 * @param programNumber - The program_number of the program in the PAT.
 *
 * @internal
 */
export function readPmt(section: Uint8Array, programNumber: number): PmtStream[] | undefined {
	const end = readPsiSectionEnd(section, PMT_TABLE_ID, 16)

	if (end < 0 || ((section[3] << 8) | section[4]) !== programNumber || (section[10] & 0x0c) !== 0) {
		return undefined
	}

	const streams: PmtStream[] = []
	let offset = 12 + (((section[10] & 0x03) << 8) | section[11])

	if (offset > end) {
		return undefined
	}

	while (offset < end) {
		const descriptorsStart = offset + 5

		if (descriptorsStart > end || (section[offset + 3] & 0x0c) !== 0) {
			return undefined
		}

		const descriptorsEnd =
			descriptorsStart + (((section[offset + 3] & 0x03) << 8) | section[offset + 4])

		if (descriptorsEnd > end) {
			return undefined
		}

		streams.push({
			pid: ((section[offset + 1] & 0x1f) << 8) | section[offset + 2],
			streamType: section[offset],
			descriptors: section.subarray(descriptorsStart, descriptorsEnd),
		})
		offset = descriptorsEnd
	}

	return streams
}

import type { PmtStream } from './PmtStream.ts'

const PMT_TABLE_ID = 0x02

/**
 * Returns the elementary streams of a PMT section, in the order of the section, or `undefined`.
 *
 * The result is `undefined` when the table_id is not 2 or when the current_next_indicator is 0.
 * The result is also `undefined` when a stream entry passes the end of the section.
 * The function does not read the section_syntax_indicator and the program_number.
 * It reads all 12 bits of the section_length, the program_info_length, and the ES_info_length.
 *
 * Source: ITU-T H.222.0 (08/2023), which is also ISO/IEC 13818-1:2023, clauses 2.4.4.9 and 2.4.4.10.
 *
 * @param section - One complete section, from its table_id to the end of its CRC_32.
 *
 * @internal
 */
export function readPmt(section: Uint8Array): PmtStream[] | undefined {
	if (section.length < 16 || section[0] !== PMT_TABLE_ID || (section[5] & 0x01) === 0) {
		return undefined
	}

	const end = Math.min(section.length, 3 + (((section[1] & 0x0f) << 8) | section[2])) - 4
	const programInfoLength = ((section[10] & 0x0f) << 8) | section[11]
	const streams: PmtStream[] = []
	let offset = 12 + programInfoLength

	while (offset < end) {
		const descriptorsStart = offset + 5

		if (descriptorsStart > end) {
			return undefined
		}

		const descriptorsEnd =
			descriptorsStart + (((section[offset + 3] & 0x0f) << 8) | section[offset + 4])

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

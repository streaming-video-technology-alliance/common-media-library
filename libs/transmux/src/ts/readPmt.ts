import type { PmtStream } from './PmtStream.ts'

const PMT_TABLE_ID = 0x02

/**
 * Returns the elementary streams of a PMT section, in the order of the section, or `undefined`.
 *
 * The result is `undefined` when the table_id is not 2 or when the current_next_indicator is 0.
 * A stream whose descriptors do not fit in the section ends the list.
 *
 * Layout source: https://en.wikipedia.org/wiki/Program-specific_information. ISO/IEC 13818-1 was not read.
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

	while (offset + 5 <= end) {
		const descriptorsStart = offset + 5
		const descriptorsEnd =
			descriptorsStart + (((section[offset + 3] & 0x0f) << 8) | section[offset + 4])

		if (descriptorsEnd > end) {
			break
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

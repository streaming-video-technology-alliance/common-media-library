import { isCrc32Valid } from './isCrc32Valid.ts'

// The largest section_length of a PAT section and a PMT section.
const MAX_SECTION_LENGTH = 1021

/**
 * Returns the offset of the CRC_32 of a PAT section or a PMT section, or -1 if the section is not a current section of the table.
 *
 * The result is -1 in each of these cases:
 * - the section has fewer than `minLength` bytes
 * - the table_id is not `tableId`
 * - the section_syntax_indicator is 0
 * - the first two bits of the section_length are not '00', or the section_length is above 1021
 * - the current_next_indicator is 0
 * - the CRC decoder does not give zero for the section with its CRC_32
 *
 * Source: ITU-T H.222.0 (08/2023), which is also ISO/IEC 13818-1:2023, clauses 2.4.4.6 and 2.4.4.10, and Annex A.
 *
 * @param section - One complete section, from its table_id to the end of its CRC_32.
 * @param tableId - The table_id of the table.
 * @param minLength - The length of the smallest section of the table.
 *
 * @internal
 */
export function readPsiSectionEnd(section: Uint8Array, tableId: number, minLength: number): number {
	const b1 = section[1]
	const sectionLength = ((b1 & 0x03) << 8) | section[2]

	if (
		section.length < minLength ||
		section[0] !== tableId ||
		(b1 & 0x8c) !== 0x80 ||
		sectionLength > MAX_SECTION_LENGTH ||
		(section[5] & 0x01) === 0
	) {
		return -1
	}

	const end = Math.min(section.length, 3 + sectionLength)

	return isCrc32Valid(section, end) ? end - 4 : -1
}

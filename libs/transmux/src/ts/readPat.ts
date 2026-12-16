const PAT_TABLE_ID = 0x00

/**
 * Returns the program_map_PID of the first program of a PAT section, or `undefined`.
 *
 * The result is `undefined` when the table_id is not 0, when the current_next_indicator is 0,
 * or when the section has no program with a program_number other than 0. Program number 0 is the network PID.
 *
 * Layout source: https://en.wikipedia.org/wiki/Program-specific_information. ISO/IEC 13818-1 was not read.
 *
 * @param section - One complete section, from its table_id to the end of its CRC_32.
 *
 * @internal
 */
export function readPat(section: Uint8Array): number | undefined {
	if (section.length < 12 || section[0] !== PAT_TABLE_ID || (section[5] & 0x01) === 0) {
		return undefined
	}

	const end = Math.min(section.length, 3 + (((section[1] & 0x0f) << 8) | section[2])) - 4

	for (let offset = 8; offset + 4 <= end; offset += 4) {
		const programNumber = (section[offset] << 8) | section[offset + 1]
		if (programNumber !== 0) {
			return ((section[offset + 2] & 0x1f) << 8) | section[offset + 3]
		}
	}

	return undefined
}

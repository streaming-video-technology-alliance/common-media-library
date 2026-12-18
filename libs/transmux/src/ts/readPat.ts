import type { PatSection } from './PatSection.ts'
import { readPsiSectionEnd } from './readPsiSectionEnd.ts'

const PAT_TABLE_ID = 0x00

/**
 * Returns the fields of a PAT section, or `undefined` if the section is not a current PAT section.
 *
 * The program of the result is the first program of the section with a program_number other than 0.
 * Program number 0 is the network PID. `readPsiSectionEnd` states the checks of the section header.
 * The function does not read the transport_stream_id.
 *
 * Source: ITU-T H.222.0 (08/2023), which is also ISO/IEC 13818-1:2023, clauses 2.4.4.4 and 2.4.4.6.
 *
 * @param section - One complete section, from its table_id to the end of its CRC_32.
 *
 * @internal
 */
export function readPat(section: Uint8Array): PatSection | undefined {
	const end = readPsiSectionEnd(section, PAT_TABLE_ID, 12)

	if (end < 0) {
		return undefined
	}

	let programNumber = 0
	let pid = -1

	for (let offset = 8; offset + 4 <= end && pid < 0; offset += 4) {
		programNumber = (section[offset] << 8) | section[offset + 1]

		if (programNumber !== 0) {
			pid = ((section[offset + 2] & 0x1f) << 8) | section[offset + 3]
		}
	}

	return {
		version: (section[5] >> 1) & 0x1f,
		sectionNumber: section[6],
		lastSectionNumber: section[7],
		programNumber,
		pid,
	}
}

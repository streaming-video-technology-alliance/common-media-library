import { joinPieces } from '../util/joinPieces.ts'
import type { PsiSectionState } from './PsiSectionState.ts'

// The table header before the end of section_length.
const SECTION_HEADER_LENGTH = 3
// The value of a stuffing byte after the last section of a packet. The table_id 0xFF is forbidden.
const STUFFING_BYTE = 0xff

function getSectionLength(state: PsiSectionState): number {
	if (state.length < SECTION_HEADER_LENGTH) {
		return -1
	}
	const header = joinPieces(state.pieces, SECTION_HEADER_LENGTH)
	return SECTION_HEADER_LENGTH + (((header[1] & 0x0f) << 8) | header[2])
}

// Adds bytes to the section in progress. Returns the number of bytes of `bytes` after the end of that section, or -1 if the section is not complete.
function append(
	state: PsiSectionState,
	bytes: Uint8Array,
	onSection: (section: Uint8Array) => void,
): number {
	if (bytes.length === 0) {
		return -1
	}

	state.pieces.push(bytes)
	state.length += bytes.length

	const total = getSectionLength(state)

	if (total < 0 || state.length < total) {
		return -1
	}

	const rest = state.length - total
	const section = joinPieces(state.pieces, total)

	state.pieces = []
	state.length = 0
	onSection(section)
	return rest
}

/**
 * Collects the PSI sections of one PID, such as the PAT or a PMT, from the payload of one packet.
 * Calls `onSection` with each complete section, from its table_id to the end of its CRC_32.
 *
 * A section inside one packet is a view of `packet`. A section that spans packets is joined into one new array.
 * The pointer_field bytes complete the section in progress. The function then reads each section that starts in the packet.
 * The read ends at the end of the payload or at a stuffing byte 0xFF.
 * Bytes before the first payload_unit_start_indicator of the PID are not read.
 * The CRC_32 is not checked. The function reads all 12 bits of the section_length. `readPsiSectionEnd` checks the length.
 *
 * Source: ITU-T H.222.0 (08/2023), which is also ISO/IEC 13818-1:2023, clause 2.4.3.3 for the
 * payload_unit_start_indicator and clauses 2.4.4.1 to 2.4.4.3 for the sections and the pointer_field.
 *
 * @param state - The state of the PID. The caller owns it.
 * @param packet - The buffer that holds the packet.
 * @param start - The offset of the first payload byte.
 * @param end - The offset after the last payload byte.
 * @param unitStart - The payload_unit_start_indicator of the packet.
 * @param onSection - Receives each complete section.
 *
 * @internal
 */
export function readPsiSections(
	state: PsiSectionState,
	packet: Uint8Array,
	start: number,
	end: number,
	unitStart: boolean,
	onSection: (section: Uint8Array) => void,
): void {
	if (!unitStart) {
		if (state.length > 0) {
			append(state, packet.subarray(start, end), onSection)
		}
		return
	}

	let offset = Math.min(start + 1 + packet[start], end)

	if (state.length > 0) {
		append(state, packet.subarray(start + 1, offset), onSection)
	}

	state.pieces = []
	state.length = 0

	while (offset < end && packet[offset] !== STUFFING_BYTE) {
		const rest = append(state, packet.subarray(offset, end), onSection)

		if (rest < 0) {
			return
		}

		offset = end - rest
	}
}

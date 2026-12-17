import { joinPieces } from '../util/joinPieces.ts'
import type { PsiSectionState } from './PsiSectionState.ts'

// The table header before the end of section_length.
const SECTION_HEADER_LENGTH = 3

function getSectionLength(state: PsiSectionState): number {
	if (state.length < SECTION_HEADER_LENGTH) {
		return -1
	}
	const header = joinPieces(state.pieces, SECTION_HEADER_LENGTH)
	return SECTION_HEADER_LENGTH + (((header[1] & 0x0f) << 8) | header[2])
}

function append(
	state: PsiSectionState,
	bytes: Uint8Array,
	onSection: (section: Uint8Array) => void,
): void {
	if (bytes.length === 0) {
		return
	}

	state.pieces.push(bytes)
	state.length += bytes.length

	const total = getSectionLength(state)
	if (total >= 0 && state.length >= total) {
		const section = joinPieces(state.pieces, total)
		state.pieces = []
		state.length = 0
		onSection(section)
	}
}

/**
 * Collects the PSI section of one PID, such as the PAT or a PMT, from the payload of one packet.
 * Calls `onSection` with each complete section, from its table_id to the end of its CRC_32.
 *
 * A section inside one packet is a view of `packet`. A section that spans packets is joined into one new array.
 * The pointer_field bytes complete the section in progress. The payload after the end of the first new section
 * is not read, so a second section that starts in the same packet is lost.
 * Bytes before the first payload_unit_start_indicator of the PID are not read.
 * The CRC_32 is not checked.
 *
 * The function reads all 12 bits of the section_length.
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

	const sectionStart = Math.min(start + 1 + packet[start], end)

	if (state.length > 0) {
		append(state, packet.subarray(start + 1, sectionStart), onSection)
	}

	state.pieces = []
	state.length = 0
	append(state, packet.subarray(sectionStart, end), onSection)
}

/**
 * Split an Annex B byte stream into NAL units.
 *
 * Each NAL unit is a view of `data`, with no start code. A start code is 0x000001
 * or 0x00000001. The function removes the zero bytes at the end of each unit,
 * because the last byte of a NAL unit is never 0x00. Those bytes are a `zero_byte`
 * or `trailing_zero_8bits`. The function drops an empty unit and the bytes before
 * the first start code. It keeps no state between calls.
 *
 * Source: ITU-T H.264 (03/2010), clauses B.1.1, B.2, and 7.4.1.
 *
 * @param data - The bytes of the stream, for example one PES payload.
 * @returns The NAL units in the order of the stream.
 *
 * @internal
 */
export function readNalUnits(data: Uint8Array): Uint8Array[] {
	const units: Uint8Array[] = []
	const length = data.length
	let start = -1
	let i = 0

	while (i + 2 < length) {
		const third = data[i + 2]
		if (third > 1) {
			// No start code begins at i, i + 1, or i + 2.
			i += 3
		} else if (third === 1 && data[i] === 0 && data[i + 1] === 0) {
			if (start >= 0) {
				pushNalUnit(units, data, start, i)
			}
			start = i + 3
			i += 3
		} else {
			i++
		}
	}

	if (start >= 0) {
		pushNalUnit(units, data, start, length)
	}
	return units
}

function pushNalUnit(units: Uint8Array[], data: Uint8Array, start: number, end: number): void {
	while (end > start && data[end - 1] === 0) {
		end--
	}
	if (end > start) {
		units.push(data.subarray(start, end))
	}
}

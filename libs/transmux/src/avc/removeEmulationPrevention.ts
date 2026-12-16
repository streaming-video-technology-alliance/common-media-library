/**
 * Remove each `emulation_prevention_three_byte` from a NAL unit. The sequence
 * 0x000003 becomes 0x0000.
 *
 * The function returns `data` itself if it has no emulation prevention byte.
 * Otherwise it returns one new array. Use the function for parameter sets only,
 * never for the payload of a sample.
 *
 * Source: ITU-T H.264 (03/2010), clauses 7.3.1 and 7.4.1.
 *
 * @param data - A NAL unit, or a part of one.
 * @returns The bytes with no emulation prevention byte.
 *
 * @internal
 */
export function removeEmulationPrevention(data: Uint8Array): Uint8Array {
	const length = data.length
	let count = 0
	let zeros = 0

	for (let i = 0; i < length; i++) {
		const byte = data[i]
		if (zeros >= 2 && byte === 3) {
			count++
			zeros = 0
		} else {
			zeros = byte === 0 ? zeros + 1 : 0
		}
	}
	if (count === 0) {
		return data
	}

	const result = new Uint8Array(length - count)
	let j = 0
	zeros = 0
	for (let i = 0; i < length; i++) {
		const byte = data[i]
		if (zeros >= 2 && byte === 3) {
			zeros = 0
		} else {
			result[j++] = byte
			zeros = byte === 0 ? zeros + 1 : 0
		}
	}
	return result
}

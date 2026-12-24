import { failRange } from '../cursor/failRange.ts'
import { readIsoBoxSize } from '../readIsoBoxSize.ts'

/**
 * Checks a list of boxes, and returns `true` if one of them has a type.
 *
 * ISO/IEC 14496-12:2026 - 4.1 and 4.2.2
 *
 * @param name - The name of the input for the error message.
 * @param item - The bytes of the list.
 * @param type - The type as an unsigned 32-bit integer.
 * @param ignoreUserType - The value for `readIsoBoxSize`.
 *
 * @throws RangeError if the bytes are not a list of complete boxes, or a box has the `size` 0.
 *
 * @internal
 */
export function checkBoxes(
	name: string,
	item: ArrayBufferView,
	type?: number,
	ignoreUserType?: boolean,
): boolean {
	const { byteLength } = item
	const view = new DataView(item.buffer, item.byteOffset, byteLength)
	let found = false
	let at = 0

	while (at < byteLength) {
		const size = readIsoBoxSize(view, at, byteLength, ignoreUserType)

		if (!size || !view.getUint32(at)) {
			failRange(name, 'a list of complete boxes', `an incomplete box at byte ${at} of an item`)
		}

		found ||= view.getUint32(at + 4) === type
		at += size
	}

	return found
}

import { createIsoBoxWriteCursor } from './createIsoBoxWriteCursor.ts'
import type { IsoBoxStreamable } from './IsoBoxStreamable.ts'
import type { IsoBoxWriteConfig } from './IsoBoxWriteConfig.ts'
import type { IsoRawBox } from './IsoRawBox.ts'
import { writeChildBoxes } from './writeChildBoxes.ts'

/**
 * Writes ISO boxes to one `Uint8Array`.
 *
 * The function writes each box in the order of `writeChildBoxes`.
 * It copies an `ArrayBufferView` or a raw box, then calls a writer, then writes the `boxes` field of a container.
 *
 * For an array, the function copies each top-level `ArrayBufferView` and raw box one time, into the result.
 * The function reads those bytes after it writes the last box.
 * For any other iterable, the function copies each box at the time of its iteration.
 *
 * @param boxes - The boxes to write
 * @param config - The optional configuration with the writers. With no writers, the function writes only byte arrays, raw boxes, and containers.
 *
 * @returns The bytes of every box, in a new array with the exact size.
 *
 * @throws Error if a box has no writer, no `bytes` field, and a type outside `CONTAINERS`. The message starts with "No writer found for box type".
 * @throws RangeError if a value of a box does not fit its field. Examples are a number outside the range, a missing value of a field that the flags select, and a list that is longer than its count field can state.
 * @throws RangeError if a box has more than 2^32 - 1 bytes.
 *
 * @example
 * {@includeCode ../test/writeIsoBoxes.test.ts#example}
 *
 * @public
 */
export function writeIsoBoxes(
	boxes: Iterable<IsoBoxStreamable>,
	config?: IsoBoxWriteConfig,
): Uint8Array<ArrayBuffer> {
	const cursor = createIsoBoxWriteCursor(config)
	const direct = Array.isArray(boxes)
	const parts: (number | Uint8Array)[] = []
	let size = 0

	for (const box of boxes) {
		const bytes = ArrayBuffer.isView(box)
			? new Uint8Array(box.buffer, box.byteOffset, box.byteLength)
			: (box as Partial<IsoRawBox>).bytes

		if (direct && bytes instanceof Uint8Array) {
			parts.push(cursor.pos, bytes)
			size += bytes.length
		} else {
			writeChildBoxes(cursor, [box])
		}
	}

	if (!size) {
		return cursor.bytes.slice(0, cursor.pos)
	}

	const result = new Uint8Array(cursor.pos + size)
	let from = 0
	let to = 0

	for (let i = 0; i < parts.length; i += 2) {
		const pos = parts[i] as number
		const bytes = parts[i + 1] as Uint8Array

		if (pos > from) {
			result.set(cursor.bytes.subarray(from, pos), to)
			to += pos - from
			from = pos
		}

		result.set(bytes, to)
		to += bytes.length
	}

	result.set(cursor.bytes.subarray(from, cursor.pos), to)

	return result
}

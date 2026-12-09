import { readIsoBoxSize } from '../readIsoBoxSize.ts'

/**
 * Returns the size of the box at a position of a list of boxes.
 *
 * ISO/IEC 14496-12:2026 - 4.2: a box with `size` 0 is a top-level box and the last box of the file.
 * So in the child list of a box, a box with `size` 0 is a truncated box.
 *
 * @param view - The data.
 * @param at - The position of the first byte of the box.
 * @param end - The end of the list.
 * @param depth - The number of parent boxes of the list.
 * @returns The size of the box in bytes. The result is 0 at `end` and for a truncated box.
 *
 * @internal
 */
export function readListBoxSize(view: DataView, at: number, end: number, depth: number): number {
	const size = readIsoBoxSize(view, at, end)

	return size && depth && size === end - at && !view.getUint32(at) ? 0 : size
}

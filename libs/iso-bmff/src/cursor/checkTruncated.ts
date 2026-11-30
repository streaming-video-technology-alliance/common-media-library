import type { IsoBoxReadCursorState } from './IsoBoxReadCursorState.ts'

/**
 * If the cursor has the `truncated` option `'throw'`, throws for a read that stopped before the end of its list.
 *
 * The message states one of two causes. Either the data ends inside the box, or the size of the box is below its header size.
 *
 * @param state - The cursor of the read.
 * @param at - The position where the read stopped.
 * @param end - The end of the list.
 * @throws RangeError if `at` is before `end` and the option is `'throw'`.
 * @internal
 */
export function checkTruncated(state: IsoBoxReadCursorState, at: number, end: number): void {
	if (at < end && state.truncated === 'throw') {
		const { view } = state
		const left = end - at
		let size = left < 8 ? Infinity : view.getUint32(at)

		if (size === 1) {
			size = left < 16 ? Infinity : view.getUint32(at + 8) * 0x100000000 + view.getUint32(at + 12)
		} else if (size === 0) {
			size = left
		}

		throw new RangeError(
			size <= left
				? `Truncated box at ${at}: size ${size} is below the header size`
				: `Truncated box at ${at}: data ends at ${end}`,
		)
	}
}

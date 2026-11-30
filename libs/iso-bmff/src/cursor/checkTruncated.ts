import type { IsoBoxReadCursorState } from './IsoBoxReadCursorState.ts'

/**
 * If the cursor has the `truncated` option `'throw'`, throws for a read that stopped before the end of its list.
 * @param state - The cursor of the read.
 * @param at - The position where the read stopped.
 * @param end - The end of the list.
 * @throws RangeError if `at` is before `end` and the option is `'throw'`.
 * @internal
 */
export function checkTruncated(state: IsoBoxReadCursorState, at: number, end: number): void {
	if (at < end && state.truncated === 'throw') {
		throw new RangeError(`Truncated box at position ${at}: the list ends at ${end}`)
	}
}

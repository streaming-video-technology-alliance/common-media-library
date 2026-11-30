import type { IsoBoxReadCursorState } from './IsoBoxReadCursorState.ts'

/**
 * Throws for a walk that stopped before the end of its list, if the cursor has the `truncated` option `'throw'`.
 * @param state - The cursor of the walk.
 * @param at - The position where the walk stopped.
 * @param end - The end of the list.
 * @throws RangeError if `at` is before `end` and the option is `'throw'`.
 * @internal
 */
export function checkTruncated(state: IsoBoxReadCursorState, at: number, end: number): void {
	if (at < end && state.truncated === 'throw') {
		throw new RangeError(`Truncated box at position ${at}: the list ends at ${end}`)
	}
}

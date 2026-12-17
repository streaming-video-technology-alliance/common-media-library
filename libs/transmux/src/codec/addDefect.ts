import type { StreamDefect } from '../StreamDefect.ts'
import type { StreamDefectCode } from '../StreamDefectCode.ts'

/**
 * Adds a defect to `defects`. A field that is `undefined` is absent from the defect.
 *
 * @internal
 */
export function addDefect(
	defects: StreamDefect[],
	code: StreamDefectCode,
	pid: number,
	time?: number,
	duration?: number,
): void {
	const defect: StreamDefect = { code, pid }

	if (time !== undefined) {
		defect.time = time
	}
	if (duration !== undefined) {
		defect.duration = duration
	}

	defects.push(defect)
}

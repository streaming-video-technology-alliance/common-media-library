import type { StreamDefectCode } from './StreamDefectCode.ts'

/**
 * A defect of the input stream. The package writes the defined output of the defect and reports the defect.
 *
 * @public
 */
export type StreamDefect = {
	code: StreamDefectCode
	/** The PID of the stream, when the defect belongs to one stream. */
	pid?: number
	/** The time of the defect in 90 kHz units, when the defect has a time. */
	time?: number
	/** The size of a gap or an overlap in 90 kHz units. */
	duration?: number
}

/**
 * One elementary stream of a PMT section.
 *
 * @internal
 */
export type PmtStream = {
	/** The elementary_PID. */
	readonly pid: number
	/** The stream_type. */
	readonly streamType: number
	/** The descriptors of the stream, as a view of the section. */
	readonly descriptors: Uint8Array
}

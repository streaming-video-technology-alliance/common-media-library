import type { TransmuxResult } from './TransmuxResult.ts'

/**
 * A transmuxer that converts segments to fragmented MP4.
 *
 * @public
 */
export type TsTransmuxer = {
	/** Convert the samples that are complete after `data`. */
	push(data: Uint8Array): TransmuxResult
	/** Convert `data`, if present, and every remaining sample. */
	flush(data?: Uint8Array): TransmuxResult
	/**
	 * Remove all state. Call before a segment that does not follow the previous one.
	 * `expectedTime` is the expected time of the next sample in 90 kHz units, after the rollover extension.
	 */
	reset(expectedTime?: number): void
}

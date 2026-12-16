import type { MpegAudioHeader } from './MpegAudioHeader.ts'

/**
 * One MPEG audio frame.
 *
 * @internal
 */
export type MpegAudioFrame = {
	/** The parsed header of the frame. */
	readonly header: MpegAudioHeader
	/**
	 * The whole frame, header included. This is a view of the input, except for a frame that spanned
	 * two calls. The reader copied the bytes of that frame into one new array.
	 */
	readonly data: Uint8Array
}

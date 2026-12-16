/**
 * The state of `readSplitFrames` between calls: the bytes of a frame or a header that the last call did not complete.
 * A partial frame is present when `length` is greater than 0.
 *
 * @internal
 */
export type FrameReaderState = {
	/** The bytes of the partial frame, as views of the earlier inputs. */
	pieces: Uint8Array[]
	/** The number of bytes in `pieces`. */
	length: number
}

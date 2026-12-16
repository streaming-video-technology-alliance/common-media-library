import type { FrameReaderState } from './FrameReaderState.ts'

/**
 * Creates the state of a frame reader, such as `readAdtsFrames` or `readMpegAudioFrames`.
 * A new state removes a partial frame.
 *
 * @internal
 */
export function createFrameReaderState(): FrameReaderState {
	return { pieces: [], length: 0 }
}

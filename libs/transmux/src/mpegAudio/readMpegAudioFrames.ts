import type { FrameReaderState } from '../util/FrameReaderState.ts'
import { readSplitFrames } from '../util/readSplitFrames.ts'
import type { MpegAudioFrame } from './MpegAudioFrame.ts'
import { readMpegAudioHeader } from './readMpegAudioHeader.ts'

const HEADER_LENGTH = 4

/**
 * Reads the MPEG audio frames that are complete after `data`. A frame that ends after `data` stays in `state`,
 * and the next call completes it.
 *
 * A frame inside one call is a view of `data`. A frame that spans calls is a new array that holds the bytes
 * of that frame. `state` keeps views of `data`, so the caller must not change `data` before the frame is complete.
 *
 * The function does not scan for a frame sync. The bytes at a frame start must be a valid frame header.
 * An ID3 tag or any other byte that is not a frame header throws `INVALID_AUDIO_HEADER`.
 *
 * @param state - The state from `createFrameReaderState`. The caller owns it.
 * @param data - The next bytes of the stream.
 * @returns The frames that are complete after this call, in order.
 * @throws A `TransmuxError` with the code `INVALID_AUDIO_HEADER` if a header is not valid,
 * and with the code `UNSUPPORTED_AUDIO_FORMAT` for a frame of the free format. After the error the state is not defined.
 *
 * @internal
 */
export function readMpegAudioFrames(state: FrameReaderState, data: Uint8Array): MpegAudioFrame[] {
	const frames: MpegAudioFrame[] = []

	readSplitFrames(state, data, HEADER_LENGTH, readMpegAudioHeader, (header, frame) => {
		frames.push({ header, data: frame })
	})

	return frames
}

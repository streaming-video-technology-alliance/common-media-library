import type { FrameReaderState } from '../util/FrameReaderState.ts'
import { readSplitFrames } from '../util/readSplitFrames.ts'
import type { AdtsFrame } from './AdtsFrame.ts'
import { readAdtsHeader } from './readAdtsHeader.ts'

// The bytes of the header before the CRC. They hold the aac_frame_length.
const FIXED_HEADER_LENGTH = 7

/**
 * Reads the ADTS frames that are complete after `data`. A frame that ends after `data` stays in `state`,
 * and the next call completes it.
 *
 * The payload of a frame inside one call is a view of `data`. The payload of a frame that spans calls
 * is a view of a new array that holds the bytes of that frame. `state` keeps views of `data`,
 * so the caller must not change `data` before the frame is complete.
 *
 * The function does not scan for a syncword. Bytes that do not start a frame throw an error.
 *
 * @param state - The state from `createFrameReaderState`. The caller owns it.
 * @param data - The next bytes of the audio stream.
 * @returns The frames that are complete after this call.
 * @throws A `TransmuxError` with the code `INVALID_AUDIO_HEADER` if a header is not valid,
 * and with the code `UNSUPPORTED_AUDIO_FORMAT` if a frame has more than one raw data block or a channel_configuration of 0.
 *
 * @internal
 */
export function readAdtsFrames(state: FrameReaderState, data: Uint8Array): AdtsFrame[] {
	const frames: AdtsFrame[] = []

	readSplitFrames(state, data, FIXED_HEADER_LENGTH, readAdtsHeader, (header, frame) => {
		frames.push({ header, payload: frame.subarray(header.headerLength) })
	})

	return frames
}

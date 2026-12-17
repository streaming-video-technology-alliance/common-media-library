import type { DemuxCodecImplementation } from './codec/DemuxCodecImplementation.ts'
import type { DemuxCodec } from './DemuxCodec.ts'
import { createMpegAudioReader } from './mpegAudio/createMpegAudioReader.ts'

const codec: DemuxCodecImplementation<'audio'> = {
	type: 'audio',
	// MPEG-1 audio and MPEG-2 audio, the `stream_type` values 0x03 and 0x04.
	streamTypes: [0x03, 0x04],
	createReader: createMpegAudioReader,
}

/**
 * The audio codec for MP3, the `stream_type` values 0x03 and 0x04. The codec works with `createTsDemuxer` only.
 *
 * A track of this codec has no `config`. Each sample is one whole frame, with its header.
 * A player appends the frames to an `audio/mpeg` buffer.
 *
 * The demuxer throws a `TransmuxError` with the code `INVALID_AUDIO_HEADER` if a frame does not start with a valid header.
 * The code is `UNSUPPORTED_AUDIO_FORMAT` for a frame in the free format.
 *
 * @example
 * {@includeCode ../test/mpegAudioCodec.test.ts#example}
 *
 * @public
 */
export const mpegAudioCodec: DemuxCodec<'audio'> = codec

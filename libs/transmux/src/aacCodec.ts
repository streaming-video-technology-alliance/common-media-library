import { createAacReader } from './aac/createAacReader.ts'
import type { DemuxCodecImplementation } from './codec/DemuxCodecImplementation.ts'
import type { TransmuxCodec } from './TransmuxCodec.ts'

const codec: TransmuxCodec<'audio'> & DemuxCodecImplementation<'audio'> = {
	type: 'audio',
	container: 'mp4',
	// ADTS AAC, the `stream_type` 0x0f.
	streamTypes: [0x0f],
	createReader: createAacReader,
}

/**
 * The audio codec for AAC in ADTS frames, the `stream_type` 0x0f. Pass it in `codecs` of `createTsDemuxer`.
 *
 * A track of this codec has an `esds` box as its `config`. Each sample is one raw data block, with no ADTS header.
 * The sample duration is 1,024, and the timescale is the sample rate of the ADTS header.
 *
 * The demuxer throws a `TransmuxError` with the code `INVALID_AUDIO_HEADER` if a frame does not start with a valid ADTS header.
 * The code is `UNSUPPORTED_AUDIO_FORMAT` for a frame with more than one raw data block and for a `channel_configuration` of 0.
 *
 * @example
 * {@includeCode ../test/createTsDemuxer.test.ts#example}
 *
 * @public
 */
export const aacCodec: TransmuxCodec<'audio'> = codec

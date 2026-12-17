import { createAvcReader } from './avc/createAvcReader.ts'
import type { DemuxCodecImplementation } from './codec/DemuxCodecImplementation.ts'
import type { TransmuxCodec } from './TransmuxCodec.ts'

const codec: TransmuxCodec<'video'> & DemuxCodecImplementation<'video'> = {
	type: 'video',
	container: 'mp4',
	// H.264, the `stream_type` 0x1b.
	streamTypes: [0x1b],
	createReader: createAvcReader,
}

/**
 * The video codec for H.264, the `stream_type` 0x1b. Pass it in `codecs` of `createTsDemuxer`.
 *
 * A track of this codec has an `avcC` box as its `config`. The box has the parameter sets that apply to the first sample of the result.
 * Each sample is one access unit. Its `units` are the NAL units with no start code, and the parameter sets stay in the sample.
 * A sample with an IDR slice is a sync sample.
 * A sample with an I slice or an SI slice is also a sync sample if an SPS comes before the slice in the same PES packet.
 *
 * @example
 * {@includeCode ../test/createTsDemuxer.test.ts#example}
 *
 * @public
 */
export const avcCodec: TransmuxCodec<'video'> = codec

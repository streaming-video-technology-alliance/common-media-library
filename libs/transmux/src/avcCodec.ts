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
 * A track of this codec has an `avcC` box as its `config`. The box has each SPS and each PPS that the demuxer keeps at the first sample of the result.
 * The first slice of that sample names a PPS, and that PPS names the SPS of `width`, `height`, and `codec`.
 * A sample is absent if the demuxer does not keep the PPS and the SPS that its first slice names.
 * Each sample is one access unit. Its `units` are the NAL units with no start code, and the parameter sets stay in the sample.
 * A sample with an IDR slice is a sync sample.
 * A sample is also a sync sample under two conditions. An SPS comes before a slice in the same sample.
 * Every slice of the sample after that SPS is an I slice or an SI slice.
 *
 * @example
 * {@includeCode ../test/createTsDemuxer.test.ts#example}
 *
 * @public
 */
export const avcCodec: TransmuxCodec<'video'> = codec

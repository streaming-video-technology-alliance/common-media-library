import type { ValueOf } from '@svta/cml-utils'

/**
 * Stream defect `UNSUPPORTED_STREAM`: A `stream_type` with no codec in `codecs`. The stream is absent.
 *
 * @public
 */
export const STREAM_DEFECT_CODE_UNSUPPORTED_STREAM = 'UNSUPPORTED_STREAM' as const

/**
 * Stream defect `CONTINUITY_ERROR`: A continuity counter that is not the expected counter, on a packet that is not a duplicate packet. The output is unchanged.
 *
 * @public
 */
export const STREAM_DEFECT_CODE_CONTINUITY_ERROR = 'CONTINUITY_ERROR' as const

/**
 * Stream defect `AUDIO_GAP`: The PTS of a PES packet is later than the end of the previous frame, by one frame or more. The later samples of the fragment are earlier than their PTS, by `duration`.
 *
 * @public
 */
export const STREAM_DEFECT_CODE_AUDIO_GAP = 'AUDIO_GAP' as const

/**
 * Stream defect `AUDIO_OVERLAP`: The PTS of a PES packet is earlier than the end of the previous frame, by one frame or more. The later samples of the fragment are later than their PTS, by `duration`.
 *
 * @public
 */
export const STREAM_DEFECT_CODE_AUDIO_OVERLAP = 'AUDIO_OVERLAP' as const

/**
 * Stream defect `NO_SYNC_AT_START`: The first video sample after `reset` is not a sync sample. The output is unchanged.
 *
 * @public
 */
export const STREAM_DEFECT_CODE_NO_SYNC_AT_START = 'NO_SYNC_AT_START' as const

/**
 * Stream defect `SAMPLE_WITHOUT_PARAMETER_SET`: The demuxer does not keep the PPS that the first slice of a video sample names, or the SPS that this PPS names. The sample is absent.
 *
 * @public
 */
export const STREAM_DEFECT_CODE_SAMPLE_WITHOUT_PARAMETER_SET =
	'SAMPLE_WITHOUT_PARAMETER_SET' as const

/**
 * Stream defect `PARAMETER_SET_CHANGE`: A parameter set differs from the sets of the last `init`. The set stays in its sample.
 *
 * @public
 */
export const STREAM_DEFECT_CODE_PARAMETER_SET_CHANGE = 'PARAMETER_SET_CHANGE' as const

/**
 * Stream defect `PARTIAL_FRAME_DROPPED`: `reset` removed a partial frame. The frame is absent.
 *
 * @public
 */
export const STREAM_DEFECT_CODE_PARTIAL_FRAME_DROPPED = 'PARTIAL_FRAME_DROPPED' as const

/**
 * Stream defect `PES_WITHOUT_PTS`: An audio PES packet or an ID3 PES packet has no PTS, or a video sample starts in a PES packet with no PTS. The packet or the sample is absent.
 *
 * @public
 */
export const STREAM_DEFECT_CODE_PES_WITHOUT_PTS = 'PES_WITHOUT_PTS' as const

/**
 * Stream defect `PTS_BEFORE_DTS`: A PTS is less than its DTS. The output is unchanged. The offset in the `trun` box is negative.
 *
 * @public
 */
export const STREAM_DEFECT_CODE_PTS_BEFORE_DTS = 'PTS_BEFORE_DTS' as const

/**
 * Stream defect `INVALID_ADAPTATION_FIELD`: The adaptation field of a packet is longer than the packet, the `adaptation_field_control` is 0, or the `adaptation_field_length` is not a value that ISO/IEC 13818-1 permits. The packet is absent.
 *
 * @public
 */
export const STREAM_DEFECT_CODE_INVALID_ADAPTATION_FIELD = 'INVALID_ADAPTATION_FIELD' as const

/**
 * Stream defect `INVALID_PES_PACKET`: A PES packet does not start with the start code prefix, its header does not fit in the PES packet, or a field of its header has a value that ISO/IEC 13818-1 does not permit. The demuxer checks the bits '10', the `PTS_DTS_flags`, the PTS, the DTS, and a `PES_packet_length` of 0 outside a video stream. The PES packet is absent.
 *
 * @public
 */
export const STREAM_DEFECT_CODE_INVALID_PES_PACKET = 'INVALID_PES_PACKET' as const

/**
 * Stream defect `PARTIAL_PES_PACKET`: A PES packet has no start in the input since the last `reset`, or is not complete at `flush` or at the start of the next PES packet. Payload bytes after the `PES_packet_length` of a complete PES packet give the same code. The bytes are absent. A complete PES packet stays.
 *
 * @public
 */
export const STREAM_DEFECT_CODE_PARTIAL_PES_PACKET = 'PARTIAL_PES_PACKET' as const

/**
 * Stream defect `PARTIAL_PACKET`: The input has a partial TS packet at `flush`. The bytes of the partial packet are absent.
 *
 * @public
 */
export const STREAM_DEFECT_CODE_PARTIAL_PACKET = 'PARTIAL_PACKET' as const

/**
 * Stream defect `SCRAMBLED_PACKET`: A packet with a payload has a `transport_scrambling_control` other than 0. The packet is absent.
 *
 * @public
 */
export const STREAM_DEFECT_CODE_SCRAMBLED_PACKET = 'SCRAMBLED_PACKET' as const

/**
 * The codes of a stream defect. The package writes the defined output of the defect and reports the defect.
 *
 * @enum
 *
 * @public
 */
export const StreamDefectCode = {
	/**
	 * A `stream_type` with no codec in `codecs`. The stream is absent.
	 */
	UNSUPPORTED_STREAM:
		STREAM_DEFECT_CODE_UNSUPPORTED_STREAM as typeof STREAM_DEFECT_CODE_UNSUPPORTED_STREAM,

	/**
	 * A continuity counter that is not the expected counter, on a packet that is not a duplicate packet. The output is unchanged.
	 */
	CONTINUITY_ERROR:
		STREAM_DEFECT_CODE_CONTINUITY_ERROR as typeof STREAM_DEFECT_CODE_CONTINUITY_ERROR,

	/**
	 * The PTS of a PES packet is later than the end of the previous frame, by one frame or more. The later samples of the fragment are earlier than their PTS, by `duration`.
	 */
	AUDIO_GAP: STREAM_DEFECT_CODE_AUDIO_GAP as typeof STREAM_DEFECT_CODE_AUDIO_GAP,

	/**
	 * The PTS of a PES packet is earlier than the end of the previous frame, by one frame or more. The later samples of the fragment are later than their PTS, by `duration`.
	 */
	AUDIO_OVERLAP: STREAM_DEFECT_CODE_AUDIO_OVERLAP as typeof STREAM_DEFECT_CODE_AUDIO_OVERLAP,

	/**
	 * The first video sample after `reset` is not a sync sample. The output is unchanged.
	 */
	NO_SYNC_AT_START:
		STREAM_DEFECT_CODE_NO_SYNC_AT_START as typeof STREAM_DEFECT_CODE_NO_SYNC_AT_START,

	/**
	 * The demuxer does not keep the PPS that the first slice of a video sample names, or the SPS that this PPS names. The sample is absent.
	 */
	SAMPLE_WITHOUT_PARAMETER_SET:
		STREAM_DEFECT_CODE_SAMPLE_WITHOUT_PARAMETER_SET as typeof STREAM_DEFECT_CODE_SAMPLE_WITHOUT_PARAMETER_SET,

	/**
	 * A parameter set differs from the sets of the last `init`. The set stays in its sample.
	 */
	PARAMETER_SET_CHANGE:
		STREAM_DEFECT_CODE_PARAMETER_SET_CHANGE as typeof STREAM_DEFECT_CODE_PARAMETER_SET_CHANGE,

	/**
	 * `reset` removed a partial frame. The frame is absent.
	 */
	PARTIAL_FRAME_DROPPED:
		STREAM_DEFECT_CODE_PARTIAL_FRAME_DROPPED as typeof STREAM_DEFECT_CODE_PARTIAL_FRAME_DROPPED,

	/**
	 * An audio PES packet or an ID3 PES packet has no PTS, or a video sample starts in a PES packet with no PTS. The packet or the sample is absent.
	 */
	PES_WITHOUT_PTS: STREAM_DEFECT_CODE_PES_WITHOUT_PTS as typeof STREAM_DEFECT_CODE_PES_WITHOUT_PTS,

	/**
	 * A PTS is less than its DTS. The output is unchanged. The offset in the `trun` box is negative.
	 */
	PTS_BEFORE_DTS: STREAM_DEFECT_CODE_PTS_BEFORE_DTS as typeof STREAM_DEFECT_CODE_PTS_BEFORE_DTS,

	/**
	 * The adaptation field of a packet is longer than the packet, the `adaptation_field_control` is 0, or the `adaptation_field_length` is not a value that ISO/IEC 13818-1 permits. The packet is absent.
	 */
	INVALID_ADAPTATION_FIELD:
		STREAM_DEFECT_CODE_INVALID_ADAPTATION_FIELD as typeof STREAM_DEFECT_CODE_INVALID_ADAPTATION_FIELD,

	/**
	 * A PES packet does not start with the start code prefix, its header does not fit in the PES packet, or a field of its header has a value that ISO/IEC 13818-1 does not permit. The demuxer checks the bits '10', the `PTS_DTS_flags`, the PTS, the DTS, and a `PES_packet_length` of 0 outside a video stream. The PES packet is absent.
	 */
	INVALID_PES_PACKET:
		STREAM_DEFECT_CODE_INVALID_PES_PACKET as typeof STREAM_DEFECT_CODE_INVALID_PES_PACKET,

	/**
	 * A PES packet has no start in the input since the last `reset`, or is not complete at `flush` or at the start of the next PES packet. Payload bytes after the `PES_packet_length` of a complete PES packet give the same code. The bytes are absent. A complete PES packet stays.
	 */
	PARTIAL_PES_PACKET:
		STREAM_DEFECT_CODE_PARTIAL_PES_PACKET as typeof STREAM_DEFECT_CODE_PARTIAL_PES_PACKET,

	/**
	 * The input has a partial TS packet at `flush`. The bytes of the partial packet are absent.
	 */
	PARTIAL_PACKET: STREAM_DEFECT_CODE_PARTIAL_PACKET as typeof STREAM_DEFECT_CODE_PARTIAL_PACKET,

	/**
	 * A packet with a payload has a `transport_scrambling_control` other than 0. The packet is absent.
	 */
	SCRAMBLED_PACKET:
		STREAM_DEFECT_CODE_SCRAMBLED_PACKET as typeof STREAM_DEFECT_CODE_SCRAMBLED_PACKET,
} as const

/**
 * Union type of all {@link (StreamDefectCode:variable)} values.
 *
 * @public
 */
export type StreamDefectCode = ValueOf<typeof StreamDefectCode>

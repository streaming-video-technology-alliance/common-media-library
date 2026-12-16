/**
 * The code of a stream defect.
 *
 * - `UNSUPPORTED_STREAM`: A `stream_type` with no codec in `codecs`. The stream is absent.
 * - `CONTINUITY_ERROR`: A continuity counter that is not the expected value. The output is unchanged.
 * - `AUDIO_GAP`: The PTS of a PES packet is later than the end of the previous frame, by one frame or more.
 *   The later samples of the fragment are earlier than their PTS, by `duration`.
 * - `AUDIO_OVERLAP`: The PTS of a PES packet is earlier than the end of the previous frame, by one frame or more.
 *   The later samples of the fragment are later than their PTS, by `duration`.
 * - `NO_SYNC_AT_START`: The first video sample after `reset` is not a sync sample. The output is unchanged.
 * - `SAMPLE_WITHOUT_PARAMETER_SET`: A video sample arrived before any SPS and PPS. The sample is absent.
 * - `PARAMETER_SET_CHANGE`: A parameter set differs from the sets of the last `init`. The set stays in its sample.
 * - `PARTIAL_FRAME_DROPPED`: `reset` removed a partial frame. The frame is absent.
 * - `PES_WITHOUT_PTS`: An audio PES packet has no PTS. The packet is absent.
 * - `PTS_BEFORE_DTS`: A PTS is less than its DTS. The output is unchanged. The offset in the `trun` box is negative.
 *
 * @public
 */
export type StreamDefectCode =
	| 'UNSUPPORTED_STREAM'
	| 'CONTINUITY_ERROR'
	| 'AUDIO_GAP'
	| 'AUDIO_OVERLAP'
	| 'NO_SYNC_AT_START'
	| 'SAMPLE_WITHOUT_PARAMETER_SET'
	| 'PARAMETER_SET_CHANGE'
	| 'PARTIAL_FRAME_DROPPED'
	| 'PES_WITHOUT_PTS'
	| 'PTS_BEFORE_DTS'

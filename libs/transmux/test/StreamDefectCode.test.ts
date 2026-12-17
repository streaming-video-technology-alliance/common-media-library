import {
	STREAM_DEFECT_CODE_AUDIO_GAP,
	STREAM_DEFECT_CODE_INVALID_ADAPTATION_FIELD,
	STREAM_DEFECT_CODE_INVALID_PES_PACKET,
	STREAM_DEFECT_CODE_PARTIAL_PACKET,
	STREAM_DEFECT_CODE_PARTIAL_PES_PACKET,
	STREAM_DEFECT_CODE_SCRAMBLED_PACKET,
	StreamDefectCode,
	type StreamDefect,
} from '@svta/cml-transmux'
import { deepEqual, equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'

// The rows of the StreamDefectCode table of RFC 826.
const RFC_CODES = [
	'UNSUPPORTED_STREAM',
	'CONTINUITY_ERROR',
	'AUDIO_GAP',
	'AUDIO_OVERLAP',
	'NO_SYNC_AT_START',
	'SAMPLE_WITHOUT_PARAMETER_SET',
	'PARAMETER_SET_CHANGE',
	'PARTIAL_FRAME_DROPPED',
	'PES_WITHOUT_PTS',
	'PTS_BEFORE_DTS',
	'INVALID_ADAPTATION_FIELD',
	'INVALID_PES_PACKET',
	'PARTIAL_PES_PACKET',
	'PARTIAL_PACKET',
	'SCRAMBLED_PACKET',
]

// #region example
function isAudioGap(defect: StreamDefect): boolean {
	return defect.code === StreamDefectCode.AUDIO_GAP
}
// #endregion example

describe('StreamDefectCode', () => {
	it('has every code of the RFC table, with the code as the key', () => {
		equal(RFC_CODES.length, 15)
		deepEqual(Object.keys(StreamDefectCode), RFC_CODES)
		deepEqual(Object.values(StreamDefectCode), RFC_CODES)
	})

	it('has a constant for each code', () => {
		equal(STREAM_DEFECT_CODE_AUDIO_GAP, 'AUDIO_GAP')
		equal(StreamDefectCode.AUDIO_GAP, STREAM_DEFECT_CODE_AUDIO_GAP)
		equal(STREAM_DEFECT_CODE_INVALID_ADAPTATION_FIELD, 'INVALID_ADAPTATION_FIELD')
		equal(STREAM_DEFECT_CODE_INVALID_PES_PACKET, 'INVALID_PES_PACKET')
		equal(STREAM_DEFECT_CODE_PARTIAL_PES_PACKET, 'PARTIAL_PES_PACKET')
		equal(STREAM_DEFECT_CODE_PARTIAL_PACKET, 'PARTIAL_PACKET')
		equal(StreamDefectCode.PARTIAL_PACKET, STREAM_DEFECT_CODE_PARTIAL_PACKET)
		equal(STREAM_DEFECT_CODE_SCRAMBLED_PACKET, 'SCRAMBLED_PACKET')
		equal(StreamDefectCode.SCRAMBLED_PACKET, STREAM_DEFECT_CODE_SCRAMBLED_PACKET)
	})

	it('accepts a string literal as the type', () => {
		const code: StreamDefectCode = 'AUDIO_GAP'
		equal(isAudioGap({ code }), true)
		equal(isAudioGap({ code: 'AUDIO_OVERLAP' }), false)
		equal(isAudioGap({ code: 'PARTIAL_PES_PACKET' }), false)
	})
})

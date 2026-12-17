import { createAudioReader } from '../audio/createAudioReader.ts'
import type { TrackReader } from '../codec/TrackReader.ts'
import type { MpegAudioFrame } from './MpegAudioFrame.ts'
import { readMpegAudioFrames } from './readMpegAudioFrames.ts'

function getSampleCount(frame: MpegAudioFrame): number {
	return frame.header.sampleCount
}

function getSampleRate(frame: MpegAudioFrame): number {
	return frame.header.sampleRate
}

function getUnit(frame: MpegAudioFrame): Uint8Array {
	return frame.data
}

function getFormat(frame: MpegAudioFrame): number {
	const { sampleRate, channelCount } = frame.header

	return sampleRate * 4 + channelCount
}

/**
 * Creates the reader of one MPEG audio stream. Each sample is one whole frame, with its header. A track has no `config`.
 *
 * @internal
 */
export function createMpegAudioReader(): TrackReader {
	return createAudioReader<MpegAudioFrame>({
		read: readMpegAudioFrames,
		getSampleCount,
		getSampleRate,
		getUnit,
		getFormat,
		describe(frame, pid) {
			const { sampleRate, channelCount } = frame.header

			return {
				pid,
				type: 'audio',
				codec: 'mp3',
				timescale: sampleRate,
				channelCount,
				sampleRate,
				samples: [],
			}
		},
	})
}

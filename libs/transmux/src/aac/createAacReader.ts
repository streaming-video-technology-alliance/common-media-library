import { writeEsds, writeIsoBox, type IsoRawBox } from '@svta/cml-iso-bmff'
import { createAudioReader } from '../audio/createAudioReader.ts'
import type { TrackReader } from '../codec/TrackReader.ts'
import type { AdtsFrame } from './AdtsFrame.ts'
import type { AdtsHeader } from './AdtsHeader.ts'
import { getAdtsAudioSpecificConfig } from './getAdtsAudioSpecificConfig.ts'
import { readAdtsFrames } from './readAdtsFrames.ts'

// The number of samples of one raw data block. An ADTS frame of this package has one block.
const SAMPLES_PER_FRAME = 1024
const WRITERS = { writers: { esds: writeEsds } }

function getSampleCount(): number {
	return SAMPLES_PER_FRAME
}

function getSampleRate(frame: AdtsFrame): number {
	return frame.header.sampleRate
}

function getUnit(frame: AdtsFrame): Uint8Array {
	return frame.payload
}

function getFormat(frame: AdtsFrame): number {
	const { profile, samplingFrequencyIndex, channelConfiguration } = frame.header

	return (profile << 8) | (samplingFrequencyIndex << 4) | channelConfiguration
}

function writeConfig(header: AdtsHeader): IsoRawBox {
	return {
		type: 'esds',
		bytes: writeIsoBox(
			{
				type: 'esds',
				version: 0,
				flags: 0,
				esId: 1,
				streamPriority: 0,
				objectTypeIndication: 0x40,
				streamType: 5,
				bufferSizeDb: 0,
				maxBitrate: 0,
				avgBitrate: 0,
				decoderSpecificInfo: getAdtsAudioSpecificConfig(header),
			},
			WRITERS,
		),
	}
}

/**
 * Creates the reader of one ADTS AAC stream.
 *
 * The `esds` box of a track has the AudioSpecificConfig of the first frame of the result.
 * A channel_configuration of 7 has 8 channels.
 *
 * @internal
 */
export function createAacReader(): TrackReader {
	let config: IsoRawBox | undefined
	let configFormat = -1

	return createAudioReader<AdtsFrame>({
		read: readAdtsFrames,
		getSampleCount,
		getSampleRate,
		getUnit,
		getFormat,
		describe(frame, pid) {
			const { header } = frame
			const { profile, channelConfiguration, sampleRate } = header
			const frameFormat = getFormat(frame)

			if (!config || frameFormat !== configFormat) {
				config = writeConfig(header)
				configFormat = frameFormat
			}

			return {
				pid,
				type: 'audio',
				codec: `mp4a.40.${profile + 1}`,
				timescale: sampleRate,
				config,
				channelCount: channelConfiguration === 7 ? 8 : channelConfiguration,
				sampleRate,
				samples: [],
			}
		},
	})
}

import { TransmuxError } from '../TransmuxError.ts'
import {
	TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER,
	TRANSMUX_ERROR_CODE_UNSUPPORTED_AUDIO_FORMAT,
} from '../TransmuxErrorCode.ts'
import type { AdtsHeader } from './AdtsHeader.ts'

// The sample rates of sampling_frequency_index 0 to 12. Source: https://wiki.multimedia.cx/index.php/MPEG-4_Audio
const SAMPLE_RATES = [
	96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000, 7350,
]

/**
 * Read the ADTS header at an offset. The layout follows https://wiki.multimedia.cx/index.php/ADTS.
 *
 * @param data - The bytes that hold the header.
 * @param offset - The offset of the first header byte.
 * @returns The fields of the header.
 * @throws A `TransmuxError` with the code `INVALID_AUDIO_HEADER` if the header is short, has no syncword,
 * has a layer that is not 0, has a sampling_frequency_index above 12, or has an aac_frame_length
 * below the header length. Throws a `TransmuxError` with the code `UNSUPPORTED_AUDIO_FORMAT` if the frame has
 * more than one raw data block, or if the channel_configuration is 0, so the frame holds the channel layout.
 *
 * @internal
 */
export function readAdtsHeader(data: Uint8Array, offset: number): AdtsHeader {
	if (offset < 0 || data.length - offset < 7) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER,
			`ADTS header: expected at least 7 bytes at offset ${offset}, received ${Math.max(0, data.length - offset)}`,
		)
	}

	const b0 = data[offset]
	const b1 = data[offset + 1]
	const b2 = data[offset + 2]
	const b3 = data[offset + 3]
	const b4 = data[offset + 4]
	const b5 = data[offset + 5]
	const b6 = data[offset + 6]

	const syncword = (b0 << 4) | (b1 >> 4)
	if (syncword !== 0xfff) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER,
			`ADTS syncword: expected 0xfff, received 0x${syncword.toString(16)}`,
		)
	}

	const layer = (b1 >> 1) & 3
	if (layer !== 0) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER,
			`ADTS layer: expected 0, received ${layer}`,
		)
	}

	const samplingFrequencyIndex = (b2 >> 2) & 15
	if (samplingFrequencyIndex > 12) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER,
			`ADTS sampling_frequency_index: expected 0 to 12, received ${samplingFrequencyIndex}`,
		)
	}

	const protectionAbsent = b1 & 1
	const headerLength = protectionAbsent === 1 ? 7 : 9
	const frameLength = ((b3 & 3) << 11) | (b4 << 3) | (b5 >> 5)
	if (frameLength < headerLength) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER,
			`ADTS aac_frame_length: expected at least ${headerLength}, received ${frameLength}`,
		)
	}

	const rawDataBlocks = b6 & 3
	if (rawDataBlocks > 0) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_UNSUPPORTED_AUDIO_FORMAT,
			`ADTS number_of_raw_data_blocks_in_frame: expected 0, received ${rawDataBlocks}`,
		)
	}

	const channelConfiguration = ((b2 & 1) << 2) | (b3 >> 6)
	if (channelConfiguration === 0) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_UNSUPPORTED_AUDIO_FORMAT,
			'ADTS channel_configuration: expected 1 to 7, received 0',
		)
	}

	return {
		id: (b1 >> 3) & 1,
		protectionAbsent,
		profile: b2 >> 6,
		samplingFrequencyIndex,
		sampleRate: SAMPLE_RATES[samplingFrequencyIndex],
		channelConfiguration,
		frameLength,
		headerLength,
		rawDataBlocks,
	}
}

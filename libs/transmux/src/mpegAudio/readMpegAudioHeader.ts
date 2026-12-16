import { TransmuxError } from '../TransmuxError.ts'
import {
	TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER,
	TRANSMUX_ERROR_CODE_UNSUPPORTED_AUDIO_FORMAT,
} from '../TransmuxErrorCode.ts'
import type { MpegAudioHeader } from './MpegAudioHeader.ts'

// Bitrate tables in kbit/s, indexed by the bitrate index (0 is the free format, 15 is bad).
// Source: http://www.mp3-tech.org/programmer/frame_header.html
const V1_L1 = [0, 32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448]
const V1_L2 = [0, 32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384]
const V1_L3 = [0, 32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320]
const V2_L1 = [0, 32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256]
const V2_L23 = [0, 8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160]

const SAMPLE_RATES_V1 = [44100, 48000, 32000]
const SAMPLE_RATES_V2 = [22050, 24000, 16000]
const SAMPLE_RATES_V25 = [11025, 12000, 8000]

/**
 * Read an MPEG audio frame header (MP1, MP2, MP3).
 *
 * The layout follows http://www.mp3-tech.org/programmer/frame_header.html and
 * https://www.datavoyage.com/mpgscript/mpeghdr.htm. ISO/IEC 11172-3 was not read.
 * The free format (bitrate index 0) throws `UNSUPPORTED_AUDIO_FORMAT`, because the header does not hold the frame length.
 *
 * @param data - The bytes that hold the header.
 * @param offset - The offset of the first header byte.
 * @returns The parsed header.
 * @throws A `TransmuxError` with the code `INVALID_AUDIO_HEADER` for a field that is missing or reserved,
 * and with the code `UNSUPPORTED_AUDIO_FORMAT` for the free format.
 *
 * @internal
 */
export function readMpegAudioHeader(data: Uint8Array, offset: number): MpegAudioHeader {
	if (offset < 0 || offset + 4 > data.length) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER,
			`MPEG audio header: expected 4 bytes at offset ${offset}, received ${Math.max(0, data.length - offset)}`,
		)
	}

	const b1 = data[offset + 1]
	const b2 = data[offset + 2]
	const b3 = data[offset + 3]

	if (data[offset] !== 0xff || (b1 & 0xe0) !== 0xe0) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER,
			`MPEG audio frame_sync: expected 0xFFE at offset ${offset}, received 0x${((data[offset] << 4) | (b1 >> 4)).toString(16).toUpperCase()}`,
		)
	}

	const versionBits = (b1 >> 3) & 3
	if (versionBits === 1) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER,
			'MPEG audio version: expected 0, 2, or 3, received 1 (reserved)',
		)
	}

	const layerBits = (b1 >> 1) & 3
	if (layerBits === 0) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER,
			'MPEG audio layer: expected 1 to 3, received 0 (reserved)',
		)
	}

	const bitrateIndex = b2 >> 4
	if (bitrateIndex === 15) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER,
			'MPEG audio bitrate_index: expected 0 to 14, received 15',
		)
	}
	if (bitrateIndex === 0) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_UNSUPPORTED_AUDIO_FORMAT,
			'MPEG audio bitrate_index: expected 1 to 14, received 0 (the free format, with no frame length in the header)',
		)
	}

	const sampleRateIndex = (b2 >> 2) & 3
	if (sampleRateIndex === 3) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER,
			'MPEG audio sampling_frequency: expected 0 to 2, received 3',
		)
	}

	const emphasis = b3 & 3
	if (emphasis === 2) {
		throw new TransmuxError(
			TRANSMUX_ERROR_CODE_INVALID_AUDIO_HEADER,
			'MPEG audio emphasis: expected 0, 1, or 3, received 2 (reserved)',
		)
	}

	const version = versionBits === 3 ? 1 : versionBits === 2 ? 2 : 2.5
	const layer = (4 - layerBits) as 1 | 2 | 3
	const bitrateTable =
		version === 1
			? layer === 1
				? V1_L1
				: layer === 2
					? V1_L2
					: V1_L3
			: layer === 1
				? V2_L1
				: V2_L23
	const bitrate = bitrateTable[bitrateIndex] * 1000
	const sampleRates =
		version === 1 ? SAMPLE_RATES_V1 : version === 2 ? SAMPLE_RATES_V2 : SAMPLE_RATES_V25
	const sampleRate = sampleRates[sampleRateIndex]
	const padding = ((b2 >> 1) & 1) === 1
	const channelMode = (b3 >> 6) as 0 | 1 | 2 | 3

	let sampleCount: number
	let frameLength: number
	if (layer === 1) {
		sampleCount = 384
		frameLength = (Math.floor((12 * bitrate) / sampleRate) + (padding ? 1 : 0)) * 4
	} else {
		sampleCount = layer === 3 && version !== 1 ? 576 : 1152
		frameLength = Math.floor(((sampleCount / 8) * bitrate) / sampleRate) + (padding ? 1 : 0)
	}

	return {
		version,
		layer,
		protection: (b1 & 1) === 0,
		bitrate,
		sampleRate,
		padding,
		channelMode,
		channelCount: channelMode === 3 ? 1 : 2,
		frameLength,
		sampleCount,
	}
}

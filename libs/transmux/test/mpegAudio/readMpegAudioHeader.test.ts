import { deepStrictEqual, equal, throws } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { TransmuxError } from '../../src/TransmuxError.ts'
import { readMpegAudioHeader } from '../../src/mpegAudio/readMpegAudioHeader.ts'

function code(bytes: number[]): () => void {
	return () => readMpegAudioHeader(new Uint8Array(bytes), 0)
}

function isInvalid(error: unknown): boolean {
	return error instanceof TransmuxError && error.code === 'INVALID_AUDIO_HEADER'
}

describe('readMpegAudioHeader', () => {
	it('reads MPEG-1 Layer 3, 128 kbit/s, 44.1 kHz, without padding', () => {
		deepStrictEqual(readMpegAudioHeader(new Uint8Array([0xff, 0xfb, 0x90, 0x00]), 0), {
			version: 1,
			layer: 3,
			protection: false,
			bitrate: 128000,
			sampleRate: 44100,
			padding: false,
			channelMode: 0,
			channelCount: 2,
			frameLength: 417,
			sampleCount: 1152,
		})
	})

	it('reads MPEG-1 Layer 3 with padding at an offset', () => {
		const header = readMpegAudioHeader(new Uint8Array([0, 0, 0xff, 0xfb, 0x92, 0xc0]), 2)
		equal(header.frameLength, 418)
		equal(header.padding, true)
		equal(header.channelMode, 3)
		equal(header.channelCount, 1)
	})

	it('reads MPEG-2 Layer 3 at 22.05 kHz', () => {
		deepStrictEqual(readMpegAudioHeader(new Uint8Array([0xff, 0xf3, 0x80, 0x44]), 0), {
			version: 2,
			layer: 3,
			protection: false,
			bitrate: 64000,
			sampleRate: 22050,
			padding: false,
			channelMode: 1,
			channelCount: 2,
			frameLength: 208,
			sampleCount: 576,
		})
	})

	it('reads MPEG-1 Layer 2, 128 kbit/s, 48 kHz, with CRC', () => {
		deepStrictEqual(readMpegAudioHeader(new Uint8Array([0xff, 0xfc, 0x84, 0x00]), 0), {
			version: 1,
			layer: 2,
			protection: true,
			bitrate: 128000,
			sampleRate: 48000,
			padding: false,
			channelMode: 0,
			channelCount: 2,
			frameLength: 384,
			sampleCount: 1152,
		})
	})

	it('reads MPEG-1 Layer 1, 128 kbit/s, 44.1 kHz', () => {
		deepStrictEqual(readMpegAudioHeader(new Uint8Array([0xff, 0xff, 0x40, 0x00]), 0), {
			version: 1,
			layer: 1,
			protection: false,
			bitrate: 128000,
			sampleRate: 44100,
			padding: false,
			channelMode: 0,
			channelCount: 2,
			frameLength: 136,
			sampleCount: 384,
		})
	})

	it('reads MPEG-2.5 Layer 3 at 11.025 kHz', () => {
		deepStrictEqual(readMpegAudioHeader(new Uint8Array([0xff, 0xe3, 0x80, 0x00]), 0), {
			version: 2.5,
			layer: 3,
			protection: false,
			bitrate: 64000,
			sampleRate: 11025,
			padding: false,
			channelMode: 0,
			channelCount: 2,
			frameLength: 417,
			sampleCount: 576,
		})
	})

	it('throws for a missing sync', () => {
		throws(code([0x49, 0x44, 0x33, 0x04]), isInvalid)
		throws(code([0xff, 0xdb, 0x90, 0x00]), isInvalid)
	})

	it('throws for the reserved version', () => {
		throws(code([0xff, 0xeb, 0x90, 0x00]), isInvalid)
	})

	it('throws for the reserved layer', () => {
		throws(code([0xff, 0xf9, 0x90, 0x00]), isInvalid)
	})

	it('throws for bitrate index 15', () => {
		throws(code([0xff, 0xfb, 0xf0, 0x00]), isInvalid)
	})

	it('throws UNSUPPORTED_AUDIO_FORMAT for the free format (bitrate index 0)', () => {
		throws(
			code([0xff, 0xfb, 0x00, 0x00]),
			(error: unknown) =>
				error instanceof TransmuxError &&
				error.code === 'UNSUPPORTED_AUDIO_FORMAT' &&
				/bitrate_index: expected 1 to 14, received 0/.test(error.message),
		)
	})

	it('throws for sample rate index 3', () => {
		throws(code([0xff, 0xfb, 0x9c, 0x00]), isInvalid)
	})

	it('throws for emphasis 2', () => {
		throws(code([0xff, 0xfb, 0x90, 0x02]), isInvalid)
	})

	it('throws for fewer than 4 bytes', () => {
		throws(code([0xff, 0xfb, 0x90]), isInvalid)
	})
})

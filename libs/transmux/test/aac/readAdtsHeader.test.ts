import assert from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { getAdtsAudioSpecificConfig } from '../../src/aac/getAdtsAudioSpecificConfig.ts'
import { buildHeader } from './buildAdtsHeader.ts'
import { readAdtsHeader } from '../../src/aac/readAdtsHeader.ts'
import { TransmuxError } from '../../src/TransmuxError.ts'

function codeOf(fn: () => unknown): unknown {
	try {
		fn()
	} catch (error) {
		return (error as { code?: unknown }).code
	}
	return undefined
}

function isUnsupported(message: RegExp): (error: unknown) => boolean {
	return error =>
		error instanceof TransmuxError &&
		error.code === 'UNSUPPORTED_AUDIO_FORMAT' &&
		message.test(error.message)
}

describe('readAdtsHeader', () => {
	it('reads a header without CRC', () => {
		// #region example
		const header = readAdtsHeader(buildHeader({ index: 3, channels: 2, frameLength: 300 }), 0)
		// #endregion example

		assert.deepStrictEqual(header, {
			id: 0,
			protectionAbsent: 1,
			profile: 1,
			samplingFrequencyIndex: 3,
			sampleRate: 48000,
			channelConfiguration: 2,
			frameLength: 300,
			headerLength: 7,
			rawDataBlocks: 0,
		})
	})

	it('reads a header with CRC at an offset', () => {
		const bytes = new Uint8Array([
			9,
			9,
			...buildHeader({ id: 1, crc: true, index: 4, channels: 1, frameLength: 50 }),
		])
		const header = readAdtsHeader(bytes, 2)

		assert.strictEqual(header.id, 1)
		assert.strictEqual(header.protectionAbsent, 0)
		assert.strictEqual(header.sampleRate, 44100)
		assert.strictEqual(header.channelConfiguration, 1)
		assert.strictEqual(header.frameLength, 50)
		assert.strictEqual(header.headerLength, 9)
	})

	it('throws UNSUPPORTED_AUDIO_FORMAT for more than one raw data block', () => {
		assert.throws(
			() => readAdtsHeader(buildHeader({ blocks: 3 }), 0),
			isUnsupported(/number_of_raw_data_blocks_in_frame: expected 0, received 3/),
		)
	})

	it('throws UNSUPPORTED_AUDIO_FORMAT for channel configuration 0', () => {
		assert.throws(
			() => readAdtsHeader(buildHeader({ channels: 0 }), 0),
			isUnsupported(/channel_configuration: expected 1 to 7, received 0/),
		)
	})

	it('reads channel configuration 7', () => {
		assert.strictEqual(readAdtsHeader(buildHeader({ channels: 7 }), 0).channelConfiguration, 7)
	})

	it('accepts a frame length that equals the header length', () => {
		assert.strictEqual(readAdtsHeader(buildHeader({ frameLength: 7 }), 0).frameLength, 7)
		assert.strictEqual(readAdtsHeader(buildHeader({ frameLength: 9, crc: true }), 0).frameLength, 9)
	})

	it('throws for a missing syncword', () => {
		assert.strictEqual(
			codeOf(() => readAdtsHeader(buildHeader({ syncword: 0xffe }), 0)),
			'INVALID_AUDIO_HEADER',
		)
		assert.strictEqual(
			codeOf(() => readAdtsHeader(new Uint8Array(7), 0)),
			'INVALID_AUDIO_HEADER',
		)
	})

	it('throws for a layer that is not 0', () => {
		assert.strictEqual(
			codeOf(() => readAdtsHeader(buildHeader({ layer: 1 }), 0)),
			'INVALID_AUDIO_HEADER',
		)
	})

	it('throws for a sampling_frequency_index of 13, 14, and 15', () => {
		for (const index of [13, 14, 15]) {
			assert.strictEqual(
				codeOf(() => readAdtsHeader(buildHeader({ index }), 0)),
				'INVALID_AUDIO_HEADER',
			)
		}
	})

	it('throws for an aac_frame_length below the header length', () => {
		assert.strictEqual(
			codeOf(() => readAdtsHeader(buildHeader({ frameLength: 0 }), 0)),
			'INVALID_AUDIO_HEADER',
		)
		assert.strictEqual(
			codeOf(() => readAdtsHeader(buildHeader({ frameLength: 6 }), 0)),
			'INVALID_AUDIO_HEADER',
		)
		assert.strictEqual(
			codeOf(() => readAdtsHeader(buildHeader({ frameLength: 8, crc: true }), 0)),
			'INVALID_AUDIO_HEADER',
		)
	})

	it('names the field, the expectation, and the received value', () => {
		assert.throws(
			() => readAdtsHeader(buildHeader({ index: 15 }), 0),
			/sampling_frequency_index: expected 0 to 12, received 15/,
		)
	})

	it('throws for a short input', () => {
		assert.strictEqual(
			codeOf(() => readAdtsHeader(buildHeader().subarray(0, 6), 0)),
			'INVALID_AUDIO_HEADER',
		)
	})
})

describe('getAdtsAudioSpecificConfig', () => {
	it('returns 0x12 0x10 for AAC-LC 44.1 kHz stereo', () => {
		const config = getAdtsAudioSpecificConfig(
			readAdtsHeader(buildHeader({ profile: 1, index: 4, channels: 2 }), 0),
		)

		assert.deepStrictEqual([...config], [0x12, 0x10])
	})

	it('returns the bytes for AAC-LC 48 kHz stereo', () => {
		const config = getAdtsAudioSpecificConfig(
			readAdtsHeader(buildHeader({ index: 3, channels: 2 }), 0),
		)

		assert.deepStrictEqual([...config], [0x11, 0x90])
	})

	it('returns the bytes for AAC-LC 44.1 kHz mono and keeps the object type', () => {
		const config = getAdtsAudioSpecificConfig(
			readAdtsHeader(buildHeader({ index: 4, channels: 1 }), 0),
		)
		const he = getAdtsAudioSpecificConfig(
			readAdtsHeader(buildHeader({ profile: 3, index: 7, channels: 1 }), 0),
		)

		assert.deepStrictEqual([...config], [0x12, 0x08])
		assert.strictEqual(he[0] >> 3, 4)
		assert.strictEqual(config.length, 2)
	})
})

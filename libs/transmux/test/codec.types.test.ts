import {
	aacCodec,
	avcCodec,
	mpegAudioCodec,
	type DemuxCodec,
	type PackedAudioTransmuxerConfig,
	type TransmuxCodec,
	type TsDemuxerConfig,
	type TsTransmuxerConfig,
} from '@svta/cml-transmux'
import { equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'

// The compile-time assertions of the codec types of RFC 826. The type check of the repo is the test.
// Every `@ts-expect-error` line must fail to compile, and every other line must compile.

const mp3: DemuxCodec<'audio'> = { type: 'audio' }
const aac: TransmuxCodec<'audio'> = { type: 'audio', container: 'mp4' }
const avc: TransmuxCodec<'video'> = { type: 'video', container: 'mp4' }

describe('codec types', () => {
	it('rejects a DemuxCodec in the TS transmuxer config', () => {
		const valid: TsTransmuxerConfig = { codecs: [avc, aac] }
		// @ts-expect-error A `DemuxCodec<'audio'>` has no MP4 output.
		const invalid: TsTransmuxerConfig = { codecs: [avc, mp3] }

		equal(valid.codecs.length, 2)
		equal(invalid.codecs.length, 2)
	})

	it('accepts only an audio TransmuxCodec in the packed audio transmuxer config', () => {
		const valid: PackedAudioTransmuxerConfig = { codec: aac }
		// @ts-expect-error A `DemuxCodec<'audio'>` has no MP4 output.
		const demuxCodec: PackedAudioTransmuxerConfig = { codec: mp3 }
		// @ts-expect-error A video codec is not an audio codec.
		const videoCodec: PackedAudioTransmuxerConfig = { codec: avc }

		equal(valid.codec.type, 'audio')
		equal(demuxCodec.codec.type, 'audio')
		equal(videoCodec.codec.type, 'video')
	})

	it('accepts every codec in the TS demuxer config', () => {
		const config: TsDemuxerConfig = { codecs: [avc, aac, mp3] }

		equal(config.codecs.length, 3)
	})

	it('accepts avcCodec and aacCodec in the TS transmuxer config, and rejects mpegAudioCodec', () => {
		const valid: TsTransmuxerConfig = { codecs: [avcCodec, aacCodec] }
		// @ts-expect-error `mpegAudioCodec` is a codec for the demuxer only.
		const invalid: TsTransmuxerConfig = { codecs: [avcCodec, mpegAudioCodec] }

		equal(valid.codecs.length, 2)
		equal(invalid.codecs.length, 2)
	})

	it('accepts only aacCodec in the packed audio transmuxer config', () => {
		const valid: PackedAudioTransmuxerConfig = { codec: aacCodec }
		// @ts-expect-error `mpegAudioCodec` is a codec for the demuxer only.
		const demuxCodec: PackedAudioTransmuxerConfig = { codec: mpegAudioCodec }
		// @ts-expect-error `avcCodec` is a video codec.
		const videoCodec: PackedAudioTransmuxerConfig = { codec: avcCodec }

		equal(valid.codec.type, 'audio')
		equal(demuxCodec.codec.type, 'audio')
		equal(videoCodec.codec.type, 'video')
	})

	it('accepts the three codecs in the TS demuxer config', () => {
		const config: TsDemuxerConfig = { codecs: [avcCodec, aacCodec, mpegAudioCodec] }

		equal(config.codecs.length, 3)
	})
})

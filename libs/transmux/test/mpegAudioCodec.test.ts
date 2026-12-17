import { createTsDemuxer, mpegAudioCodec } from '@svta/cml-transmux'
import { deepEqual, equal, ok } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { readMpegAudioHeader } from '../src/mpegAudio/readMpegAudioHeader.ts'
import {
	AUDIO_PID,
	createStream,
	loadFixture,
	mp3,
	MPEG1_AUDIO,
	MPEG2_AUDIO,
} from './util/stream.ts'

// #region example
const demuxer = createTsDemuxer({ codecs: [mpegAudioCodec] })

function readMp3Frames(segment: Uint8Array): Uint8Array[] {
	const frames: Uint8Array[] = []

	for (const track of demuxer.flush(segment).tracks) {
		for (const sample of track.samples) {
			frames.push(...sample.units)
		}
	}

	return frames
}
// #endregion example

describe('mpegAudioCodec', () => {
	it('a frame with another sample rate or another channel count starts a new track in the same result', () => {
		const stereo = mp3(1)
		// The sampling_frequency index 1 is 48 kHz for MPEG-1. The frame has 384 bytes at 128 kbit/s.
		const other = mp3(2).slice(0, 384)
		other[2] = 0x94
		// The mode 3 is single_channel.
		const mono = mp3(3)
		mono[3] = 0xc0
		const stream = createStream()
			.tables([{ streamType: MPEG1_AUDIO, pid: AUDIO_PID }])
			.audio(900000, [stereo, mp3(4)])
			.audio(904702, [other])
			.audio(906862, [mono])
		const result = createTsDemuxer({ codecs: [mpegAudioCodec] }).flush(stream.bytes())

		deepEqual(
			result.tracks.map(track => [
				track.codec,
				track.sampleRate,
				track.channelCount,
				track.samples.length,
			]),
			[
				['mp3', 44100, 2, 2],
				['mp3', 48000, 2, 1],
				['mp3', 44100, 1, 1],
			],
		)
		deepEqual(result.tracks[1].samples[0].pts, 904702)
	})

	it('has the type audio and no container', () => {
		equal(mpegAudioCodec.type, 'audio')
		equal('container' in mpegAudioCodec, false)
	})

	it('reads the frames of an ffmpeg file with MP3 at 44.1 kHz', () => {
		const frames = readMp3Frames(loadFixture('mp3.mpegts'))

		equal(frames.length, 40)
		for (const frame of frames) {
			const header = readMpegAudioHeader(frame, 0)
			equal(header.layer, 3)
			equal(header.sampleRate, 44100)
			equal(header.frameLength, frame.length)
		}
	})

	it('returns a track with no config, and each sample is one whole frame', () => {
		const [audio] = createTsDemuxer({ codecs: [mpegAudioCodec] }).flush(
			loadFixture('mp3.mpegts'),
		).tracks

		equal(audio.type, 'audio')
		equal(audio.codec, 'mp3')
		equal('config' in audio, false)
		equal(audio.timescale, 44100)
		equal(audio.sampleRate, 44100)
		equal(audio.channelCount, 1)
		ok(
			audio.samples.every(
				sample => sample.duration === 1152 && sample.sync && sample.units.length === 1,
			),
		)
	})

	it('rule 9: an MP3 sample has the frame size as its duration, and the first sample has the first PTS', () => {
		const result = createTsDemuxer({ codecs: [mpegAudioCodec] }).flush(loadFixture('mp3.mpegts'))
		const samples = result.tracks[0].samples
		const duration = (1152 * 90000) / 44100

		equal(samples[0].pts, 126000)
		samples.forEach((sample, i) => ok(Math.abs(sample.pts - (126000 + i * duration)) < 0.001))
		deepEqual(result.defects, [])
	})

	it('has the codec string mp3 for the layers 1, 2, and 3, and each layer gives samples', () => {
		// MPEG-1 at 44.1 kHz: layer 1 at 128 kbit/s, layer 2 at 128 kbit/s, layer 3 at 128 kbit/s.
		const headers = [
			[0xff, 0xff, 0x40, 0x00],
			[0xff, 0xfd, 0x80, 0x00],
			[0xff, 0xfb, 0x90, 0x00],
		]
		const sampleCounts = [384, 1152, 1152]

		headers.forEach((bytes, index) => {
			const header = readMpegAudioHeader(new Uint8Array(bytes), 0)
			const frame = new Uint8Array(header.frameLength).fill(0x55)
			frame.set(bytes)
			const result = createTsDemuxer({ codecs: [mpegAudioCodec] }).flush(
				createStream()
					.tables([{ streamType: MPEG1_AUDIO, pid: AUDIO_PID }])
					.audio(900000, [frame, frame])
					.bytes(),
			)
			const [audio] = result.tracks

			equal(header.layer, index + 1)
			equal(audio.codec, 'mp3')
			deepEqual(
				audio.samples.map(sample => [sample.duration, sample.units[0].length]),
				[
					[sampleCounts[index], header.frameLength],
					[sampleCounts[index], header.frameLength],
				],
			)
			deepEqual(result.defects, [])
		})
	})

	it('reads the stream types 0x03 and 0x04', () => {
		for (const streamType of [MPEG1_AUDIO, MPEG2_AUDIO]) {
			const stream = createStream()
				.tables([{ streamType, pid: AUDIO_PID }])
				.audio(900000, [mp3(1), mp3(2)])
			const [audio] = createTsDemuxer({ codecs: [mpegAudioCodec] }).flush(stream.bytes()).tracks

			equal(audio.pid, AUDIO_PID)
			equal(audio.channelCount, 2)
			deepEqual(
				audio.samples.map(sample => Array.from(sample.units[0])),
				[Array.from(mp3(1)), Array.from(mp3(2))],
			)
		}
	})
})

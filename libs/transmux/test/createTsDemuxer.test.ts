import {
	aacCodec,
	avcCodec,
	createTsDemuxer,
	mpegAudioCodec,
	type DemuxedTrack,
	type DemuxResult,
	type StreamDefect,
} from '@svta/cml-transmux'
import { readAvcC, readEsds, readIsoBoxes } from '@svta/cml-iso-bmff'
import { deepEqual, equal, ok } from 'node:assert'
import fs from 'node:fs'
import { describe, it } from 'vite-plus/test'
import {
	AAC,
	adts,
	AUDIO_PID,
	chunksOf,
	collect,
	createStream,
	ID3,
	ID3_PID,
	loadFixture,
	plain,
	samplesOf,
} from './util/stream.ts'

// #region example
const demuxer = createTsDemuxer({ codecs: [avcCodec, aacCodec] })

function readSegment(
	segment: Uint8Array,
	onDefect: (defect: StreamDefect) => void,
): DemuxedTrack[] {
	const { tracks, defects } = demuxer.flush(segment)

	defects.forEach(onDefect)

	return tracks
}
// #endregion example

// The PTS and the DTS of each packet of a stream of `h264-aac.mpegts`, from the ffprobe output of `make.sh`.
function ffprobePackets(streamIndex: number): { pts: number; dts: number; key: boolean }[] {
	return fs
		.readFileSync(new URL('./fixtures/h264-aac.packets.csv', import.meta.url), 'utf8')
		.trim()
		.split('\n')
		.map(line => line.split(','))
		.filter(fields => Number(fields[0]) === streamIndex)
		.map(fields => ({
			pts: Number(fields[1]),
			dts: Number(fields[2]),
			key: fields[3].startsWith('K'),
		}))
}

function plainResult(result: DemuxResult): unknown {
	return {
		tracks: result.tracks.map(track => ({
			...track,
			config: track.config && Array.from(track.config.bytes),
			samples: track.samples.map(plain),
		})),
		metadata: result.metadata.map(sample => ({ pts: sample.pts, data: Array.from(sample.data) })),
		defects: result.defects,
	}
}

describe('createTsDemuxer', () => {
	const segment = loadFixture('h264-aac.mpegts')

	it('reads the tracks of a segment', () => {
		const defects: StreamDefect[] = []
		const tracks = readSegment(segment, defect => defects.push(defect))

		deepEqual(defects, [])
		deepEqual(
			tracks.map(track => track.type),
			['video', 'audio'],
		)
	})

	it('reads the video track of an ffmpeg file with H.264 High profile and B-frames', () => {
		const result = createTsDemuxer({ codecs: [avcCodec, aacCodec] }).flush(segment)
		const [video] = result.tracks

		equal(video.pid, 0x100)
		equal(video.type, 'video')
		equal(video.codec, 'avc1.64000b')
		equal(video.timescale, 90000)
		equal(video.width, 160)
		equal(video.height, 90)
		equal(video.hSpacing, 1)
		equal(video.vSpacing, 1)
		equal(video.samples.length, 50)
		ok(video.samples.every(sample => sample.duration === 3600))
		ok(video.samples.some(sample => sample.pts > sample.dts + 3600))
		deepEqual(result.defects, [])
	})

	it('writes an avcC box with the parameter sets of the stream', () => {
		const [video] = createTsDemuxer({ codecs: [avcCodec] }).flush(segment).tracks
		const config = video.config
		ok(config)
		equal(config.type, 'avcC')

		const [box] = readIsoBoxes(config.bytes, { readers: { avcC: readAvcC } })
		ok(box.type === 'avcC' && 'sequenceParameterSets' in box)
		equal(box.avcProfileIndication, 100)
		equal(box.avcLevelIndication, 11)
		equal(box.lengthSizeMinusOne, 3)
		equal(box.sequenceParameterSets.length, 1)
		equal(box.pictureParameterSets.length, 1)
		equal(box.chromaFormat, 1)
		equal(box.bitDepthLumaMinus8, 0)
		equal(box.bitDepthChromaMinus8, 0)

		// The sets of the box are the sets of the first sample.
		const units = video.samples[0].units
		deepEqual(
			box.sequenceParameterSets[0],
			units.find(unit => (unit[0] & 0x1f) === 7),
		)
		deepEqual(
			box.pictureParameterSets[0],
			units.find(unit => (unit[0] & 0x1f) === 8),
		)
	})

	it('reads the audio track of an ffmpeg file with AAC-LC', () => {
		const result = createTsDemuxer({ codecs: [avcCodec, aacCodec] }).flush(segment)
		const audio = result.tracks[1]

		equal(audio.pid, 0x101)
		equal(audio.type, 'audio')
		equal(audio.codec, 'mp4a.40.2')
		equal(audio.timescale, 48000)
		equal(audio.sampleRate, 48000)
		equal(audio.channelCount, 2)
		equal(audio.samples.length, 95)
		ok(audio.samples.every(sample => sample.duration === 1024 && sample.sync))
		ok(audio.samples.every(sample => sample.units.length === 1))

		const config = audio.config
		ok(config)
		const [box] = readIsoBoxes(config.bytes, { readers: { esds: readEsds } })
		ok(box.type === 'esds' && 'objectTypeIndication' in box)
		equal(box.objectTypeIndication, 0x40)
		equal(box.streamType, 5)
		// AAC-LC, 48 kHz, 2 channels.
		deepEqual(box.decoderSpecificInfo, new Uint8Array([0x11, 0x90]))
	})

	it('reports the PTS and the DTS that ffprobe reads from the same file, for video with B-frames', () => {
		const result = createTsDemuxer({ codecs: [avcCodec, aacCodec] }).flush(segment)
		const expected = ffprobePackets(0)

		equal(expected.length, 50)
		deepEqual(
			samplesOf(result, 'video').map(sample => ({
				pts: sample.pts,
				dts: sample.dts,
				key: sample.sync,
			})),
			expected,
		)
	})

	it('reports the PTS that ffprobe reads from the same file, for audio', () => {
		const result = createTsDemuxer({ codecs: [avcCodec, aacCodec] }).flush(segment)

		deepEqual(
			samplesOf(result, 'audio').map(sample => sample.pts),
			ffprobePackets(1).map(packet => packet.pts),
		)
	})

	it('reads only the tracks of the codecs in the config', () => {
		const videoOnly = createTsDemuxer({ codecs: [avcCodec] }).flush(segment)
		const audioOnly = createTsDemuxer({ codecs: [aacCodec] }).flush(segment)

		deepEqual(
			videoOnly.tracks.map(track => track.type),
			['video'],
		)
		deepEqual(videoOnly.defects, [{ code: 'UNSUPPORTED_STREAM', pid: 0x101 }])
		deepEqual(
			audioOnly.tracks.map(track => track.type),
			['audio'],
		)
		deepEqual(audioOnly.defects, [{ code: 'UNSUPPORTED_STREAM', pid: 0x100 }])
	})

	describe('chunks', () => {
		const whole = plainResult(createTsDemuxer({ codecs: [avcCodec, aacCodec] }).flush(segment))

		for (const size of [1, 187, 188, 4096]) {
			it(`reads the same samples from chunks of ${size} bytes as from the whole segment`, () => {
				const chunked = createTsDemuxer({ codecs: [avcCodec, aacCodec] })
				const results = chunksOf(segment, size).map(chunk => chunked.push(chunk))
				results.push(chunked.flush())

				deepEqual(plainResult(collect(results)), whole)
			})
		}

		it('reads the same samples when the last chunk goes to flush', () => {
			const chunked = createTsDemuxer({ codecs: [avcCodec, aacCodec] })
			const chunks = chunksOf(segment, 5000)
			const last = chunks.pop()
			const results = chunks.map(chunk => chunked.push(chunk))
			results.push(chunked.flush(last))

			deepEqual(plainResult(collect(results)), whole)
		})

		it('returns a track only in a result that has a complete sample of it', () => {
			const chunked = createTsDemuxer({ codecs: [avcCodec, aacCodec] })
			const results = chunksOf(segment, 188).map(chunk => chunked.push(chunk))

			ok(results.some(result => result.tracks.length === 0))
			ok(results.every(result => result.tracks.every(track => track.samples.length > 0)))
		})
	})

	describe('files of Shaka Player', () => {
		it('reads a Constrained Baseline stream with a pixel aspect ratio of 110:109', () => {
			const result = createTsDemuxer({ codecs: [avcCodec] }).flush(
				loadFixture('shaka-video.mpegts'),
			)
			const [video] = result.tracks

			equal(video.codec, 'avc1.42c01e')
			equal(video.width, 256)
			equal(video.height, 110)
			equal(video.hSpacing, 110)
			equal(video.vSpacing, 109)
			equal(video.samples.length, 96)
			equal(video.samples[0].sync, true)
			deepEqual(result.defects, [])
		})

		it('reads the ID3 samples of a stream with AAC and timed metadata', () => {
			const result = createTsDemuxer({ codecs: [aacCodec] }).flush(
				loadFixture('shaka-id3-metadata.mpegts'),
			)

			equal(result.tracks[0].samples.length, 117)
			equal(result.metadata.length, 2)
			for (const sample of result.metadata) {
				// The payload is an ID3 tag.
				deepEqual(Array.from(sample.data.subarray(0, 3)), [0x49, 0x44, 0x33])
				ok(sample.pts >= result.tracks[0].samples[0].pts)
			}
			deepEqual(result.defects, [])
		})

		it('reads the first stream of the PMT with the stream_type 0x15 as the ID3 stream, and ignores a second stream of that type', () => {
			const stream = createStream()
				.tables([
					{ streamType: AAC, pid: AUDIO_PID },
					{ streamType: ID3, pid: 0x105 },
					{ streamType: ID3, pid: ID3_PID },
				])
				.audio(900000, [adts()])
				.id3(900000, new Uint8Array([0x49, 0x44, 0x33, 1]), ID3_PID)
				.id3(900000, new Uint8Array([0x49, 0x44, 0x33, 2]), 0x105)
				.id3(903000, new Uint8Array([0x49, 0x44, 0x33, 3]), ID3_PID)
				.id3(903000, new Uint8Array([0x49, 0x44, 0x33, 4]), 0x105)
			const result = createTsDemuxer({ codecs: [aacCodec] }).flush(stream.bytes())

			deepEqual(
				result.metadata.map(sample => [sample.pts, Array.from(sample.data)]),
				[
					[900000, [0x49, 0x44, 0x33, 2]],
					[903000, [0x49, 0x44, 0x33, 4]],
				],
			)
			deepEqual(result.defects, [])
		})

		it('reads no descriptor of the ID3 stream', () => {
			// A metadata_descriptor (tag 0x26) and a registration_descriptor (tag 0x05) with other values.
			const lists = [undefined, [0x26, 0x02, 0xff, 0xff], [0x05, 0x04, 0x41, 0x42, 0x43, 0x44]]

			for (const descriptors of lists) {
				const stream = createStream()
					.tables([
						{ streamType: AAC, pid: AUDIO_PID },
						{ streamType: ID3, pid: ID3_PID, descriptors },
					])
					.audio(900000, [adts()])
					.id3(900000, new Uint8Array([1, 2, 3, 4]))
				const result = createTsDemuxer({ codecs: [aacCodec] }).flush(stream.bytes())

				deepEqual(
					result.metadata.map(sample => [sample.pts, Array.from(sample.data)]),
					[[900000, [1, 2, 3, 4]]],
				)
				deepEqual(result.defects, [])
			}
		})

		it('reads a stream with H.264 and MP3', () => {
			const result = createTsDemuxer({ codecs: [avcCodec, mpegAudioCodec] }).flush(
				loadFixture('shaka-h264-mp3.mpegts'),
			)
			const [video, audio] = result.tracks

			equal(video.codec, 'avc1.64001f')
			equal(video.samples.length, 73)
			equal(audio.codec, 'mp3')
			equal(audio.config, undefined)
			equal(audio.timescale, 44100)
			equal(audio.channelCount, 2)
			equal(audio.samples.length, 94)
			ok(audio.samples.every(sample => sample.duration === 1152))
			// The file has 10 packets with the adaptation_field_control '11' and an adaptation_field_length of 183.
			// Such a packet has no payload byte, so no sample loses a byte.
			deepEqual(
				result.defects,
				[256, 257, 257, 257, 257, 257, 257, 257, 257, 257].map(pid => ({
					code: 'INVALID_ADAPTATION_FIELD',
					pid,
				})),
			)
		})
	})
})

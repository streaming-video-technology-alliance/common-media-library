import { aacCodec, createTsDemuxer, type DemuxResult } from '@svta/cml-transmux'
import { readEsds, readIsoBoxes, type EsdBox } from '@svta/cml-iso-bmff'
import { deepEqual, equal, ok } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import {
	AAC,
	adts,
	AUDIO_PID,
	createStream,
	loadFixture,
	samplesOf,
	type Stream,
} from './util/stream.ts'

const T = 900000
const TABLES = [{ streamType: AAC, pid: AUDIO_PID }]

function demux(stream: Stream): DemuxResult {
	return createTsDemuxer({ codecs: [aacCodec] }).flush(stream.bytes())
}

function readConfig(result: DemuxResult): EsdBox {
	const config = result.tracks[0].config
	ok(config)
	equal(config.type, 'esds')
	const [box] = readIsoBoxes(config.bytes, { readers: { esds: readEsds } })
	ok(box.type === 'esds' && 'esId' in box)
	return box
}

describe('aacCodec', () => {
	it('has the type audio and the container mp4', () => {
		equal(aacCodec.type, 'audio')
		equal(aacCodec.container, 'mp4')
	})

	it('reads the stream type 0x0f', () => {
		const [audio] = demux(createStream().tables(TABLES).audio(T, [adts()])).tracks

		equal(audio.pid, AUDIO_PID)
		equal(audio.type, 'audio')
		equal(audio.codec, 'mp4a.40.2')
		equal(audio.sampleRate, 48000)
		equal(audio.timescale, 48000)
		equal(audio.channelCount, 2)
	})

	it('a sample is one raw data block, with no ADTS header and no CRC', () => {
		const plain = adts(13, 1)
		const protectedFrame = adts(15, 2, { crc: true, frameLength: 9 + 13 })
		const samples = samplesOf(
			demux(createStream().tables(TABLES).audio(T, [plain, protectedFrame])),
			'audio',
		)

		deepEqual(Array.from(samples[0].units[0]), Array.from(plain.subarray(7)))
		equal(samples[1].units[0].length, 13)
	})

	it('writes an esds box with the AudioSpecificConfig of the ADTS header', () => {
		const box = readConfig(demux(createStream().tables(TABLES).audio(T, [adts()])))

		equal(box.esId, 1)
		equal(box.objectTypeIndication, 0x40)
		equal(box.streamType, 5)
		equal(box.bufferSizeDb, 0)
		equal(box.maxBitrate, 0)
		equal(box.avgBitrate, 0)
		// Audio object type 2, sampling frequency index 3, channel configuration 2.
		deepEqual(Array.from(box.decoderSpecificInfo ?? []), [0x11, 0x90])
	})

	it('writes the codec string from the profile of the ADTS header', () => {
		const frame = adts(13, 1, { profile: 0, index: 4, channels: 1 })
		const result = demux(createStream().tables(TABLES).audio(T, [frame]))
		const [audio] = result.tracks

		equal(audio.codec, 'mp4a.40.1')
		equal(audio.sampleRate, 44100)
		equal(audio.channelCount, 1)
		// Audio object type 1, sampling frequency index 4, channel configuration 1.
		deepEqual(Array.from(readConfig(result).decoderSpecificInfo ?? []), [0x0a, 0x08])
	})

	it('a channel_configuration of 7 has 8 channels', () => {
		const [audio] = demux(
			createStream()
				.tables(TABLES)
				.audio(T, [adts(13, 1, { channels: 7 })]),
		).tracks

		equal(audio.channelCount, 8)
	})

	it('shares the esds box between results while the header does not change, and writes a new box after a change', () => {
		const demuxer = createTsDemuxer({ codecs: [aacCodec] })
		const first = demuxer.flush(
			createStream()
				.tables(TABLES)
				.audio(T, [adts(13, 1)])
				.bytes(),
		)
		const second = demuxer.flush(
			createStream()
				.tables(TABLES)
				.audio(T + 1920, [adts(13, 2)])
				.bytes(),
		)
		const third = demuxer.flush(
			createStream()
				.tables(TABLES)
				.audio(T + 3840, [adts(13, 3, { channels: 1 })])
				.bytes(),
		)

		equal(first.tracks[0].config, second.tracks[0].config)
		ok(first.tracks[0].config !== third.tracks[0].config)
		equal(third.tracks[0].channelCount, 1)
	})

	it('reads the ADTS header of a Shaka Player file with HE-AAC v2', () => {
		const [audio] = createTsDemuxer({ codecs: [aacCodec] }).flush(
			loadFixture('shaka-id3-metadata.mpegts'),
		).tracks

		// The ADTS header states AAC-LC with the sample rate and the channels of the core stream.
		equal(audio.codec, 'mp4a.40.2')
		equal(audio.sampleRate, 24000)
		equal(audio.channelCount, 1)
		ok(audio.samples.every(sample => sample.duration === 1024))
	})
})

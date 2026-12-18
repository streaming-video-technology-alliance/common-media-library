import {
	aacCodec,
	avcCodec,
	createTsDemuxer,
	mpegAudioCodec,
	StreamDefectCode,
	TransmuxError,
	TransmuxErrorCode,
	type DemuxResult,
	type TsDemuxer,
} from '@svta/cml-transmux'
import { deepEqual, equal, ok, throws } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { buildSps } from './avc/buildSps.ts'
import { buildPes, concat, encodeTimestamp } from './ts/tsBytes.ts'
import {
	AAC,
	AAC_FRAME,
	AC3,
	adts,
	annexB,
	AUD,
	AUDIO_PID,
	codesOf,
	collect,
	createStream,
	deltaFrame,
	FRAME,
	H264,
	ID3,
	ID3_PID,
	idr,
	keyFrame,
	loadFixture,
	mp3,
	MPEG1_AUDIO,
	nonIdr,
	plain,
	PPS,
	samplesOf,
	SPS,
	sliceOf,
	sliceWith,
	SPS_BASELINE,
	VIDEO_PID,
	type Stream,
} from './util/stream.ts'

// One test or more for each row of the two tables of the section "Defects and errors" of RFC 826
// that belongs to the demuxer. `PARAMETER_SET_CHANGE` belongs to the transmuxer.

const T = 900000

function create(): TsDemuxer {
	return createTsDemuxer({ codecs: [avcCodec, aacCodec] })
}

function demux(stream: Stream): DemuxResult {
	return create().flush(stream.bytes())
}

function hasCode(code: TransmuxErrorCode): (error: unknown) => boolean {
	return error => error instanceof TransmuxError && error.code === code
}

function audioTimes(result: DemuxResult): number[] {
	return samplesOf(result, 'audio').map(sample => sample.pts)
}

describe('createTsDemuxer defects', () => {
	describe(StreamDefectCode.UNSUPPORTED_STREAM, () => {
		it('UNSUPPORTED_STREAM: reports a stream_type with no codec in codecs, and the stream is absent', () => {
			const stream = createStream()
				.tables([
					{ streamType: H264, pid: VIDEO_PID },
					{ streamType: AC3, pid: AUDIO_PID },
				])
				.video(T, T, keyFrame())
				.audio(T, [adts()])
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'UNSUPPORTED_STREAM', pid: AUDIO_PID }])
			deepEqual(
				result.tracks.map(track => track.type),
				['video'],
			)
		})

		it('UNSUPPORTED_STREAM: reports the stream one time for each input, also if the PMT repeats', () => {
			const tables = [
				{ streamType: H264, pid: VIDEO_PID },
				{ streamType: AC3, pid: AUDIO_PID },
			]
			const demuxer = create()
			const build = (time: number): Stream =>
				createStream().tables(tables).video(time, time, keyFrame()).tables(tables)

			deepEqual(codesOf(demuxer.flush(build(T).bytes())), ['UNSUPPORTED_STREAM'])
			deepEqual(codesOf(demuxer.flush(build(T + FRAME).bytes())), ['UNSUPPORTED_STREAM'])
		})

		it('UNSUPPORTED_STREAM: does not report an ID3 stream', () => {
			const stream = createStream()
				.tables([
					{ streamType: H264, pid: VIDEO_PID },
					{ streamType: ID3, pid: ID3_PID },
				])
				.video(T, T, keyFrame())

			deepEqual(demux(stream).defects, [])
		})
	})

	describe(StreamDefectCode.CONTINUITY_ERROR, () => {
		it('CONTINUITY_ERROR: reports a lost packet, and the output is unchanged', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(100, 1)])
				.audio(T + AAC_FRAME, [adts(100, 2)])
			// The packet of the second audio PES packet has the counter of a third packet.
			const last = stream.packets[stream.packets.length - 1]
			last[3] = (last[3] & 0xf0) | 2
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'CONTINUITY_ERROR', pid: AUDIO_PID }])
			equal(samplesOf(result, 'audio').length, 2)
		})
	})

	describe('the audio defects', () => {
		function build(difference: number): Stream {
			return createStream()
				.tables()
				.audio(T, [adts(13, 1), adts(13, 2)])
				.audio(T + 2 * AAC_FRAME + difference, [adts(13, 3), adts(13, 4)])
		}

		it('AUDIO_GAP: reports a PES packet that is one frame or more after the end of the previous frame', () => {
			const result = demux(build(AAC_FRAME))

			deepEqual(result.defects, [
				{ code: 'AUDIO_GAP', pid: AUDIO_PID, time: T + 3 * AAC_FRAME, duration: AAC_FRAME },
			])
			// The later samples of the result are earlier than their PTS, by `duration`.
			deepEqual(audioTimes(result), [T, T + AAC_FRAME, T + 2 * AAC_FRAME, T + 3 * AAC_FRAME])
		})

		it('AUDIO_GAP: reports the size of the gap', () => {
			deepEqual(demux(build(5000)).defects, [
				{ code: 'AUDIO_GAP', pid: AUDIO_PID, time: T + 2 * AAC_FRAME + 5000, duration: 5000 },
			])
		})

		it('AUDIO_OVERLAP: reports a PES packet that is one frame or more before the end of the previous frame', () => {
			const result = demux(build(-AAC_FRAME))

			deepEqual(result.defects, [
				{ code: 'AUDIO_OVERLAP', pid: AUDIO_PID, time: T + AAC_FRAME, duration: AAC_FRAME },
			])
			// The later samples of the result are later than their PTS, by `duration`.
			deepEqual(audioTimes(result), [T, T + AAC_FRAME, T + 2 * AAC_FRAME, T + 3 * AAC_FRAME])
		})

		it('AUDIO_GAP and AUDIO_OVERLAP: a difference of less than one frame has no report', () => {
			deepEqual(demux(build(AAC_FRAME - 1)).defects, [])
			deepEqual(demux(build(1 - AAC_FRAME)).defects, [])
		})

		it('AUDIO_GAP and AUDIO_OVERLAP: a PES packet in which no frame starts has no report', () => {
			const third = adts(60, 3)
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1), adts(13, 2), third.subarray(0, 30)])
				.audio(T + 50 * AAC_FRAME, [third.subarray(30)])
				.audio(T + 3 * AAC_FRAME, [adts(13, 4)])
			const result = demux(stream)

			deepEqual(result.defects, [])
			deepEqual(audioTimes(result), [T, T + AAC_FRAME, T + 2 * AAC_FRAME, T + 3 * AAC_FRAME])
		})

		it('AUDIO_GAP: the end of a frame is the PTS of its PES packet plus the frame sizes, so one gap has one report', () => {
			const stream = build(AAC_FRAME).audio(T + 5 * AAC_FRAME, [adts(13, 5)])
			const result = demux(stream)

			deepEqual(codesOf(result), ['AUDIO_GAP'])
			deepEqual(
				audioTimes(result),
				[0, 1, 2, 3, 4].map(i => T + i * AAC_FRAME),
			)
		})

		it('AUDIO_GAP: a difference does not pass to the next result', () => {
			const demuxer = create()
			const first = demuxer.flush(build(AAC_FRAME).bytes())
			const second = demuxer.flush(
				createStream()
					.tables()
					.audio(T + 5 * AAC_FRAME, [adts(13, 5)])
					.bytes(),
			)

			deepEqual(codesOf(first), ['AUDIO_GAP'])
			// The second result starts at its own first PTS. The buffer has the gap at the join of the two results.
			deepEqual(audioTimes(second), [T + 5 * AAC_FRAME])
			deepEqual(second.defects, [])
		})

		it('AUDIO_GAP: reports a gap between the last frame of a result and the first PES packet of the next result', () => {
			const demuxer = create()
			demuxer.flush(
				createStream()
					.tables()
					.audio(T, [adts(13, 1), adts(13, 2)])
					.bytes(),
			)
			const second = demuxer.flush(
				createStream()
					.tables()
					.audio(T + 4 * AAC_FRAME, [adts(13, 3)])
					.bytes(),
			)

			deepEqual(second.defects, [
				{ code: 'AUDIO_GAP', pid: AUDIO_PID, time: T + 4 * AAC_FRAME, duration: 2 * AAC_FRAME },
			])
			deepEqual(audioTimes(second), [T + 4 * AAC_FRAME])
		})

		it('AUDIO_GAP: the duration at 44.1 kHz can have a fraction of a unit', () => {
			const frame = (1152 * 90000) / 44100
			const stream = createStream()
				.tables([{ streamType: MPEG1_AUDIO, pid: AUDIO_PID }])
				.audio(T, [mp3(1)])
				.audio(T + 10000, [mp3(2)])
			const result = createTsDemuxer({ codecs: [mpegAudioCodec] }).flush(stream.bytes())

			deepEqual(result.defects, [
				{ code: 'AUDIO_GAP', pid: AUDIO_PID, time: T + 10000, duration: T + 10000 - (T + frame) },
			])
			ok(!Number.isInteger(result.defects[0].duration))
		})

		it('the audio defects: an ffmpeg file with a removed audio PES packet reports AUDIO_GAP', () => {
			const bytes = loadFixture('h264-aac.mpegts')
			const packets: Uint8Array[] = []
			let starts = 0
			let removing = false

			for (let offset = 0; offset < bytes.length; offset += 188) {
				const packet = bytes.subarray(offset, offset + 188)
				if ((((packet[1] & 0x1f) << 8) | packet[2]) === 0x101) {
					if (packet[1] & 0x40) {
						starts++
						removing = starts === 3
					}
					if (removing) {
						continue
					}
				}
				packets.push(packet)
			}

			const result = createTsDemuxer({ codecs: [avcCodec, aacCodec] }).flush(concat(packets))
			const whole = createTsDemuxer({ codecs: [avcCodec, aacCodec] }).flush(bytes)
			const gap = result.defects.find(defect => defect.code === 'AUDIO_GAP')

			ok(gap)
			equal(gap.pid, 0x101)
			equal((gap.duration ?? 0) % AAC_FRAME, 0)
			equal(
				samplesOf(whole, 'audio').length - samplesOf(result, 'audio').length,
				(gap.duration ?? 0) / AAC_FRAME,
			)
			// The lost packets also give a continuity error.
			deepEqual([...new Set(codesOf(result))].sort(), ['AUDIO_GAP', 'CONTINUITY_ERROR'])
		})
	})

	describe(StreamDefectCode.NO_SYNC_AT_START, () => {
		function build(start = T): Stream {
			return createStream()
				.tables()
				.video(start, start, [AUD, SPS, PPS, nonIdr(16, 1)])
				.video(start + FRAME, start + FRAME, deltaFrame(2))
		}

		it('NO_SYNC_AT_START: reports a first video sample that is not a sync sample, and the output is unchanged', () => {
			const result = demux(build())

			deepEqual(result.defects, [{ code: 'NO_SYNC_AT_START', pid: VIDEO_PID, time: T }])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.sync),
				[false, false],
			)
		})

		it('NO_SYNC_AT_START: has no report for a first sample with an IDR slice', () => {
			const result = demux(
				createStream()
					.tables()
					.video(T, T, keyFrame())
					.video(T + FRAME, T + FRAME, deltaFrame()),
			)

			deepEqual(result.defects, [])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.sync),
				[true, false],
			)
		})

		it('NO_SYNC_AT_START: has no report for a first sample with an SPS and an I slice', () => {
			const result = demux(
				createStream()
					.tables()
					.video(T, T, [AUD, SPS, PPS, sliceOf(7)])
					.video(T + FRAME, T + FRAME, deltaFrame()),
			)

			deepEqual(result.defects, [])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.sync),
				[true, false],
			)
		})

		it('NO_SYNC_AT_START: reports only the first sample after reset', () => {
			const demuxer = create()

			deepEqual(codesOf(demuxer.flush(build().bytes())), ['NO_SYNC_AT_START'])
			deepEqual(codesOf(demuxer.flush(build(T + 2 * FRAME).bytes())), [])
			demuxer.reset()
			deepEqual(codesOf(demuxer.flush(build(T + 4 * FRAME).bytes())), ['NO_SYNC_AT_START'])
		})
	})

	describe(StreamDefectCode.SAMPLE_WITHOUT_PARAMETER_SET, () => {
		it('SAMPLE_WITHOUT_PARAMETER_SET: a video sample before any SPS and PPS is absent', () => {
			const stream = createStream()
				.tables()
				.video(T, T, deltaFrame(1))
				.video(T + FRAME, T + FRAME, deltaFrame(2))
				.video(T + 2 * FRAME, T + 2 * FRAME, keyFrame(3))
				.video(T + 3 * FRAME, T + 3 * FRAME, deltaFrame(4))
			const result = demux(stream)

			deepEqual(result.defects, [
				{ code: 'SAMPLE_WITHOUT_PARAMETER_SET', pid: VIDEO_PID, time: T },
				{ code: 'SAMPLE_WITHOUT_PARAMETER_SET', pid: VIDEO_PID, time: T + FRAME },
			])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.dts),
				[T + 2 * FRAME, T + 3 * FRAME],
			)
		})

		it('SAMPLE_WITHOUT_PARAMETER_SET: a sample after the first sample is absent if its first slice names a PPS that the demuxer does not keep', () => {
			const stream = createStream()
				.tables()
				.video(T, T, keyFrame(0))
				.video(T + FRAME, T + FRAME, [AUD, sliceWith({ sliceType: 0, ppsId: 9 })])
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
			const result = demux(stream)

			deepEqual(result.defects, [
				{ code: 'SAMPLE_WITHOUT_PARAMETER_SET', pid: VIDEO_PID, time: T + FRAME },
			])
			// The duration of the first sample ends at the DTS of the absent sample.
			deepEqual(
				samplesOf(result, 'video').map(sample => [sample.dts, sample.duration]),
				[
					[T, FRAME],
					[T + 2 * FRAME, FRAME],
				],
			)
		})

		it('SAMPLE_WITHOUT_PARAMETER_SET: a sample with an SPS and no PPS is absent', () => {
			const result = demux(createStream().tables().video(T, T, [AUD, SPS, idr()]))

			deepEqual(codesOf(result), ['SAMPLE_WITHOUT_PARAMETER_SET'])
			deepEqual(result.tracks, [])
		})

		it('SAMPLE_WITHOUT_PARAMETER_SET: an SPS that the demuxer cannot read counts as no SPS', () => {
			const result = demux(
				createStream()
					.tables()
					.video(T, T, [AUD, SPS.subarray(0, 6), PPS, idr()]),
			)

			deepEqual(codesOf(result), ['SAMPLE_WITHOUT_PARAMETER_SET'])
			deepEqual(result.tracks, [])
		})

		it('SAMPLE_WITHOUT_PARAMETER_SET: an ffmpeg file that does not start with a key frame has no sample before the next key frame', () => {
			const bytes = loadFixture('h264-aac.mpegts')
			const whole = createTsDemuxer({ codecs: [avcCodec] }).flush(bytes)
			const packets: Uint8Array[] = []
			let videoStarts = 0

			// Keep the PAT, the PMT, and each packet from the third video PES packet.
			for (let offset = 0; offset < bytes.length; offset += 188) {
				const packet = bytes.subarray(offset, offset + 188)
				const pid = ((packet[1] & 0x1f) << 8) | packet[2]
				if (pid === 0x100 && packet[1] & 0x40) {
					videoStarts++
				}
				if (pid === 0 || pid === 0x1000 || videoStarts >= 3) {
					packets.push(packet)
				}
			}

			const result = createTsDemuxer({ codecs: [avcCodec] }).flush(concat(packets))
			const samples = samplesOf(result, 'video')
			const all = samplesOf(whole, 'video')

			// The file has key frames at the samples 0 and 25.
			equal(
				result.defects.filter(defect => defect.code === 'SAMPLE_WITHOUT_PARAMETER_SET').length,
				23,
			)
			equal(samples.length, 25)
			equal(samples[0].sync, true)
			equal(samples[0].dts, all[25].dts)
			ok(!codesOf(result).includes('NO_SYNC_AT_START'))
		})
	})

	describe('a changed parameter set', () => {
		it('a changed SPS stays in its sample, and the next result has the new sets', () => {
			const demuxer = create()
			const first = demuxer.flush(
				createStream()
					.tables()
					.video(T, T, keyFrame(0))
					.video(T + FRAME, T + FRAME, [AUD, SPS_BASELINE, PPS, idr(24, 1)])
					.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
					.bytes(),
			)
			const second = demuxer.flush(
				createStream()
					.tables()
					.video(T + 3 * FRAME, T + 3 * FRAME, deltaFrame(3))
					.bytes(),
			)

			// The config of a result has the sets of its first sample.
			equal(first.tracks[0].codec, 'avc1.64000b')
			equal(first.tracks[0].width, 160)
			deepEqual(Array.from(samplesOf(first, 'video')[1].units[1]), Array.from(SPS_BASELINE))
			equal(second.tracks[0].codec, 'avc1.42c01e')
			equal(second.tracks[0].width, 256)
			ok(first.tracks[0].config && second.tracks[0].config)
			ok(first.tracks[0].config.bytes.length !== second.tracks[0].config.bytes.length)
			deepEqual(first.defects, [])
			deepEqual(second.defects, [])
		})
	})

	describe(StreamDefectCode.PARTIAL_FRAME_DROPPED, () => {
		it('PARTIAL_FRAME_DROPPED: reset removes a partial audio frame, and the next result reports it', () => {
			const demuxer = create()
			const first = demuxer.flush(
				createStream()
					.tables()
					.audio(T, [adts(13, 1), adts(60, 2).subarray(0, 30)])
					.bytes(),
			)
			demuxer.reset()
			const second = demuxer.flush(
				createStream()
					.tables()
					.audio(T, [adts(13, 3)])
					.bytes(),
			)

			deepEqual(first.defects, [])
			deepEqual(second.defects, [{ code: 'PARTIAL_FRAME_DROPPED', pid: AUDIO_PID }])
			equal(samplesOf(second, 'audio').length, 1)
		})

		it('PARTIAL_FRAME_DROPPED: a second reset keeps the report', () => {
			const demuxer = create()
			demuxer.flush(
				createStream()
					.tables()
					.audio(T, [adts(13, 1), adts(60, 2).subarray(0, 30)])
					.bytes(),
			)
			demuxer.reset()
			demuxer.reset()

			deepEqual(
				demuxer.flush(
					createStream()
						.tables()
						.audio(T, [adts(13, 3)])
						.bytes(),
				).defects,
				[{ code: 'PARTIAL_FRAME_DROPPED', pid: AUDIO_PID }],
			)
		})

		it('PARTIAL_FRAME_DROPPED: reports a partial MP3 frame', () => {
			const demuxer = createTsDemuxer({ codecs: [mpegAudioCodec] })
			const tables = [{ streamType: MPEG1_AUDIO, pid: AUDIO_PID }]
			demuxer.flush(
				createStream()
					.tables(tables)
					.audio(T, [mp3(1), mp3(2).subarray(0, 100)])
					.bytes(),
			)
			demuxer.reset()

			deepEqual(
				demuxer.flush(
					createStream()
						.tables(tables)
						.audio(T, [mp3(3)])
						.bytes(),
				).defects,
				[{ code: 'PARTIAL_FRAME_DROPPED', pid: AUDIO_PID }],
			)
		})
	})

	describe(StreamDefectCode.PES_WITHOUT_PTS, () => {
		it('PES_WITHOUT_PTS: an audio PES packet with no PTS is absent', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1)])
				.audio(undefined, [adts(13, 2)])
				.audio(T + 2 * AAC_FRAME, [adts(13, 3)])
			const result = demux(stream)

			deepEqual(result.defects.slice(0, 1), [{ code: 'PES_WITHOUT_PTS', pid: AUDIO_PID }])
			deepEqual(audioTimes(result), [T, T + AAC_FRAME])
			deepEqual(
				samplesOf(result, 'audio').map(sample => sample.units[0][0]),
				[adts(13, 1)[7], adts(13, 3)[7]],
			)
			// The absent packet leaves a gap of one frame.
			deepEqual(codesOf(result), ['PES_WITHOUT_PTS', 'AUDIO_GAP'])
		})

		it('PES_WITHOUT_PTS: a video sample that starts in a PES packet with no PTS is absent', () => {
			const stream = createStream()
				.tables()
				.video(T, T, keyFrame(0))
				.video(undefined, undefined, deltaFrame(1))
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'PES_WITHOUT_PTS', pid: VIDEO_PID }])
			deepEqual(
				samplesOf(result, 'video').map(sample => [
					sample.dts,
					sample.duration,
					sample.units.length,
				]),
				[
					[T, 2 * FRAME, 4],
					[T + 2 * FRAME, 2 * FRAME, 2],
				],
			)
		})

		it('PES_WITHOUT_PTS: an ID3 PES packet with no PTS is absent', () => {
			const stream = createStream()
				.tables([
					{ streamType: AAC, pid: AUDIO_PID },
					{ streamType: ID3, pid: ID3_PID },
				])
				.audio(T, [adts()])
				.id3(undefined, new Uint8Array([0x49, 0x44, 0x33, 4]))
				.id3(T, new Uint8Array([0x49, 0x44, 0x33, 5]))
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'PES_WITHOUT_PTS', pid: ID3_PID }])
			deepEqual(
				result.metadata.map(sample => [sample.pts, Array.from(sample.data)]),
				[[T, [0x49, 0x44, 0x33, 5]]],
			)
		})
	})

	describe(StreamDefectCode.PTS_BEFORE_DTS, () => {
		it('PTS_BEFORE_DTS: reports a video PTS that is less than its DTS, and the output is unchanged', () => {
			const stream = createStream()
				.tables()
				.video(T, T, keyFrame(0))
				.video(T + FRAME - 1, T + FRAME, deltaFrame(1))
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'PTS_BEFORE_DTS', pid: VIDEO_PID, time: T + FRAME - 1 }])
			deepEqual(
				samplesOf(result, 'video').map(sample => [sample.pts, sample.dts]),
				[
					[T, T],
					[T + FRAME - 1, T + FRAME],
				],
			)
		})

		it('PTS_BEFORE_DTS: reports an audio PTS that is less than its DTS', () => {
			const stream = createStream()
				.tables()
				.pes(AUDIO_PID, buildPes(0xc0, adts(), { pts: T, dts: T + 10 }))
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'PTS_BEFORE_DTS', pid: AUDIO_PID, time: T }])
			deepEqual(audioTimes(result), [T])
		})
	})

	describe(StreamDefectCode.INVALID_ADAPTATION_FIELD, () => {
		it('INVALID_ADAPTATION_FIELD: a packet with an adaptation field that is longer than the packet is absent', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1)])
				.audio(T + AAC_FRAME, [adts(13, 2)])
				.audio(T + 2 * AAC_FRAME, [adts(13, 3)])
			// The packet of the second PES packet gets an adaptation_field_length of 184.
			stream.packets[3][4] = 184
			const result = demux(stream)

			deepEqual(result.defects.slice(0, 1), [{ code: 'INVALID_ADAPTATION_FIELD', pid: AUDIO_PID }])
			deepEqual(
				samplesOf(result, 'audio').map(sample => sample.units[0][0]),
				[adts(13, 1)[7], adts(13, 3)[7]],
			)
			// The absent packet sets the previous counter, so the next packet has the expected counter. The lost frame is a gap.
			deepEqual(codesOf(result), ['INVALID_ADAPTATION_FIELD', 'AUDIO_GAP'])
		})

		it('INVALID_ADAPTATION_FIELD: reports the adaptation_field_control 11 with an adaptation_field_length of 183', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1)])
			// The packet has an adaptation field of 184 bytes and no payload byte. Its counter is the next counter.
			stream.packet({ pid: AUDIO_PID, payload: new Uint8Array(0) })
			stream.audio(T + AAC_FRAME, [adts(13, 2)])
			const packet = stream.packets[3]
			equal(packet[3] >> 4, 3)
			equal(packet[4], 183)
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'INVALID_ADAPTATION_FIELD', pid: AUDIO_PID }])
			equal(samplesOf(result, 'audio').length, 2)
		})

		it('INVALID_ADAPTATION_FIELD: reports the adaptation_field_control 10 with another adaptation_field_length than 183', () => {
			for (const length of [0, 1, 182]) {
				const stream = createStream()
					.tables()
					.audio(T, [adts(13, 1)])
				stream.packet({ pid: AUDIO_PID, adaptationOnly: true })
				stream.audio(T + AAC_FRAME, [adts(13, 2)])
				deepEqual(demux(stream).defects, [])

				stream.packets[3][4] = length
				const result = demux(stream)

				deepEqual(result.defects, [{ code: 'INVALID_ADAPTATION_FIELD', pid: AUDIO_PID }])
				equal(samplesOf(result, 'audio').length, 2)
			}
		})

		it('INVALID_ADAPTATION_FIELD: reports the reserved adaptation_field_control 0', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1)])
				.audio(T + AAC_FRAME, [adts(13, 2)])
			stream.packets[3][3] &= 0x0f
			const result = demux(stream)

			deepEqual(codesOf(result), ['INVALID_ADAPTATION_FIELD'])
			equal(samplesOf(result, 'audio').length, 1)
		})

		it('INVALID_ADAPTATION_FIELD: does not report a packet of a PID that the demuxer does not read', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1)])
			stream.packet({ pid: 0x1fff, payload: new Uint8Array(10) })
			stream.packets[3][4] = 200

			deepEqual(demux(stream).defects, [])
		})
	})

	describe(StreamDefectCode.INVALID_PES_PACKET, () => {
		it('INVALID_PES_PACKET: a PES packet that does not start with the start code prefix is absent', () => {
			const broken = buildPes(0xc0, adts(13, 2), { pts: T + AAC_FRAME })
			broken[2] = 2
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1)])
				.pes(AUDIO_PID, broken)
				.audio(T + 2 * AAC_FRAME, [adts(13, 3)])
			const result = demux(stream)

			deepEqual(result.defects.slice(0, 1), [{ code: 'INVALID_PES_PACKET', pid: AUDIO_PID }])
			deepEqual(
				samplesOf(result, 'audio').map(sample => sample.units[0][0]),
				[adts(13, 1)[7], adts(13, 3)[7]],
			)
		})

		it('INVALID_PES_PACKET: a video PES packet with no start code prefix is absent', () => {
			const broken = buildPes(0xe0, concat([new Uint8Array([0, 0, 0, 1]), nonIdr()]), {
				pts: T + FRAME,
				bounded: false,
			})
			broken[0] = 0xff
			const stream = createStream()
				.tables()
				.video(T, T, keyFrame(0))
				.pes(VIDEO_PID, broken)
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'INVALID_PES_PACKET', pid: VIDEO_PID }])
			equal(samplesOf(result, 'video').length, 2)
		})

		it('INVALID_PES_PACKET: a PES packet whose header does not fit in the packet is absent', () => {
			const broken = buildPes(0xc0, adts(13, 2), { pts: T })
			broken[8] = 200
			const result = demux(
				createStream()
					.tables()
					.pes(AUDIO_PID, broken)
					.audio(T, [adts(13, 1)]),
			)

			deepEqual(result.defects, [{ code: 'INVALID_PES_PACKET', pid: AUDIO_PID }])
			equal(samplesOf(result, 'audio').length, 1)
		})
	})

	describe('INVALID_PES_PACKET for a field of the PES header', () => {
		it('INVALID_PES_PACKET: an audio PES packet with a PES_packet_length of 0 is absent', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1)])
				.pes(AUDIO_PID, buildPes(0xc0, adts(13, 2), { pts: T + AAC_FRAME, bounded: false }))
				.audio(T + 2 * AAC_FRAME, [adts(13, 3)])
			const result = demux(stream)

			deepEqual(result.defects.slice(0, 1), [{ code: 'INVALID_PES_PACKET', pid: AUDIO_PID }])
			deepEqual(codesOf(result), ['INVALID_PES_PACKET', 'AUDIO_GAP'])
			deepEqual(
				samplesOf(result, 'audio').map(sample => sample.units[0][0]),
				[adts(13, 1)[7], adts(13, 3)[7]],
			)
		})

		it('INVALID_PES_PACKET: an ID3 PES packet with a PES_packet_length of 0 is absent', () => {
			const stream = createStream()
				.tables([
					{ streamType: AAC, pid: AUDIO_PID },
					{ streamType: ID3, pid: ID3_PID },
				])
				.audio(T, [adts()])
				.pes(
					ID3_PID,
					buildPes(0xbd, new Uint8Array([0x49, 0x44, 0x33, 4]), { pts: T, bounded: false }),
				)
				.id3(T, new Uint8Array([0x49, 0x44, 0x33, 5]))
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'INVALID_PES_PACKET', pid: ID3_PID }])
			deepEqual(
				result.metadata.map(sample => Array.from(sample.data)),
				[[0x49, 0x44, 0x33, 5]],
			)
		})

		it('INVALID_PES_PACKET: a video PES packet with a PES_packet_length of 0 has no report', () => {
			const result = demux(createStream().tables().video(T, T, keyFrame(0)))

			deepEqual(result.defects, [])
			equal(samplesOf(result, 'video').length, 1)
		})

		it('INVALID_PES_PACKET: a PES packet with a stream_id that has no optional header and a PES_packet_length of 0 has no report', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1)])
			// A padding_stream.
			stream.packet({
				pid: AUDIO_PID,
				unitStart: true,
				payload: new Uint8Array([0, 0, 1, 0xbe, 0, 0, 0xff, 0xff]),
			})
			stream.audio(T + AAC_FRAME, [adts(13, 2)])
			const result = demux(stream)

			deepEqual(result.defects, [])
			equal(samplesOf(result, 'audio').length, 2)
		})

		// An audio PES packet at `T + AAC_FRAME` between two valid PES packets. `change` edits its bytes.
		function buildWith(change: (pes: Uint8Array) => void, dts?: number): Stream {
			const pes = buildPes(0xc0, adts(13, 2), { pts: T + AAC_FRAME, dts })

			change(pes)
			return createStream()
				.tables()
				.audio(T, [adts(13, 1)])
				.pes(AUDIO_PID, pes)
				.audio(T + 2 * AAC_FRAME, [adts(13, 3)])
		}

		it('INVALID_PES_PACKET: the PTS_DTS_flags 01 give INVALID_PES_PACKET and not PES_WITHOUT_PTS', () => {
			const stream = buildWith(pes => {
				// The flags 01 and a DTS field, as a stream with a DTS and no PTS has them.
				pes[7] = 0x40
				pes.set(encodeTimestamp(0x1, T + AAC_FRAME), 9)
			})
			const result = demux(stream)

			deepEqual(codesOf(result), ['INVALID_PES_PACKET', 'AUDIO_GAP'])
			deepEqual(audioTimes(result), [T, T + AAC_FRAME])
		})

		it('INVALID_PES_PACKET: a PTS or a DTS with a wrong prefix gives INVALID_PES_PACKET', () => {
			// The PTS of the flags 10 has the prefix 0010. The flags 11 have the prefixes 0011 and 0001.
			const cases: [number | undefined, number, number][] = [
				[undefined, 9, 0x3],
				[T + AAC_FRAME, 9, 0x2],
				[T + AAC_FRAME, 14, 0x3],
			]

			for (const [dts, offset, prefix] of cases) {
				const stream = buildWith(pes => {
					pes[offset] = (prefix << 4) | (pes[offset] & 0x0f)
				}, dts)

				deepEqual(codesOf(demux(stream)), ['INVALID_PES_PACKET', 'AUDIO_GAP'])
			}
		})

		it('INVALID_PES_PACKET: a PTS or a DTS with a marker bit of 0 gives INVALID_PES_PACKET', () => {
			for (const offset of [9, 11, 13, 14, 16, 18]) {
				const stream = buildWith(pes => {
					pes[offset] &= 0xfe
				}, T + AAC_FRAME)

				deepEqual(codesOf(demux(stream)), ['INVALID_PES_PACKET', 'AUDIO_GAP'], `byte ${offset}`)
			}
		})

		it('INVALID_PES_PACKET: a PES header with more than 32 stuffing bytes has no report', () => {
			const frame = adts(13, 1)
			const header = [0, 0, 1, 0xc0, 0, 3 + 45 + frame.length, 0x80, 0x80, 45]
			const stuffing = new Array<number>(40).fill(0xff)
			const pes = concat([
				new Uint8Array([...header, ...encodeTimestamp(0x2, T), ...stuffing]),
				frame,
			])
			const result = demux(createStream().tables().pes(AUDIO_PID, pes))

			deepEqual(result.defects, [])
			deepEqual(audioTimes(result), [T])
		})
	})

	describe(StreamDefectCode.PARTIAL_PES_PACKET, () => {
		it('PARTIAL_PES_PACKET: the bytes of a PES packet with no start in the input are absent', () => {
			const stream = createStream().tables()
			stream.packet({ pid: AUDIO_PID, payload: adts(100, 9) })
			stream.packet({ pid: AUDIO_PID, payload: adts(100, 8) })
			stream.audio(T, [adts(13, 1)])
			const result = demux(stream)

			// One PES packet with no start gives one defect.
			deepEqual(result.defects, [{ code: 'PARTIAL_PES_PACKET', pid: AUDIO_PID }])
			equal(samplesOf(result, 'audio').length, 1)
		})

		it('PARTIAL_PES_PACKET: a PES packet that is not complete at flush is absent', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1)])
				.audio(T + AAC_FRAME, [adts(400, 2)])
			stream.packets.pop()
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'PARTIAL_PES_PACKET', pid: AUDIO_PID }])
			deepEqual(audioTimes(result), [T])
		})

		it('PARTIAL_PES_PACKET: a PES packet with a length of 0 is complete at flush', () => {
			const result = demux(
				createStream()
					.tables()
					.video(T, T, [AUD, SPS, PPS, idr(900)]),
			)

			deepEqual(result.defects, [])
			equal(samplesOf(result, 'video')[0].units[3].length, 900)
		})

		it('PARTIAL_PES_PACKET: a PES packet is not partial after push, and flush completes the check', () => {
			const demuxer = create()
			const stream = createStream()
				.tables()
				.audio(T, [adts(400, 1)])
			const bytes = stream.bytes()

			deepEqual(demuxer.push(bytes.slice(0, 3 * 188)).defects, [])
			deepEqual(demuxer.flush(bytes.slice(3 * 188)).defects, [])
		})

		it('PARTIAL_PES_PACKET: a PES packet with fewer bytes than its length at the start of the next PES packet is absent', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(400, 1)])
				.audio(T + AAC_FRAME, [adts(13, 2)])
			// Remove the last packet of the first PES packet.
			stream.packets.splice(stream.packets.length - 2, 1)
			const result = demux(stream)

			// The packet with the continuity error starts the next PES packet. That start ends the short PES packet.
			deepEqual(codesOf(result), ['CONTINUITY_ERROR', 'PARTIAL_PES_PACKET'])
			deepEqual(audioTimes(result), [T + AAC_FRAME])
		})
	})

	describe('PARTIAL_PES_PACKET for bytes after the PES_packet_length', () => {
		it('PARTIAL_PES_PACKET: payload bytes after the PES_packet_length in the same TS packet are absent, and the PES packet stays', () => {
			const pes = buildPes(0xc0, adts(13, 1), { pts: T })
			const stream = createStream().tables()
			stream.packet({
				pid: AUDIO_PID,
				unitStart: true,
				payload: concat([pes, adts(13, 9)]),
			})
			stream.audio(T + AAC_FRAME, [adts(13, 2)])
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'PARTIAL_PES_PACKET', pid: AUDIO_PID }])
			deepEqual(audioTimes(result), [T, T + AAC_FRAME])
			deepEqual(
				samplesOf(result, 'audio').map(sample => sample.units[0][0]),
				[adts(13, 1)[7], adts(13, 2)[7]],
			)
		})

		it('PARTIAL_PES_PACKET: the bytes after the PES_packet_length and the next packets with no PES packet give one report', () => {
			const pes = buildPes(0xc0, adts(13, 1), { pts: T })
			const stream = createStream().tables()
			stream.packet({ pid: AUDIO_PID, unitStart: true, payload: concat([pes, adts(13, 9)]) })
			stream.packet({ pid: AUDIO_PID, payload: adts(13, 8) })
			stream.packet({ pid: AUDIO_PID, payload: adts(13, 7) })
			stream.audio(T + AAC_FRAME, [adts(13, 2)])
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'PARTIAL_PES_PACKET', pid: AUDIO_PID }])
			deepEqual(audioTimes(result), [T, T + AAC_FRAME])
		})

		it('PARTIAL_PES_PACKET: a PES packet that ends at the last payload byte has no report', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1)])
				.audio(T + AAC_FRAME, [adts(400, 2)])

			deepEqual(demux(stream).defects, [])
		})
	})

	describe(StreamDefectCode.SCRAMBLED_PACKET, () => {
		function build(): Stream {
			return createStream()
				.tables()
				.audio(T, [adts(13, 1)])
				.audio(T + AAC_FRAME, [adts(13, 2)])
				.audio(T + 2 * AAC_FRAME, [adts(13, 3)])
		}

		it('SCRAMBLED_PACKET: a packet with a transport_scrambling_control other than 0 is absent', () => {
			for (const control of [1, 2, 3]) {
				const stream = build()
				stream.packets[3][3] |= control << 6
				const result = demux(stream)

				// The counter of the scrambled packet is the expected counter. The lost frame is a gap.
				deepEqual(result.defects.slice(0, 1), [{ code: 'SCRAMBLED_PACKET', pid: AUDIO_PID }])
				deepEqual(codesOf(result), ['SCRAMBLED_PACKET', 'AUDIO_GAP'])
				deepEqual(audioTimes(result), [T, T + AAC_FRAME])
				deepEqual(
					samplesOf(result, 'audio').map(sample => sample.units[0][0]),
					[adts(13, 1)[7], adts(13, 3)[7]],
				)
			}
		})

		it('SCRAMBLED_PACKET: rule 24 applies to a scrambled packet as to any packet', () => {
			const stream = build()
			stream.packets[3][3] = (stream.packets[3][3] & 0x30) | 0x80 | 9

			// The scrambled packet has the counter 9, and 1 is expected. The next packet has the counter 2, and 10 is expected.
			deepEqual(codesOf(demux(stream)), [
				'CONTINUITY_ERROR',
				'SCRAMBLED_PACKET',
				'CONTINUITY_ERROR',
				'AUDIO_GAP',
			])
		})

		it('SCRAMBLED_PACKET: rule 25 removes a duplicate of a scrambled packet, with no second report', () => {
			const stream = build()
			stream.packets[3][3] |= 0xc0
			stream.packets.splice(3, 0, stream.packets[3])

			deepEqual(codesOf(demux(stream)), ['SCRAMBLED_PACKET', 'AUDIO_GAP'])
		})

		it('SCRAMBLED_PACKET: a scrambled packet with no payload has no report', () => {
			const stream = build()
			stream.packet({ pid: AUDIO_PID, adaptationOnly: true })
			stream.packets[5][3] |= 0x40

			deepEqual(demux(stream).defects, [])
		})

		// A video PES packet over 3 TS packets with a length of 0, and then `next` as one TS packet with the payload_unit_start_indicator.
		function buildOpen(next: (stream: Stream) => void): Stream {
			const stream = createStream()
				.tables()
				.video(T, T, [AUD, SPS, PPS, idr(400, 0)])
			next(stream)
			return stream
		}

		it('SCRAMBLED_PACKET: a scrambled packet with the payload_unit_start_indicator ends the PES packet in progress of its PID', () => {
			const stream = buildOpen(open => {
				open.video(T + FRAME, T + FRAME, deltaFrame(1))
				open.packets[open.packets.length - 1][3] |= 0x80
			})
			// A packet with no payload_unit_start_indicator and no scrambling. Its payload belongs to no PES packet.
			stream.packet({ pid: VIDEO_PID, payload: new Uint8Array(184).fill(0x55) })
			stream.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
			const result = demux(stream)

			deepEqual(result.defects, [
				{ code: 'SCRAMBLED_PACKET', pid: VIDEO_PID },
				{ code: 'PARTIAL_PES_PACKET', pid: VIDEO_PID },
			])
			// The first PES packet ended at the scrambled packet, so the slice has no byte of the later packet.
			deepEqual(
				samplesOf(result, 'video').map(sample => [
					sample.dts,
					sample.units[sample.units.length - 1].length,
				]),
				[
					[T, 400],
					[T + 2 * FRAME, 16],
				],
			)
		})

		it('SCRAMBLED_PACKET: a scrambled packet with the payload_unit_start_indicator cuts a PES packet with a PES_packet_length', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1)])
				// The first 184 bytes of a PES packet of 3 TS packets.
				.pes(AUDIO_PID, buildPes(0xc0, adts(400, 2), { pts: T + AAC_FRAME }).subarray(0, 184))
				.audio(T + 2 * AAC_FRAME, [adts(13, 3)])
			stream.packets[stream.packets.length - 1][3] |= 0x80
			stream.audio(T + 3 * AAC_FRAME, [adts(13, 4)])
			const demuxer = create()
			const result = demuxer.push(stream.bytes())

			// The report of the cut PES packet comes at the scrambled packet, before the report of that packet.
			deepEqual(codesOf(result).slice(0, 2), ['PARTIAL_PES_PACKET', 'SCRAMBLED_PACKET'])
			deepEqual(audioTimes(collect([result, demuxer.flush()])), [T, T + AAC_FRAME])
		})

		it('SCRAMBLED_PACKET: a scrambled packet with no payload_unit_start_indicator ends no PES packet', () => {
			const stream = createStream()
				.tables()
				.video(T, T, [AUD, SPS, PPS, idr(400, 0)])
				.video(T + FRAME, T + FRAME, deltaFrame(1))
			// The second of the 3 packets of the first PES packet.
			stream.packets[3][3] |= 0x80
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'SCRAMBLED_PACKET', pid: VIDEO_PID }])
			// The PES packet has the bytes of its first packet and of its third packet.
			equal(samplesOf(result, 'video')[0].units[3].length, 400 - 184)
		})

		// A PES packet of one TS packet. `absent` selects a scrambled packet or a PES header that is not valid.
		function addAbsentPes(stream: Stream, pid: number, absent: 'scrambled' | 'invalid'): void {
			const pes = buildPes(pid === VIDEO_PID ? 0xe0 : 0xc0, new Uint8Array(20).fill(0x77), {
				pts: T + 150,
			})

			if (absent === 'invalid') {
				pes[7] = 0x40
			}

			stream.pes(pid, pes)

			if (absent === 'scrambled') {
				stream.packets[stream.packets.length - 1][3] |= 0x80
			}
		}

		function videoPayload(payload: Uint8Array | number[]): Uint8Array {
			return buildPes(0xe0, new Uint8Array(payload), { pts: T + 200, bounded: false })
		}

		function unitLengths(result: DemuxResult): number[][] {
			return samplesOf(result, 'video').map(sample => sample.units.map(unit => unit.length))
		}

		it('SCRAMBLED_PACKET: a scrambled packet with the payload_unit_start_indicator ends the NAL unit in progress, as a PES packet that is absent does', () => {
			const slice = nonIdr(16, 5)
			// The bytes that wait for the next payload, and the payload after the PES packet that is absent.
			const cases = [
				// A NAL unit in progress.
				{ before: undefined, after: [0xaa, 0xbb] },
				// A start code at the end of a payload.
				{ before: [0xaa, 0, 0, 1], after: slice },
				// The zero bytes at the end of a payload with no NAL unit.
				{ before: [0xaa, 0, 0], after: concat([new Uint8Array([1]), slice]) },
			]

			for (const { before, after } of cases) {
				const run = (absent: 'scrambled' | 'invalid' | undefined): DemuxResult => {
					const stream = createStream().tables().video(T, T, keyFrame(0))

					if (before) {
						// No NAL unit is in progress after this PES packet.
						addAbsentPes(stream, VIDEO_PID, 'invalid')
						stream.pes(VIDEO_PID, videoPayload(before))
					}

					if (absent) {
						addAbsentPes(stream, VIDEO_PID, absent)
					}

					stream.pes(VIDEO_PID, videoPayload(after))
					return demux(stream.video(T + FRAME, T + FRAME, deltaFrame(1)))
				}
				const result = run('scrambled')
				const first = before ? [{ code: 'INVALID_PES_PACKET', pid: VIDEO_PID }] : []

				deepEqual(unitLengths(result), [
					[2, SPS.length, PPS.length, 24],
					[2, 16],
				])
				deepEqual(result.defects, [...first, { code: 'SCRAMBLED_PACKET', pid: VIDEO_PID }])
				deepEqual(result.tracks, run('invalid').tracks)
				// With no PES packet that is absent, the payload continues the bytes that wait.
				deepEqual(unitLengths(run(undefined))[0], [
					2,
					SPS.length,
					PPS.length,
					before ? 24 : 26,
					...(before ? [16] : []),
				])
			}
		})

		// The first PES packet has a frame and the first 10 bytes of a second frame.
		// With `rest`, the last PES packet starts with the other bytes of the second frame.
		function buildSplitAudio(rest: boolean, between?: (stream: Stream) => void): Stream {
			const second = adts(13, 2)
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1), second.subarray(0, 10)])

			if (between) {
				between(stream)
			}

			return stream.audio(T + 2 * AAC_FRAME, [...(rest ? [second.subarray(10)] : []), adts(13, 3)])
		}

		it('SCRAMBLED_PACKET: a scrambled packet with the payload_unit_start_indicator removes the partial audio frame, as a PES packet that is absent does', () => {
			const result = demux(
				buildSplitAudio(false, stream => addAbsentPes(stream, AUDIO_PID, 'scrambled')),
			)
			const invalid = demux(
				buildSplitAudio(false, stream => addAbsentPes(stream, AUDIO_PID, 'invalid')),
			)

			deepEqual(codesOf(result), ['SCRAMBLED_PACKET', 'AUDIO_GAP'])
			deepEqual(codesOf(invalid), ['INVALID_PES_PACKET', 'AUDIO_GAP'])
			deepEqual(audioTimes(result), [T, T + AAC_FRAME])
			deepEqual(
				samplesOf(result, 'audio').map(sample => sample.units[0][0]),
				[adts(13, 1)[7], adts(13, 3)[7]],
			)
			deepEqual(result.tracks, invalid.tracks)
			// With no PES packet that is absent, the next payload continues the partial frame.
			deepEqual(audioTimes(demux(buildSplitAudio(true))), [T, T + AAC_FRAME, T + 2 * AAC_FRAME])
		})

		it('SCRAMBLED_PACKET: a scrambled packet with the payload_unit_start_indicator ends the NAL unit in progress also with a CONTINUITY_ERROR, and also from the queue of rule 3', () => {
			const expected = [
				[2, SPS.length, PPS.length, 24],
				[2, 16],
			]
			// A key frame in one TS packet, the scrambled packet, 2 bytes of no NAL unit, and a delta frame.
			const build = (stream: Stream): Stream => {
				stream.video(T, T, keyFrame(0))
				addAbsentPes(stream, VIDEO_PID, 'scrambled')
				return stream
					.pes(VIDEO_PID, videoPayload([0xaa, 0xbb]))
					.video(T + FRAME, T + FRAME, deltaFrame(1))
			}

			// The scrambled packet has the counter 9, and 1 is expected. The next packet has the counter 2, and 10 is expected.
			const gap = build(createStream().tables())
			const packet = gap.packets[3]

			equal(packet[3] & 0xcf, 0x81)
			packet[3] = (packet[3] & 0xf0) | 9

			const gapResult = demux(gap)

			deepEqual(codesOf(gapResult), ['CONTINUITY_ERROR', 'SCRAMBLED_PACKET', 'CONTINUITY_ERROR'])
			deepEqual(unitLengths(gapResult), expected)

			// The PMT arrives after the packets of the video PID.
			const queued = demux(build(createStream().pat()).pmt())

			deepEqual(queued.defects, [{ code: 'SCRAMBLED_PACKET', pid: VIDEO_PID }])
			deepEqual(unitLengths(queued), expected)
		})

		it('SCRAMBLED_PACKET: a scrambled packet with the payload_unit_start_indicator on the PID of an ID3 stream changes no other PES packet', () => {
			const stream = createStream()
				.tables([
					{ streamType: AAC, pid: AUDIO_PID },
					{ streamType: ID3, pid: ID3_PID },
				])
				.audio(T, [adts()])
				.id3(T, new Uint8Array([0x49, 0x44, 0x33, 4]))
			addAbsentPes(stream, ID3_PID, 'scrambled')
			stream.id3(T + AAC_FRAME, new Uint8Array([0x49, 0x44, 0x33, 5]))
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'SCRAMBLED_PACKET', pid: ID3_PID }])
			deepEqual(
				result.metadata.map(sample => Array.from(sample.data)),
				[
					[0x49, 0x44, 0x33, 4],
					[0x49, 0x44, 0x33, 5],
				],
			)
			deepEqual(audioTimes(result), [T])
		})

		it('SCRAMBLED_PACKET: a scrambled packet with no payload_unit_start_indicator ends no NAL unit and removes no partial audio frame', () => {
			// A scrambled packet between two PES packets. The first PES packet is complete, so no PES packet is in progress.
			const addScrambled = (stream: Stream, pid: number): void => {
				stream.packet({ pid, payload: new Uint8Array(184).fill(0x55) })
				stream.packets[stream.packets.length - 1][3] |= 0x80
			}
			const video = createStream()
				.tables()
				.pes(VIDEO_PID, buildPes(0xe0, annexB(keyFrame(0)), { pts: T }))
			addScrambled(video, VIDEO_PID)
			video.pes(VIDEO_PID, videoPayload([0xaa, 0xbb])).video(T + FRAME, T + FRAME, deltaFrame(1))
			const videoResult = demux(video)

			deepEqual(videoResult.defects, [{ code: 'SCRAMBLED_PACKET', pid: VIDEO_PID }])
			// The slice of 24 bytes continues with the 2 bytes of the next PES packet.
			deepEqual(unitLengths(videoResult), [
				[2, SPS.length, PPS.length, 26],
				[2, 16],
			])

			const audioResult = demux(buildSplitAudio(true, stream => addScrambled(stream, AUDIO_PID)))

			deepEqual(audioResult.defects, [{ code: 'SCRAMBLED_PACKET', pid: AUDIO_PID }])
			deepEqual(audioTimes(audioResult), [T, T + AAC_FRAME, T + 2 * AAC_FRAME])
		})

		it('INVALID_ADAPTATION_FIELD: a packet with the payload_unit_start_indicator and an invalid adaptation field ends no PES packet', () => {
			const demuxer = create()
			const stream = buildOpen(open => {
				open.video(T + FRAME, T + FRAME, deltaFrame(1))
				const packet = open.packets[open.packets.length - 1]
				// The adaptation_field_control 11 with an adaptation_field_length of 183.
				packet[4] = 183
			})
			const result = demuxer.push(stream.bytes())

			deepEqual(result.defects, [{ code: 'INVALID_ADAPTATION_FIELD', pid: VIDEO_PID }])
			// The first PES packet is still in progress, so the push has no video sample and the flush ends it.
			equal(samplesOf(demuxer.flush(), 'video')[0].units[3].length, 400)
		})

		it('SCRAMBLED_PACKET: does not report a packet of a PID that the demuxer does not read', () => {
			const stream = build()
			stream.packet({ pid: 0x1ff0, payload: new Uint8Array(184) })
			stream.packets[5][3] |= 0xc0

			deepEqual(demux(stream).defects, [])
		})

		it('SCRAMBLED_PACKET: every packet of a scrambled stream has a report, and the stream has no sample', () => {
			const stream = createStream()
				.tables()
				.video(T, T, keyFrame(0))
				.video(T + FRAME, T + FRAME, deltaFrame(1))
			const count = stream.packets.length - 2
			stream.packets.slice(2).forEach(packet => {
				packet[3] |= 0x80
			})
			const result = demux(stream)

			deepEqual(result.tracks, [])
			deepEqual(result.defects, new Array(count).fill({ code: 'SCRAMBLED_PACKET', pid: VIDEO_PID }))
		})
	})

	describe('the time of a defect', () => {
		const WRAP = 2 ** 33

		it('time: five codes have the PTS of the PES packet or of the sample, after rule 7', () => {
			const demuxer = create()
			// The expected time is after one rollover, so rule 7 adds 2^33 to each timestamp.
			demuxer.reset(WRAP + T)
			const stream = createStream()
				.tables()
				// A sample with no SPS and no PPS, then a first sample that is not a sync sample.
				.video(T, T, deltaFrame(0))
				.video(T + FRAME, T + FRAME, [AUD, SPS, PPS, nonIdr(16, 1)])
				// A PTS before its DTS.
				.video(T + 2 * FRAME - 10, T + 2 * FRAME, deltaFrame(2))
				.audio(T, [adts(13, 1)])
				.audio(T + 3 * AAC_FRAME, [adts(13, 2)])
				.audio(T + AAC_FRAME, [adts(13, 3)])
			const result = demuxer.flush(stream.bytes())
			const byCode = [...result.defects].sort((a, b) => a.code.localeCompare(b.code))

			deepEqual(byCode, [
				{
					code: 'AUDIO_GAP',
					pid: AUDIO_PID,
					time: WRAP + T + 3 * AAC_FRAME,
					duration: 2 * AAC_FRAME,
				},
				{
					code: 'AUDIO_OVERLAP',
					pid: AUDIO_PID,
					time: WRAP + T + AAC_FRAME,
					duration: 3 * AAC_FRAME,
				},
				{ code: 'NO_SYNC_AT_START', pid: VIDEO_PID, time: WRAP + T + FRAME },
				{ code: 'PTS_BEFORE_DTS', pid: VIDEO_PID, time: WRAP + T + 2 * FRAME - 10 },
				{ code: 'SAMPLE_WITHOUT_PARAMETER_SET', pid: VIDEO_PID, time: WRAP + T },
			])
		})

		it('time: a defect of a TS packet, of a PES header, or of a call has no time', () => {
			const demuxer = createTsDemuxer({ codecs: [aacCodec] })
			// A partial audio frame at reset gives PARTIAL_FRAME_DROPPED in the next result.
			demuxer.flush(
				createStream()
					.tables()
					.audio(T, [adts(13, 1), adts(13, 2).subarray(0, 10)])
					.bytes(),
			)
			demuxer.reset()

			const stream = createStream()
				// UNSUPPORTED_STREAM for the video stream.
				.tables()
				.audio(T, [adts(13, 1)])
				// PES_WITHOUT_PTS.
				.audio(undefined, [adts(13, 2)])
				.audio(T + 2 * AAC_FRAME, [adts(13, 3)])
				.audio(T + 3 * AAC_FRAME, [adts(13, 4)])
				.audio(T + 4 * AAC_FRAME, [adts(13, 5)])
				.audio(T + 5 * AAC_FRAME, [adts(13, 6)])
				.audio(T + 6 * AAC_FRAME, [adts(13, 7)])
				.audio(T + 7 * AAC_FRAME, [adts(400, 8)])
			const [, , , , third, fourth, fifth, sixth, seventh] = stream.packets
			// CONTINUITY_ERROR, INVALID_ADAPTATION_FIELD, SCRAMBLED_PACKET, and INVALID_PES_PACKET.
			third[3] = (third[3] & 0xf0) | 9
			fourth[3] = (fourth[3] & 0xf0) | 10
			fourth[4] = 184
			fifth[3] = (fifth[3] & 0x30) | 0x40 | 11
			sixth[3] = (sixth[3] & 0xf0) | 12
			sixth[sixth.length - buildPes(0xc0, adts(13, 6), { pts: T }).length + 2] = 2
			seventh[3] = (seventh[3] & 0xf0) | 13
			// PARTIAL_PES_PACKET and PARTIAL_PACKET: the input ends inside the last PES packet.
			const bytes = stream.bytes()
			const result = demuxer.flush(bytes.subarray(0, bytes.length - 100))
			const codes = codesOf(result)

			for (const code of [
				'PARTIAL_FRAME_DROPPED',
				'UNSUPPORTED_STREAM',
				'PES_WITHOUT_PTS',
				'CONTINUITY_ERROR',
				'INVALID_ADAPTATION_FIELD',
				'SCRAMBLED_PACKET',
				'INVALID_PES_PACKET',
				'PARTIAL_PES_PACKET',
				'PARTIAL_PACKET',
			]) {
				ok(codes.includes(code), code)
			}
			for (const defect of result.defects) {
				equal('time' in defect, defect.code === 'AUDIO_GAP', defect.code)
			}
		})
	})

	describe(StreamDefectCode.PARTIAL_PACKET, () => {
		function build(): Stream {
			return createStream()
				.tables()
				.video(T, T, keyFrame(0))
				.video(T + FRAME, T + FRAME, deltaFrame(1))
		}

		it('PARTIAL_PACKET: flush removes a partial TS packet, and the bytes of the partial packet are absent', () => {
			const bytes = build().bytes()
			const demuxer = create()
			// The input ends with the first 100 bytes of a packet.
			const result = demuxer.flush(concat([bytes, bytes.subarray(0, 100)]))

			deepEqual(result.defects, [{ code: 'PARTIAL_PACKET' }])
			deepEqual(
				samplesOf(result, 'video').map(plain),
				samplesOf(demux(build()), 'video').map(plain),
			)

			// The next input starts at its first packet.
			const next = createStream()
				.tables()
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
			deepEqual(demuxer.flush(next.bytes()).defects, [])
		})

		it('PARTIAL_PACKET: a partial TS packet stays between two push calls, with no report', () => {
			const bytes = build().bytes()
			const demuxer = create()
			const first = demuxer.push(bytes.slice(0, bytes.length - 50))
			const second = demuxer.flush(bytes.slice(bytes.length - 50))

			deepEqual(first.defects, [])
			deepEqual(second.defects, [])
			equal(samplesOf(first, 'video').length + samplesOf(second, 'video').length, 2)
		})

		it('PARTIAL_PACKET: a flush with a partial TS packet in its own data reports the defect', () => {
			const bytes = build().bytes()
			const demuxer = create()
			demuxer.push(bytes)

			deepEqual(demuxer.flush(bytes.subarray(0, 1)).defects, [{ code: 'PARTIAL_PACKET' }])
		})
	})
})

describe('createTsDemuxer errors', () => {
	describe(TransmuxErrorCode.SYNC_BYTE_MISSING, () => {
		it('SYNC_BYTE_MISSING: throws for a packet that does not start with 0x47', () => {
			const stream = createStream().tables().video(T, T, keyFrame())
			stream.packets[2][0] = 0x48

			throws(() => demux(stream), hasCode('SYNC_BYTE_MISSING'))
			throws(() => create().push(stream.bytes()), hasCode('SYNC_BYTE_MISSING'))
		})
	})

	describe(TransmuxErrorCode.PROGRAM_TABLE_MISSING, () => {
		it('PROGRAM_TABLE_MISSING: throws at flush for an input with no PAT', () => {
			const stream = createStream().pmt().video(T, T, keyFrame())

			throws(() => demux(stream), hasCode('PROGRAM_TABLE_MISSING'))
		})

		it('PROGRAM_TABLE_MISSING: throws at flush for an input with a PAT and no PMT', () => {
			const stream = createStream().pat().video(T, T, keyFrame())

			throws(() => demux(stream), hasCode('PROGRAM_TABLE_MISSING'))
		})

		it('PROGRAM_TABLE_MISSING: does not throw at push', () => {
			const demuxer = create()

			deepEqual(demuxer.push(createStream().pat().video(T, T, keyFrame()).bytes()), {
				tracks: [],
				metadata: [],
				defects: [],
			})
			throws(() => demuxer.flush(), hasCode('PROGRAM_TABLE_MISSING'))
		})

		it('PROGRAM_TABLE_MISSING: each input between two flush calls needs a PAT and a PMT', () => {
			const demuxer = create()
			demuxer.flush(createStream().tables().video(T, T, keyFrame()).bytes())

			throws(
				() =>
					demuxer.flush(
						createStream()
							.video(T + FRAME, T + FRAME, deltaFrame())
							.bytes(),
					),
				hasCode('PROGRAM_TABLE_MISSING'),
			)
		})

		it('PROGRAM_TABLE_MISSING: a flush with no byte since the last flush or reset returns an empty result', () => {
			const empty = { tracks: [], metadata: [], defects: [] }
			const build = (): Stream =>
				createStream()
					.tables()
					.video(T, T, keyFrame())
					.video(T + FRAME, T + FRAME, deltaFrame())
			const demuxer = create()

			deepEqual(demuxer.flush(), empty)
			deepEqual(demuxer.flush(new Uint8Array(0)), empty)
			demuxer.push(new Uint8Array(0))
			deepEqual(demuxer.flush(), empty)

			equal(samplesOf(demuxer.flush(build().bytes()), 'video').length, 2)
			deepEqual(demuxer.flush(), empty)

			demuxer.push(build().bytes())
			demuxer.reset()
			deepEqual(demuxer.flush(), empty)
		})

		it('PROGRAM_TABLE_MISSING: throws for an input of one byte', () => {
			throws(() => create().flush(new Uint8Array([0x47])), hasCode('PROGRAM_TABLE_MISSING'))
			throws(() => {
				const demuxer = create()
				demuxer.push(new Uint8Array([0x47]))
				demuxer.flush()
			}, hasCode('PROGRAM_TABLE_MISSING'))
		})
	})

	describe(TransmuxErrorCode.NO_SUPPORTED_STREAM, () => {
		it('NO_SUPPORTED_STREAM: throws for a PMT with no stream that has a codec in codecs', () => {
			const stream = createStream()
				.tables([{ streamType: AC3, pid: AUDIO_PID }])
				.audio(T, [adts()])

			throws(() => demux(stream), hasCode('NO_SUPPORTED_STREAM'))
			throws(() => create().push(stream.bytes()), hasCode('NO_SUPPORTED_STREAM'))
		})

		it('NO_SUPPORTED_STREAM: throws for a config with no codec', () => {
			const stream = createStream().tables().video(T, T, keyFrame())

			throws(
				() => createTsDemuxer({ codecs: [] }).flush(stream.bytes()),
				hasCode('NO_SUPPORTED_STREAM'),
			)
		})

		it('NO_SUPPORTED_STREAM: throws for a codec object that is not a codec of the package', () => {
			const stream = createStream().tables().video(T, T, keyFrame())

			throws(
				() => createTsDemuxer({ codecs: [{ type: 'video' }] }).flush(stream.bytes()),
				hasCode('NO_SUPPORTED_STREAM'),
			)
		})

		it('NO_SUPPORTED_STREAM: throws for a PMT with an ID3 stream only', () => {
			const stream = createStream().tables([{ streamType: ID3, pid: ID3_PID }])

			throws(() => demux(stream), hasCode('NO_SUPPORTED_STREAM'))
		})
	})

	describe(TransmuxErrorCode.INVALID_AUDIO_HEADER, () => {
		it('INVALID_AUDIO_HEADER: throws for an ADTS frame with no syncword', () => {
			const frame = adts()
			frame[0] = 0x12
			const stream = createStream().tables().audio(T, [frame])

			throws(() => demux(stream), hasCode('INVALID_AUDIO_HEADER'))
		})

		it('INVALID_AUDIO_HEADER: throws for an ADTS header with a reserved sampling_frequency_index', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1, { index: 13 })])

			throws(() => demux(stream), hasCode('INVALID_AUDIO_HEADER'))
		})

		it('INVALID_AUDIO_HEADER: throws for an MPEG audio header with a reserved value', () => {
			const frame = mp3()
			// The bitrate_index 15 is invalid.
			frame[2] = 0xf0
			const stream = createStream()
				.tables([{ streamType: MPEG1_AUDIO, pid: AUDIO_PID }])
				.audio(T, [frame])

			throws(
				() => createTsDemuxer({ codecs: [mpegAudioCodec] }).flush(stream.bytes()),
				hasCode('INVALID_AUDIO_HEADER'),
			)
		})

		it('INVALID_AUDIO_HEADER: throws for a PES packet that starts inside a frame', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(60, 1).subarray(20), adts(13, 2)])

			throws(() => demux(stream), hasCode('INVALID_AUDIO_HEADER'))
		})
	})

	describe(TransmuxErrorCode.UNSUPPORTED_AUDIO_FORMAT, () => {
		it('UNSUPPORTED_AUDIO_FORMAT: throws for an ADTS frame with more than one raw data block', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1, { blocks: 1 })])

			throws(() => demux(stream), hasCode('UNSUPPORTED_AUDIO_FORMAT'))
		})

		it('UNSUPPORTED_AUDIO_FORMAT: throws for an ADTS header with a channel_configuration of 0', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1, { channels: 0 })])

			throws(() => demux(stream), hasCode('UNSUPPORTED_AUDIO_FORMAT'))
		})

		it('UNSUPPORTED_AUDIO_FORMAT: throws for an MP3 frame in the free format', () => {
			const frame = mp3()
			// The bitrate_index 0 is the free format.
			frame[2] = 0x00
			const stream = createStream()
				.tables([{ streamType: MPEG1_AUDIO, pid: AUDIO_PID }])
				.audio(T, [frame])

			throws(
				() => createTsDemuxer({ codecs: [mpegAudioCodec] }).flush(stream.bytes()),
				hasCode('UNSUPPORTED_AUDIO_FORMAT'),
			)
		})
	})

	describe(TransmuxErrorCode.DTS_NOT_INCREASING, () => {
		it('DTS_NOT_INCREASING: throws for a video DTS that is equal to the previous DTS', () => {
			const stream = createStream()
				.tables()
				.video(T, T, keyFrame(0))
				.video(T + FRAME, T, deltaFrame(1))

			throws(() => demux(stream), hasCode('DTS_NOT_INCREASING'))
		})

		it('DTS_NOT_INCREASING: throws for a video DTS that is less than the previous DTS', () => {
			const stream = createStream()
				.tables()
				.video(T + FRAME, T + FRAME, keyFrame(0))
				.video(T, T, deltaFrame(1))

			throws(() => demux(stream), hasCode('DTS_NOT_INCREASING'))
		})

		it('DTS_NOT_INCREASING: throws for two access units in one PES packet', () => {
			const stream = createStream()
				.tables()
				.video(T, T, [...keyFrame(0), ...deltaFrame(1)])

			throws(() => demux(stream), hasCode('DTS_NOT_INCREASING'))
		})

		it('DTS_NOT_INCREASING: does not compare the first DTS of an input with the previous input', () => {
			const demuxer = create()
			demuxer.flush(
				createStream()
					.tables()
					.video(T, T, keyFrame(0))
					.video(T + FRAME, T + FRAME, deltaFrame(1))
					.bytes(),
			)
			const second = demuxer.flush(
				createStream()
					.tables()
					.video(T + FRAME, T, keyFrame(2))
					.bytes(),
			)

			deepEqual(
				samplesOf(second, 'video').map(sample => sample.dts),
				[T],
			)
		})

		it('DTS_NOT_INCREASING: does not throw for an audio PTS that is not greater than the previous PTS', () => {
			const result = demux(
				createStream()
					.tables()
					.audio(T, [adts(13, 1)])
					.audio(T, [adts(13, 2)]),
			)

			deepEqual(codesOf(result), ['AUDIO_OVERLAP'])
		})
	})

	describe(TransmuxErrorCode.VALUE_OUT_OF_RANGE, () => {
		it('VALUE_OUT_OF_RANGE: throws for an SPS with a width above 16 bits', () => {
			const sps = buildSps({
				profileIdc: 66,
				levelIdc: 62,
				picWidthInMbsMinus1: 4096,
				picHeightInMapUnitsMinus1: 44,
			})
			const stream = createStream().tables().video(T, T, [AUD, sps, PPS, idr()])

			throws(() => demux(stream), hasCode('VALUE_OUT_OF_RANGE'))
		})

		it('VALUE_OUT_OF_RANGE: throws for an SPS with a height above 16 bits', () => {
			const sps = buildSps({
				profileIdc: 66,
				levelIdc: 62,
				picWidthInMbsMinus1: 79,
				picHeightInMapUnitsMinus1: 4096,
			})
			const stream = createStream().tables().video(T, T, [AUD, sps, PPS, idr()])

			throws(() => demux(stream), hasCode('VALUE_OUT_OF_RANGE'))
		})

		it('VALUE_OUT_OF_RANGE: accepts a width and a height of 65,520', () => {
			const sps = buildSps({
				profileIdc: 66,
				levelIdc: 62,
				picWidthInMbsMinus1: 4094,
				picHeightInMapUnitsMinus1: 4094,
			})
			const [video] = demux(createStream().tables().video(T, T, [AUD, sps, PPS, idr()])).tracks

			equal(video.width, 65520)
			equal(video.height, 65520)
		})
	})
})

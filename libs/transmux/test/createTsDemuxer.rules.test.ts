import {
	aacCodec,
	avcCodec,
	createTsDemuxer,
	mpegAudioCodec,
	TransmuxError,
	type DemuxResult,
	type TsDemuxer,
} from '@svta/cml-transmux'
import { deepEqual, equal, ok, throws } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { buildSps } from './avc/buildSps.ts'
import {
	buildPes,
	buildPmt,
	buildSection,
	concat,
	packetize,
	withPointer,
	writeCrc32,
} from './ts/tsBytes.ts'
import {
	AAC,
	AAC_FRAME,
	AC3,
	adts,
	annexB,
	AUD,
	AUDIO_PID,
	chunksOf,
	codesOf,
	collect,
	createStream,
	DEFAULT_STREAMS,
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
	PMT_PID,
	PPS,
	PPS_BASELINE,
	samplesOf,
	sliceWith,
	SPS,
	SPS_BASELINE,
	VIDEO_PID,
	type Stream,
} from './util/stream.ts'

// The numbered rules of the section "Contract" of RFC 826 that belong to the demuxer.

const T = 900000
const WRAP = 2 ** 33

function create(): TsDemuxer {
	return createTsDemuxer({ codecs: [avcCodec, aacCodec] })
}

function demux(stream: Stream): DemuxResult {
	return create().flush(stream.bytes())
}

// Tables, then `count` video frames from `T`. The first frame is a key frame.
function videoStream(count: number, start = T): Stream {
	const stream = createStream().tables()
	for (let i = 0; i < count; i++) {
		stream.video(start + i * FRAME, start + i * FRAME, i === 0 ? keyFrame(i) : deltaFrame(i))
	}
	return stream
}

function times(result: DemuxResult, type: 'video' | 'audio'): number[][] {
	return samplesOf(result, type).map(sample => [sample.pts, sample.dts, sample.duration])
}

describe('createTsDemuxer contract', () => {
	describe('rule 1: 188-byte packets and the first program of the PAT', () => {
		it('rule 1: reads the first program of a PAT with two programs', () => {
			const stream = createStream()
				.pat([
					[1, PMT_PID],
					[2, 0x1001],
				])
				.pmt()
				.pmt([{ streamType: H264, pid: 0x200 }], 0x1001)
				.video(T, T, keyFrame())
				.video(T, T, keyFrame(), 0x200)
				.video(T + FRAME, T + FRAME, deltaFrame(), 0x200)
			const result = demux(stream)

			equal(result.tracks.length, 1)
			equal(result.tracks[0].pid, VIDEO_PID)
			equal(result.tracks[0].samples.length, 1)
		})

		it('rule 1: does not read the network PID of program number 0', () => {
			const stream = createStream()
				.pat([
					[0, 0x10],
					[1, PMT_PID],
				])
				.pmt()
				.video(T, T, keyFrame())

			equal(demux(stream).tracks[0].pid, VIDEO_PID)
		})

		it('rule 1: the first program is the first program of the PAT section with the lowest section_number that has a program', () => {
			// The section 0 has the network PID only. The sections arrive in the order 1, 2, 0.
			const stream = createStream()
				.pat([[2, 0x1001]], { sectionNumber: 1, lastSectionNumber: 2 })
				.pat([[1, PMT_PID]], { sectionNumber: 2, lastSectionNumber: 2 })
				.pat([[0, 0x10]], { sectionNumber: 0, lastSectionNumber: 2 })
				.pmt()
				.pmt([{ streamType: H264, pid: 0x200 }], 0x1001, { id: 2 })
				.video(T, T, keyFrame())
				.video(T, T, keyFrame(), 0x200)
				.video(T + FRAME, T + FRAME, deltaFrame(), 0x200)
			const result = demux(stream)

			deepEqual(result.defects, [])
			equal(result.tracks.length, 1)
			equal(result.tracks[0].pid, 0x200)
			equal(result.tracks[0].samples.length, 2)
		})

		it('rule 1: a version of the PAT applies when the demuxer has every section, from 0 to the last_section_number', () => {
			// The section 0 has the first program. The PAT has two sections.
			const build = (): Stream =>
				createStream()
					.pat([[1, PMT_PID]], { sectionNumber: 0, lastSectionNumber: 1 })
					.pmt()
					.video(T, T, keyFrame())

			throws(
				() => demux(build()),
				(error: unknown) =>
					error instanceof TransmuxError && error.code === 'PROGRAM_TABLE_MISSING',
			)

			// The section 1 arrives after the media packets. The demuxer keeps those packets (rule 3).
			const result = demux(build().pat([[2, 0x1001]], { sectionNumber: 1, lastSectionNumber: 1 }))

			deepEqual(result.defects, [])
			equal(result.tracks[0].pid, VIDEO_PID)
			equal(result.tracks[0].samples.length, 1)
		})

		it('rule 1: a PAT section with a lower section_number and a program replaces the first program', () => {
			const stream = createStream()
				.pat([[0, 0x10]], { sectionNumber: 0, lastSectionNumber: 2 })
				.pat([[1, PMT_PID]], { sectionNumber: 2, lastSectionNumber: 2 })
				.pmt()
				.video(T, T, keyFrame())
				.pat([[2, 0x1001]], { sectionNumber: 1, lastSectionNumber: 2 })
				.pmt([{ streamType: H264, pid: 0x200 }], 0x1001, { id: 2 })
				.video(T + FRAME, T + FRAME, keyFrame(1), 0x200)
			const result = demux(stream)

			// The demuxer waits for the section 1, so the program 1 is never the first program.
			deepEqual(result.defects, [])
			deepEqual(
				result.tracks.map(track => [track.pid, track.samples.length]),
				[[0x200, 1]],
			)
		})

		it('rule 1: a section of one PAT version does not complete another version', () => {
			const stream = createStream()
				.pat([[1, PMT_PID]])
				// The version 1 has no program in its section 0, and the program 2 in its section 1.
				.pat([[0, 0x10]], { version: 1, sectionNumber: 0, lastSectionNumber: 1 })
				.pat([[2, 0x1001]], { version: 1, sectionNumber: 1, lastSectionNumber: 1 })
				// The section 1 of the version 2 arrives with no section 0 of that version.
				// The section 0 of the version 1 does not count, so the version 1 applies and the program 2 stays.
				.pat([[1, PMT_PID]], { version: 2, sectionNumber: 1, lastSectionNumber: 1 })
				.pmt()
				.pmt([{ streamType: H264, pid: 0x200 }], 0x1001, { id: 2 })
				.video(T, T, keyFrame())
				.video(T, T, keyFrame(), 0x200)
			const result = demux(stream)

			equal(result.tracks.length, 1)
			equal(result.tracks[0].pid, 0x200)
		})

		it('rule 1: the earlier version of the PAT applies until the demuxer has every section of the new version', () => {
			const isTableMissing = (error: unknown): boolean =>
				error instanceof TransmuxError && error.code === 'PROGRAM_TABLE_MISSING'
			const build = (): Stream =>
				createStream()
					.tables()
					.video(T, T, keyFrame(0))
					.pat([[2, 0x1001]], { version: 1, sectionNumber: 0, lastSectionNumber: 1 })
					// A section of the version that applies does not remove the section of the version 1.
					.pat()
					.video(T + FRAME, T + FRAME, deltaFrame(1))
			// The section 1 of the version 1 does not arrive.
			const result = demux(build())

			deepEqual(result.defects, [])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.dts),
				[T, T + FRAME],
			)

			// With the section 1, the version 1 applies, and its first program is the program 2.
			const complete = (): Stream =>
				build().pat([[3, 0x1002]], { version: 1, sectionNumber: 1, lastSectionNumber: 1 })

			throws(() => demux(complete()), isTableMissing)
			deepEqual(
				samplesOf(
					demux(
						complete()
							.pmt([{ streamType: H264, pid: 0x200 }], 0x1001, { id: 2 })
							.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2), 0x200),
					),
					'video',
				).map(sample => sample.dts),
				[T, T + FRAME, T + 2 * FRAME],
			)
		})

		it('rule 1: a PAT section can arrive more than once', () => {
			const stream = createStream()
				.pat([[2, 0x1001]], { sectionNumber: 1, lastSectionNumber: 1 })
				.pat([[2, 0x1001]], { sectionNumber: 1, lastSectionNumber: 1 })
				.pat([[1, PMT_PID]], { sectionNumber: 0, lastSectionNumber: 1 })
				.pat([[1, PMT_PID]], { sectionNumber: 0, lastSectionNumber: 1 })
				.pmt()
				.video(T, T, keyFrame())
			const result = demux(stream)

			deepEqual(result.defects, [])
			deepEqual(
				result.tracks.map(track => [track.pid, track.samples.length]),
				[[VIDEO_PID, 1]],
			)
		})

		it('rule 1: a section of another version does not remove the sections of a version that is not complete', () => {
			const two = { sectionNumber: 0, lastSectionNumber: 1 }
			const last = { sectionNumber: 1, lastSectionNumber: 1 }
			// The PMT of the program 1 has the video PID 0x100. The PMT of the program 2 has the video PID 0x200.
			const end = (stream: Stream): DemuxResult =>
				demux(
					stream
						.pmt()
						.pmt([{ streamType: H264, pid: 0x200 }], 0x1001, { id: 2 })
						.video(T, T, keyFrame(0))
						.video(T, T, keyFrame(0), 0x200),
				)
			const cases = [
				// The version 0 arrives between the two sections of the version 1, and applies first.
				createStream()
					.pat([[2, 0x1001]], { version: 1, ...two })
					.pat()
					.pat([[3, 0x1002]], { version: 1, ...last }),
				// The version 0 applies. A section of the version 1 arrives between the two sections of the version 2.
				createStream()
					.pat()
					.pat([[2, 0x1001]], { version: 2, ...two })
					.pat([[4, 0x1003]], { version: 1, ...two })
					.pat([[3, 0x1002]], { version: 2, ...last }),
			]

			for (const stream of cases) {
				const result = end(stream)

				deepEqual(result.defects, [])
				deepEqual(
					result.tracks.map(track => [track.pid, track.samples.length]),
					[[0x200, 1]],
				)
			}
		})

		it('rule 1: a version of the PAT that applied before applies again only with every section', () => {
			const build = (): Stream =>
				createStream()
					.pat([[1, PMT_PID]], { sectionNumber: 0, lastSectionNumber: 1 })
					.pat([[3, 0x1002]], { sectionNumber: 1, lastSectionNumber: 1 })
					.pat([[2, 0x1001]], { version: 1 })
					// The version 0 arrives again, with the section 1 only.
					.pat([[3, 0x1002]], { sectionNumber: 1, lastSectionNumber: 1 })
			const end = (stream: Stream): DemuxResult =>
				demux(
					stream
						.pmt()
						.pmt([{ streamType: H264, pid: 0x200 }], 0x1001, { id: 2 })
						.video(T, T, keyFrame(0))
						.video(T, T, keyFrame(0), 0x200),
				)

			deepEqual(
				end(build()).tracks.map(track => track.pid),
				[0x200],
			)
			deepEqual(
				end(build().pat([[1, PMT_PID]], { sectionNumber: 0, lastSectionNumber: 1 })).tracks.map(
					track => track.pid,
				),
				[VIDEO_PID],
			)
		})

		it('rule 1: flush and reset remove the PAT sections and the PAT version of the input', () => {
			// The version 1 applies, with one section.
			const start = (end: string): TsDemuxer => {
				const demuxer = create()
				const first = createStream()
					.pat([[1, PMT_PID]], { version: 1 })
					.pmt()
					.video(T, T, keyFrame(0))

				if (end === 'flush') {
					demuxer.flush(first.bytes())
				} else {
					demuxer.push(first.bytes())
					demuxer.reset()
				}

				return demuxer
			}

			for (const end of ['flush', 'reset']) {
				// The section 1 of the version 1 alone is not a complete PAT.
				const partial = createStream()
					.pat([[3, 0x1002]], { version: 1, sectionNumber: 1, lastSectionNumber: 1 })
					.pmt()
					.video(T + FRAME, T + FRAME, keyFrame(1))

				throws(
					() => start(end).flush(partial.bytes()),
					(error: unknown) =>
						error instanceof TransmuxError && error.code === 'PROGRAM_TABLE_MISSING',
				)

				// The version 0 applies first in the next input. The section 0 of the version 1 stays.
				const next = createStream()
					.pat([[2, 0x1001]], { version: 1, sectionNumber: 0, lastSectionNumber: 1 })
					.pat()
					.pat([[3, 0x1002]], { version: 1, sectionNumber: 1, lastSectionNumber: 1 })
					.pmt()
					.pmt([{ streamType: H264, pid: 0x200 }], 0x1001, { id: 2 })
					.video(T + FRAME, T + FRAME, keyFrame(1))
					.video(T + FRAME, T + FRAME, keyFrame(1), 0x200)
				const result = start(end).flush(next.bytes())

				deepEqual(
					result.tracks.map(track => [track.pid, track.samples.length]),
					[[0x200, 1]],
				)
			}
		})

		it('rule 1: a PAT can give the first program another program_number and another PMT PID in one section', () => {
			const build = (): Stream =>
				createStream()
					.tables()
					.video(T, T, keyFrame(0))
					.pat([[2, 0x1001]], { version: 1 })
					.video(T + FRAME, T + FRAME, deltaFrame(1))

			// A PMT of the program 2 on the earlier PMT PID is not read.
			throws(
				() => demux(build().pmt(DEFAULT_STREAMS, PMT_PID, { id: 2 })),
				(error: unknown) =>
					error instanceof TransmuxError && error.code === 'PROGRAM_TABLE_MISSING',
			)

			const result = demux(build().pmt(DEFAULT_STREAMS, 0x1001, { id: 2 }))

			deepEqual(result.defects, [])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.dts),
				[T, T + FRAME],
			)
		})

		it('rule 1: another program_number for the first program of the PAT ends the PES packets in progress, and the demuxer waits for a PMT of that program', () => {
			const build = (): Stream => {
				const stream = createStream()
					.tables()
					.video(T, T, keyFrame(0))
					.audio(T, [adts(13, 1)])
					// An audio PES packet that is not complete at the PAT.
					.audio(T + AAC_FRAME, [adts(400, 2)])
				stream.packets.pop()
				return stream.pat([[2, PMT_PID]], { version: 1 }).video(T + FRAME, T + FRAME, deltaFrame(1))
			}
			const isTableMissing = (error: unknown): boolean =>
				error instanceof TransmuxError && error.code === 'PROGRAM_TABLE_MISSING'

			throws(() => demux(build()), isTableMissing)
			// A PMT of the program 1 is not a PMT of the program 2.
			throws(() => demux(build().pmt()), isTableMissing)

			const result = demux(
				build()
					.pmt(DEFAULT_STREAMS, PMT_PID, { id: 2 })
					.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2)),
			)

			// The video PES packet with a length of 0 is complete at the PAT. The audio PES packet is not.
			deepEqual(result.defects, [{ code: 'PARTIAL_PES_PACKET', pid: AUDIO_PID }])
			// The demuxer keeps the packets between the PAT and the PMT of the program 2 (rule 3).
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.dts),
				[T, T + FRAME, T + 2 * FRAME],
			)
			equal(samplesOf(result, 'audio').length, 1)
			equal(result.tracks.length, 2)
		})

		it('rule 1: a complete PAT with no program ends the PES packets in progress, and the demuxer waits for a PAT with a program', () => {
			const build = (): Stream => {
				const stream = createStream()
					.tables()
					.video(T, T, keyFrame(0))
					.audio(T, [adts(13, 1)])
					// An audio PES packet that is not complete at the PAT.
					.audio(T + AAC_FRAME, [adts(400, 2)])
				stream.packets.pop()
				// The PAT has the network PID only.
				return stream.pat([[0, 0x10]], { version: 1 }).video(T + FRAME, T + FRAME, deltaFrame(1))
			}
			const isTableMissing = (error: unknown): boolean =>
				error instanceof TransmuxError && error.code === 'PROGRAM_TABLE_MISSING'

			throws(() => demux(build()), isTableMissing)
			// A PMT is not read while the PAT has no program.
			throws(() => demux(build().pmt([{ streamType: H264, pid: VIDEO_PID }])), isTableMissing)
			// A PAT with a program and no PMT after it.
			throws(() => demux(build().pat([[2, 0x1001]], { version: 2 })), isTableMissing)

			const result = demux(
				build()
					.pat([[1, PMT_PID]], { version: 2 })
					.pmt()
					.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2)),
			)

			// The video PES packet with a length of 0 is complete at the PAT. The audio PES packet is not.
			deepEqual(result.defects, [{ code: 'PARTIAL_PES_PACKET', pid: AUDIO_PID }])
			// The demuxer keeps the packets after the PAT with no program (rule 3).
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.dts),
				[T, T + FRAME, T + 2 * FRAME],
			)
			equal(samplesOf(result, 'audio').length, 1)

			// The PMT can arrive before the PAT with a program. The demuxer keeps its packet too.
			const queued = demux(
				build()
					.pmt([{ streamType: H264, pid: VIDEO_PID }])
					.pat([[1, PMT_PID]], { version: 2 }),
			)

			deepEqual(
				samplesOf(queued, 'video').map(sample => sample.dts),
				[T, T + FRAME],
			)
			equal(queued.tracks.length, 2)
		})

		it('rule 1: another PMT PID for the same program_number changes no stream until a PMT arrives on that PID', () => {
			const build = (): Stream =>
				createStream()
					.tables()
					.video(T, T, keyFrame(0))
					.pat([[1, 0x1001]], { version: 1 })
					// The earlier PMT PID has no PMT of the program now.
					.pmt([{ streamType: H264, pid: 0x200 }])
					.video(T + FRAME, T + FRAME, deltaFrame(1))
					.video(T + FRAME, T + FRAME, keyFrame(1), 0x200)
			const before = demux(build())

			deepEqual(before.defects, [])
			deepEqual(
				before.tracks.map(track => [track.pid, track.samples.length]),
				[[VIDEO_PID, 2]],
			)

			const after = demux(
				build()
					.pmt([{ streamType: H264, pid: 0x200 }], 0x1001)
					.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2), 0x200),
			)

			deepEqual(after.defects, [])
			deepEqual(
				after.tracks.map(track => [track.pid, track.samples.length]),
				[[0x200, 3]],
			)
		})

		it('rule 1: a section on the PMT PID with another program_number is not the PMT', () => {
			// Both programs have their PMT on the same PID.
			const build = (): Stream =>
				createStream()
					.pat([
						[1, PMT_PID],
						[2, PMT_PID],
					])
					.pmt([{ streamType: H264, pid: 0x200 }], PMT_PID, { id: 2 })
			const stream = build().pmt().video(T, T, keyFrame()).video(T, T, keyFrame(), 0x200)
			const result = demux(stream)

			deepEqual(result.defects, [])
			deepEqual(
				result.tracks.map(track => track.pid),
				[VIDEO_PID],
			)

			// With no PMT of the program 1, the input has no PMT.
			throws(
				() => demux(build().video(T, T, keyFrame(), 0x200)),
				(error: unknown) =>
					error instanceof TransmuxError && error.code === 'PROGRAM_TABLE_MISSING',
			)
		})

		it('rule 1: reads a PMT that is the second section of a packet', () => {
			const stream = createStream().pat()
			stream.packet({
				pid: PMT_PID,
				unitStart: true,
				payload: concat([
					withPointer(buildPmt([{ streamType: H264, pid: 0x200 }], true, { id: 2 })),
					buildPmt(DEFAULT_STREAMS),
				]),
			})
			stream.video(T, T, keyFrame()).video(T, T, keyFrame(), 0x200)
			const result = demux(stream)

			deepEqual(result.defects, [])
			deepEqual(
				result.tracks.map(track => track.pid),
				[VIDEO_PID],
			)
		})

		it('rule 1: does not read a section after a stuffing byte 0xFF', () => {
			const stream = createStream().pat()
			stream.packet({
				pid: PMT_PID,
				unitStart: true,
				payload: concat([
					withPointer(buildPmt([{ streamType: H264, pid: 0x200 }], true, { id: 2 })),
					new Uint8Array([0xff]),
					buildPmt(DEFAULT_STREAMS),
				]),
			})
			stream.video(T, T, keyFrame())

			throws(
				() => demux(stream),
				(error: unknown) =>
					error instanceof TransmuxError && error.code === 'PROGRAM_TABLE_MISSING',
			)
		})

		it('rule 1: throws for packets of another length', () => {
			const packets = videoStream(2).packets.map(packet => concat([packet, new Uint8Array(4)]))

			throws(
				() => create().flush(concat(packets)),
				(error: unknown) => error instanceof TransmuxError && error.code === 'SYNC_BYTE_MISSING',
			)
		})
	})

	describe('rule 2: the first video stream and the first audio stream with a codec', () => {
		const streams = [
			{ streamType: AC3, pid: 0x110 },
			{ streamType: AAC, pid: AUDIO_PID },
			{ streamType: AAC, pid: 0x111 },
			{ streamType: H264, pid: VIDEO_PID },
			{ streamType: H264, pid: 0x120 },
		]

		function build(): Stream {
			return createStream()
				.tables(streams)
				.video(T, T, keyFrame(), VIDEO_PID)
				.video(T, T, keyFrame(), 0x120)
				.audio(T, [adts()], AUDIO_PID)
				.audio(T, [adts(), adts()], 0x111)
				.audio(T, [adts()], 0x110)
		}

		it('rule 2: reads the first stream of each type that has a codec in codecs', () => {
			const result = demux(build())

			deepEqual(
				result.tracks.map(track => [track.type, track.pid, track.samples.length]),
				[
					['video', VIDEO_PID, 1],
					['audio', AUDIO_PID, 1],
				],
			)
			// The second stream of a type has a codec, so it is absent with no defect.
			deepEqual(result.defects, [{ code: 'UNSUPPORTED_STREAM', pid: 0x110 }])
		})

		it('rule 2: does not read a stream whose codec is not in codecs', () => {
			const result = createTsDemuxer({ codecs: [aacCodec] }).flush(build().bytes())

			deepEqual(
				result.tracks.map(track => [track.type, track.pid]),
				[['audio', AUDIO_PID]],
			)
			deepEqual(
				result.defects.map(defect => defect.pid),
				[0x110, VIDEO_PID, 0x120],
			)
		})

		it('rule 2: a PMT that selects an audio stream with another codec keeps the earlier samples of the result', () => {
			const stream = createStream()
				.tables([{ streamType: AAC, pid: AUDIO_PID }])
				.audio(T, [adts(13, 1), adts(13, 2), adts(60, 3).subarray(0, 30)])
				.pmt([{ streamType: MPEG1_AUDIO, pid: 0x103 }])
				.audio(T + 2 * AAC_FRAME, [mp3(1)], 0x103)
			const result = createTsDemuxer({ codecs: [aacCodec, mpegAudioCodec] }).flush(stream.bytes())

			deepEqual(
				result.tracks.map(track => [track.codec, track.pid, track.samples.length]),
				[
					['mp4a.40.2', AUDIO_PID, 2],
					['mp3', 0x103, 1],
				],
			)
			deepEqual(result.defects, [{ code: 'PARTIAL_FRAME_DROPPED', pid: AUDIO_PID }])
		})

		it('rule 2: a PMT that moves the video stream to another PID keeps the PES packet in progress', () => {
			const stream = createStream()
				.tables([{ streamType: H264, pid: VIDEO_PID }])
				.video(T, T, keyFrame(1))
				.video(T + FRAME, T + FRAME, deltaFrame(1))
				.pmt([{ streamType: H264, pid: 0x200 }])
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2), 0x200)
				.video(T + 3 * FRAME, T + 3 * FRAME, deltaFrame(3), 0x200)
			const result = demux(stream)

			deepEqual(times(result, 'video'), [
				[T, T, FRAME],
				[T + FRAME, T + FRAME, FRAME],
				[T + 2 * FRAME, T + 2 * FRAME, FRAME],
				[T + 3 * FRAME, T + 3 * FRAME, FRAME],
			])
			deepEqual(result.defects, [])
		})
	})

	describe('rule 3: a PMT after the first media packet', () => {
		it('rule 3: keeps the packets before the PAT and the PMT', () => {
			const stream = createStream()
				.video(T, T, keyFrame())
				.audio(T, [adts(13, 1), adts(13, 2)])
				.video(T + FRAME, T + FRAME, deltaFrame())
				.tables()
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame())
			const expected = createStream()
				.tables()
				.video(T, T, keyFrame())
				.audio(T, [adts(13, 1), adts(13, 2)])
				.video(T + FRAME, T + FRAME, deltaFrame())
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame())
			const result = demux(stream)

			equal(samplesOf(result, 'video').length, 3)
			equal(samplesOf(result, 'audio').length, 2)
			deepEqual(
				result.tracks.map(track => track.samples.map(plain)),
				demux(expected).tracks.map(track => track.samples.map(plain)),
			)
			deepEqual(result.defects, [])
		})

		it('rule 3: reads a PMT that comes before the PAT', () => {
			const stream = createStream()
				.video(T, T, keyFrame())
				.pmt()
				.video(T + FRAME, T + FRAME, deltaFrame())
				.pat()
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame())

			equal(samplesOf(demux(stream), 'video').length, 3)
		})

		it('rule 3: reads the queue after the last section of a queued PMT packet', () => {
			// The first packet of the PMT PID has the PMT of the program 1 and a section of the program 7.
			const first = concat([
				withPointer(buildPmt([{ streamType: H264, pid: VIDEO_PID }])),
				buildSection(0x02, [0xe1, 0x00, 0xf0, 0x00, AAC, 0xe1, 0x01, 0xf0, 0x00], true, { id: 7 }),
			])
			// A PMT with the version_number 1 moves the video stream. The section has two packets.
			const next = withPointer(
				buildPmt(
					[
						{ streamType: AAC, pid: AUDIO_PID, descriptors: new Array<number>(200).fill(0x55) },
						{ streamType: H264, pid: 0x200 },
					],
					true,
					{ version: 1 },
				),
			)
			const stream = createStream()
				.packet({ pid: PMT_PID, payload: first, unitStart: true })
				.packet({ pid: PMT_PID, payload: next.subarray(0, 184), unitStart: true })
				.pat()
				.packet({ pid: PMT_PID, payload: next.subarray(184) })
				.video(T, T, keyFrame(0), 0x200)
				.video(T, T, keyFrame(1))
			const result = demux(stream)

			deepEqual(result.defects, [])
			deepEqual(
				result.tracks.map(track => track.pid),
				[0x200],
			)
		})

		it('rule 3: reads the queue at the first PMT section of a packet with two PMT sections of the program', () => {
			// The first section has the video stream on the PID 0x100. The second section moves it to the PID 0x200.
			const sections = concat([
				withPointer(buildPmt([{ streamType: H264, pid: VIDEO_PID }])),
				buildPmt([{ streamType: H264, pid: 0x200 }], true, { version: 1 }),
			])
			// The PAT is before the PMT packet, directly after it, or after the last media packet.
			const build = (patPlace: number): Stream => {
				const stream = createStream()
					.video(T, T, keyFrame(0))
					.video(T + FRAME, T + FRAME, deltaFrame(1))

				if (patPlace === 0) {
					stream.pat()
				}
				stream.packet({ pid: PMT_PID, payload: sections, unitStart: true })
				if (patPlace === 1) {
					stream.pat()
				}
				stream
					.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2), 0x200)
					.video(T + 3 * FRAME, T + 3 * FRAME, deltaFrame(3), 0x200)
				if (patPlace === 2) {
					stream.pat()
				}
				return stream
			}

			// With the PAT after the PMT packet, that packet is in the queue. With the PAT at the end, the queue also has the packets after it.
			for (const patPlace of [0, 1, 2]) {
				const result = demux(build(patPlace))

				deepEqual(result.defects, [], `place ${patPlace}`)
				deepEqual(
					samplesOf(result, 'video').map(sample => sample.dts),
					[T, T + FRAME, T + 2 * FRAME, T + 3 * FRAME],
					`place ${patPlace}`,
				)
			}
		})

		it('rule 3: reads the queue at the first PMT section of a packet, and then waits after a PMT with no stream entry in that packet', () => {
			const sections = concat([
				withPointer(buildPmt([{ streamType: H264, pid: VIDEO_PID }])),
				buildPmt([], true, { version: 1 }),
			])
			const stream = createStream()
				.video(T, T, keyFrame(0))
				.video(T + FRAME, T + FRAME, deltaFrame(1))
				.pat()
				.packet({ pid: PMT_PID, payload: sections, unitStart: true })
			const demuxer = create()

			// The first PMT section reads the queue, so push returns the first sample.
			equal(samplesOf(demuxer.push(stream.bytes()), 'video').length, 1)
			throws(
				() => demuxer.flush(),
				(error: unknown) =>
					error instanceof TransmuxError && error.code === 'PROGRAM_TABLE_MISSING',
			)
		})

		it('rule 3: keeps the packets of an earlier push call', () => {
			const stream = createStream()
				.video(T, T, keyFrame())
				.video(T + FRAME, T + FRAME, deltaFrame())
			const mediaLength = stream.bytes().length
			stream.tables().video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame())
			const bytes = stream.bytes()
			const demuxer = create()
			const first = demuxer.push(bytes.slice(0, mediaLength))
			const rest = collect([demuxer.push(bytes.slice(mediaLength)), demuxer.flush()])

			deepEqual(first, { tracks: [], metadata: [], defects: [] })
			equal(samplesOf(rest, 'video').length, 3)
			deepEqual(rest.defects, [])
		})

		it('rule 3: throws PROGRAM_TABLE_MISSING for a segment with no PAT and no PMT', () => {
			const stream = createStream()
				.video(T, T, keyFrame())
				.video(T + FRAME, T + FRAME, deltaFrame())

			throws(
				() => demux(stream),
				(error: unknown) =>
					error instanceof TransmuxError && error.code === 'PROGRAM_TABLE_MISSING',
			)
		})
	})

	describe('rule 5: the state between calls', () => {
		it('rule 5: keeps a partial packet between calls', () => {
			const bytes = videoStream(3).bytes()
			const demuxer = create()
			const results = [
				demuxer.push(bytes.slice(0, 500)),
				demuxer.push(bytes.slice(500, 501)),
				demuxer.flush(bytes.slice(501)),
			]

			deepEqual(times(collect(results), 'video'), times(demux(videoStream(3)), 'video'))
		})

		it('rule 5: keeps a partial PES packet between calls', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(400, 1), adts(400, 2)])
			const demuxer = create()
			const bytes = stream.bytes()
			// The audio PES packet has 5 packets. The first call ends after its second packet.
			const first = demuxer.push(bytes.slice(0, 4 * 188))
			const second = demuxer.push(bytes.slice(4 * 188))

			equal(first.tracks.length, 0)
			equal(samplesOf(second, 'audio').length, 2)
			deepEqual(samplesOf(second, 'audio').map(plain), samplesOf(demux(stream), 'audio').map(plain))
		})

		it('rule 5: keeps a partial audio frame between calls', () => {
			const frame = adts(60, 2)
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1), frame.subarray(0, 30)])
				.audio(T + 2 * AAC_FRAME, [frame.subarray(30), adts(13, 3)])
			const demuxer = create()
			const bytes = stream.bytes()
			const first = demuxer.push(bytes.slice(0, 3 * 188))
			const second = demuxer.push(bytes.slice(3 * 188))

			deepEqual(times(first, 'audio'), [[T, T, 1024]])
			deepEqual(times(second, 'audio'), [
				[T + AAC_FRAME, T + AAC_FRAME, 1024],
				[T + 2 * AAC_FRAME, T + 2 * AAC_FRAME, 1024],
			])
			deepEqual(Array.from(samplesOf(second, 'audio')[0].units[0]), Array.from(frame.subarray(7)))
			deepEqual(second.defects, [])
		})

		it('rule 5: keeps the last parameter sets after flush', () => {
			const demuxer = create()
			const first = demuxer.flush(videoStream(2).bytes())
			const next = createStream()
				.tables()
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
				.video(T + 3 * FRAME, T + 3 * FRAME, deltaFrame(3))
			const second = demuxer.flush(next.bytes())

			equal(samplesOf(second, 'video').length, 2)
			deepEqual(second.defects, [])
			deepEqual(second.tracks[0].config, first.tracks[0].config)
			equal(second.tracks[0].codec, 'avc1.64000b')
		})

		it('rule 5: keeps the reference time for the rollover after flush', () => {
			const demuxer = create()
			demuxer.flush(videoStream(2, WRAP - 2 * FRAME).bytes())
			const second = demuxer.flush(videoStream(2, 0).bytes())

			deepEqual(times(second, 'video'), [
				[WRAP, WRAP, FRAME],
				[WRAP + FRAME, WRAP + FRAME, FRAME],
			])
		})
	})

	describe('rule 6: a partial audio frame at flush and at reset', () => {
		const frame = adts(60, 2)

		function firstSegment(): Stream {
			return createStream()
				.tables()
				.audio(T, [adts(13, 1), frame.subarray(0, 30)])
		}

		function secondSegment(): Stream {
			return createStream()
				.tables()
				.audio(T + 2 * AAC_FRAME, [frame.subarray(30), adts(13, 3)])
		}

		it('rule 6: flush leaves a partial audio frame, and the next flush completes it', () => {
			const demuxer = create()
			const first = demuxer.flush(firstSegment().bytes())
			const second = demuxer.flush(secondSegment().bytes())

			deepEqual(times(first, 'audio'), [[T, T, 1024]])
			deepEqual(first.defects, [])
			deepEqual(times(second, 'audio'), [
				[T + AAC_FRAME, T + AAC_FRAME, 1024],
				[T + 2 * AAC_FRAME, T + 2 * AAC_FRAME, 1024],
			])
			deepEqual(Array.from(samplesOf(second, 'audio')[0].units[0]), Array.from(frame.subarray(7)))
			deepEqual(second.defects, [])
		})

		it('rule 6: the next push completes the frame', () => {
			const demuxer = create()
			demuxer.flush(firstSegment().bytes())
			const second = demuxer.push(secondSegment().bytes())

			equal(samplesOf(second, 'audio').length, 2)
		})

		it('rule 6: flush copies the partial frame, so a change of the input after flush has no effect', () => {
			const demuxer = create()
			const input = firstSegment().bytes()
			const first = demuxer.flush(input)
			const firstUnit = Array.from(samplesOf(first, 'audio')[0].units[0])
			input.fill(0xff)
			const second = demuxer.flush(secondSegment().bytes())

			deepEqual(Array.from(samplesOf(second, 'audio')[0].units[0]), Array.from(frame.subarray(7)))
			// The samples of the first result are views over a buffer of the demuxer.
			deepEqual(Array.from(samplesOf(first, 'audio')[0].units[0]), firstUnit)
		})

		it('rule 6: flush copies the partial frame, so a change of a result has no effect', () => {
			const demuxer = create()
			const first = demuxer.flush(firstSegment().bytes())
			const unit = samplesOf(first, 'audio')[0].units[0]
			new Uint8Array(unit.buffer).fill(0xff)
			const second = demuxer.flush(secondSegment().bytes())

			deepEqual(Array.from(samplesOf(second, 'audio')[0].units[0]), Array.from(frame.subarray(7)))
		})

		it('rule 6: reset removes the frame and reports PARTIAL_FRAME_DROPPED in the next result', () => {
			const demuxer = create()
			demuxer.flush(firstSegment().bytes())
			demuxer.reset()
			const next = demuxer.flush(
				createStream()
					.tables()
					.audio(T, [adts(13, 4), adts(13, 5)])
					.bytes(),
			)
			const later = demuxer.flush(
				createStream()
					.tables()
					.audio(T + 2 * AAC_FRAME, [adts(13, 6)])
					.bytes(),
			)

			deepEqual(next.defects, [{ code: 'PARTIAL_FRAME_DROPPED', pid: AUDIO_PID }])
			equal(samplesOf(next, 'audio').length, 2)
			deepEqual(later.defects, [])
		})

		it('rule 6: a flush with no byte is the next result, so it reports PARTIAL_FRAME_DROPPED', () => {
			const demuxer = create()
			demuxer.flush(firstSegment().bytes())
			demuxer.reset()

			deepEqual(demuxer.flush(), {
				tracks: [],
				metadata: [],
				defects: [{ code: 'PARTIAL_FRAME_DROPPED', pid: AUDIO_PID }],
			})
			deepEqual(demuxer.flush(), { tracks: [], metadata: [], defects: [] })
		})

		it('rule 6: a flush with no byte leaves the partial audio frame in the state', () => {
			const demuxer = create()
			demuxer.flush(firstSegment().bytes())

			deepEqual(demuxer.flush(), { tracks: [], metadata: [], defects: [] })
			deepEqual(demuxer.flush(new Uint8Array(0)), { tracks: [], metadata: [], defects: [] })

			const next = demuxer.flush(secondSegment().bytes())
			const reference = create()
			reference.flush(firstSegment().bytes())

			deepEqual(
				samplesOf(next, 'audio').map(plain),
				samplesOf(reference.flush(secondSegment().bytes()), 'audio').map(plain),
			)
			deepEqual(next.defects, [])
		})

		it('rule 6: reset reports no defect if the state has no partial frame', () => {
			const demuxer = create()
			demuxer.flush(
				createStream()
					.tables()
					.audio(T, [adts(13, 4), adts(13, 5)])
					.bytes(),
			)
			demuxer.reset()

			deepEqual(demuxer.flush(createStream().tables().audio(T, [adts()]).bytes()).defects, [])
		})
	})

	describe('rule 7: the rollover extension', () => {
		it('rule 7: adds 2^33 to a timestamp after the rollover', () => {
			const stream = createStream().tables()
			const raw = [WRAP - 2 * FRAME, WRAP - FRAME, 0, FRAME]
			raw.forEach((time, i) => stream.video(time, time, i === 0 ? keyFrame(i) : deltaFrame(i)))

			deepEqual(
				samplesOf(demux(stream), 'video').map(sample => sample.dts),
				[WRAP - 2 * FRAME, WRAP - FRAME, WRAP, WRAP + FRAME],
			)
		})

		it('rule 7: subtracts 2^33 from a PTS before the rollover that follows a DTS after it', () => {
			// The stream starts just after a rollover. The PTS of an earlier picture in display order is before it.
			const stream = createStream()
				.tables()
				.video(2 * FRAME, 0, keyFrame())
				.video(WRAP - FRAME, FRAME, deltaFrame())
			const result = demux(stream)

			deepEqual(
				samplesOf(result, 'video').map(sample => [sample.pts, sample.dts]),
				[
					[2 * FRAME, 0],
					[-FRAME, FRAME],
				],
			)
			deepEqual(codesOf(result), ['PTS_BEFORE_DTS'])
		})

		it('rule 7: extends the PTS and the DTS of an ffmpeg file with a rollover', () => {
			const result = createTsDemuxer({ codecs: [avcCodec, aacCodec] }).flush(
				loadFixture('rollover.mpegts'),
			)
			const video = samplesOf(result, 'video')
			const audio = samplesOf(result, 'audio')

			equal(video.length, 25)
			ok(video[0].dts < WRAP)
			ok(video[video.length - 1].dts > WRAP)
			video.forEach((sample, i) => {
				equal(sample.dts, video[0].dts + i * FRAME)
				ok(sample.pts >= sample.dts)
				ok(sample.pts - sample.dts <= 4 * FRAME)
			})
			ok(audio[0].pts < WRAP)
			audio.forEach((sample, i) => equal(sample.pts, audio[0].pts + i * AAC_FRAME))
			ok(audio[audio.length - 1].pts > WRAP)
			deepEqual(result.defects, [])
		})

		it('rule 7: uses expectedTime of reset in place of the previous timestamp', () => {
			const demuxer = create()
			demuxer.reset(WRAP + 50)
			const first = demuxer.flush(videoStream(2, 100).bytes())

			deepEqual(times(first, 'video'), [
				[WRAP + 100, WRAP + 100, FRAME],
				[WRAP + 100 + FRAME, WRAP + 100 + FRAME, FRAME],
			])

			demuxer.reset(3 * WRAP - 1000)
			deepEqual(times(demuxer.flush(videoStream(1, 100).bytes()), 'video'), [
				[3 * WRAP + 100, 3 * WRAP + 100, 0],
			])
		})

		it('rule 7: uses expectedTime for each stream', () => {
			const demuxer = create()
			demuxer.reset(WRAP)
			const stream = createStream()
				.tables([
					...[
						{ streamType: H264, pid: VIDEO_PID },
						{ streamType: AAC, pid: AUDIO_PID },
					],
					{ streamType: ID3, pid: ID3_PID },
				])
				.video(100, 100, keyFrame())
				.audio(200, [adts()])
				.id3(300, new Uint8Array([0x49, 0x44, 0x33]))
			const result = demuxer.flush(stream.bytes())

			equal(samplesOf(result, 'video')[0].pts, WRAP + 100)
			equal(samplesOf(result, 'audio')[0].pts, WRAP + 200)
			equal(result.metadata[0].pts, WRAP + 300)
		})

		it('rule 7: can extend the first timestamp below 0', () => {
			const demuxer = create()
			demuxer.reset(0)

			deepEqual(times(demuxer.flush(videoStream(1, WRAP - 100).bytes()), 'video'), [
				[-100, -100, 0],
			])
		})

		it('rule 7: leaves the first timestamp as it is after reset with no argument', () => {
			const demuxer = create()
			demuxer.flush(videoStream(2, 100).bytes())
			demuxer.reset()

			deepEqual(times(demuxer.flush(videoStream(1, WRAP - 100).bytes()), 'video'), [
				[WRAP - 100, WRAP - 100, 0],
			])
		})

		it('rule 7: changes no timestamp for a difference of exactly 2^32', () => {
			const tables = [
				{ streamType: AAC, pid: AUDIO_PID },
				{ streamType: ID3, pid: ID3_PID },
			]
			const data = new Uint8Array([0x49, 0x44, 0x33])
			const exact = create()
			exact.reset(0)
			const more = create()
			more.reset(0)

			equal(
				exact.flush(
					createStream()
						.tables(tables)
						.audio(0, [adts()])
						.id3(2 ** 32, data)
						.bytes(),
				).metadata[0].pts,
				2 ** 32,
			)
			equal(
				more.flush(
					createStream()
						.tables(tables)
						.audio(0, [adts()])
						.id3(2 ** 32 + 1, data)
						.bytes(),
				).metadata[0].pts,
				2 ** 32 + 1 - WRAP,
			)
		})
	})

	describe('rule 9: the duration and the time of an audio sample', () => {
		it('rule 9: an AAC sample has the duration 1024, and the timescale is the sample rate', () => {
			const result = demux(
				createStream()
					.tables()
					.audio(T, [adts(13, 1), adts(20, 2)]),
			)
			const [audio] = result.tracks

			equal(audio.timescale, 48000)
			deepEqual(
				audio.samples.map(sample => sample.duration),
				[1024, 1024],
			)
		})

		it('rule 9: the time of a sample is the first PTS plus the durations of the earlier samples', () => {
			// The second PES packet is 100 units late. That is less than one frame, so no defect.
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1), adts(13, 2)])
				.audio(T + 2 * AAC_FRAME + 100, [adts(13, 3), adts(13, 4)])
			const result = demux(stream)

			deepEqual(
				samplesOf(result, 'audio').map(sample => sample.pts),
				[T, T + AAC_FRAME, T + 2 * AAC_FRAME, T + 3 * AAC_FRAME],
			)
			ok(samplesOf(result, 'audio').every(sample => sample.dts === sample.pts))
			deepEqual(result.defects, [])
		})

		it('rule 9: the first sample of each result has the time of its PES header', () => {
			const demuxer = create()
			const first = demuxer.flush(
				createStream()
					.tables()
					.audio(T, [adts(13, 1), adts(13, 2)])
					.bytes(),
			)
			const second = demuxer.flush(
				createStream()
					.tables()
					.audio(T + 2 * AAC_FRAME + 100, [adts(13, 3), adts(13, 4)])
					.bytes(),
			)

			deepEqual(
				samplesOf(first, 'audio').map(sample => sample.pts),
				[T, T + AAC_FRAME],
			)
			deepEqual(
				samplesOf(second, 'audio').map(sample => sample.pts),
				[T + 2 * AAC_FRAME + 100, T + 3 * AAC_FRAME + 100],
			)
		})

		it('rule 9: a sample time at 44.1 kHz can have a fraction of a 90 kHz unit', () => {
			const frames = [1, 2, 3].map(seed => adts(13, seed, { index: 4 }))
			const [audio] = demux(createStream().tables().audio(T, frames)).tracks
			const duration = (1024 * 90000) / 44100

			equal(audio.timescale, 44100)
			deepEqual(
				audio.samples.map(sample => sample.pts),
				[T, T + duration, T + duration + duration],
			)
		})
	})

	describe('rules 10 and 11: the duration of a video sample', () => {
		function build(): Stream {
			return createStream()
				.tables()
				.video(T, T, keyFrame(0))
				.video(T + FRAME, T + FRAME, deltaFrame(1))
				.video(T + 2 * FRAME + 1800, T + 2 * FRAME + 1800, deltaFrame(2))
		}

		it('rule 10: the duration is the DTS of the next sample minus the DTS of the sample', () => {
			deepEqual(
				samplesOf(demux(build()), 'video')
					.map(sample => sample.duration)
					.slice(0, 2),
				[FRAME, FRAME + 1800],
			)
		})

		it('rule 10: the duration uses the DTS and not the PTS', () => {
			const stream = createStream()
				.tables()
				.video(T + 2 * FRAME, T, keyFrame(0))
				.video(T + 5 * FRAME, T + FRAME, deltaFrame(1))
				.video(T + 3 * FRAME, T + 2 * FRAME, deltaFrame(2))

			deepEqual(times(demux(stream), 'video'), [
				[T + 2 * FRAME, T, FRAME],
				[T + 5 * FRAME, T + FRAME, FRAME],
				[T + 3 * FRAME, T + 2 * FRAME, FRAME],
			])
		})

		it('rule 10: push keeps the last video sample until the next sample arrives', () => {
			const demuxer = create()
			const pushed = demuxer.push(build().bytes())
			const flushed = demuxer.flush()

			// The third PES packet has no end yet, so the second sample has no next DTS.
			deepEqual(times(pushed, 'video'), [[T, T, FRAME]])
			deepEqual(times(flushed, 'video'), [
				[T + FRAME, T + FRAME, FRAME + 1800],
				[T + 2 * FRAME + 1800, T + 2 * FRAME + 1800, FRAME + 1800],
			])
		})

		it('rule 11: at flush, the last video sample takes the duration of the sample before it', () => {
			const samples = samplesOf(demux(build()), 'video')

			equal(samples.length, 3)
			equal(samples[2].duration, samples[1].duration)
			equal(samples[2].duration, FRAME + 1800)
		})

		it('rule 11: the sample before the last sample can be in an earlier result', () => {
			const demuxer = create()
			demuxer.flush(build().bytes())
			const next = createStream()
				.tables()
				.video(T + 4 * FRAME, T + 4 * FRAME, deltaFrame(4))

			deepEqual(times(demuxer.flush(next.bytes()), 'video'), [
				[T + 4 * FRAME, T + 4 * FRAME, FRAME + 1800],
			])
		})

		it('rule 11: a stream with one video sample since reset has no sample before it, and the duration is 0', () => {
			deepEqual(times(demux(videoStream(1)), 'video'), [[T, T, 0]])
		})
	})

	describe('rule 12: a PTS before its DTS', () => {
		it('rule 12: keeps a PTS before its DTS in the sample', () => {
			const stream = createStream()
				.tables()
				.video(T, T, keyFrame(0))
				.video(T + FRAME - 900, T + FRAME, deltaFrame(1))
			const result = demux(stream)

			deepEqual(
				samplesOf(result, 'video').map(sample => [sample.pts, sample.dts]),
				[
					[T, T],
					[T + FRAME - 900, T + FRAME],
				],
			)
			deepEqual(result.defects, [{ code: 'PTS_BEFORE_DTS', pid: VIDEO_PID, time: T + FRAME - 900 }])
		})
	})

	describe('rule 19: synchronous functions', () => {
		it('rule 19: push, flush, and reset return in the same task', () => {
			const demuxer = create()
			const bytes = videoStream(3).bytes()
			const pushed = demuxer.push(bytes.slice(0, 1000))
			const flushed = demuxer.flush(bytes.slice(1000))

			ok(Array.isArray(pushed.tracks))
			equal(samplesOf(collect([pushed, flushed]), 'video').length, 3)
			equal(demuxer.reset(), undefined)
		})

		it('rule 19: a caller can limit one task with chunks', () => {
			const demuxer = create()
			const results = chunksOf(videoStream(20).bytes(), 376).map(chunk => demuxer.push(chunk))

			ok(results.filter(result => result.tracks.length > 0).length > 5)
		})
	})

	describe('rules 20 and 21: where a video sample starts', () => {
		it('rule 20: a video sample starts at each access unit delimiter', () => {
			// The first access unit has two PES packets. The second PES packet has no delimiter.
			const second = nonIdr(16, 9)
			const stream = createStream()
				.tables()
				.video(T, T, keyFrame(0))
				.video(T + 500, T + 500, [second])
				.video(T + FRAME, T + FRAME, deltaFrame(1))
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
			const samples = samplesOf(demux(stream), 'video')

			equal(samples.length, 3)
			deepEqual(
				samples[0].units.map(unit => unit[0] & 0x1f),
				[9, 7, 8, 5, 1],
			)
			deepEqual(Array.from(samples[0].units[4]), Array.from(second))
			deepEqual(
				samples[1].units.map(unit => unit[0] & 0x1f),
				[9, 1],
			)
		})

		it('rule 21: a sample has the PTS and the DTS of the PES packet in which the sample starts', () => {
			const stream = createStream()
				.tables()
				.video(T + FRAME, T, keyFrame(0))
				.video(T + 500, T + 500, [nonIdr(16, 9)])
				.video(T + 2 * FRAME, T + FRAME, deltaFrame(1))

			deepEqual(times(demux(stream), 'video'), [
				[T + FRAME, T, FRAME],
				[T + 2 * FRAME, T + FRAME, FRAME],
			])
		})

		it('rule 20: with no access unit delimiter, a video sample starts at each PES packet', () => {
			const stream = createStream()
				.tables()
				.video(T, T, [SPS, PPS, idr(24, 0), idr(24, 1)])
				.video(T + FRAME, T + FRAME, [nonIdr(16, 1), nonIdr(16, 2)])
				.video(T + 2 * FRAME, T + 2 * FRAME, [nonIdr(16, 3)])
			const result = demux(stream)
			const samples = samplesOf(result, 'video')

			deepEqual(times(result, 'video'), [
				[T, T, FRAME],
				[T + FRAME, T + FRAME, FRAME],
				[T + 2 * FRAME, T + 2 * FRAME, FRAME],
			])
			deepEqual(
				samples.map(sample => sample.units.map(unit => unit[0] & 0x1f)),
				[[7, 8, 5, 5], [1, 1], [1]],
			)
			deepEqual(
				samples.map(sample => sample.sync),
				[true, false, false],
			)
		})

		it('rule 20: the rule for PES packets ends at the first access unit delimiter', () => {
			const stream = createStream()
				.tables()
				.video(T, T, [SPS, PPS, idr(24, 0)])
				.video(T + FRAME, T + FRAME, [nonIdr(16, 1)])
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
				.video(T + 2 * FRAME + 500, T + 2 * FRAME + 500, [nonIdr(16, 3)])
				.video(T + 3 * FRAME, T + 3 * FRAME, deltaFrame(4))
			const samples = samplesOf(demux(stream), 'video')

			deepEqual(
				samples.map(sample => sample.units.map(unit => unit[0] & 0x1f)),
				[[7, 8, 5], [1], [9, 1, 1], [9, 1]],
			)
		})

		it('rule 20: reset removes the fact that the stream has an access unit delimiter', () => {
			const demuxer = create()
			demuxer.flush(videoStream(2).bytes())
			demuxer.reset()
			const stream = createStream()
				.tables()
				.video(T, T, [SPS, PPS, idr(24, 0)])
				.video(T + FRAME, T + FRAME, [nonIdr(16, 1)])

			equal(samplesOf(demuxer.flush(stream.bytes()), 'video').length, 2)
		})

		it('rule 20: flush removes the fact that the stream has an access unit delimiter', () => {
			const demuxer = create()
			demuxer.flush(videoStream(2).bytes())
			const stream = createStream()
				.tables()
				.video(T + 2 * FRAME, T + 2 * FRAME, [SPS, PPS, idr(24, 0)])
				.video(T + 3 * FRAME, T + 3 * FRAME, [nonIdr(16, 1)])
			const result = demuxer.flush(stream.bytes())

			deepEqual(result.defects, [])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.units.map(unit => unit[0] & 0x1f)),
				[[7, 8, 5], [1]],
			)
		})

		it('rule 20: push keeps the fact that the stream has an access unit delimiter', () => {
			const demuxer = create()
			const first = createStream().tables().video(T, T, keyFrame(0))
			const second = createStream().video(T + FRAME, T + FRAME, [nonIdr(16, 1)])
			const result = collect([demuxer.push(first.bytes()), demuxer.flush(second.bytes())])

			deepEqual(
				samplesOf(result, 'video').map(sample => sample.units.length),
				[5],
			)
		})

		it('rule 20: after a delimiter of the same input, a PES packet with no delimiter starts no sample', () => {
			const demuxer = create()
			demuxer.flush(videoStream(2).bytes())
			const stream = createStream()
				.tables()
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
				.video(T + 3 * FRAME, T + 3 * FRAME, [nonIdr(16, 3)])

			deepEqual(
				samplesOf(demuxer.flush(stream.bytes()), 'video').map(sample => sample.units.length),
				[3],
			)
		})

		it('rule 20: a NAL unit that continues in the next PES packet stays one NAL unit', () => {
			const slice = idr(600, 3)
			const first = concat([
				new Uint8Array([0, 0, 0, 1]),
				AUD,
				new Uint8Array([0, 0, 0, 1]),
				SPS,
				new Uint8Array([0, 0, 0, 1]),
				PPS,
				new Uint8Array([0, 0, 0, 1]),
				slice.subarray(0, 200),
			])
			const stream = createStream().tables()
			const pes = (pts: number | undefined, payload: Uint8Array): void => {
				stream.pes(VIDEO_PID, buildPes(0xe0, payload, { pts, bounded: false }))
			}
			pes(T, first)
			pes(undefined, slice.subarray(200, 400))
			pes(undefined, slice.subarray(400))
			stream.video(T + FRAME, T + FRAME, deltaFrame(1))
			const result = demux(stream)
			const samples = samplesOf(result, 'video')

			equal(samples.length, 2)
			deepEqual(
				samples[0].units.map(unit => unit.length),
				[2, SPS.length, PPS.length, 600],
			)
			deepEqual(Array.from(samples[0].units[3]), Array.from(slice))
			deepEqual(result.defects, [])
		})

		it('rule 21: a sample that starts after the end of a NAL unit over three PES packets has the timestamps of its PES packet', () => {
			const slice = idr(600, 3)
			const code = new Uint8Array([0, 0, 0, 1])
			const stream = createStream().tables()
			const pes = (pts: number | undefined, payload: Uint8Array): void => {
				stream.pes(VIDEO_PID, buildPes(0xe0, payload, { pts, bounded: false }))
			}
			pes(T, concat([code, AUD, code, SPS, code, PPS, code, slice.subarray(0, 200)]))
			pes(undefined, slice.subarray(200, 400))
			pes(T + FRAME, concat([slice.subarray(400), code, AUD, code, nonIdr(16, 1)]))
			stream.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
			const result = demux(stream)

			deepEqual(times(result, 'video'), [
				[T, T, FRAME],
				[T + FRAME, T + FRAME, FRAME],
				[T + 2 * FRAME, T + 2 * FRAME, FRAME],
			])
			deepEqual(Array.from(samplesOf(result, 'video')[0].units[3]), Array.from(slice))
			deepEqual(result.defects, [])
		})

		it('rule 21: the bytes before a PES packet that is absent stay in the NAL unit in progress, as at flush', () => {
			const slice = idr(600, 3)
			const startCode = new Uint8Array([0, 0, 0, 1])
			// The slice starts in the first PES packet. With 2 parts, a PES packet with no start code continues it.
			const build = (parts: number): Stream => {
				const stream = createStream().tables()
				stream.pes(
					VIDEO_PID,
					buildPes(
						0xe0,
						concat([
							startCode,
							AUD,
							startCode,
							SPS,
							startCode,
							PPS,
							startCode,
							slice.subarray(0, 200),
						]),
						{ pts: T, bounded: false },
					),
				)
				if (parts > 1) {
					stream.pes(VIDEO_PID, buildPes(0xe0, slice.subarray(200, 400), { bounded: false }))
				}
				return stream
			}
			// The PTS_DTS_flags 01.
			const invalid = buildPes(0xe0, slice.subarray(400), { pts: T + 500, bounded: false })
			invalid[7] = 0x40
			// A PES_packet_length that states more bytes than the one packet has.
			const cut = buildPes(0xe0, slice.subarray(400), { pts: T + 500 }).subarray(0, 184)
			const cases: [Uint8Array, string][] = [
				[invalid, 'INVALID_PES_PACKET'],
				[cut, 'PARTIAL_PES_PACKET'],
			]

			for (const [absent, code] of cases) {
				for (const parts of [1, 2]) {
					const result = demux(
						build(parts)
							.pes(VIDEO_PID, absent)
							.video(T + FRAME, T + FRAME, deltaFrame(1)),
					)

					deepEqual(
						Array.from(samplesOf(result, 'video')[0].units[3]),
						Array.from(slice.subarray(0, parts * 200)),
					)
					deepEqual(result.defects, [{ code, pid: VIDEO_PID }])
					deepEqual(times(result, 'video'), [
						[T, T, FRAME],
						[T + FRAME, T + FRAME, FRAME],
					])
				}
			}

			deepEqual(
				Array.from(samplesOf(demux(build(2)), 'video')[0].units[3]),
				Array.from(slice.subarray(0, 400)),
			)
		})

		it('rule 21: a start code at the end of a PES payload starts a NAL unit, also after bytes of no NAL unit', () => {
			const startCode = new Uint8Array([0, 0, 0, 1])
			const slice = nonIdr(16, 5)
			// No NAL unit is in progress after a PES packet that is absent.
			const absent = buildPes(0xe0, new Uint8Array(8).fill(0x33), { pts: T + 100, bounded: false })
			absent[7] = 0x40
			const after = createStream()
				.tables()
				.video(T, T, keyFrame(0))
				.pes(VIDEO_PID, absent)
				.pes(
					VIDEO_PID,
					buildPes(0xe0, new Uint8Array([0xaa, 0xbb, 0, 0, 1]), { pts: T + 200, bounded: false }),
				)
				.pes(VIDEO_PID, buildPes(0xe0, slice, { pts: T + 300, bounded: false }))
				.video(T + FRAME, T + FRAME, deltaFrame(1))
			const result = demux(after)

			// The stream has delimiters, so the slice joins the open sample.
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.units.map(unit => unit.length)),
				[
					[2, SPS.length, PPS.length, 24, 16],
					[2, 16],
				],
			)
			deepEqual(Array.from(samplesOf(result, 'video')[0].units[4]), Array.from(slice))
			deepEqual(result.defects, [{ code: 'INVALID_PES_PACKET', pid: VIDEO_PID }])

			// No NAL unit is in progress at the start of the input. The delimiter has the timestamps of its own PES packet.
			const first = createStream()
				.tables()
				.pes(
					VIDEO_PID,
					buildPes(0xe0, new Uint8Array([0xaa, 0, 0, 1]), { pts: T - 100, bounded: false }),
				)
				.pes(
					VIDEO_PID,
					buildPes(0xe0, concat([AUD, startCode, SPS, startCode, PPS, startCode, idr(24, 1)]), {
						pts: T,
						bounded: false,
					}),
				)
				.video(T + FRAME, T + FRAME, deltaFrame(1))
			const start = demux(first)

			deepEqual(start.defects, [])
			deepEqual(times(start, 'video'), [
				[T, T, FRAME],
				[T + FRAME, T + FRAME, FRAME],
			])
			deepEqual(
				samplesOf(start, 'video')[0].units.map(unit => unit.length),
				[2, SPS.length, PPS.length, 24],
			)
		})

		describe('rule 21: a start code in two PES payloads, with no NAL unit in progress', () => {
			const slice = nonIdr(16, 5)
			const tail = concat([new Uint8Array([1]), slice])
			const withSlice = [
				[2, SPS.length, PPS.length, 24, 16],
				[2, 16],
			]
			const withoutSlice = [
				[2, SPS.length, PPS.length, 24],
				[2, 16],
			]
			const invalid = { code: 'INVALID_PES_PACKET', pid: VIDEO_PID }

			function absentPes(): Uint8Array {
				const pes = buildPes(0xe0, new Uint8Array(8).fill(0x33), { pts: T + 100, bounded: false })
				pes[7] = 0x40
				return pes
			}

			function payloadPes(payload: Uint8Array | number[], pts = T + 200): Uint8Array {
				return buildPes(0xe0, new Uint8Array(payload), { pts, bounded: false })
			}

			// A key frame, a PES packet that is absent, the payloads, and a delta frame.
			// No NAL unit is in progress after the PES packet that is absent. `undefined` is one more PES packet that is absent.
			function run(payloads: (Uint8Array | number[] | undefined)[]): DemuxResult {
				const stream = createStream().tables().video(T, T, keyFrame(0)).pes(VIDEO_PID, absentPes())
				for (const payload of payloads) {
					stream.pes(VIDEO_PID, payload ? payloadPes(payload) : absentPes())
				}
				return demux(stream.video(T + FRAME, T + FRAME, deltaFrame(1)))
			}

			function lengths(result: DemuxResult): number[][] {
				return samplesOf(result, 'video').map(sample => sample.units.map(unit => unit.length))
			}

			it('rule 21: a start code in two PES payloads starts a NAL unit, also with no NAL unit in progress', () => {
				const cases = [
					[[0xaa, 0, 0], tail],
					[[0xaa, 0], concat([new Uint8Array([0]), tail])],
					[[0xaa, 0], [0], tail],
					[[0xaa, 0, 0], [], tail],
					[[0xaa, 0, 0, 0], tail],
					[[0], [0], [0], tail],
					// The NAL unit continues in one more payload.
					[[0xaa, 0, 0], tail.subarray(0, 9), tail.subarray(9)],
				]

				for (const payloads of cases) {
					const result = run(payloads)

					// The stream has delimiters, so the slice joins the open sample.
					deepEqual(lengths(result), withSlice)
					deepEqual(Array.from(samplesOf(result, 'video')[0].units[4]), Array.from(slice))
					deepEqual(result.defects, [invalid])
				}

				// No NAL unit is in progress at the start of the input. The delimiter has the timestamps of its own PES packet.
				const code = new Uint8Array([0, 0, 0, 1])
				const first = createStream()
					.tables()
					.pes(VIDEO_PID, payloadPes([0xaa, 0, 0], T - 100))
					.pes(
						VIDEO_PID,
						payloadPes(
							concat([new Uint8Array([1]), AUD, code, SPS, code, PPS, code, idr(24, 1)]),
							T,
						),
					)
					.video(T + FRAME, T + FRAME, deltaFrame(1))
				const start = demux(first)

				deepEqual(start.defects, [])
				deepEqual(times(start, 'video'), [
					[T, T, FRAME],
					[T + FRAME, T + FRAME, FRAME],
				])
				deepEqual(lengths(start), [
					[2, SPS.length, PPS.length, 24],
					[2, 16],
				])
			})

			it('rule 21: the zero bytes at the end of a PES payload with no NAL unit change no stream with no start code in two payloads', () => {
				const whole = concat([new Uint8Array([0, 0]), tail])
				const later = concat([new Uint8Array([0xbb]), whole])
				const cases = [
					// The next payload has its own start code.
					{ zeros: [[0xaa, 0, 0], whole], none: [[0xaa], whole], units: withSlice },
					{ zeros: [[0xaa, 0, 0], later], none: [[0xaa], later], units: withSlice },
					{ zeros: [[0xaa, 0], later], none: [[0xaa], later], units: withSlice },
					// The bytes of the two payloads are no start code.
					{
						zeros: [
							[0xaa, 0, 0],
							[2, 3],
						],
						none: [[0xaa], [2, 3]],
						units: withoutSlice,
					},
					{ zeros: [[0xaa, 0], tail], none: [[0xaa], tail], units: withoutSlice },
					{
						zeros: [[0xaa, 0, 0], concat([new Uint8Array([3]), tail])],
						none: [[0xaa], concat([new Uint8Array([3]), tail])],
						units: withoutSlice,
					},
					{ zeros: [[0xaa, 0, 0]], none: [[0xaa]], units: withoutSlice },
				]

				for (const { zeros, none, units } of cases) {
					const result = run(zeros)

					deepEqual(lengths(result), units)
					deepEqual(result, run(none))
				}
			})

			it('rule 21: a PES packet that is absent, flush, and reset remove the zero bytes at the end of a PES payload with no NAL unit', () => {
				const absent = run([[0xaa, 0, 0], undefined, tail])

				deepEqual(lengths(absent), withoutSlice)
				deepEqual(absent.defects, [invalid, invalid])

				// The second segment has no delimiter before the slice, so a slice that is a NAL unit starts a sample.
				const second = createStream()
					.tables()
					.pes(VIDEO_PID, payloadPes(tail, T + FRAME))
					.video(T + 2 * FRAME, T + 2 * FRAME, keyFrame(2))
					.bytes()
				const flushed = create()

				flushed.flush(
					createStream()
						.tables()
						.video(T, T, keyFrame(0))
						.pes(VIDEO_PID, absentPes())
						.pes(VIDEO_PID, payloadPes([0xaa, 0, 0]))
						.bytes(),
				)
				deepEqual(times(flushed.flush(second), 'video'), [[T + 2 * FRAME, T + 2 * FRAME, 0]])

				// A PES packet with a PES_packet_length is complete before `reset`.
				const cleared = create()

				cleared.push(
					createStream()
						.tables()
						.pes(VIDEO_PID, buildPes(0xe0, new Uint8Array([0xaa, 0, 0]), { pts: T }))
						.bytes(),
				)
				cleared.reset()
				deepEqual(times(cleared.flush(second), 'video'), [[T + 2 * FRAME, T + 2 * FRAME, 0]])
			})
		})

		it('rule 21: a NAL unit after a start code at the end of the previous PES packet has the timestamps of its own PES packet', () => {
			const code = new Uint8Array([0, 0, 0, 1])
			const stream = createStream().tables()
			const pes = (pts: number, payload: Uint8Array): void => {
				stream.pes(VIDEO_PID, buildPes(0xe0, payload, { pts, bounded: false }))
			}
			pes(T, concat([code, AUD, code, SPS, code, PPS, code, idr(24, 1), code]))
			pes(T + FRAME, concat([AUD, code, nonIdr(16, 1), new Uint8Array([0, 0])]))
			pes(T + 2 * FRAME, concat([new Uint8Array([1]), AUD, code, nonIdr(16, 2)]))
			const result = demux(stream)

			deepEqual(times(result, 'video'), [
				[T, T, FRAME],
				[T + FRAME, T + FRAME, FRAME],
				[T + 2 * FRAME, T + 2 * FRAME, FRAME],
			])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.units.map(unit => unit.length)),
				[
					[2, SPS.length, PPS.length, 24],
					[2, 16],
					[2, 16],
				],
			)
			deepEqual(result.defects, [])
		})
	})

	describe('rule 22: the pixel aspect ratio of the SPS', () => {
		it('rule 22: reads a ratio of 110:109', () => {
			const stream = createStream().tables().video(T, T, [AUD, SPS_BASELINE, PPS_BASELINE, idr()])
			const [video] = demux(stream).tracks

			equal(video.hSpacing, 110)
			equal(video.vSpacing, 109)
			equal(video.width, 256)
			equal(video.height, 110)
		})

		it('rule 22: reads a ratio of 1:1', () => {
			const [video] = demux(videoStream(1)).tracks

			equal(video.hSpacing, 1)
			equal(video.vSpacing, 1)
		})

		it('rule 22: has no ratio if the SPS states none', () => {
			const sps = buildSps({
				profileIdc: 66,
				levelIdc: 30,
				picWidthInMbsMinus1: 19,
				picHeightInMapUnitsMinus1: 14,
			})
			const [video] = demux(createStream().tables().video(T, T, [AUD, sps, PPS, idr()])).tracks

			equal(video.width, 320)
			equal(video.height, 240)
			equal('hSpacing' in video, false)
			equal('vSpacing' in video, false)
		})
	})

	describe('rule 23: input buffers', () => {
		it('rule 23: after flush returns, the state has no view over an input buffer', () => {
			const frame = adts(60, 2)
			const first = createStream()
				.tables()
				.video(T, T, keyFrame(0))
				.audio(T, [adts(13, 1), frame.subarray(0, 30)])
				.video(T + FRAME, T + FRAME, deltaFrame(1))
			const second = createStream()
				.tables()
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
				.audio(T + 2 * AAC_FRAME, [frame.subarray(30), adts(13, 3)])
			const firstBytes = first.bytes()
			const secondBytes = second.bytes()
			// The first push ends inside a packet. The first input ends inside an audio frame.
			const inputs = [firstBytes.slice(0, 700), firstBytes.slice(700), secondBytes]

			const reference = create()
			const expected = [
				collect([reference.push(inputs[0].slice()), reference.flush(inputs[1].slice())]),
				reference.flush(inputs[2].slice()),
			]

			const demuxer = create()
			const one = collect([demuxer.push(inputs[0]), demuxer.flush(inputs[1])])
			const kept = one.tracks.map(track => track.samples.map(plain))
			inputs[0].fill(0xff)
			inputs[1].fill(0xff)
			const two = demuxer.flush(inputs[2])

			deepEqual(
				two.tracks.map(track => track.samples.map(plain)),
				expected[1].tracks.map(track => track.samples.map(plain)),
			)
			deepEqual(two.defects, expected[1].defects)
			deepEqual(
				kept,
				expected[0].tracks.map(track => track.samples.map(plain)),
			)
			// The samples of a result are views over buffers of the demuxer, so the change of the inputs does not reach them.
			deepEqual(
				one.tracks.map(track => track.samples.map(plain)),
				kept,
			)
		})

		it('rule 23: reset removes each view over an input buffer', () => {
			const demuxer = create()
			const input = videoStream(3).bytes().slice(0, 700)
			demuxer.push(input)
			demuxer.reset()
			input.fill(0xff)

			deepEqual(
				times(demuxer.flush(videoStream(2).bytes()), 'video'),
				times(demux(videoStream(2)), 'video'),
			)
		})
	})

	describe('rules 24 and 25: the continuity counter and duplicate packets', () => {
		// A key frame of 3 packets, then two more frames.
		function build(): Stream {
			return createStream()
				.tables()
				.video(T, T, [AUD, SPS, PPS, idr(400, 0)])
				.video(T + FRAME, T + FRAME, deltaFrame(1))
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
		}

		function videoPackets(stream: Stream): number[] {
			return stream.packets.flatMap((packet, index) =>
				(((packet[1] & 0x1f) << 8) | packet[2]) === VIDEO_PID ? [index] : [],
			)
		}

		it('rule 24: reports CONTINUITY_ERROR for a counter that is not the previous counter plus 1', () => {
			const stream = build()
			const [, second] = videoPackets(stream)
			stream.packets.splice(second, 1)
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'CONTINUITY_ERROR', pid: VIDEO_PID }])
			// The output is unchanged: the sample has the bytes that arrived.
			equal(samplesOf(result, 'video').length, 3)
			ok(samplesOf(result, 'video')[0].units[3].length < 400)
		})

		it('rule 24: the counter wraps from 15 to 0', () => {
			const stream = createStream()
				.tables()
				.video(T, T, [AUD, SPS, PPS, idr(3500, 0)])
			const result = demux(stream)

			ok(videoPackets(stream).length > 17)
			equal(samplesOf(result, 'video')[0].units[3].length, 3500)
			deepEqual(result.defects, [])
		})

		it('rule 24: the first packet of a PID has no expected counter', () => {
			const stream = createStream().tables()
			stream.packet({ pid: VIDEO_PID, counter: 7, adaptationOnly: true })
			stream.video(T, T, keyFrame())

			deepEqual(demux(stream).defects, [])
			equal(stream.packets[3][3] & 0x0f, 8)
		})

		it('rule 24: a packet with no payload has the previous counter', () => {
			const stream = build()
			const [, second] = videoPackets(stream)
			const counter = stream.packets[second - 1][3] & 0x0f
			const same = createStream().packet({ pid: VIDEO_PID, adaptationOnly: true, counter })
				.packets[0]
			const next = createStream().packet({
				pid: VIDEO_PID,
				adaptationOnly: true,
				counter: counter + 1,
			}).packets[0]

			stream.packets.splice(second, 0, same)
			deepEqual(demux(stream).defects, [])

			stream.packets[second] = next
			deepEqual(demux(stream).defects, [
				{ code: 'CONTINUITY_ERROR', pid: VIDEO_PID },
				{ code: 'CONTINUITY_ERROR', pid: VIDEO_PID },
			])
		})

		it('rule 24: a packet with the discontinuity indicator has no expected counter', () => {
			const stream = createStream().tables().video(T, T, keyFrame(0))
			stream.packet({
				pid: VIDEO_PID,
				counter: 9,
				discontinuity: true,
				unitStart: true,
				payload: buildPes(0xe0, annexB(deltaFrame(1)), { pts: T + FRAME, bounded: false }),
			})
			// The next packet has the counter 10.
			stream.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
			const result = demux(stream)

			deepEqual(result.defects, [])
			equal(samplesOf(result, 'video').length, 3)
		})

		it('rule 24: a packet with INVALID_ADAPTATION_FIELD sets the previous counter and has no expected counter', () => {
			const build3 = (): Stream =>
				createStream()
					.tables()
					.audio(T, [adts(13, 1)])
					.audio(T + AAC_FRAME, [adts(13, 2)])
					.audio(T + 2 * AAC_FRAME, [adts(13, 3)])
			// The packet of the second PES packet gets an adaptation_field_length of 184. Its counter is the expected counter.
			const inOrder = build3()
			inOrder.packets[3][4] = 184

			deepEqual(codesOf(demux(inOrder)), ['INVALID_ADAPTATION_FIELD', 'AUDIO_GAP'])

			// The same packet with the counter 9 has no report for its counter. The next packet has the counter 2, and 10 is expected.
			const jump = build3()
			jump.packets[3][4] = 184
			jump.packets[3][3] = (jump.packets[3][3] & 0xf0) | 9

			deepEqual(codesOf(demux(jump)), ['INVALID_ADAPTATION_FIELD', 'CONTINUITY_ERROR', 'AUDIO_GAP'])

			jump.packets[4][3] = (jump.packets[4][3] & 0xf0) | 10

			deepEqual(codesOf(demux(jump)), ['INVALID_ADAPTATION_FIELD', 'AUDIO_GAP'])
		})

		it('rule 24: a packet after a packet with INVALID_ADAPTATION_FIELD and the same counter is not a duplicate packet', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1)])
				.audio(T + AAC_FRAME, [adts(13, 2)])
			const invalid = stream.packets[3].slice()
			invalid[4] = 184
			stream.packets.splice(3, 0, invalid)
			const result = demux(stream)

			// The absent packet has no payload, so the next packet with a payload has the next counter.
			deepEqual(codesOf(result), ['INVALID_ADAPTATION_FIELD', 'CONTINUITY_ERROR'])
			equal(samplesOf(result, 'audio').length, 2)
		})

		it('rule 24: checks the PIDs that the demuxer reads: the PMT, the selected streams, and the ID3 stream', () => {
			const OTHER_PID = 0x103
			const build4 = (): Stream => {
				const stream = createStream().tables([
					{ streamType: H264, pid: VIDEO_PID },
					{ streamType: AAC, pid: AUDIO_PID },
					{ streamType: ID3, pid: ID3_PID },
					{ streamType: AAC, pid: OTHER_PID },
				])
				for (let i = 0; i < 2; i++) {
					stream
						.pmt([
							{ streamType: H264, pid: VIDEO_PID },
							{ streamType: AAC, pid: AUDIO_PID },
							{ streamType: ID3, pid: ID3_PID },
							{ streamType: AAC, pid: OTHER_PID },
						])
						.video(T + i * FRAME, T + i * FRAME, i === 0 ? keyFrame(0) : deltaFrame(i))
						.audio(T + i * AAC_FRAME, [adts(13, i)])
						.id3(T + i * FRAME, new Uint8Array([1, 2, 3]))
						.audio(T + i * AAC_FRAME, [adts(13, i)], OTHER_PID)
				}
				return stream
			}
			const pidOf = (packet: Uint8Array): number => ((packet[1] & 0x1f) << 8) | packet[2]

			deepEqual(demux(build4()).defects, [])

			for (const pid of [PMT_PID, VIDEO_PID, AUDIO_PID, ID3_PID, OTHER_PID]) {
				const stream = build4()
				const last = stream.packets.filter(packet => pidOf(packet) === pid).pop()
				ok(last)
				last[3] = (last[3] & 0xf0) | 12

				deepEqual(
					demux(stream).defects,
					pid === OTHER_PID ? [] : [{ code: 'CONTINUITY_ERROR', pid }],
				)
			}
		})

		it('rule 24: flush removes the continuity counters, so the first packet of the next input has no expected counter', () => {
			const demuxer = create()
			demuxer.flush(videoStream(3).bytes())

			// The counters of the second input start at 0 again.
			deepEqual(demuxer.flush(videoStream(3, T + 3 * FRAME).bytes()).defects, [])

			const pushed = create()
			pushed.push(videoStream(3).bytes())

			deepEqual(
				[...new Set(codesOf(pushed.flush(videoStream(3, T + 3 * FRAME).bytes())))],
				['CONTINUITY_ERROR'],
			)
		})

		it('rule 24: checks the PID of the PAT and of the PMT', () => {
			const stream = createStream().pat().pat().pmt().video(T, T, keyFrame())
			stream.packets[1][3] = (stream.packets[1][3] & 0xf0) | 5

			deepEqual(demux(stream).defects, [{ code: 'CONTINUITY_ERROR', pid: 0 }])
		})

		it('rule 25: removes one duplicate packet, with no report', () => {
			const stream = build()
			const [, second] = videoPackets(stream)
			stream.packets.splice(second, 0, stream.packets[second])
			const result = demux(stream)

			deepEqual(result.defects, [])
			deepEqual(
				samplesOf(result, 'video').map(plain),
				samplesOf(demux(build()), 'video').map(plain),
			)
		})

		it('rule 25: removes one duplicate packet after each original packet', () => {
			const stream = build()
			const doubled = createStream()
			stream.packets.forEach(packet => doubled.packets.push(packet, packet))
			const result = demux(doubled)

			deepEqual(result.defects, [])
			deepEqual(
				samplesOf(result, 'video').map(plain),
				samplesOf(demux(build()), 'video').map(plain),
			)
		})

		it('rule 25: a packet that repeats the counter with other bytes is not a duplicate packet, and the result reports CONTINUITY_ERROR', () => {
			const stream = createStream().tables().video(T, T, keyFrame(0))
			// The packet repeats the counter 0 of the packet before it, with the next PES packet as its payload.
			stream.packet({
				pid: VIDEO_PID,
				counter: 0,
				unitStart: true,
				payload: buildPes(0xe0, annexB(deltaFrame(1)), { pts: T + FRAME, bounded: false }),
			})
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'CONTINUITY_ERROR', pid: VIDEO_PID }])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.pts),
				[T, T + FRAME],
			)
		})

		it('rule 25: a packet with other bytes is an original packet, and the demuxer removes its duplicate packet', () => {
			// A slice over 3 packets. The packet in the middle is `first`, and `other` repeats its counter with other bytes.
			const pes = buildPes(0xe0, annexB([AUD, nonIdr(3 * 184 - 30, 5)]), {
				pts: T + FRAME,
				bounded: false,
			})
			const first = pes.subarray(184, 368)
			const other = first.map(value => value | 0x80)
			const buildWith = (list: Uint8Array[]): Stream => {
				const stream = createStream().tables().video(T, T, keyFrame(0))

				stream.packet({
					pid: VIDEO_PID,
					payload: pes.subarray(0, 184),
					unitStart: true,
					counter: 1,
				})
				list.forEach(payload => stream.packet({ pid: VIDEO_PID, payload, counter: 2 }))
				return stream.packet({ pid: VIDEO_PID, payload: pes.subarray(368), counter: 3 })
			}
			const lengths = [
				[first, other, other],
				[first, first, other, other],
			].map(list => {
				const result = demux(buildWith(list))

				deepEqual(result.defects, [{ code: 'CONTINUITY_ERROR', pid: VIDEO_PID }])
				return samplesOf(result, 'video')[1].units[1].length
			})

			// The slice has the bytes of `other` one time.
			deepEqual(lengths, [3 * 184 - 30 + 184, 3 * 184 - 30 + 184])
		})

		it('rule 25: removes a duplicate packet whose original packet is in the buffer of an earlier push call', () => {
			const stream = build()
			const [, second] = videoPackets(stream)
			stream.packets.splice(second, 0, stream.packets[second])
			const bytes = stream.bytes()
			const cut = (second + 1) * 188
			const demuxer = create()
			const result = collect([demuxer.push(bytes.slice(0, cut)), demuxer.flush(bytes.slice(cut))])

			deepEqual(result.defects, [])
			deepEqual(
				samplesOf(result, 'video').map(plain),
				samplesOf(demux(build()), 'video').map(plain),
			)
		})

		it('rule 25: a duplicate packet can have other PCR fields', () => {
			const build = (pcr: number[]): Uint8Array => {
				const stream = createStream().packet({
					pid: VIDEO_PID,
					counter: 1,
					randomAccess: true,
					unitStart: true,
					payload: buildPes(0xe0, annexB(deltaFrame(1)), { pts: T + FRAME, bounded: false }),
				})
				const [packet] = stream.packets

				// The adaptation field has stuffing bytes. The PCR_flag makes the first 6 of them the PCR fields.
				ok(packet[4] > 7)
				packet[5] |= 0x10
				packet.set(pcr, 6)
				return packet
			}
			const stream = createStream().tables().video(T, T, keyFrame(0))
			stream.packets.push(build([1, 2, 3, 4, 5, 6]), build([1, 2, 3, 4, 5, 7]))
			const result = demux(stream)

			deepEqual(result.defects, [])
			deepEqual(
				samplesOf(result, 'video').map(sample => [sample.pts, sample.units.length]),
				[
					[T, 4],
					[T + FRAME, 2],
				],
			)

			// With another byte after the PCR fields, the packet stays. The stream then has two PES packets with the same DTS.
			const other = createStream().tables().video(T, T, keyFrame(0))
			other.packets.push(build([1, 2, 3, 4, 5, 6]), build([1, 2, 3, 4, 5, 6, 0xfe]))
			throws(
				() => demux(other),
				(error: unknown) => error instanceof TransmuxError && error.code === 'DTS_NOT_INCREASING',
			)
		})

		it('rule 25: a packet with the discontinuity indicator can be a duplicate packet, and the demuxer removes it', () => {
			const next = buildPes(0xe0, annexB(deltaFrame(1)), { pts: T + FRAME, bounded: false })
			const stream = createStream().tables().video(T, T, keyFrame(0))
			// The packet repeats the counter 0 of the packet before it. With the discontinuity indicator, the counter is enough.
			stream.packet({
				pid: VIDEO_PID,
				counter: 0,
				discontinuity: true,
				unitStart: true,
				payload: next,
			})
			const result = demux(stream)

			deepEqual(result.defects, [])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.pts),
				[T],
			)
		})

		it('rule 25: removes the second of two equal packets with the discontinuity indicator', () => {
			const next = buildPes(0xe0, annexB(deltaFrame(1)), { pts: T + FRAME, bounded: false })
			const stream = createStream().tables().video(T, T, keyFrame(0))
			const packet = {
				pid: VIDEO_PID,
				counter: 7,
				discontinuity: true,
				unitStart: true,
				payload: next,
			}
			stream.packet(packet).packet(packet)
			stream.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
			const result = demux(stream)

			deepEqual(result.defects, [])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.pts),
				[T, T + FRAME, T + 2 * FRAME],
			)
		})

		it('rule 25: a packet that repeats the counter of a packet with no payload is not a duplicate packet', () => {
			const stream = createStream().tables().video(T, T, keyFrame(0))
			// The packet with no payload has the previous counter 0. The next packet with a payload has the counter 0 again.
			stream.packet({ pid: VIDEO_PID, adaptationOnly: true, counter: 0 })
			stream.packet({
				pid: VIDEO_PID,
				counter: 0,
				unitStart: true,
				payload: buildPes(0xe0, annexB(deltaFrame(1)), { pts: T + FRAME, bounded: false }),
			})
			const result = demux(stream)

			// The payload stays, and the counter is not the expected counter 1.
			deepEqual(result.defects, [{ code: 'CONTINUITY_ERROR', pid: VIDEO_PID }])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.pts),
				[T, T + FRAME],
			)
		})

		it('rule 25: a second duplicate packet stays, and the result reports CONTINUITY_ERROR', () => {
			const stream = build()
			const [, second] = videoPackets(stream)
			stream.packets.splice(second, 0, stream.packets[second], stream.packets[second])
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'CONTINUITY_ERROR', pid: VIDEO_PID }])
			// The payload of the second duplicate packet is in the PES packet.
			equal(samplesOf(result, 'video')[0].units[3].length, 400 + 184)
		})
	})

	describe('rule 26: the CRC_32 of a PAT and a PMT', () => {
		it('rule 26: a PAT section or a PMT section with a wrong CRC_32 is not a PAT or a PMT, with no report', () => {
			const isTableMissing = (error: unknown): boolean =>
				error instanceof TransmuxError && error.code === 'PROGRAM_TABLE_MISSING'

			// The last byte of the CRC_32, and one byte of a PID. Both packets end with their section.
			for (const [index, offset] of [
				[0, 1],
				[0, 5],
				[1, 1],
				[1, 6],
			]) {
				const stream = videoStream(2)
				const packet = stream.packets[index]

				packet[packet.length - offset] ^= 0x01
				throws(() => demux(stream), isTableMissing)

				// The demuxer waits for the next section and keeps the packets (rule 3).
				const result = demux(stream.tables())
				deepEqual(result.defects, [])
				equal(samplesOf(result, 'video').length, 2)
			}
		})

		it('rule 26: a PAT section with a wrong CRC_32 after a PAT changes no stream', () => {
			const stream = createStream().tables().video(T, T, keyFrame(0))
			const index = stream.packets.length

			// Without the error, the section gives the first program another program_number.
			stream.pat([[2, 0x1001]], { version: 1 }).video(T + FRAME, T + FRAME, deltaFrame(1))
			stream.packets[index][187] ^= 0x01
			const result = demux(stream)

			deepEqual(result.defects, [])
			equal(samplesOf(result, 'video').length, 2)
		})

		it('rule 26: a section with bytes of two sections is not a PMT', () => {
			// Each PMT section has two packets. The first packet has the stream entry, and the second packet has descriptor bytes.
			const section = (pid: number): Uint8Array =>
				withPointer(
					buildPmt([{ streamType: H264, pid, descriptors: new Array<number>(200).fill(0x55) }]),
				)
			const first = packetize(PMT_PID, section(0x200))
			const second = packetize(PMT_PID, section(VIDEO_PID), 2)
			const third = packetize(PMT_PID, section(VIDEO_PID), 4)

			equal(first.length, 2)
			// The demuxer does not read a scrambled packet, so the first packet of the second section follows the first packet of the first section.
			first[1][3] |= 0x80
			second[0][3] |= 0x80

			const stream = createStream().pat()
			stream.packets.push(...first, ...second)
			stream.video(T, T, keyFrame(0))
			stream.packets.push(...third)
			stream.video(T + FRAME, T + FRAME, deltaFrame(1))
			const result = demux(stream)

			deepEqual(codesOf(result), ['SCRAMBLED_PACKET', 'SCRAMBLED_PACKET'])
			deepEqual(
				result.tracks.map(track => [track.pid, track.samples.length]),
				[[VIDEO_PID, 2]],
			)
		})

		it('rule 26: a PMT section with a stream entry that passes the end of the section is not a PMT, and the demuxer waits for the next PMT', () => {
			const stream = createStream()
				.pat()
				.pmt()
				.video(T, T, keyFrame(0))
				.pmt()
				.video(T + FRAME, T + FRAME, deltaFrame(1))
			// The ES_info_length of the audio stream in the first PMT passes the end of the section.
			const first = stream.packets[1]
			// The packet ends with the section. The entry of the audio stream has 5 bytes before the CRC_32.
			const esInfoLength = first.length - 4 - 1
			equal(first[esInfoLength - 4], AAC)
			first[esInfoLength] = 0x40
			writeCrc32(first.subarray(first.length - buildPmt(DEFAULT_STREAMS).length))
			const result = demux(stream)

			// The demuxer keeps the video packets before the second PMT (rule 3).
			deepEqual(result.defects, [])
			equal(samplesOf(result, 'video').length, 2)

			// With no later PMT, the input has no PMT.
			const alone = createStream().pat().pmt().video(T, T, keyFrame(0))
			alone.packets[1][alone.packets[1].length - 4 - 1] = 0x40
			writeCrc32(
				alone.packets[1].subarray(alone.packets[1].length - buildPmt(DEFAULT_STREAMS).length),
			)
			throws(
				() => demux(alone),
				(error: unknown) =>
					error instanceof TransmuxError && error.code === 'PROGRAM_TABLE_MISSING',
			)
		})
	})

	describe('rules 26 and 29: a section that is not a PAT or a PMT, and a PMT with no stream entry', () => {
		function isTableMissing(error: unknown): boolean {
			return error instanceof TransmuxError && error.code === 'PROGRAM_TABLE_MISSING'
		}

		// The PAT, a PMT that `change` edits, and one video sample.
		function build(change: (section: Uint8Array) => void): Stream {
			const stream = createStream().tables().video(T, T, keyFrame(0))
			const packet = stream.packets[1]

			// The payload is a pointer_field of 0 and the section, at the end of the packet.
			const section = packet.subarray(packet.length - buildPmt(DEFAULT_STREAMS).length)

			change(section)
			writeCrc32(section)
			return stream
		}

		it('rule 26: a PMT section with a program_info_length that passes the end of the section is not a PMT', () => {
			const stream = build(section => {
				equal(section[0], 0x02)
				// The two stream entries have 10 bytes before the CRC_32.
				section[11] = 11
			})

			throws(() => demux(stream), isTableMissing)
			// The demuxer waits for the next PMT and keeps the packets (rule 3).
			deepEqual(demux(stream.pmt()).defects, [])

			// After a PMT, the section changes no stream. A PMT with no stream entry ends the streams (rule 37).
			const later = createStream()
				.tables()
				.video(T, T, keyFrame(0))
				.pmt([{ streamType: H264, pid: VIDEO_PID }])
				.video(T + FRAME, T + FRAME, deltaFrame(1))
			const packet = later.packets[later.packets.length - 2]
			const section = packet.subarray(packet.length - 21)

			equal(section[0], 0x02)
			// The one stream entry has 5 bytes before the CRC_32.
			section[11] = 6
			writeCrc32(section)
			equal(samplesOf(demux(later), 'video').length, 2)
		})

		it('rule 26: a section with a section_syntax_indicator of 0 is not a PAT or a PMT, with no report', () => {
			for (const index of [0, 1]) {
				const stream = createStream().tables().video(T, T, keyFrame(0))
				const packet = stream.packets[index]
				const section = packet.subarray(packet.length - (index === 0 ? 16 : 26))

				equal(section[0], index === 0 ? 0x00 : 0x02)
				section[1] &= 0x7f
				writeCrc32(section)
				throws(() => demux(stream), isTableMissing)
				deepEqual(demux(stream.tables()).defects, [])
			}
		})

		it('rule 26: a section with a program_info_length or an ES_info_length whose first two bits are not 00 is not a PMT, with no report', () => {
			// The program_info_length and the ES_info_length of the first stream entry.
			for (const offset of [10, 15]) {
				const stream = build(section => {
					section[offset] |= 0x04
				})

				throws(() => demux(stream), isTableMissing)
				deepEqual(demux(stream.pmt()).defects, [])
			}
		})

		// A PMT section over several packets. The descriptors of its one stream entry set the section_length.
		function buildLong(sectionLength: number): Stream {
			const descriptors = new Array<number>(sectionLength - 18).fill(0x55)
			const section = buildPmt([{ streamType: H264, pid: VIDEO_PID, descriptors }])

			equal(section.length, 3 + sectionLength)
			return createStream().pat().pes(PMT_PID, withPointer(section)).video(T, T, keyFrame(0))
		}

		it('rule 26: a section with a section_length above 1021 is not a PMT, with no report', () => {
			const result = demux(buildLong(1021))

			deepEqual(result.defects, [])
			equal(samplesOf(result, 'video').length, 1)
			throws(() => demux(buildLong(1022)), isTableMissing)
			// A length of 1024 or more has the first two bits 01 in the 12-bit field.
			throws(() => demux(buildLong(1030)), isTableMissing)
		})

		it('rule 29: a first PMT with no stream entry gives no error, and the demuxer waits for the next PMT', () => {
			const stream = createStream().pat().pmt([]).video(T, T, keyFrame(0))

			throws(() => demux(stream), isTableMissing)

			const result = demux(stream.pmt())
			deepEqual(result.defects, [])
			equal(samplesOf(result, 'video').length, 1)
		})

		it('rule 29: a PMT with no stream entry ends the PES packets in progress, and the demuxer waits for the next PMT', () => {
			const stream = createStream()
				.tables()
				.video(T, T, keyFrame(0))
				.audio(T, [adts(13, 1)])
				// An audio PES packet that is not complete at the PMT.
				.audio(T + AAC_FRAME, [adts(400, 2)])
			stream.packets.pop()
			stream
				.pmt([])
				.video(T + FRAME, T + FRAME, deltaFrame(1))
				.pmt()
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
			const result = demux(stream)

			// The video PES packet with a length of 0 is complete at the PMT. The audio PES packet is not.
			deepEqual(result.defects, [{ code: 'PARTIAL_PES_PACKET', pid: AUDIO_PID }])
			// The demuxer keeps the packets between the two PMT sections (rule 3).
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.dts),
				[T, T + FRAME, T + 2 * FRAME],
			)
			equal(samplesOf(result, 'audio').length, 1)
			equal(result.tracks.length, 2)
		})

		it('rule 29: throws PROGRAM_TABLE_MISSING at flush if no PMT with a stream entry follows a PMT with no stream entry', () => {
			const demuxer = create()
			const stream = createStream().tables().video(T, T, keyFrame(0)).pmt([])

			// push returns the samples before the PMT with no stream entry.
			equal(samplesOf(demuxer.push(stream.bytes()), 'video').length, 0)
			throws(() => demuxer.flush(), isTableMissing)
		})

		it('rule 29: a PMT with stream entries and no supported codec throws NO_SUPPORTED_STREAM', () => {
			const stream = createStream()
				.tables()
				.video(T, T, keyFrame(0))
				.pmt([{ streamType: AC3, pid: 0x300 }])

			throws(
				() => demux(stream),
				(error: unknown) => error instanceof TransmuxError && error.code === 'NO_SUPPORTED_STREAM',
			)
		})
	})

	describe('rules 20 and 21: NAL units before the first access unit delimiter of a PES packet', () => {
		const SEI = new Uint8Array([0x06, 0x05, 0x01, 0xaa, 0x80])

		it('rule 20: an SPS and a PPS before the first delimiter, with no open sample, go to the kept sets and to no sample', () => {
			// The first PES packet after reset has the parameter sets before the delimiter.
			const stream = createStream()
				.tables()
				.video(T, T, [SPS, PPS, AUD, idr(24, 0)])
				.video(T + FRAME, T + FRAME, deltaFrame(1))
			const result = demux(stream)
			const [video] = result.tracks

			deepEqual(result.defects, [])
			deepEqual(
				video.samples.map(sample => sample.units.map(unit => unit[0] & 0x1f)),
				[
					[9, 5],
					[9, 1],
				],
			)
			deepEqual(times(result, 'video'), [
				[T, T, FRAME],
				[T + FRAME, T + FRAME, FRAME],
			])
			equal(video.codec, 'avc1.64000b')
			equal(video.width, 160)
			ok(video.config)
		})

		it('rule 20: every other NAL unit before the first delimiter, with no open sample, is absent with no report', () => {
			const demuxer = create()
			demuxer.flush(videoStream(2).bytes())
			// The first PES packet after flush has an SEI and a slice before its delimiter.
			const stream = createStream()
				.tables()
				.video(T + 2 * FRAME, T + 2 * FRAME, [SEI, nonIdr(16, 7), AUD, nonIdr(16, 2)])
				.video(T + 3 * FRAME, T + 3 * FRAME, deltaFrame(3))
			const result = demuxer.flush(stream.bytes())

			deepEqual(result.defects, [])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.units.map(unit => unit[0] & 0x1f)),
				[
					[9, 1],
					[9, 1],
				],
			)
			deepEqual(Array.from(samplesOf(result, 'video')[0].units[1]), Array.from(nonIdr(16, 2)))
		})

		it('rule 20: an SPS and a PPS of a PES packet with no delimiter, with no open sample, go to the kept sets, and every other NAL unit there is absent', () => {
			// The first PES packet has a delimiter and no PTS. Its sample is absent, so no sample is open.
			const stream = createStream()
				.tables()
				.video(undefined, undefined, [AUD, nonIdr(16, 6)])
				.video(T + FRAME, T + FRAME, [SPS_BASELINE, PPS_BASELINE, nonIdr(16, 7)])
				.video(T + 2 * FRAME, T + 2 * FRAME, [AUD, idr(24, 2)])
				.video(T + 3 * FRAME, T + 3 * FRAME, deltaFrame(3))
			const result = demux(stream)

			deepEqual(result.defects, [{ code: 'PES_WITHOUT_PTS', pid: VIDEO_PID }])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.units.map(unit => unit[0] & 0x1f)),
				[
					[9, 5],
					[9, 1],
				],
			)
			equal(result.tracks[0].codec, 'avc1.42c01e')
		})

		it('rule 20: with a delimiter in the first PES packet of a stream, no sample starts at the PES packet', () => {
			// Before the ruling, the sample of the PES packet and the sample of the delimiter had the same DTS.
			const stream = createStream()
				.tables()
				.video(T, T, [SPS, PPS, SEI, AUD, idr(24, 0)])
			const result = demux(stream)

			deepEqual(result.defects, [])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.units.map(unit => unit[0] & 0x1f)),
				[[9, 5]],
			)
		})

		it('rule 21: NAL units before the first delimiter of a PES packet join the open sample', () => {
			// The stream has no delimiter in its first two PES packets, so each of them starts a sample.
			const stream = createStream()
				.tables()
				.video(T, T, [SPS, PPS, idr(24, 0)])
				.video(T + FRAME, T + FRAME, [nonIdr(16, 1)])
				.video(T + 2 * FRAME, T + 2 * FRAME, [nonIdr(16, 2), AUD, nonIdr(16, 3)])
			const result = demux(stream)

			deepEqual(result.defects, [])
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.units.map(unit => unit[0] & 0x1f)),
				[
					[7, 8, 5],
					[1, 1],
					[9, 1],
				],
			)
			deepEqual(
				samplesOf(result, 'video').map(sample => sample.dts),
				[T, T + FRAME, T + 2 * FRAME],
			)
		})

		it('rule 21: bytes before the first start code, with no NAL unit in progress, are removed with no report', () => {
			const payload = concat([new Uint8Array([0xaa, 0xbb, 0x00, 0xcc]), annexB(keyFrame(0))])
			const stream = createStream()
				.tables()
				.pes(VIDEO_PID, buildPes(0xe0, payload, { pts: T, bounded: false }))
				.video(T + FRAME, T + FRAME, deltaFrame(1))
			const result = demux(stream)

			deepEqual(result.defects, [])
			deepEqual(
				samplesOf(result, 'video').map(plain),
				samplesOf(
					demux(
						createStream()
							.tables()
							.video(T, T, keyFrame(0))
							.video(T + FRAME, T + FRAME, deltaFrame(1)),
					),
					'video',
				).map(plain),
			)
		})
	})

	describe('rule 28: the config of a video track', () => {
		const WIDE = buildSps({
			profileIdc: 77,
			levelIdc: 30,
			seqParameterSetId: 1,
			picWidthInMbsMinus1: 19,
			picHeightInMapUnitsMinus1: 11,
		})

		function buildPps(id: number, spsId: number): Uint8Array {
			return new Uint8Array([0x68, ...ueBits([id, spsId])])
		}

		// The ue(v) codes of small values, then a 1 bit and zero bits.
		function ueBits(values: number[]): number[] {
			const bits: number[] = []
			for (const value of values) {
				const code = value + 1
				const length = Math.floor(Math.log2(code))
				for (let i = 0; i < length; i++) {
					bits.push(0)
				}
				for (let i = length; i >= 0; i--) {
					bits.push((code >> i) & 1)
				}
			}
			bits.push(1, 0, 1, 1, 1, 1, 1)
			while (bits.length % 8 !== 0) {
				bits.push(0)
			}
			const bytes: number[] = []
			for (let i = 0; i < bits.length; i += 8) {
				bytes.push(bits.slice(i, i + 8).reduce((byte, bit) => (byte << 1) | bit, 0))
			}
			return bytes
		}

		it('rule 28: the SPS that the first slice of the first sample names through its PPS gives the width, the height, and the codec', () => {
			const pps0 = buildPps(0, 0)
			const pps1 = buildPps(1, 1)
			const sets = [SPS, WIDE, pps0, pps1]
			const widths = [0, 1].map(ppsId => {
				const stream = createStream()
					.tables()
					.video(T, T, [AUD, ...sets, sliceWith({ sliceType: 7, ppsId }, 0x65)])
					.video(T + FRAME, T + FRAME, [AUD, sliceWith({ sliceType: 5, ppsId: 1 - ppsId })])
				const [video] = demux(stream).tracks

				return [video.width, video.height, video.codec]
			})

			// The last SPS of the stream is the SPS with the id 1 in both streams.
			deepEqual(widths, [
				[160, 90, 'avc1.64000b'],
				[320, 192, 'avc1.4d001e'],
			])
		})

		it('rule 28: the config has every SPS and every PPS that the demuxer keeps, one for each id', () => {
			const pps0 = buildPps(0, 0)
			const pps1 = buildPps(1, 1)
			const stream = createStream()
				.tables()
				.video(T, T, [AUD, SPS, WIDE, pps0, pps1, sliceWith({ sliceType: 7, ppsId: 0 }, 0x65)])
			const config = demux(stream).tracks[0].config
			ok(config)
			const bytes = Array.from(config.bytes).join(',')

			for (const set of [SPS, WIDE, pps0, pps1]) {
				ok(bytes.includes(Array.from(set).join(',')))
			}
		})

		it('rule 28: the first slice of the first sample of each result names the SPS of that result', () => {
			const demuxer = create()
			const sets = [SPS, WIDE, buildPps(0, 0), buildPps(1, 1)]
			const first = demuxer.flush(
				createStream()
					.tables()
					.video(T, T, [AUD, ...sets, sliceWith({ sliceType: 7, ppsId: 0 }, 0x65)])
					.bytes(),
			)
			const second = demuxer.flush(
				createStream()
					.tables()
					.video(T + FRAME, T + FRAME, [AUD, sliceWith({ sliceType: 7, ppsId: 1 }, 0x65)])
					.bytes(),
			)

			equal(first.tracks[0].width, 160)
			equal(second.tracks[0].width, 320)
		})

		it('rule 28: reads the pic_parameter_set_id after the largest first_mb_in_slice of a level', () => {
			// The largest frame of Table A-1 of ITU-T H.264 has 139,264 macroblocks.
			const slice = sliceWith({ firstMb: 139263, sliceType: 7, ppsId: 0 }, 0x65)
			const stream = createStream()
				.tables()
				.video(T, T, [AUD, SPS, WIDE, buildPps(0, 0), buildPps(1, 1), slice])

			// The last SPS of the stream has the id 1 and a width of 320.
			equal(demux(stream).tracks[0].width, 160)
		})
	})

	describe('rule 30: an audio format change inside one result', () => {
		it('rule 30: a frame with another format ends the track and starts a new track of the same type', () => {
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1), adts(13, 2)])
				// 44.1 kHz in place of 48 kHz.
				.audio(T + 2 * AAC_FRAME, [adts(13, 3, { index: 4 }), adts(13, 4, { index: 4 })])
			const result = demux(stream)

			deepEqual(result.defects, [])
			deepEqual(
				result.tracks.map(track => [track.type, track.pid, track.sampleRate, track.samples.length]),
				[
					['audio', AUDIO_PID, 48000, 2],
					['audio', AUDIO_PID, 44100, 2],
				],
			)
			// The first sample of the new track has the time of its PES header.
			deepEqual(
				result.tracks.map(track => track.samples.map(sample => sample.pts)),
				[
					[T, T + AAC_FRAME],
					[T + 2 * AAC_FRAME, T + 2 * AAC_FRAME + (1024 * 90000) / 44100],
				],
			)
			ok(result.tracks[0].config && result.tracks[1].config)
			ok(result.tracks[0].config.bytes.join() !== result.tracks[1].config.bytes.join())
		})

		it('rule 30: the format is the codec string, the sample rate, the channel count, and the config', () => {
			const changes = [{ profile: 0 }, { index: 5 }, { channels: 1 }]

			for (const change of changes) {
				const stream = createStream()
					.tables()
					.audio(T, [adts(13, 1), adts(13, 2, change)])
				const [first, second] = demux(stream).tracks

				equal(first.samples.length, 1)
				equal(second.samples.length, 1)
				ok(
					first.codec !== second.codec ||
						first.sampleRate !== second.sampleRate ||
						first.channelCount !== second.channelCount,
				)
			}

			// A frame with another length has the same format.
			const same = createStream()
				.tables()
				.audio(T, [adts(13, 1), adts(40, 2)])
			equal(demux(same).tracks.length, 1)
		})

		it('rule 30: a change back to the first format starts a third track, and the next result has one track', () => {
			const demuxer = create()
			const stream = createStream()
				.tables()
				.audio(T, [adts(13, 1)])
				.audio(T + AAC_FRAME, [adts(13, 2, { index: 4 })])
				.audio(T + 2 * AAC_FRAME, [adts(13, 3)])
				.video(T, T, keyFrame(0))
			const first = demuxer.flush(stream.bytes())
			const second = demuxer.flush(
				createStream()
					.tables()
					.audio(T + 3 * AAC_FRAME, [adts(13, 4), adts(13, 5)])
					.bytes(),
			)

			deepEqual(
				first.tracks.map(track => [track.type, track.sampleRate]),
				[
					['audio', 48000],
					['audio', 44100],
					['video', undefined],
					['audio', 48000],
				],
			)
			deepEqual(
				second.tracks.map(track => [track.type, track.sampleRate, track.samples.length]),
				[['audio', 48000, 2]],
			)
		})
	})

	describe('rules 31 and 32: fields of a packet', () => {
		const NO_HEADER = [0xbc, 0xbe, 0xbf, 0xf0, 0xf1, 0xf2, 0xf8, 0xff]

		function withoutHeader(streamId: number, data: Uint8Array): Uint8Array {
			return concat([new Uint8Array([0, 0, 1, streamId, 0, data.length]), data])
		}

		it('rule 31: a PES packet with a stream_id that has no optional header is absent, with no report, on every PID', () => {
			for (const streamId of NO_HEADER) {
				const stream = createStream()
					.tables([
						{ streamType: H264, pid: VIDEO_PID },
						{ streamType: AAC, pid: AUDIO_PID },
						{ streamType: ID3, pid: ID3_PID },
					])
					.video(T, T, keyFrame(0))
					.audio(T, [adts(13, 1)])
					.id3(T, new Uint8Array([1, 2, 3]))
				// The bytes look like an optional header with a PTS, a slice, an ADTS frame, and no bits '10'.
				for (const pid of [VIDEO_PID, AUDIO_PID, ID3_PID]) {
					stream.pes(
						pid,
						withoutHeader(streamId, buildPes(0xe0, annexB(deltaFrame(9)), { pts: T }).subarray(6)),
					)
					stream.pes(pid, withoutHeader(streamId, adts(13, 9)))
					stream.pes(pid, withoutHeader(streamId, new Uint8Array(20).fill(0xff)))
				}
				stream
					.video(T + FRAME, T + FRAME, deltaFrame(1))
					.audio(T + AAC_FRAME, [adts(13, 2)])
					.id3(T + FRAME, new Uint8Array([4, 5, 6]))
				const result = demux(stream)

				deepEqual(result.defects, [])
				deepEqual(
					result.tracks.map(track => track.samples.length),
					[2, 2],
				)
				deepEqual(
					result.metadata.map(sample => Array.from(sample.data)),
					[
						[1, 2, 3],
						[4, 5, 6],
					],
				)
			}
		})

		it('rule 31: another PES packet without the bits 10 gives INVALID_PES_PACKET', () => {
			// private_stream_1, an audio stream, a video stream, and the extended_stream_id.
			for (const streamId of [0xbd, 0xc0, 0xe0, 0xfd]) {
				const stream = createStream()
					.tables()
					.audio(T, [adts(13, 1)])
					.pes(AUDIO_PID, withoutHeader(streamId, adts(13, 9)))
					.audio(T + AAC_FRAME, [adts(13, 2)])
				const result = demux(stream)

				deepEqual(result.defects, [{ code: 'INVALID_PES_PACKET', pid: AUDIO_PID }])
				equal(samplesOf(result, 'audio').length, 2)
			}
		})

		it('rule 32: a packet with the transport_error_indicator is read as any other packet', () => {
			const stream = videoStream(3)
			const marked = videoStream(3)
			marked.packets.forEach(packet => {
				packet[1] |= 0x80
			})
			const result = demux(marked)

			deepEqual(result.defects, [])
			deepEqual(samplesOf(result, 'video').map(plain), samplesOf(demux(stream), 'video').map(plain))
		})
	})
})

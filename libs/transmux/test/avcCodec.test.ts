import { avcCodec, createTsDemuxer, type DemuxResult } from '@svta/cml-transmux'
import { readAvcC, readIsoBoxes, type AvcConfigurationBox } from '@svta/cml-iso-bmff'
import { deepEqual, equal, ok } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { createBitWriter, toRbsp, writeU, writeUe } from './avc/bitWriter.ts'
import { buildSps } from './avc/buildSps.ts'
import { buildPes, concat } from './ts/tsBytes.ts'
import {
	annexB,
	AUD,
	codesOf,
	createStream,
	deltaFrame,
	FRAME,
	H264,
	idr,
	keyFrame,
	PPS,
	PPS_BASELINE,
	samplesOf,
	SPS,
	sliceOf,
	sliceWith,
	SPS_BASELINE,
	VIDEO_PID,
	type Stream,
} from './util/stream.ts'

const T = 900000
const TABLES = [{ streamType: H264, pid: VIDEO_PID }]

function demux(stream: Stream): DemuxResult {
	return createTsDemuxer({ codecs: [avcCodec] }).flush(stream.bytes())
}

function readConfig(result: DemuxResult): AvcConfigurationBox {
	const config = result.tracks[0].config
	ok(config)
	const [box] = readIsoBoxes(config.bytes, { readers: { avcC: readAvcC } })
	ok(box.type === 'avcC' && 'sequenceParameterSets' in box)
	return box
}

function buildPps(id: number): Uint8Array {
	const writer = createBitWriter()
	writeU(writer, 0x68, 8)
	writeUe(writer, id) // pic_parameter_set_id
	writeUe(writer, 0) // seq_parameter_set_id
	writeU(writer, 0x2f, 6)
	return toRbsp(writer)
}

describe('avcCodec', () => {
	it('has the type video and the container mp4', () => {
		equal(avcCodec.type, 'video')
		equal(avcCodec.container, 'mp4')
	})

	it('reads the stream type 0x1b', () => {
		const result = demux(createStream().tables(TABLES).video(T, T, keyFrame()))

		equal(result.tracks[0].pid, VIDEO_PID)
		equal(result.tracks[0].type, 'video')
		equal(result.tracks[0].timescale, 90000)
	})

	it('writes the codec string from the three bytes after the NAL unit header of the SPS', () => {
		equal(
			demux(createStream().tables(TABLES).video(T, T, keyFrame())).tracks[0].codec,
			'avc1.64000b',
		)
		equal(
			demux(createStream().tables(TABLES).video(T, T, [AUD, SPS_BASELINE, PPS_BASELINE, idr()]))
				.tracks[0].codec,
			'avc1.42c01e',
		)
	})

	it('keeps each NAL unit of a sample, with no start code and no change', () => {
		const sei = new Uint8Array([0x06, 0x05, 0x04, 0x11, 0x22, 0x33, 0x44, 0x80])
		const units = [AUD, SPS, PPS, sei, idr(24, 1), idr(24, 2)]
		const [sample] = samplesOf(demux(createStream().tables(TABLES).video(T, T, units)), 'video')

		deepEqual(
			sample.units.map(unit => Array.from(unit)),
			units.map(unit => Array.from(unit)),
		)
	})

	it('a sample with an IDR slice is a sync sample', () => {
		const stream = createStream()
			.tables(TABLES)
			.video(T, T, keyFrame(0))
			// A P slice with the parameter sets.
			.video(T + FRAME, T + FRAME, [AUD, SPS, PPS, sliceOf(0)])
			.video(T + 2 * FRAME, T + 2 * FRAME, [AUD, idr(24, 2)])

		deepEqual(
			samplesOf(demux(stream), 'video').map(sample => sample.sync),
			[true, false, true],
		)
	})

	it('a sample is a sync sample if an SPS is in the same PES packet and every slice after that SPS is an I slice or an SI slice', () => {
		const stream = createStream()
			.tables(TABLES)
			.video(T, T, [AUD, SPS, PPS, sliceOf(7), sliceOf(7, 16, 2)])
			.video(T + FRAME, T + FRAME, [AUD, SPS, PPS, sliceOf(2), sliceOf(4), sliceOf(9)])
			// One slice is not enough.
			.video(T + 2 * FRAME, T + 2 * FRAME, [AUD, SPS, PPS, sliceOf(7), sliceOf(0)])
			// In hls.js and Shaka Player, the last slice decides, so this sample is a key frame there.
			.video(T + 3 * FRAME, T + 3 * FRAME, [AUD, SPS, PPS, sliceOf(0), sliceOf(7)])
			.video(T + 4 * FRAME, T + 4 * FRAME, [AUD, SPS, PPS, sliceOf(2), sliceOf(1), sliceOf(2)])

		deepEqual(
			samplesOf(demux(stream), 'video').map(sample => sample.sync),
			[true, true, false, false, false],
		)
	})

	it('a slice before the SPS does not count, and a slice with no slice type after the SPS is no I slice', () => {
		const stream = createStream()
			.tables(TABLES)
			.video(T, T, keyFrame(0))
			.video(T + FRAME, T + FRAME, [AUD, sliceOf(0), SPS, PPS, sliceOf(7)])
			// A slice of 4 bytes has no slice type that the demuxer reads.
			.video(T + 2 * FRAME, T + 2 * FRAME, [AUD, SPS, PPS, sliceOf(7), sliceOf(7, 4)])

		deepEqual(
			samplesOf(demux(stream), 'video').map(sample => sample.sync),
			[true, true, false],
		)
	})

	it('a slice of the sample in a later PES packet that is not an I slice or an SI slice ends the sync state', () => {
		const stream = createStream()
			.tables(TABLES)
			.video(T, T, [AUD, SPS, PPS, sliceOf(7)])
			// The stream has delimiters, so these PES packets continue the sample.
			.video(T + 500, T + 500, [sliceOf(7, 16, 2)])
			.video(T + FRAME, T + FRAME, [AUD, SPS, PPS, sliceOf(7)])
			.video(T + FRAME + 500, T + FRAME + 500, [sliceOf(0)])
		const samples = samplesOf(demux(stream), 'video')

		deepEqual(
			samples.map(sample => [sample.sync, sample.units.length]),
			[
				[true, 5],
				[false, 5],
			],
		)
	})

	it('reads the slice type of a slice that continues in the next PES packet from the whole slice', () => {
		const stream = createStream().tables(TABLES)

		// Each PES packet ends 3 bytes after the start of its slice. The next PES packet has the other bytes.
		;[7, 0].forEach((sliceType, index) => {
			const time = T + index * FRAME
			const slice = sliceOf(sliceType)
			const start = concat([
				annexB([AUD, SPS, PPS]),
				new Uint8Array([0, 0, 0, 1]),
				slice.subarray(0, 3),
			])

			stream.pes(VIDEO_PID, buildPes(0xe0, start, { pts: time, bounded: false }))
			stream.pes(VIDEO_PID, buildPes(0xe0, slice.subarray(3), { pts: time + 500, bounded: false }))
		})
		const samples = samplesOf(demux(stream), 'video')

		deepEqual(
			samples.map(sample => [sample.sync, sample.units.length, sample.units[3].length]),
			[
				[true, 4, 16],
				[false, 4, 16],
			],
		)
	})

	it('a sample with an IDR slice is a sync sample, also with another slice after an SPS', () => {
		const stream = createStream()
			.tables(TABLES)
			.video(T, T, [AUD, SPS, PPS, idr(24, 0), sliceOf(0)])

		deepEqual(
			samplesOf(demux(stream), 'video').map(sample => sample.sync),
			[true],
		)
	})

	it('a sample with one I slice or one SI slice is a sync sample if an SPS is in the same PES packet', () => {
		const stream = createStream().tables(TABLES)

		for (let sliceType = 0; sliceType <= 9; sliceType++) {
			const time = T + sliceType * FRAME
			stream.video(time, time, [AUD, SPS, PPS, sliceOf(sliceType)])
		}

		// The slice types 2 and 7 are I. The slice types 4 and 9 are SI.
		deepEqual(
			samplesOf(demux(stream), 'video').map(sample => sample.sync),
			[false, false, true, false, true, false, false, true, false, true],
		)
	})

	it('a sample with an I slice is not a sync sample if no SPS is in the same PES packet', () => {
		const stream = createStream()
			.tables(TABLES)
			.video(T, T, keyFrame(0))
			.video(T + FRAME, T + FRAME, [AUD, sliceOf(7)])
			.video(T + 2 * FRAME, T + 2 * FRAME, [AUD, PPS, sliceOf(2)])

		deepEqual(
			samplesOf(demux(stream), 'video').map(sample => sample.sync),
			[true, false, false],
		)
	})

	it('a sample with an I slice is not a sync sample if the SPS is in another PES packet of the sample', () => {
		const stream = createStream()
			.tables(TABLES)
			.video(T, T, keyFrame(0))
			.video(T + FRAME, T + FRAME, [AUD, SPS, PPS])
			// The stream has delimiters, so this PES packet continues the sample.
			.video(T + 2 * FRAME, T + 2 * FRAME, [sliceOf(7)])
		const samples = samplesOf(demux(stream), 'video')

		deepEqual(
			samples.map(sample => [sample.sync, sample.units.length]),
			[
				[true, 4],
				[false, 4],
			],
		)
	})

	it('a sample with an I slice is not a sync sample if the SPS comes after the slice', () => {
		const stream = createStream()
			.tables(TABLES)
			.video(T, T, keyFrame(0))
			.video(T + FRAME, T + FRAME, [AUD, sliceOf(7), SPS])

		deepEqual(
			samplesOf(demux(stream), 'video').map(sample => sample.sync),
			[true, false],
		)
	})

	it('reads the slice type only from a slice of more than 4 bytes', () => {
		const stream = createStream()
			.tables(TABLES)
			.video(T, T, [AUD, SPS, PPS, sliceOf(7, 4)])
			.video(T + FRAME, T + FRAME, [AUD, SPS, PPS, sliceOf(7, 5)])

		deepEqual(
			samplesOf(demux(stream), 'video').map(sample => sample.sync),
			[false, true],
		)
	})

	it('writes the chroma format and the bit depths into the avcC box of a High profile stream', () => {
		const box = readConfig(demux(createStream().tables(TABLES).video(T, T, keyFrame())))

		equal(box.avcProfileIndication, 100)
		equal(box.profileCompatibility, 0)
		equal(box.avcLevelIndication, 11)
		equal(box.chromaFormat, 1)
		equal(box.bitDepthLumaMinus8, 0)
		equal(box.bitDepthChromaMinus8, 0)
		deepEqual(box.sequenceParameterSetExts, [])
	})

	it('writes no chroma format into the avcC box of a Baseline profile stream', () => {
		const box = readConfig(
			demux(createStream().tables(TABLES).video(T, T, [AUD, SPS_BASELINE, PPS_BASELINE, idr()])),
		)

		equal(box.avcProfileIndication, 66)
		equal(box.profileCompatibility, 0xc0)
		equal(box.avcLevelIndication, 30)
		equal(box.chromaFormat, undefined)
	})

	it('keeps each PPS by its id', () => {
		const second = buildPps(1)
		const stream = createStream()
			.tables(TABLES)
			.video(T, T, [AUD, SPS, PPS, second, idr()])
			.video(T + FRAME, T + FRAME, deltaFrame())
		const box = readConfig(demux(stream))

		deepEqual(
			box.pictureParameterSets.map(set => Array.from(set)),
			[Array.from(PPS), Array.from(second)],
		)
		equal(box.sequenceParameterSets.length, 1)
	})

	it('replaces a parameter set with a later set of the same id', () => {
		const changed = buildPps(0)
		const demuxer = createTsDemuxer({ codecs: [avcCodec] })
		const first = demuxer.flush(createStream().tables(TABLES).video(T, T, keyFrame()).bytes())
		const second = demuxer.flush(
			createStream()
				.tables(TABLES)
				.video(T + FRAME, T + FRAME, [AUD, SPS, changed, idr()])
				.bytes(),
		)

		deepEqual(Array.from(readConfig(first).pictureParameterSets[0]), Array.from(PPS))
		deepEqual(
			readConfig(second).pictureParameterSets.map(set => Array.from(set)),
			[Array.from(changed)],
		)
	})

	it('keeps each SPS by its id', () => {
		const second = buildSps({
			profileIdc: 100,
			levelIdc: 11,
			seqParameterSetId: 1,
			chromaFormatIdc: 1,
			picWidthInMbsMinus1: 9,
			picHeightInMapUnitsMinus1: 5,
		})
		const box = readConfig(
			demux(createStream().tables(TABLES).video(T, T, [AUD, SPS, second, PPS, idr()])),
		)

		deepEqual(
			box.sequenceParameterSets.map(set => Array.from(set)),
			[Array.from(SPS), Array.from(second)],
		)
	})

	it('describes a track with the last SPS of the stream if the first slice names a PPS that the demuxer does not keep', () => {
		const second = buildSps({
			profileIdc: 100,
			levelIdc: 11,
			seqParameterSetId: 1,
			chromaFormatIdc: 1,
			picWidthInMbsMinus1: 19,
			picHeightInMapUnitsMinus1: 11,
		})
		const demuxer = createTsDemuxer({ codecs: [avcCodec] })
		const widths = [
			[AUD, SPS, PPS, idr()],
			[AUD, second, idr()],
			[AUD, SPS, idr()],
		].map(
			(units, index) =>
				demuxer.flush(
					createStream()
						.tables(TABLES)
						.video(T + index * FRAME, T + index * FRAME, units)
						.bytes(),
				).tracks[0].width,
		)

		deepEqual(widths, [160, 320, 160])
	})

	it('describes a track with the last SPS of the stream if the PPS names an SPS that the demuxer does not keep', () => {
		// The PPS with the id 1 names the SPS with the id 5.
		const pps = new Uint8Array([0x68, 0x46, 0xbc])
		const stream = createStream()
			.tables(TABLES)
			.video(T, T, [AUD, SPS, PPS, pps, sliceWith({ sliceType: 7, ppsId: 1 }, 0x65)])
		const result = demux(stream)

		deepEqual(codesOf(result), [])
		equal(result.tracks[0].width, 160)
		equal(readConfig(result).pictureParameterSets.length, 2)
	})

	it('describes a track with the last SPS of the stream if the first sample has no slice', () => {
		const stream = createStream()
			.tables(TABLES)
			.video(T, T, [AUD, SPS, PPS, new Uint8Array([0x06, 0x05, 0x01, 0xaa, 0x80])])
			.video(T + FRAME, T + FRAME, [AUD, idr()])
		const result = demux(stream)

		equal(result.tracks[0].width, 160)
		equal(samplesOf(result, 'video').length, 2)
	})

	it('shares the avcC box between results while the parameter sets do not change', () => {
		const demuxer = createTsDemuxer({ codecs: [avcCodec] })
		const first = demuxer.flush(createStream().tables(TABLES).video(T, T, keyFrame(0)).bytes())
		const second = demuxer.flush(
			createStream()
				.tables(TABLES)
				.video(T + FRAME, T + FRAME, keyFrame(1))
				.bytes(),
		)

		equal(first.tracks[0].config, second.tracks[0].config)
	})

	it('does not keep a parameter set of more than 65,535 bytes', () => {
		const large = new Uint8Array(70000).fill(0x55)
		large[0] = 0x68
		const result = demux(createStream().tables(TABLES).video(T, T, [AUD, SPS, large, idr()]))

		deepEqual(codesOf(result), ['SAMPLE_WITHOUT_PARAMETER_SET'])
	})

	it('copies the parameter sets, so a change of a sample does not change a later avcC box', () => {
		const demuxer = createTsDemuxer({ codecs: [avcCodec] })
		const first = demuxer.flush(createStream().tables(TABLES).video(T, T, keyFrame(0)).bytes())
		const unit = samplesOf(first, 'video')[0].units[1]
		new Uint8Array(unit.buffer).fill(0)
		const second = demuxer.flush(
			createStream()
				.tables(TABLES)
				.video(T + FRAME, T + FRAME, [AUD, SPS, buildPps(1), idr()])
				.bytes(),
		)

		deepEqual(Array.from(readConfig(second).sequenceParameterSets[0]), Array.from(SPS))
		deepEqual(Array.from(readConfig(second).pictureParameterSets[0]), Array.from(PPS))
	})
})

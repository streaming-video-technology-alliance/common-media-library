// Builders of small TS streams for the tests of the demuxer.
import type { DemuxResult, MediaSample } from '@svta/cml-transmux'
import fs from 'node:fs'
import { buildHeader } from '../aac/buildAdtsHeader.ts'
import {
	addEmulationPrevention,
	createBitWriter,
	toRbsp,
	writeU,
	writeUe,
} from '../avc/bitWriter.ts'
import {
	buildPacket,
	buildPat,
	buildPes,
	buildPmt,
	concat,
	type PacketOptions,
	type SectionFields,
	withPointer,
} from '../ts/tsBytes.ts'

export const PMT_PID = 0x1000
export const VIDEO_PID = 0x100
export const AUDIO_PID = 0x101
export const ID3_PID = 0x102

export const H264 = 0x1b
export const AAC = 0x0f
export const MPEG1_AUDIO = 0x03
export const MPEG2_AUDIO = 0x04
export const ID3 = 0x15
export const AC3 = 0x81

/** The duration of one video frame of the builders, in 90 kHz units. */
export const FRAME = 3600
/** The duration of one AAC frame at 48 kHz, in 90 kHz units. */
export const AAC_FRAME = 1920

export const AUD: Uint8Array = new Uint8Array([0x09, 0xf0])
/** The SPS of `h264-aac.mpegts`: High profile, level 1.1, 160 by 90, id 0, aspect ratio 1:1. */
export const SPS: Uint8Array = new Uint8Array([
	0x67, 0x64, 0x00, 0x0b, 0xac, 0xd9, 0x42, 0x8d, 0xf9, 0x30, 0x11, 0x00, 0x00, 0x03, 0x00, 0x01,
	0x00, 0x00, 0x03, 0x00, 0x32, 0x0f, 0x14, 0x29, 0x96,
])
export const PPS: Uint8Array = new Uint8Array([0x68, 0xef, 0xbc, 0xb0])
/** The SPS of a Shaka Player file: Constrained Baseline, level 3, 256 by 110, id 0, aspect ratio 110:109. */
export const SPS_BASELINE: Uint8Array = new Uint8Array([
	0x67, 0x42, 0xc0, 0x1e, 0xd9, 0x01, 0x03, 0xfe, 0xbf, 0xf0, 0x06, 0xe0, 0x06, 0xd1, 0x00, 0x00,
	0x03, 0x00, 0x01, 0x00, 0x00, 0x03, 0x00, 0x30, 0x0f, 0x16, 0x2e, 0x48,
])
export const PPS_BASELINE: Uint8Array = new Uint8Array([0x68, 0xcb, 0x8c, 0xb2])

/**
 * A coded I slice of an IDR picture with `size` bytes. The bytes hold no start code.
 * The `first_mb_in_slice` and the `pic_parameter_set_id` are 0.
 */
export function idr(size = 24, seed = 1): Uint8Array {
	return sliceOf(2, size, seed, 0x65)
}

/**
 * A coded P slice of a non-IDR picture with `size` bytes. The bytes hold no start code.
 * The `first_mb_in_slice` and the `pic_parameter_set_id` are 0.
 */
export function nonIdr(size = 16, seed = 1): Uint8Array {
	return sliceOf(0, size, seed)
}

/**
 * A coded slice with the `slice_type`, from 0 to 9, and at least 3 bytes.
 * The `first_mb_in_slice` and the `pic_parameter_set_id` are 0.
 */
export function sliceOf(sliceType: number, size = 16, seed = 1, header = 0x41): Uint8Array {
	const bytes = slice(header, size, seed)
	const code = sliceType + 1
	const zeros = Math.floor(Math.log2(code))
	const length = 2 * zeros + 2

	// The bit 1 is the ue(v) code of 0. The ue(v) code of the type follows, and then the bit 1 again.
	bytes[1] = ((1 << (length - 1)) | code) << (8 - length)
	if (length < 8) {
		bytes[1] |= 1 << (7 - length)
	} else {
		bytes[2] |= 0x80
	}
	return bytes
}

/**
 * A coded slice with the given fields at the start of its slice header, and 12 more bytes.
 * `header` is the NAL unit header: 0x41 for a non-IDR picture and 0x65 for an IDR picture.
 */
export function sliceWith(
	fields: { firstMb?: number; sliceType: number; ppsId: number },
	header = 0x41,
): Uint8Array {
	const writer = createBitWriter()

	writeU(writer, header, 8)
	writeUe(writer, fields.firstMb ?? 0)
	writeUe(writer, fields.sliceType)
	writeUe(writer, fields.ppsId)
	for (let i = 0; i < 12; i++) {
		writeU(writer, 0x55 + i, 8)
	}

	return addEmulationPrevention(toRbsp(writer))
}

function slice(header: number, size: number, seed: number): Uint8Array {
	const bytes = new Uint8Array(size)
	bytes[0] = header
	for (let i = 1; i < size; i++) {
		bytes[i] = 0x10 + ((seed * 7 + i * 13) % 0xe0)
	}
	return bytes
}

/** The NAL units as an Annex B byte stream, with a 4-byte start code before each unit. */
export function annexB(units: Uint8Array[]): Uint8Array {
	return concat(units.flatMap(unit => [new Uint8Array([0, 0, 0, 1]), unit]))
}

/** The NAL units of a key frame: the delimiter, the parameter sets, and an IDR slice. */
export function keyFrame(seed = 1): Uint8Array[] {
	return [AUD, SPS, PPS, idr(24, seed)]
}

/** The NAL units of a frame that is not a key frame: the delimiter and a slice. */
export function deltaFrame(seed = 1): Uint8Array[] {
	return [AUD, nonIdr(16, seed)]
}

/** One ADTS frame of AAC-LC at 48 kHz with 2 channels and `size` payload bytes. */
export function adts(
	size = 13,
	seed = 1,
	options: Parameters<typeof buildHeader>[0] = {},
): Uint8Array {
	const payload = new Uint8Array(size)
	for (let i = 0; i < size; i++) {
		payload[i] = 1 + ((seed * 5 + i * 3) % 0xf0)
	}
	return concat([buildHeader({ index: 3, frameLength: 7 + size, ...options }), payload])
}

/** One MPEG-1 layer 3 frame at 128 kbit/s and 44.1 kHz: 417 bytes and 1,152 samples. */
export function mp3(seed = 1): Uint8Array {
	const frame = new Uint8Array(417)
	frame.set([0xff, 0xfb, 0x90, 0x00])
	for (let i = 4; i < frame.length; i++) {
		frame[i] = 1 + ((seed * 5 + i * 3) % 0xf0)
	}
	return frame
}

export type StreamEntry = { streamType: number; pid: number; descriptors?: number[] }

export const DEFAULT_STREAMS: StreamEntry[] = [
	{ streamType: H264, pid: VIDEO_PID },
	{ streamType: AAC, pid: AUDIO_PID },
]

export type Stream = {
	/** The packets in the order of the stream. A test can change, remove, or repeat a packet. */
	readonly packets: Uint8Array[]
	/** Adds one packet. The continuity counter follows the PID unless `options.counter` has a value. */
	packet(options: PacketOptions): Stream
	/** Adds the PAT, with the PMT on `PMT_PID`. */
	pat(programs?: [number, number][], fields?: SectionFields): Stream
	/** Adds the PMT. The program_number is `fields.id`, and 1 with no value. */
	pmt(streams?: StreamEntry[], pid?: number, fields?: SectionFields): Stream
	/** Adds the PAT and the PMT. */
	tables(streams?: StreamEntry[]): Stream
	/** Adds the packets of one PES packet. */
	pes(pid: number, pes: Uint8Array): Stream
	/** Adds a video PES packet with a `PES_packet_length` of 0. `dts` defaults to `pts`. */
	video(pts: number | undefined, dts: number | undefined, units: Uint8Array[], pid?: number): Stream
	/** Adds an audio PES packet with its `PES_packet_length`. */
	audio(pts: number | undefined, frames: Uint8Array[], pid?: number): Stream
	/** Adds an ID3 PES packet. */
	id3(pts: number | undefined, data: Uint8Array, pid?: number): Stream
	/** The bytes of the stream. */
	bytes(): Uint8Array<ArrayBuffer>
}

/** Creates a stream builder. */
export function createStream(): Stream {
	const packets: Uint8Array[] = []
	const counters = new Map<number, number>()

	const stream: Stream = {
		packets,

		packet(options) {
			const { pid } = options
			let counter = options.counter

			if (counter === undefined) {
				const previous = counters.get(pid) ?? -1
				counter = options.adaptationOnly ? Math.max(previous, 0) : (previous + 1) & 0x0f
			}

			counters.set(pid, counter)
			packets.push(buildPacket({ ...options, counter }))
			return stream
		},

		pat(programs = [[1, PMT_PID]], fields) {
			return stream.packet({
				pid: 0,
				payload: withPointer(buildPat(programs, fields)),
				unitStart: true,
			})
		},

		pmt(streams = DEFAULT_STREAMS, pid = PMT_PID, fields) {
			return stream.packet({
				pid,
				payload: withPointer(buildPmt(streams, true, fields)),
				unitStart: true,
			})
		},

		tables(streams) {
			return stream.pat().pmt(streams)
		},

		pes(pid, pes) {
			for (let offset = 0; offset < pes.length; offset += 184) {
				stream.packet({ pid, payload: pes.subarray(offset, offset + 184), unitStart: offset === 0 })
			}
			return stream
		},

		video(pts, dts, units, pid = VIDEO_PID) {
			return stream.pes(
				pid,
				buildPes(0xe0, annexB(units), {
					pts,
					dts: dts === pts ? undefined : dts,
					bounded: false,
				}),
			)
		},

		audio(pts, frames, pid = AUDIO_PID) {
			return stream.pes(pid, buildPes(0xc0, concat(frames), { pts }))
		},

		id3(pts, data, pid = ID3_PID) {
			return stream.pes(pid, buildPes(0xbd, data, { pts }))
		},

		bytes() {
			return concat(packets) as Uint8Array<ArrayBuffer>
		},
	}

	return stream
}

/** Reads a file of `test/fixtures`. */
export function loadFixture(name: string): Uint8Array<ArrayBuffer> {
	return new Uint8Array(fs.readFileSync(new URL(`../fixtures/${name}`, import.meta.url)))
}

/** The samples of the track with `type`, or an empty list. */
export function samplesOf(result: DemuxResult, type: 'video' | 'audio'): MediaSample[] {
	return result.tracks.find(track => track.type === type)?.samples ?? []
}

/** The defect codes of a result, in order. */
export function codesOf(result: DemuxResult): string[] {
	return result.defects.map(defect => defect.code)
}

/** A sample with each unit as a plain array, for a comparison of the bytes. */
export function plain(sample: MediaSample): unknown {
	return { ...sample, units: sample.units.map(unit => Array.from(unit)) }
}

/** The tracks, metadata, and defects of several results as one result. Samples of one track type are joined in order. */
export function collect(results: DemuxResult[]): DemuxResult {
	const all: DemuxResult = { tracks: [], metadata: [], defects: [] }

	for (const result of results) {
		for (const track of result.tracks) {
			const existing = all.tracks.find(item => item.type === track.type)
			if (existing) {
				existing.samples.push(...track.samples)
			} else {
				all.tracks.push({ ...track, samples: [...track.samples] })
			}
		}
		all.metadata.push(...result.metadata)
		all.defects.push(...result.defects)
	}

	return all
}

/** Splits `data` into chunks of `size` bytes, each in its own buffer. */
export function chunksOf(data: Uint8Array, size: number): Uint8Array<ArrayBuffer>[] {
	const chunks: Uint8Array<ArrayBuffer>[] = []
	for (let offset = 0; offset < data.length; offset += size) {
		chunks.push(data.slice(offset, offset + size))
	}
	return chunks
}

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
import { buildPes, buildPmt, concat } from './ts/tsBytes.ts'
import {
	AAC_FRAME,
	adts,
	AUD,
	AUDIO_PID,
	chunksOf,
	codesOf,
	createStream,
	DEFAULT_STREAMS,
	deltaFrame,
	FRAME,
	idr,
	keyFrame,
	loadFixture,
	PMT_PID,
	PPS,
	samplesOf,
	SPS,
	VIDEO_PID,
	type Stream,
} from './util/stream.ts'

// Defective input. Each test must end, with a result or with a `TransmuxError`.

const T = 900000

function create(): TsDemuxer {
	return createTsDemuxer({ codecs: [avcCodec, aacCodec, mpegAudioCodec] })
}

function build(): Stream {
	const stream = createStream().tables()
	for (let i = 0; i < 6; i++) {
		stream.video(
			T + i * FRAME,
			T + i * FRAME,
			i === 0 ? [AUD, SPS, PPS, idr(500, i)] : deltaFrame(i),
		)
		stream.audio(T + i * 2 * AAC_FRAME, [adts(150, i), adts(150, i + 10)])
	}
	return stream
}

// Runs a whole input and returns the result, or the code of the `TransmuxError`. Another error fails the test.
function run(input: Uint8Array, chunkSize?: number): DemuxResult | string {
	const demuxer = create()

	try {
		if (chunkSize) {
			for (const chunk of chunksOf(input, chunkSize)) {
				demuxer.push(chunk)
			}
			return demuxer.flush()
		}
		return demuxer.flush(input)
	} catch (error) {
		if (error instanceof TransmuxError) {
			return error.code
		}
		throw error
	}
}

// A small generator of pseudo-random numbers, so each run has the same input.
function createRandom(seed: number): () => number {
	let state = seed
	return () => {
		state = (Math.imul(state, 1664525) + 1013904223) >>> 0
		return state / 2 ** 32
	}
}

describe('createTsDemuxer with defective input', () => {
	describe('a lost sync byte', () => {
		it('throws SYNC_BYTE_MISSING for a packet with another first byte', () => {
			const stream = build()
			stream.packets[5][0] = 0x00

			equal(run(stream.bytes()), 'SYNC_BYTE_MISSING')
			equal(run(stream.bytes(), 1), 'SYNC_BYTE_MISSING')
			equal(run(stream.bytes(), 4096), 'SYNC_BYTE_MISSING')
		})

		it('throws SYNC_BYTE_MISSING for a stream with one lost byte', () => {
			const bytes = build().bytes()
			const shifted = concat([bytes.subarray(0, 1000), bytes.subarray(1001)])

			equal(run(shifted), 'SYNC_BYTE_MISSING')
			equal(run(shifted, 187), 'SYNC_BYTE_MISSING')
		})

		it('throws SYNC_BYTE_MISSING for an input that is not a transport stream', () => {
			equal(run(new Uint8Array(1000)), 'SYNC_BYTE_MISSING')
			equal(run(new Uint8Array([0x49, 0x44, 0x33, 4, 0, 0, 0, 0, 0, 0])), 'SYNC_BYTE_MISSING')
			equal(run(loadFixture('h264-aac.mpegts').subarray(1)), 'SYNC_BYTE_MISSING')
		})

		it('throws SYNC_BYTE_MISSING for a partial packet with another first byte', () => {
			const demuxer = create()

			throws(
				() => demuxer.push(concat([build().bytes(), new Uint8Array([0x00, 0x47])])),
				(error: unknown) => error instanceof TransmuxError && error.code === 'SYNC_BYTE_MISSING',
			)
		})
	})

	describe('a truncated packet', () => {
		it('reports PARTIAL_PES_PACKET for a PES packet that ends in a truncated packet', () => {
			const bytes = build().bytes()
			// The last packet is the second packet of an audio PES packet.
			const result = create().flush(bytes.subarray(0, bytes.length - 50))
			const whole = create().flush(bytes)

			deepEqual(result.defects, [
				{ code: 'PARTIAL_PES_PACKET', pid: AUDIO_PID },
				{ code: 'PARTIAL_PACKET' },
			])
			equal(samplesOf(result, 'audio').length, samplesOf(whole, 'audio').length - 2)
			equal(samplesOf(result, 'video').length, samplesOf(whole, 'video').length)
		})

		it('keeps the truncated packet, so the next call completes it', () => {
			const bytes = build().bytes()
			const demuxer = create()
			demuxer.push(bytes.slice(0, bytes.length - 50))
			const result = demuxer.flush(bytes.slice(bytes.length - 50))

			deepEqual(result.defects, [])
		})

		it('removes the truncated packet at flush, so the next segment starts at its first packet', () => {
			const bytes = build().bytes()
			const demuxer = create()
			const first = demuxer.flush(bytes.subarray(0, bytes.length - 50))
			const second = demuxer.flush(bytes)

			ok(codesOf(first).includes('PARTIAL_PACKET'))
			equal(codesOf(second).includes('PARTIAL_PACKET'), false)
			equal(samplesOf(second, 'video').length, 6)
		})

		it('ends for each length of an ffmpeg file that is cut inside its last packets', () => {
			const bytes = loadFixture('h264-aac.mpegts')

			for (let cut = 1; cut <= 400; cut += 7) {
				const result = run(bytes.subarray(0, bytes.length - cut))
				ok(typeof result !== 'string')
				ok(samplesOf(result, 'video').length >= 49)
			}
		})

		it('ends for an input of one partial packet', () => {
			equal(run(build().bytes().subarray(0, 100)), 'PROGRAM_TABLE_MISSING')
			equal(run(new Uint8Array([0x47])), 'PROGRAM_TABLE_MISSING')
		})
	})

	describe('a PES length that exceeds the input', () => {
		function oversized(): Uint8Array {
			const pes = buildPes(0xc0, concat([adts(150, 1), adts(150, 2)]), { pts: T })
			// The PES_packet_length states 60,000 bytes.
			pes[4] = 0xea
			pes[5] = 0x60
			return pes
		}

		it('reports PARTIAL_PES_PACKET at flush, and the bytes are absent', () => {
			const result = create().flush(createStream().tables().pes(AUDIO_PID, oversized()).bytes())

			deepEqual(result.defects, [{ code: 'PARTIAL_PES_PACKET', pid: AUDIO_PID }])
			deepEqual(result.tracks, [])
		})

		it('reports PARTIAL_PES_PACKET when the next PES packet starts', () => {
			const stream = createStream()
				.tables()
				.pes(AUDIO_PID, oversized())
				.audio(T + 2 * AAC_FRAME, [adts(13, 3)])
			const result = create().flush(stream.bytes())

			deepEqual(result.defects, [{ code: 'PARTIAL_PES_PACKET', pid: AUDIO_PID }])
			equal(samplesOf(result, 'audio').length, 1)
		})

		it('ends for a video PES packet with a length that exceeds the input', () => {
			const pes = buildPes(
				0xe0,
				concat([
					new Uint8Array([0, 0, 0, 1]),
					AUD,
					new Uint8Array([0, 0, 0, 1]),
					SPS,
					new Uint8Array([0, 0, 0, 1]),
					PPS,
					new Uint8Array([0, 0, 0, 1]),
					idr(300),
				]),
				{ pts: T },
			)
			pes[4] = 0xff
			pes[5] = 0xff
			const result = create().flush(createStream().tables().pes(VIDEO_PID, pes).bytes())

			deepEqual(result.defects, [{ code: 'PARTIAL_PES_PACKET', pid: VIDEO_PID }])
			deepEqual(result.tracks, [])
		})

		it('ends for a frame length that exceeds the PES packets', () => {
			// The ADTS header states 8,000 bytes, and the stream has 20.
			const frame = adts(13, 1, { frameLength: 8000 })
			const stream = createStream()
				.tables()
				.audio(T, [frame])
				.audio(T + AAC_FRAME, [frame])
			const result = create().flush(stream.bytes())

			deepEqual(result.tracks, [])
			deepEqual(result.defects, [])
		})

		it('ends for an ADTS frame length below the header length', () => {
			const frame = adts(13, 1, { frameLength: 3 })

			equal(run(createStream().tables().audio(T, [frame, frame]).bytes()), 'INVALID_AUDIO_HEADER')
		})
	})

	describe('a PMT that never arrives', () => {
		it('throws PROGRAM_TABLE_MISSING at flush for a stream with a PAT and no PMT', () => {
			const stream = createStream().pat()
			for (let i = 0; i < 200; i++) {
				stream.video(T + i * FRAME, T + i * FRAME, i === 0 ? keyFrame(i) : deltaFrame(i))
			}

			equal(run(stream.bytes()), 'PROGRAM_TABLE_MISSING')
			equal(run(stream.bytes(), 188), 'PROGRAM_TABLE_MISSING')
		})

		it('returns empty results from push while the PMT is absent', () => {
			const demuxer = create()
			const stream = createStream()
				.pat()
				.video(T, T, keyFrame())
				.video(T + FRAME, T + FRAME, deltaFrame())

			for (const chunk of chunksOf(stream.bytes(), 100)) {
				deepEqual(demuxer.push(chunk), { tracks: [], metadata: [], defects: [] })
			}
		})

		it('throws PROGRAM_TABLE_MISSING for a PMT that is not complete', () => {
			const stream = createStream().pat().pmt().video(T, T, keyFrame())
			// The section_length of the PMT states more bytes than the stream has.
			const packet = stream.packets[1]
			const section = packet.length - buildPmt(DEFAULT_STREAMS).length
			packet[section + 1] |= 0x0f

			equal(run(stream.bytes()), 'PROGRAM_TABLE_MISSING')
		})

		it('throws PROGRAM_TABLE_MISSING for a PAT that names its own PID or has no program', () => {
			equal(
				run(createStream().pat([]).pmt().video(T, T, keyFrame()).bytes()),
				'PROGRAM_TABLE_MISSING',
			)
			equal(
				run(
					createStream()
						.pat([[0, 0x10]])
						.pmt()
						.video(T, T, keyFrame())
						.bytes(),
				),
				'PROGRAM_TABLE_MISSING',
			)
		})

		it('ends for a PMT that names the PID of the PAT or its own PID as a stream', () => {
			const stream = createStream()
				.tables([
					{ streamType: 0x1b, pid: 0 },
					{ streamType: 0x1b, pid: 0x1000 },
					{ streamType: 0x1b, pid: VIDEO_PID },
				])
				.video(T, T, keyFrame())
			const result = create().flush(stream.bytes())

			equal(result.tracks[0].pid, VIDEO_PID)
		})
	})

	describe('other defective input', () => {
		it('ends for a NAL unit that continues over many PES packets', () => {
			const stream = createStream()
				.tables()
				.video(T, T, [AUD, SPS, PPS, idr(100)])
			const piece = new Uint8Array(170).fill(0x55)
			for (let i = 0; i < 6000; i++) {
				stream.pes(VIDEO_PID, buildPes(0xe0, piece, { bounded: false }))
			}
			const start = Date.now()
			const result = create().flush(stream.bytes())

			equal(samplesOf(result, 'video')[0].units[3].length, 100 + 6000 * 170)
			ok(Date.now() - start < 2000)
		})

		it('ends in linear time for 16,000 PES packets of one byte after a NAL unit of 1 MB', () => {
			const stream = createStream()
				.tables()
				.video(T, T, [AUD, SPS, PPS, idr(1 << 20)])
			for (let i = 0; i < 16000; i++) {
				stream.pes(VIDEO_PID, buildPes(0xe0, new Uint8Array([i % 2]), { bounded: false }))
			}
			const start = Date.now()
			const result = create().flush(stream.bytes())

			equal(samplesOf(result, 'video')[0].units[3].length, (1 << 20) + 16000)
			ok(Date.now() - start < 2000)
		})

		it('ends in linear time for 16,000 PES packets with only a start code after a NAL unit of 1 MB', () => {
			const stream = createStream()
				.tables()
				.video(T, T, [AUD, SPS, PPS, idr(1 << 20)])
			for (let i = 0; i < 16000; i++) {
				stream.pes(
					VIDEO_PID,
					buildPes(0xe0, new Uint8Array(i % 2 ? [0, 0, 1] : [0, 0, 0]), { bounded: false }),
				)
			}
			const start = Date.now()
			const result = create().flush(stream.bytes())

			equal(samplesOf(result, 'video')[0].units[3].length, 1 << 20)
			ok(Date.now() - start < 2000)
		})

		it('ends in linear time for 16,000 PAT packets that change the PMT PID after 16,000 media packets', () => {
			const stream = createStream()
			for (let i = 0; i < 16000; i++) {
				stream.packet({ pid: VIDEO_PID, payload: new Uint8Array(184).fill(0x55) })
			}
			for (let i = 0; i < 16000; i++) {
				stream.pat([[1, PMT_PID + (i % 2)]])
			}
			const start = Date.now()

			throws(() => create().flush(stream.bytes()), { code: 'PROGRAM_TABLE_MISSING' })
			ok(Date.now() - start < 2000)
		})

		it('reads a PMT that arrives before the PAT and before a PAT that changes the PMT PID', () => {
			const other = PMT_PID + 1
			const stream = createStream()
				.pmt(undefined, other)
				.video(T, T, keyFrame(1))
				.pat([[1, PMT_PID]])
				.video(T + FRAME, T + FRAME, deltaFrame(1))
				.pat([[1, other]])
				.video(T + 2 * FRAME, T + 2 * FRAME, deltaFrame(2))
			const result = create().flush(stream.bytes())

			equal(samplesOf(result, 'video').length, 3)
			deepEqual(result.defects, [])
		})

		it('ends for a stream of start codes with no NAL unit', () => {
			const stream = createStream().tables()
			for (let i = 0; i < 50; i++) {
				stream.pes(
					VIDEO_PID,
					buildPes(0xe0, new Uint8Array([0, 0, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0]), {
						pts: T + i,
						bounded: false,
					}),
				)
			}

			deepEqual(create().flush(stream.bytes()), { tracks: [], metadata: [], defects: [] })
		})

		it('ends for PES packets with no payload and for packets with no bytes after the header', () => {
			const stream = createStream().tables()
			stream.pes(VIDEO_PID, buildPes(0xe0, new Uint8Array(0), { pts: T, bounded: false }))
			stream.pes(AUDIO_PID, buildPes(0xc0, new Uint8Array(0), { pts: T }))
			stream.packet({ pid: VIDEO_PID, unitStart: true, payload: new Uint8Array(0) })
			stream.packet({ pid: AUDIO_PID, unitStart: true, payload: new Uint8Array([0, 0]) })
			stream.packet({ pid: AUDIO_PID, unitStart: true, payload: new Uint8Array([0, 0, 1]) })
			const result = create().flush(stream.bytes())

			deepEqual(result.tracks, [])
			ok(
				codesOf(result).every(
					code =>
						code === 'PARTIAL_PES_PACKET' ||
						code === 'INVALID_PES_PACKET' ||
						// A packet with an adaptation field of 184 bytes and no payload byte.
						code === 'INVALID_ADAPTATION_FIELD',
				),
			)
		})

		it('ends for a file with changed bytes, with a result or a TransmuxError', () => {
			const original = loadFixture('h264-aac.mpegts')
			const random = createRandom(826)
			const outcomes = new Set<string>()

			for (let round = 0; round < 300; round++) {
				const bytes = original.slice()
				const changes = 1 + Math.floor(random() * 8)
				for (let i = 0; i < changes; i++) {
					bytes[Math.floor(random() * bytes.length)] = Math.floor(random() * 256)
				}
				const result = run(bytes, round % 3 === 0 ? 1000 : undefined)
				outcomes.add(typeof result === 'string' ? result : 'result')
			}

			ok(outcomes.has('result'))
		})

		it('ends for a file with changed packet headers and PES headers', () => {
			const original = loadFixture('h264-aac.mpegts')
			const random = createRandom(827)

			for (let round = 0; round < 300; round++) {
				const bytes = original.slice()
				const packet = Math.floor(random() * (bytes.length / 188)) * 188
				// The first 24 bytes of a packet hold the header, the adaptation field, and a PES header.
				for (let i = 0; i < 4; i++) {
					bytes[packet + 1 + Math.floor(random() * 23)] = Math.floor(random() * 256)
				}
				run(bytes)
			}
		})

		it('ends for random bytes with sync bytes', () => {
			const random = createRandom(828)

			for (let round = 0; round < 50; round++) {
				const bytes = new Uint8Array(188 * 200)
				for (let i = 0; i < bytes.length; i++) {
					bytes[i] = i % 188 === 0 ? 0x47 : Math.floor(random() * 256)
				}
				// PID 0 for some packets, so the demuxer reads tables from random bytes.
				for (let i = 0; i < bytes.length; i += 188 * 3) {
					bytes[i + 1] &= 0xe0
					bytes[i + 2] = 0
				}
				run(bytes)
			}
		})
	})
})

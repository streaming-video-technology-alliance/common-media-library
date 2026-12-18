import type { DemuxCodec } from './DemuxCodec.ts'
import type { DemuxCodecImplementation } from './codec/DemuxCodecImplementation.ts'
import type { TrackOutput } from './codec/TrackOutput.ts'
import type { TrackReader } from './codec/TrackReader.ts'
import { addDefect } from './codec/addDefect.ts'
import type { DemuxedTrack } from './DemuxedTrack.ts'
import type { DemuxResult } from './DemuxResult.ts'
import type { StreamDefect } from './StreamDefect.ts'
import {
	STREAM_DEFECT_CODE_CONTINUITY_ERROR,
	STREAM_DEFECT_CODE_INVALID_ADAPTATION_FIELD,
	STREAM_DEFECT_CODE_INVALID_PES_PACKET,
	STREAM_DEFECT_CODE_PARTIAL_FRAME_DROPPED,
	STREAM_DEFECT_CODE_PARTIAL_PACKET,
	STREAM_DEFECT_CODE_PARTIAL_PES_PACKET,
	STREAM_DEFECT_CODE_PES_WITHOUT_PTS,
	STREAM_DEFECT_CODE_SCRAMBLED_PACKET,
	STREAM_DEFECT_CODE_UNSUPPORTED_STREAM,
} from './StreamDefectCode.ts'
import { TransmuxError } from './TransmuxError.ts'
import {
	TRANSMUX_ERROR_CODE_NO_SUPPORTED_STREAM,
	TRANSMUX_ERROR_CODE_PROGRAM_TABLE_MISSING,
} from './TransmuxErrorCode.ts'
import { createPesState } from './ts/createPesState.ts'
import { createPsiSectionState } from './ts/createPsiSectionState.ts'
import { createTsPacketHeader } from './ts/createTsPacketHeader.ts'
import { createTsPacketReaderState } from './ts/createTsPacketReaderState.ts'
import { extendTimestamp } from './ts/extendTimestamp.ts'
import { flushPes } from './ts/flushPes.ts'
import { isContinuityError } from './ts/isContinuityError.ts'
import { isDuplicatePacket } from './ts/isDuplicatePacket.ts'
import type { PesState } from './ts/PesState.ts'
import type { PmtStream } from './ts/PmtStream.ts'
import type { PsiSectionState } from './ts/PsiSectionState.ts'
import { pushPesPayload } from './ts/pushPesPayload.ts'
import { readPat } from './ts/readPat.ts'
import { readPesPacket } from './ts/readPesPacket.ts'
import { readPmt } from './ts/readPmt.ts'
import { readPsiSections } from './ts/readPsiSections.ts'
import { readTsPacketHeader } from './ts/readTsPacketHeader.ts'
import { readTsPackets } from './ts/readTsPackets.ts'
import type { TsDemuxer } from './TsDemuxer.ts'
import type { TsDemuxerConfig } from './TsDemuxerConfig.ts'
import { equalBytes } from './util/equalBytes.ts'

const PAT_PID = 0
// The `stream_type` of timed metadata in a PES packet. HLS carries ID3 with this type.
const ID3_STREAM_TYPE = 0x15
// The number of PID values. A PAT entry is kept as the program_number times this number, plus the program_map_PID.
const PID_COUNT = 0x2000

// The state of one track. It stays until `reset`, and until the PMT selects another codec for the type.
type Track = TrackOutput & {
	readonly codec: DemuxCodecImplementation
	readonly reader: TrackReader
	// The last timestamp of the stream, as the reference for the rollover extension.
	reference: number | undefined
}

// The state of one PID. It stays until `flush` or `reset`.
type Pid = {
	readonly pid: number
	// The continuity_counter of the last packet, or -1.
	counter: number
	// `true` if the last packet has a payload.
	payload: boolean
	// The buffer and the offset of the last packet, for the bytes of a duplicate packet.
	last: Uint8Array | undefined
	lastOffset: number
	// `true` after the demuxer removed a duplicate of the last packet.
	duplicate: boolean
	// `true` while the payloads belong to no PES packet.
	orphan: boolean
	readonly psi: PsiSectionState
	readonly pes: PesState
	// The track of the PID. `undefined` for the PAT, the PMT, and an ID3 stream.
	track: Track | undefined
	readonly onPes: (pes: Uint8Array<ArrayBuffer>, truncated: boolean) => void
}

// A codec object of the package has the members of `DemuxCodecImplementation`. Another object matches no stream.
function findCodec(
	codecs: readonly DemuxCodec[],
	streamType: number,
): DemuxCodecImplementation | undefined {
	for (const codec of codecs) {
		const { streamTypes } = codec as Partial<DemuxCodecImplementation>

		if (streamTypes && streamTypes.indexOf(streamType) >= 0) {
			return codec as DemuxCodecImplementation
		}
	}

	return undefined
}

/**
 * Create a demuxer that reads the samples of MPEG-2 TS segments.
 *
 * `push` returns the samples that are complete after its data. `flush` ends the input and returns the remaining samples.
 * `reset` removes all state. Call `reset` before a segment that does not follow the previous segment.
 *
 * The demuxer reads the first program of the PAT. In a PAT with more than one section, that program is in the section with the lowest `section_number` that has a program.
 * A version of the PAT applies when the demuxer has each section of that version, from 0 to the `last_section_number`. Until then, the earlier version applies.
 * It reads one video stream and one audio stream of the PMT.
 * Each is the first stream of its type that has a codec in `config.codecs`.
 * The ID3 stream is the first stream of the PMT with the `stream_type` 0x15. The demuxer reads no descriptor.
 * `metadata` has the payload of each PES packet of the ID3 stream.
 * The demuxer checks the `CRC_32` of each PAT section and each PMT section. A section with an error is not a PAT or a PMT, with no report.
 * Each input between two `flush` calls needs a PAT and a PMT. The demuxer keeps the packets before the PMT.
 * A PMT with no stream entry ends the PES packets in progress. The demuxer then waits for the next PMT, as before the first PMT.
 * A PAT that gives the first program another `program_number` does the same, and the demuxer waits for a PMT of that program.
 * A complete version of the PAT with no program does the same, and the demuxer waits for a PAT with a program.
 * A PAT that gives the same program another PMT PID changes no stream until a PMT arrives on that PID.
 * A `flush` with no byte of input since the last `flush` or `reset` returns an empty result.
 * A partial TS packet stays between two `push` calls. `flush` removes it and reports `PARTIAL_PACKET`.
 *
 * The demuxer extends each PTS and DTS past the rollover of the 33-bit field.
 * The duration of a video sample is the DTS of the next sample minus its own DTS. So `push` keeps the last video sample.
 * At `flush`, the last video sample gets the duration of the sample before it, or 0 if the stream had no earlier sample.
 * The first audio sample of a track has the time of its PES header. Each later audio sample of that track follows the sample before it.
 * An audio format change inside one result ends the track and starts a new track. The result then has two audio tracks.
 *
 * The `config` of a video track has each SPS and each PPS that the demuxer keeps, one for each id.
 * The first slice of the first sample of the result names a PPS, and that PPS names an SPS. That SPS gives `width`, `height`, and `codec`.
 * A sample is absent if the demuxer does not keep the PPS and the SPS that its first slice names.
 *
 * The demuxer repairs nothing. The result lists each defect of the stream in `defects`.
 *
 * The demuxer can keep views over a buffer of `push`. Do not change that buffer before the next `flush` or `reset` returns.
 * The samples of a result are views over buffers that the demuxer allocates.
 *
 * @param config - The codecs that the demuxer reads.
 * @returns The demuxer.
 *
 * @throws A `TransmuxError`. The `code` is one of `SYNC_BYTE_MISSING`, `PROGRAM_TABLE_MISSING`, `NO_SUPPORTED_STREAM`,
 * `INVALID_AUDIO_HEADER`, `UNSUPPORTED_AUDIO_FORMAT`, `DTS_NOT_INCREASING`, and `VALUE_OUT_OF_RANGE`.
 * After an error, the state is not defined. Call `reset`.
 *
 * @example
 * {@includeCode ../test/createTsDemuxer.test.ts#example}
 *
 * @public
 */
export function createTsDemuxer(config: TsDemuxerConfig): TsDemuxer {
	const codecs = config.codecs
	const header = createTsPacketHeader()
	let packets = createTsPacketReaderState()
	let pids = new Map<number, Pid>()
	let pmtPid = -1
	// The program_number of the program that the demuxer reads.
	let pmtProgram = -1
	// The first program of each PAT section, by its version_number and then by its section_number. -1 for a section with no program.
	// A section_number above the last_section_number is kept and not read.
	let patSections: ((number | undefined)[] | undefined)[] = []
	// The version_number of the PAT version that applies, or -1.
	let patApplied = -1
	// The last PMT section, to find a change.
	let pmt: Uint8Array | undefined
	// The index in the queue of the PMT packet that `readQueuedPmt` reads, or -1.
	let queuedPmtIndex = -1
	// `true` after a PMT of that packet selected the streams.
	let queuedPmtFound = false
	// The packets before the PMT, as a buffer and an offset for each packet. `undefined` for a packet that `readQueuedPmt` read.
	let queuedBuffers: (Uint8Array | undefined)[] = []
	let queuedOffsets: number[] = []
	// The queue indices of the packets of each PID.
	let queuedIndices = new Map<number, number[]>()
	let video: Track | undefined
	let audio: Track | undefined
	let metadataReference: number | undefined
	let expectedTime: number | undefined
	// The defects of `reset`, for the next result.
	let carried: StreamDefect[] = []
	// `true` if the input has a byte since the last `flush` or `reset`.
	let received = false
	let result: DemuxResult = { tracks: [], metadata: [], defects: [] }

	function onPes(entry: Pid, pes: Uint8Array<ArrayBuffer>, truncated: boolean): void {
		const { pid, track } = entry
		const { defects } = result
		let packet = truncated ? undefined : readPesPacket(pes)

		// A PES_packet_length of 0 is allowed only for a video stream (ITU-T H.222.0, clause 2.4.3.7).
		if (
			packet &&
			packet.hasHeader &&
			packet.packetLength === 0 &&
			!(track && track.codec.type === 'video')
		) {
			packet = undefined
		}

		if (!packet) {
			addDefect(
				defects,
				truncated ? STREAM_DEFECT_CODE_PARTIAL_PES_PACKET : STREAM_DEFECT_CODE_INVALID_PES_PACKET,
				pid,
			)
			if (track) {
				track.reader.drop(track)
			}
			return
		}

		// RFC 826 contract rule 31.
		if (!packet.hasHeader) {
			return
		}

		let { pts, dts } = packet

		// RFC 826 contract rule 7.
		if (pts !== undefined) {
			pts = extendTimestamp(pts, track ? track.reference : metadataReference)
			dts = dts === undefined ? pts : extendTimestamp(dts, pts)

			if (track) {
				track.reference = dts
			} else {
				metadataReference = dts
			}
		}

		if (track) {
			track.reader.push(pts, dts, packet.payload, track)
		} else if (pts === undefined) {
			addDefect(defects, STREAM_DEFECT_CODE_PES_WITHOUT_PTS, pid)
		} else {
			result.metadata.push({ pts, data: packet.payload })
		}
	}

	function createPid(pid: number, track?: Track): Pid {
		const entry: Pid = {
			pid,
			counter: -1,
			payload: false,
			last: undefined,
			lastOffset: 0,
			duplicate: false,
			orphan: false,
			psi: createPsiSectionState(),
			pes: createPesState(),
			track,
			onPes: (pes, truncated) => onPes(entry, pes, truncated),
		}

		pids.set(pid, entry)
		return entry
	}

	function drainQueue(): void {
		const buffers = queuedBuffers
		const offsets = queuedOffsets

		queuedBuffers = []
		queuedOffsets = []
		queuedIndices = new Map()

		for (let i = 0; i < buffers.length; i++) {
			const buffer = buffers[i]

			if (buffer) {
				onPacket(buffer, offsets[i])
			}
		}
	}

	// Reads the queued packets before the PMT packet that `readQueuedPmt` reads. The packets after it stay in the queue.
	function drainQueueBeforePmt(): void {
		const buffers = queuedBuffers

		for (let i = 0; i < queuedPmtIndex && buffers === queuedBuffers; i++) {
			const buffer = buffers[i]

			if (buffer) {
				buffers[i] = undefined
				onPacket(buffer, queuedOffsets[i])
			}
		}
	}

	// Reads the queued packets of the PMT PID, until one of them has a PMT.
	// The queued packets after that packet are read after its last section, so each section is read in the order of the stream.
	function readQueuedPmt(): void {
		const indices = queuedIndices.get(pmtPid)
		const buffers = queuedBuffers

		if (!indices) {
			return
		}

		queuedIndices.delete(pmtPid)

		for (const index of indices) {
			const buffer = buffers[index]

			// `drainQueue` read the later packets.
			if (!buffer || buffers !== queuedBuffers) {
				return
			}

			buffers[index] = undefined
			queuedPmtIndex = index
			queuedPmtFound = false
			onPacket(buffer, queuedOffsets[index])
			queuedPmtIndex = -1

			if (queuedPmtFound) {
				drainQueue()
				return
			}
		}
	}

	function selectTrack(
		current: Track | undefined,
		codec: DemuxCodecImplementation,
		pid: number,
	): Track {
		if (current && current.codec === codec) {
			current.pid = pid
			return current
		}

		return {
			pid,
			track: undefined,
			tracks: result.tracks,
			defects: result.defects,
			codec,
			reader: codec.createReader(),
			reference: expectedTime,
		}
	}

	// Ends a track that a new PMT replaced. The result keeps its samples.
	function endTrack(track: Track | undefined, current: Track | undefined): void {
		if (!track || track === current) {
			return
		}

		track.reader.flush(track)

		if (track.reader.hasPartialFrame()) {
			addDefect(result.defects, STREAM_DEFECT_CODE_PARTIAL_FRAME_DROPPED, track.pid)
		}

		if (track.track) {
			result.tracks.push(track.track)
		}
	}

	// Ends the PES packet in progress of each PID that is not in `pids` with the same use.
	function endRemovedPids(previous: Map<number, Pid>): void {
		previous.forEach(entry => {
			if (pids.get(entry.pid) !== entry) {
				flushPes(entry.pes, entry.onPes)
			}
		})
	}

	// RFC 826 contract rule 2.
	function selectStreams(streams: PmtStream[]): void {
		const previous = pids
		const previousVideo = video
		const previousAudio = audio
		let videoPid = -1
		let audioPid = -1
		let metadataPid = -1
		let supported = false

		pids = new Map()
		keepPid(previous, PAT_PID)
		keepPid(previous, pmtPid)

		for (const { pid, streamType } of streams) {
			if (pids.has(pid)) {
				continue
			}

			const codec = findCodec(codecs, streamType)

			if (streamType === ID3_STREAM_TYPE) {
				if (metadataPid < 0) {
					metadataPid = pid
					if (!keepPid(previous, pid, undefined)) {
						createPid(pid)
					}
				}
			} else if (!codec) {
				addDefect(result.defects, STREAM_DEFECT_CODE_UNSUPPORTED_STREAM, pid)
			} else {
				supported = true

				if (codec.type === 'video' && videoPid < 0) {
					videoPid = pid
					video = selectTrack(video, codec, pid)
					if (!keepPid(previous, pid, video)) {
						createPid(pid, video)
					}
				} else if (codec.type === 'audio' && audioPid < 0) {
					audioPid = pid
					audio = selectTrack(audio, codec, pid)
					if (!keepPid(previous, pid, audio)) {
						createPid(pid, audio)
					}
				}
			}
		}

		if (!supported) {
			throw new TransmuxError(
				TRANSMUX_ERROR_CODE_NO_SUPPORTED_STREAM,
				`PMT: expected a stream with a codec in codecs, received the stream types ${streams.map(stream => stream.streamType).join(', ')}`,
			)
		}

		endRemovedPids(previous)
		endTrack(previousVideo, video)
		endTrack(previousAudio, audio)
	}

	// Keeps the state of a PID if the PID has the same use as before. Returns `false` if the PID needs a new state.
	function keepPid(previous: Map<number, Pid>, pid: number, track?: Track): boolean {
		const entry = previous.get(pid)

		if (!entry || entry.track !== track) {
			return false
		}

		pids.set(pid, entry)
		return true
	}

	// RFC 826 contract rule 1 and ITU-T H.222.0, clause 2.4.4.1. A version of the PAT applies when the demuxer has each of its sections.
	// The program is the first program of the section with the lowest section_number that has a program.
	function onPat(section: Uint8Array): void {
		const pat = readPat(section)

		if (!pat) {
			return
		}

		const { version } = pat
		let sections = patSections[version]

		if (!sections) {
			sections = patSections[version] = []
		}

		sections[pat.sectionNumber] = pat.pid < 0 ? -1 : pat.programNumber * PID_COUNT + pat.pid

		let program = -1

		for (let index = pat.lastSectionNumber; index >= 0; index--) {
			const entry = sections[index]

			// The demuxer waits for a section of the version. The earlier version applies.
			if (entry === undefined) {
				return
			}

			if (entry >= 0) {
				program = entry
			}
		}

		// The version applies. The sections of the version that applied before are removed.
		if (version !== patApplied) {
			if (patApplied >= 0) {
				patSections[patApplied] = undefined
			}

			patApplied = version
		}

		// A complete version of the PAT with no program. The streams end, and the demuxer waits for a PAT with a program, as before the first PAT.
		if (program < 0) {
			if (pmtPid >= 0) {
				pmtPid = -1
				pmtProgram = -1
				waitForPmt()
			}

			return
		}

		const pid = program % PID_COUNT
		const programNumber = (program - pid) / PID_COUNT
		const changed = programNumber !== pmtProgram

		pmtProgram = programNumber

		if (pid !== pmtPid) {
			const replaced = pids.get(pid)

			pids.delete(pmtPid)
			pmtPid = pid
			createPid(pid)

			if (replaced) {
				flushPes(replaced.pes, replaced.onPes)
			}
		}

		// Another program_number for the first program. The streams of the earlier program end, as for a PMT with no stream entry.
		if (changed && pmt) {
			waitForPmt()
		}

		readQueuedPmt()
	}

	// Ends the PES packets in progress. The demuxer then waits for the next PMT, as before the first PMT.
	// The callers are a PMT with no stream entry (RFC 826 contract rule 37), a PAT with another first program, and a PAT with no program.
	function waitForPmt(): void {
		const previous = pids

		pmt = undefined
		pids = new Map()
		keepPid(previous, PAT_PID)
		keepPid(previous, pmtPid)
		endRemovedPids(previous)
	}

	function onPmt(section: Uint8Array): void {
		if (pmt && equalBytes(pmt, section)) {
			return
		}

		const streams = readPmt(section, pmtProgram)

		if (!streams) {
			return
		}

		// A PMT with no stream entry (ITU-T H.222.0, clause 2.4.3.5).
		if (streams.length === 0) {
			if (pmt) {
				waitForPmt()
			}

			return
		}

		pmt = section.slice()
		selectStreams(streams)

		// RFC 826 contract rule 3.
		if (queuedPmtIndex < 0) {
			drainQueue()
		} else {
			queuedPmtFound = true
			drainQueueBeforePmt()
		}
	}

	function onPacket(packet: Uint8Array, offset: number): void {
		readTsPacketHeader(packet, offset, header)

		const pid = header.pid

		// RFC 826 contract rule 3.
		if (pid !== PAT_PID && (pmtPid < 0 || (pid !== pmtPid && !pmt))) {
			const indices = queuedIndices.get(pid)

			if (indices) {
				indices.push(queuedBuffers.length)
			} else {
				queuedIndices.set(pid, [queuedBuffers.length])
			}

			queuedBuffers.push(packet)
			queuedOffsets.push(offset)
			return
		}

		const entry = pids.get(pid)

		if (!entry) {
			return
		}

		const { defects } = result

		const counter = header.continuityCounter
		const hasPayload = header.hasPayload

		// RFC 826 contract rule 24. The packet sets the previous counter and has no expected counter.
		if (header.invalidAdaptationField) {
			addDefect(defects, STREAM_DEFECT_CODE_INVALID_ADAPTATION_FIELD, pid)
			entry.counter = counter
			entry.payload = false
			entry.duplicate = false
			return
		}

		// RFC 826 contract rule 25. The original packet has a payload.
		// A duplicate packet has the bytes of the original packet. With the discontinuity indicator, the counter is enough.
		const repeats =
			counter === entry.counter &&
			hasPayload &&
			entry.payload &&
			entry.last !== undefined &&
			(header.discontinuity || isDuplicatePacket(entry.last, entry.lastOffset, packet, offset))

		// A packet that is not a duplicate packet is an original packet.
		if (!repeats) {
			entry.duplicate = false
		} else if (!entry.duplicate) {
			entry.duplicate = true
			return
		}

		// RFC 826 contract rule 24.
		if (isContinuityError(entry.counter, header)) {
			addDefect(defects, STREAM_DEFECT_CODE_CONTINUITY_ERROR, pid)
		}

		entry.counter = counter
		entry.payload = hasPayload
		entry.last = packet
		entry.lastOffset = offset

		if (!hasPayload) {
			return
		}

		const start = header.payloadStart
		const end = header.payloadEnd
		const unitStart = header.payloadUnitStart

		if (header.scrambled) {
			// The payload_unit_start_indicator ends the PES packet in progress, as the start of the next PES packet does.
			// The packet starts a PES packet that is absent (RFC 826 contract rule 33).
			if (unitStart) {
				entry.orphan = false
				flushPes(entry.pes, entry.onPes)

				if (entry.track) {
					entry.track.reader.drop(entry.track)
				}
			}

			addDefect(defects, STREAM_DEFECT_CODE_SCRAMBLED_PACKET, pid)
			return
		}

		if (pid === PAT_PID) {
			readPsiSections(entry.psi, packet, start, end, unitStart, onPat)
		} else if (pid === pmtPid) {
			readPsiSections(entry.psi, packet, start, end, unitStart, onPmt)
		} else if (unitStart || entry.pes.length > 0) {
			entry.orphan = pushPesPayload(entry.pes, packet.subarray(start, end), unitStart, entry.onPes)

			if (entry.orphan) {
				addDefect(defects, STREAM_DEFECT_CODE_PARTIAL_PES_PACKET, pid)
			}
		} else if (end > start && !entry.orphan) {
			entry.orphan = true
			addDefect(defects, STREAM_DEFECT_CODE_PARTIAL_PES_PACKET, pid)
		}
	}

	function begin(): DemuxResult {
		result = { tracks: [], metadata: [], defects: carried }
		carried = []

		if (video) {
			video.track = undefined
			video.tracks = result.tracks
			video.defects = result.defects
		}
		if (audio) {
			audio.track = undefined
			audio.tracks = result.tracks
			audio.defects = result.defects
		}

		return result
	}

	function end(): DemuxResult {
		const tracks: DemuxedTrack[] = result.tracks

		if (video && video.track) {
			tracks.push(video.track)
		}
		if (audio && audio.track) {
			tracks.push(audio.track)
		}

		return result
	}

	function read(data: Uint8Array): void {
		if (data.length > 0) {
			received = true
			readTsPackets(packets, data, onPacket)
		}
	}

	function removeInputState(): void {
		received = false
		pids = new Map()
		createPid(PAT_PID)
		pmtPid = -1
		pmtProgram = -1
		patSections = []
		patApplied = -1
		pmt = undefined
		queuedPmtIndex = -1
		queuedBuffers = []
		queuedOffsets = []
		queuedIndices = new Map()
	}

	createPid(PAT_PID)

	return {
		push(data: Uint8Array): DemuxResult {
			begin()
			read(data)
			return end()
		},

		flush(data?: Uint8Array): DemuxResult {
			begin()

			if (data) {
				read(data)
			}

			if (!received) {
				return result
			}

			if (!pmt) {
				throw new TransmuxError(
					TRANSMUX_ERROR_CODE_PROGRAM_TABLE_MISSING,
					pmtPid >= 0
						? `TS input: expected a PMT with a stream entry on PID ${pmtPid} before the end of the input, received none`
						: patSections.length === 0
							? 'TS input: expected a PAT before the end of the input, received none'
							: 'TS input: expected the first program of the PAT before the end of the input, received a PAT with no program or with a missing section',
				)
			}

			pids.forEach(entry => flushPes(entry.pes, entry.onPes))

			if (video) {
				video.reader.flush(video)
			}
			if (audio) {
				audio.reader.flush(audio)
			}

			if (packets.partial) {
				packets.partial = undefined
				result.defects.push({ code: STREAM_DEFECT_CODE_PARTIAL_PACKET })
			}

			removeInputState()
			return end()
		},

		reset(time?: number): void {
			// RFC 826 contract rule 6.
			if (audio && audio.reader.hasPartialFrame()) {
				addDefect(carried, STREAM_DEFECT_CODE_PARTIAL_FRAME_DROPPED, audio.pid)
			}

			packets = createTsPacketReaderState()
			video = undefined
			audio = undefined
			expectedTime = time
			metadataReference = time
			removeInputState()
		},
	}
}

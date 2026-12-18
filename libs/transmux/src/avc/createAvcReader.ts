import {
	writeAvcC,
	writeIsoBox,
	type AvcConfigurationBox,
	type IsoRawBox,
} from '@svta/cml-iso-bmff'
import type { TrackOutput } from '../codec/TrackOutput.ts'
import type { TrackReader } from '../codec/TrackReader.ts'
import { addDefect } from '../codec/addDefect.ts'
import type { DemuxedTrack } from '../DemuxedTrack.ts'
import type { MediaSample } from '../MediaSample.ts'
import {
	STREAM_DEFECT_CODE_NO_SYNC_AT_START,
	STREAM_DEFECT_CODE_PES_WITHOUT_PTS,
	STREAM_DEFECT_CODE_PTS_BEFORE_DTS,
	STREAM_DEFECT_CODE_SAMPLE_WITHOUT_PARAMETER_SET,
} from '../StreamDefectCode.ts'
import { TransmuxError } from '../TransmuxError.ts'
import {
	TRANSMUX_ERROR_CODE_DTS_NOT_INCREASING,
	TRANSMUX_ERROR_CODE_VALUE_OUT_OF_RANGE,
} from '../TransmuxErrorCode.ts'
import { equalBytes } from '../util/equalBytes.ts'
import { joinPieces } from '../util/joinPieces.ts'
import {
	AVC_NAL_UNIT_TYPE_AUD,
	AVC_NAL_UNIT_TYPE_IDR_SLICE,
	AVC_NAL_UNIT_TYPE_NON_IDR_SLICE,
	AVC_NAL_UNIT_TYPE_PPS,
	AVC_NAL_UNIT_TYPE_SPS,
} from './AvcNalUnitType.ts'
import type { AvcSps } from './AvcSps.ts'
import { createBitReader } from './createBitReader.ts'
import { readAvcPpsId } from './readAvcPpsId.ts'
import { readAvcSps } from './readAvcSps.ts'
import { readNalUnits } from './readNalUnits.ts'
import { readUe } from './readUe.ts'

type ParameterSet = {
	readonly id: number
	readonly bytes: Uint8Array
	// The fields of an SPS.
	readonly sps: AvcSps | undefined
	// The seq_parameter_set_id of a PPS. -1 for an SPS, and for a PPS with no valid value.
	readonly spsId: number
}

type Description = {
	readonly codec: string
	readonly config: IsoRawBox
	readonly sps: AvcSps
}

const VIDEO_TIMESCALE = 90000
// The largest value of the width and the height fields of a visual sample entry.
const MAX_DIMENSION = 0xffff
// The largest parameter set that the 16-bit length field of the `avcC` box can state.
const MAX_SET_LENGTH = 0xffff
// The counts that the `avcC` box can state.
const MAX_SPS_COUNT = 31
const MAX_PPS_COUNT = 255
const WRITERS = { writers: { avcC: writeAvcC } }

function toHex(value: number): string {
	return (value < 16 ? '0' : '') + value.toString(16)
}

// Returns `true` if `data` starts with 0x000001 after any number of zero bytes.
function startsWithStartCode(data: Uint8Array): boolean {
	const length = data.length
	let i = 0

	while (i < length && data[i] === 0) {
		i++
	}

	return i >= 2 && i < length && data[i] === 1
}

function joinAll(pieces: Uint8Array[]): Uint8Array {
	let length = 0

	for (const piece of pieces) {
		length += piece.length
	}

	return joinPieces(pieces, length)
}

// Returns `true` if a start code ends in `payload`. `zeros` is the count of zero bytes before `payload`, at most 2.
function endsStartCode(zeros: number, payload: Uint8Array): boolean {
	const length = payload.length

	if (zeros > 0) {
		const first = payload[0]

		if ((zeros === 2 && first === 1) || (first === 0 && length > 1 && payload[1] === 1)) {
			return true
		}
	}

	let i = 0

	while (i + 2 < length) {
		const third = payload[i + 2]

		if (third > 1) {
			i += 3
		} else if (third === 1 && payload[i] === 0 && payload[i + 1] === 0) {
			return true
		} else {
			i++
		}
	}

	return false
}

// Returns the count of zero bytes at the end of `data`, at most 2. `zeros` is that count for the bytes before `data`.
function countEndZeros(zeros: number, data: Uint8Array): number {
	const length = data.length

	if (data[length - 1] !== 0) {
		return 0
	}

	if (length === 1) {
		return zeros < 2 ? zeros + 1 : 2
	}

	return data[length - 2] === 0 ? 2 : 1
}

// Returns a start code and `zeros` zero bytes.
function createStartCode(zeros: number): Uint8Array {
	const bytes = new Uint8Array(3 + zeros)

	bytes[2] = 1
	return bytes
}

// Returns one of the first fields of a slice header, or -1 for an invalid code.
// The slice header starts with first_mb_in_slice (index 0), slice_type (1), and pic_parameter_set_id (2). All are ue(v) codes.
// An emulation prevention byte needs 22 zero bits. The three codes have fewer for a first_mb_in_slice below 524,287,
// and the largest frame of Table A-1 has 139,264 macroblocks.
// Source: ITU-T H.264 (06/2026), clauses 7.3.3 and 7.4.3.
function readSliceField(unit: Uint8Array, index: number): number {
	const reader = createBitReader(unit, 8)
	let value = 0

	for (let i = 0; i <= index; i++) {
		value = readUe(reader)
	}

	return reader.error ? -1 : value
}

// Returns `true` if a coded slice has the slice_type I (2 and 7) or SI (4 and 9).
function isIntraSlice(unit: Uint8Array): boolean {
	if (unit.length <= 4) {
		return false
	}

	const sliceType = readSliceField(unit, 1)

	return sliceType === 2 || sliceType === 4 || sliceType === 7 || sliceType === 9
}

// Returns the seq_parameter_set_id of a PPS, or -1. The field follows the pic_parameter_set_id.
// Both codes end before an emulation prevention byte can occur.
function readPpsSpsId(unit: Uint8Array): number {
	const reader = createBitReader(unit, 8)

	readUe(reader)

	const id = readUe(reader)

	return reader.error || id > 31 ? -1 : id
}

function findSet(list: ParameterSet[], id: number): ParameterSet | undefined {
	for (const set of list) {
		if (set.id === id) {
			return set
		}
	}

	return undefined
}

// The profiles whose `avcC` box has the chroma format and the bit depths. Source: the TSDoc of `writeAvcC`.
function hasChromaFields(profileIdc: number): boolean {
	return profileIdc === 100 || profileIdc === 110 || profileIdc === 122 || profileIdc === 144
}

function describe(sps: AvcSps, spsList: ParameterSet[], ppsList: ParameterSet[]): Description {
	const { profileIdc, constraintSetFlags, levelIdc } = sps
	const box: AvcConfigurationBox = {
		type: 'avcC',
		configurationVersion: 1,
		avcProfileIndication: profileIdc,
		profileCompatibility: constraintSetFlags,
		avcLevelIndication: levelIdc,
		lengthSizeMinusOne: 3,
		sequenceParameterSets: spsList.map(set => set.bytes),
		pictureParameterSets: ppsList.map(set => set.bytes),
	}

	if (hasChromaFields(profileIdc)) {
		box.chromaFormat = sps.chromaFormatIdc
		box.bitDepthLumaMinus8 = sps.bitDepthLumaMinus8
		box.bitDepthChromaMinus8 = sps.bitDepthChromaMinus8
	}

	return {
		codec: `avc1.${toHex(profileIdc)}${toHex(constraintSetFlags)}${toHex(levelIdc)}`,
		config: { type: 'avcC', bytes: writeIsoBox(box, WRITERS) },
		sps,
	}
}

/**
 * Creates the reader of one H.264 stream. The reader follows RFC 826 contract rules 10, 11, 20, 21, 27, and 28.
 *
 * The reader keeps each SPS and each PPS that it reads by its id, as copies. A set with the id of an earlier set replaces that set.
 * A set of a sample that is absent is kept too. A set that the reader cannot read is not kept, and neither is a set of more than 65,535 bytes.
 * The first slice of a sample names a PPS, and that PPS names an SPS (ITU-T H.264, clause 7.4.1.2.1).
 * If the reader does not keep that PPS or that SPS, the sample is absent. A sample with no slice takes the last SPS of the stream.
 * The `avcC` box of a track has the sets that the reader keeps after the first sample of the result. The SPS of that sample is the SPS of the track.
 *
 * The reader keeps the fact that the stream has an access unit delimiter until `flush`.
 *
 * A NAL unit can continue in the next PES packet. A payload that does not start with a start code continues
 * the last NAL unit of the PES packet before it.
 * If a PES packet is absent, the NAL unit in progress ends with the bytes that it has.
 * A start code at the end of a payload, with only zero bytes after it, starts a NAL unit. This applies also after bytes that belong to no NAL unit.
 * A start code can have bytes in two payloads. With no NAL unit in progress, the reader keeps the zero bytes at the end of a payload, at most 2, for the next payload.
 *
 * @internal
 */
export function createAvcReader(): TrackReader {
	const spsList: ParameterSet[] = []
	const ppsList: ParameterSet[] = []
	// The last SPS of the stream that is in `spsList`.
	let sps: AvcSps | undefined
	let description: Description | undefined
	// `true` after the first access unit delimiter since the last `flush`.
	let delimited = false
	// `true` after the first sample of the output.
	let started = false
	// `true` while the NAL units belong to a sample that is absent.
	let skipping = false
	// The state of rule 27 for the sample in progress. `hasSps` is `true` after an SPS of the sample.
	let hasSps = false
	// The index in `units` of each slice of the sample after an SPS.
	let slices: number[] = []
	// The parameter sets that the reader read outside a sample. They are kept when the next sample starts, and at `flush`.
	let loose: Uint8Array[] = []
	// The sample in progress. It waits for the DTS of the next sample.
	let pending: MediaSample | undefined
	// The bytes that the next payload can continue. The first piece starts with a start code, or it has only zero bytes.
	// After a start code with no NAL unit, the only piece is a start code and its zero bytes, at most 2.
	// After a payload with no start code and no NAL unit in progress, the only piece is the zero bytes at the end of that payload, at most 2.
	let open: Uint8Array[] = []
	// The NAL unit in `open`. `undefined` if `open` has a start code and no NAL unit.
	let lastUnit: Uint8Array | undefined
	// The count of zero bytes at the end of `open`, at most 2.
	let zeros = 0
	let previousDts: number | undefined
	let lastDuration = 0

	function keepSet(list: ParameterSet[], unit: Uint8Array, maxCount: number): void {
		const isSps = list === spsList

		for (const set of list) {
			if (equalBytes(set.bytes, unit)) {
				if (set.sps && set.sps !== sps) {
					sps = set.sps
					description = undefined
				}

				return
			}
		}

		if (unit.length > MAX_SET_LENGTH) {
			return
		}

		let id: number
		let next: AvcSps | undefined
		let spsId = -1

		if (isSps) {
			next = readAvcSps(unit)

			if (!next) {
				return
			}

			if (next.width > MAX_DIMENSION || next.height > MAX_DIMENSION) {
				throw new TransmuxError(
					TRANSMUX_ERROR_CODE_VALUE_OUT_OF_RANGE,
					`SPS width and height: expected at most ${MAX_DIMENSION}, received ${next.width} and ${next.height}`,
				)
			}

			id = next.seqParameterSetId
		} else {
			id = readAvcPpsId(unit)

			if (id < 0) {
				return
			}

			spsId = readPpsSpsId(unit)
		}

		const set = { id, bytes: unit.slice(), sps: next, spsId }
		let index = 0

		while (index < list.length && list[index].id !== id) {
			index++
		}

		if (index === list.length && index === maxCount) {
			return
		}

		list[index] = set
		description = undefined

		if (next) {
			sps = next
		}
	}

	function keepUnit(unit: Uint8Array): void {
		const type = unit[0] & 0x1f

		if (type === AVC_NAL_UNIT_TYPE_SPS) {
			keepSet(spsList, unit, MAX_SPS_COUNT)
		} else if (type === AVC_NAL_UNIT_TYPE_PPS) {
			keepSet(ppsList, unit, MAX_PPS_COUNT)
		}
	}

	function keepLoose(): void {
		if (loose.length > 0) {
			const units = loose

			loose = []
			units.forEach(keepUnit)
		}
	}

	// RFC 826 contract rule 28. Returns the SPS that the first slice of `sample` names through its PPS,
	// or `undefined` if the reader does not keep that PPS or that SPS. A sample with no slice has the last SPS of the stream.
	function findActiveSps(sample: MediaSample): AvcSps | undefined {
		for (const unit of sample.units) {
			const type = unit[0] & 0x1f

			if (type === AVC_NAL_UNIT_TYPE_NON_IDR_SLICE || type === AVC_NAL_UNIT_TYPE_IDR_SLICE) {
				const pps = findSet(ppsList, readSliceField(unit, 2))
				const set = pps ? findSet(spsList, pps.spsId) : undefined

				return set ? set.sps : undefined
			}
		}

		return ppsList.length > 0 ? sps : undefined
	}

	function createTrack(pid: number, current: AvcSps): DemuxedTrack {
		if (!description || description.sps !== current) {
			description = describe(current, spsList, ppsList)
		}

		const { width, height, hSpacing, vSpacing } = description.sps
		const track: DemuxedTrack = {
			pid,
			type: 'video',
			codec: description.codec,
			timescale: VIDEO_TIMESCALE,
			config: description.config,
			width,
			height,
			samples: [],
		}

		if (hSpacing !== undefined && vSpacing !== undefined) {
			track.hSpacing = hSpacing
			track.vSpacing = vSpacing
		}

		return track
	}

	function endSample(sample: MediaSample, duration: number, output: TrackOutput): void {
		const { pid, defects } = output

		// RFC 826 contract rule 27. A slice can continue in the next PES packet, so the slice type is read here.
		if (!sample.sync && slices.length > 0) {
			let intra = true

			for (const index of slices) {
				intra = intra && isIntraSlice(sample.units[index])
			}

			sample.sync = intra
		}

		sample.units.forEach(keepUnit)

		const active = findActiveSps(sample)

		if (!active) {
			addDefect(defects, STREAM_DEFECT_CODE_SAMPLE_WITHOUT_PARAMETER_SET, pid, sample.pts)
			return
		}

		if (!started) {
			started = true

			if (!sample.sync) {
				addDefect(defects, STREAM_DEFECT_CODE_NO_SYNC_AT_START, pid, sample.pts)
			}
		}

		sample.duration = duration

		let track = output.track

		if (!track) {
			track = output.track = createTrack(pid, active)
		}

		track.samples.push(sample)
	}

	// Starts a sample at the current PES packet. Returns `false` if the sample is absent.
	function startSample(
		pts: number | undefined,
		dts: number | undefined,
		output: TrackOutput,
	): boolean {
		const { pid, defects } = output

		if (pts === undefined || dts === undefined) {
			addDefect(defects, STREAM_DEFECT_CODE_PES_WITHOUT_PTS, pid)
			return false
		}

		if (previousDts !== undefined && dts <= previousDts) {
			throw new TransmuxError(
				TRANSMUX_ERROR_CODE_DTS_NOT_INCREASING,
				`Video DTS of PID ${pid}: expected a value above ${previousDts}, received ${dts}`,
			)
		}

		if (pts < dts) {
			addDefect(defects, STREAM_DEFECT_CODE_PTS_BEFORE_DTS, pid, pts)
		}

		if (pending) {
			lastDuration = dts - pending.dts
			endSample(pending, lastDuration, output)
		}

		keepLoose()
		previousDts = dts
		pending = { pts, dts, duration: 0, sync: false, units: [] }
		hasSps = false
		slices = []
		return true
	}

	// Reads the NAL units of `data`. With `joined`, `data` starts with the bytes of `open`.
	// `pts` and `dts` are the timestamps of the PES packet with the last bytes of `data`.
	function read(
		data: Uint8Array,
		joined: boolean,
		pts: number | undefined,
		dts: number | undefined,
		output: TrackOutput,
	): void {
		const units = readNalUnits(data)
		const count = units.length
		let index = 0
		let startedHere = false

		// The first unit of joined bytes is the last unit of the previous payload, with its new bytes.
		// That unit is the last unit of the sample in progress, the last unit of `loose`, or a unit that is absent.
		if (joined && count > 0 && lastUnit) {
			const list = pending && pending.units

			if (list && list[list.length - 1] === lastUnit) {
				list[list.length - 1] = units[0]
			} else if (loose[loose.length - 1] === lastUnit) {
				loose[loose.length - 1] = units[0]
			}

			index = 1
		}

		zeros = countEndZeros(0, data)

		const length = data.length
		// With no NAL unit in the data, a start code in the data starts a NAL unit that the next payload continues.
		let ended = count === 0 && endsStartCode(0, data)

		lastUnit = undefined

		if (count > 0) {
			const unit = units[count - 1]
			const start = unit.byteOffset - data.byteOffset
			let end = start + unit.length

			while (end < length && data[end] === 0) {
				end++
			}

			// With no start code after the last NAL unit, the next payload can continue that unit.
			ended = end < length

			if (!ended) {
				lastUnit = unit
				open = [data.subarray(start - 3)]
			}
		}

		if (ended) {
			open = [createStartCode(zeros)]
		} else if (count === 0) {
			// The payloads are contiguous bytes of the stream (ITU-T H.222.0, clause 2.4.3.7).
			open = zeros > 0 ? [new Uint8Array(zeros)] : []
		}

		// With a delimiter in the PES packet, each sample of the PES packet starts at a delimiter.
		for (let i = index; i < count && !delimited; i++) {
			delimited = (units[i][0] & 0x1f) === AVC_NAL_UNIT_TYPE_AUD
		}

		for (; index < count; index++) {
			const unit = units[index]
			const type = unit[0] & 0x1f

			// RFC 826 contract rule 20.
			if (type === AVC_NAL_UNIT_TYPE_AUD || (!delimited && !startedHere)) {
				skipping = !startSample(pts, dts, output)
			}

			startedHere = true

			// A parameter set outside a sample goes to the kept sets and to no sample. Every other NAL unit there is absent.
			if (skipping || !pending) {
				if (type === AVC_NAL_UNIT_TYPE_SPS || type === AVC_NAL_UNIT_TYPE_PPS) {
					loose.push(unit)
				}

				continue
			}

			// RFC 826 contract rule 27.
			if (type === AVC_NAL_UNIT_TYPE_SPS) {
				hasSps = true
			} else if (type === AVC_NAL_UNIT_TYPE_IDR_SLICE) {
				pending.sync = true
			} else if (type === AVC_NAL_UNIT_TYPE_NON_IDR_SLICE && hasSps) {
				slices.push(pending.units.length)
			}

			pending.units.push(unit)
		}
	}

	// Joins the pieces of `open` that wait for a copy, and reads them. Those pieces start no NAL unit.
	function settle(output: TrackOutput): void {
		if (open.length > 1) {
			read(joinAll(open), true, undefined, undefined, output)
		}
	}

	return {
		push(pts, dts, payload, output): void {
			if (open.length === 0 || startsWithStartCode(payload)) {
				settle(output)
				read(payload, false, pts, dts, output)
				return
			}

			if (payload.length === 0) {
				return
			}

			open.push(payload)

			// A NAL unit that starts in this payload has the timestamps of this PES packet (rule 21).
			if (!lastUnit || endsStartCode(zeros, payload)) {
				read(joinAll(open), true, pts, dts, output)
			} else {
				zeros = countEndZeros(zeros, payload)
			}
		},

		flush(output): void {
			settle(output)

			if (pending) {
				endSample(pending, lastDuration, output)
			}

			keepLoose()
			// RFC 826 contract rule 20.
			delimited = false
			pending = undefined
			open = []
			lastUnit = undefined
			previousDts = undefined
			skipping = false
		},

		// RFC 826 contract rule 21. The bytes before the absent PES packet stay in the NAL unit in progress.
		drop(output): void {
			settle(output)
			open = []
			lastUnit = undefined
		},

		hasPartialFrame(): boolean {
			return false
		},
	}
}

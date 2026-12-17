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

// Returns `true` if a coded slice has the slice_type I (2 and 7) or SI (4 and 9).
// The slice header starts with first_mb_in_slice and slice_type. Both are ue(v) codes.
function isIntraSlice(unit: Uint8Array): boolean {
	if (unit.length <= 4) {
		return false
	}

	const reader = createBitReader(unit, 8)

	readUe(reader)

	const sliceType = readUe(reader)

	return !reader.error && (sliceType === 2 || sliceType === 4 || sliceType === 7 || sliceType === 9)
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
 * Creates the reader of one H.264 stream. The reader follows RFC 826 contract rules 10, 11, 20, and 21.
 *
 * The reader keeps each SPS and each PPS by its id, as copies. A set with the id of an earlier set replaces that set.
 * A set that the reader cannot read is not kept, and neither is a set of more than 65,535 bytes.
 * The `avcC` box of a track has the sets that the reader holds after the first sample of the result.
 *
 * A NAL unit can continue in the next PES packet. A payload that does not start with a start code continues
 * the last NAL unit of the PES packet before it.
 *
 * @internal
 */
export function createAvcReader(): TrackReader {
	const spsList: ParameterSet[] = []
	const ppsList: ParameterSet[] = []
	// The last SPS of the stream that is in `spsList`.
	let sps: AvcSps | undefined
	let description: Description | undefined
	// `true` after the first access unit delimiter.
	let delimited = false
	// `true` after the first sample of the output.
	let started = false
	// `true` while the NAL units belong to a sample that is absent.
	let skipping = false
	// The sample in progress. It waits for the DTS of the next sample.
	let pending: MediaSample | undefined
	// The bytes that the next payload can continue. The first piece starts with a start code.
	// After a start code with no NAL unit, the only piece is a start code and its zero bytes, at most 2.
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
		}

		const set = { id, bytes: unit.slice(), sps: next }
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

	function createTrack(pid: number, current: AvcSps): DemuxedTrack {
		if (!description) {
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

		for (const unit of sample.units) {
			const type = unit[0] & 0x1f

			if (type === AVC_NAL_UNIT_TYPE_SPS) {
				keepSet(spsList, unit, MAX_SPS_COUNT)
			} else if (type === AVC_NAL_UNIT_TYPE_PPS) {
				keepSet(ppsList, unit, MAX_PPS_COUNT)
			}
		}

		if (!sps || ppsList.length === 0) {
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
			track = output.track = createTrack(pid, sps)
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

		previousDts = dts
		pending = { pts, dts, duration: 0, sync: false, units: [] }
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
		// `true` after an SPS that starts in this PES packet.
		let spsHere = false

		// The first unit of joined bytes is the last unit of the previous payload, with its new bytes.
		if (joined && count > 0 && lastUnit) {
			const list = pending ? pending.units : undefined

			if (list && list[list.length - 1] === lastUnit) {
				list[list.length - 1] = units[0]
			}

			index = 1
		}

		zeros = countEndZeros(0, data)

		const length = data.length
		let ended = joined || startsWithStartCode(data)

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
			open = []
		}

		for (; index < count; index++) {
			const unit = units[index]
			const type = unit[0] & 0x1f

			if (type === AVC_NAL_UNIT_TYPE_AUD) {
				delimited = true
			}

			// RFC 826 contract rule 20.
			if (type === AVC_NAL_UNIT_TYPE_AUD || (!delimited && !startedHere)) {
				skipping = !startSample(pts, dts, output)
			}

			startedHere = true

			if (type === AVC_NAL_UNIT_TYPE_SPS) {
				spsHere = true
			}

			if (skipping || !pending) {
				continue
			}

			if (
				type === AVC_NAL_UNIT_TYPE_IDR_SLICE ||
				(spsHere && type === AVC_NAL_UNIT_TYPE_NON_IDR_SLICE && isIntraSlice(unit))
			) {
				pending.sync = true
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

			pending = undefined
			open = []
			lastUnit = undefined
			previousDts = undefined
			skipping = false
		},

		drop(): void {
			open = []
			lastUnit = undefined
		},

		hasPartialFrame(): boolean {
			return false
		},
	}
}

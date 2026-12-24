import type { MediaSegment } from './MediaSegment.ts'
import type { MediaSegmentSample } from './MediaSegmentSample.ts'
import type { MediaSegmentTrack } from './MediaSegmentTrack.ts'
import { checkInteger } from './cursor/checkInteger.ts'
import { failRange } from './cursor/failRange.ts'
import { checkBoxes } from './utils/checkBoxes.ts'
import {
	TFHD_DEFAULT_BASE_IS_MOOF,
	TFHD_DEFAULT_SAMPLE_DURATION_PRESENT,
	TFHD_DEFAULT_SAMPLE_FLAGS_PRESENT,
	TFHD_DEFAULT_SAMPLE_SIZE_PRESENT,
} from './utils/tfhdFlags.ts'
import {
	TRUN_DATA_OFFSET_PRESENT,
	TRUN_FIRST_SAMPLE_FLAGS_PRESENT,
	TRUN_SAMPLE_COMPOSITION_TIME_OFFSETS_PRESENT,
	TRUN_SAMPLE_DURATION_PRESENT,
	TRUN_SAMPLE_FLAGS_PRESENT,
	TRUN_SAMPLE_SIZE_PRESENT,
} from './utils/trunFlags.ts'

const MAX_UINT32 = 0xffffffff

// `sample_depends_on` is 2.
const SYNC_SAMPLE_FLAGS = 0x02000000

// `sample_is_non_sync_sample` is 1.
const NON_SYNC_SAMPLE_FLAGS = 0x00010000

const MOOF = 0x6d6f6f66
const MFHD = 0x6d666864
const TRAF = 0x74726166
const TFHD = 0x74666864
const TFDT = 0x74666474
const TRUN = 0x7472756e
const SAIZ = 0x7361697a
const SAIO = 0x7361696f
const SENC = 0x73656e63
const MDAT = 0x6d646174

// A caller with no compiler check can set each field of a sample.
type UncheckedSample = {
	data?: Uint8Array
	nalUnits?: readonly Uint8Array[]
	sync?: boolean
	flags?: number
}

function checkTime(time: number | bigint): void {
	const valid =
		typeof time === 'bigint'
			? BigInt.asUintN(64, time) === time
			: Number.isSafeInteger(time) && time >= 0

	if (!valid) {
		failRange(
			'baseMediaDecodeTime',
			'an integer from 0 to 2^64 - 1, and a number at most 2^53 - 1',
			time,
		)
	}
}

// The check accepts a `Uint8Array` of another realm.
function checkBytes(name: string, value: Uint8Array): void {
	if (value?.[Symbol.toStringTag] !== 'Uint8Array') {
		failRange(name, 'a Uint8Array', 'another type')
	}
}

// Returns the number of bytes of the items.
function measureBoxes(items: readonly Uint8Array[]): number {
	let total = 0

	for (const item of items) {
		checkBytes('item of before', item)
		checkBoxes('before', item)
		total += item.length
	}

	return total
}

function getSampleSize({ data, nalUnits }: UncheckedSample): number {
	let size = 0

	if (data) {
		checkBytes('data', data)

		if (nalUnits) {
			failRange('nalUnits', 'no value for a sample with data', `${nalUnits.length} NAL units`)
		}

		size = data.length
	} else if (nalUnits) {
		for (const unit of nalUnits) {
			checkBytes('item of nalUnits', unit)
			size += 4 + unit.length
		}
	} else {
		failRange('data', 'the bytes of a sample with no nalUnits', data)
	}

	return checkInteger('size of a sample', size, 0, MAX_UINT32)
}

function getSampleFlags({ sync, flags }: UncheckedSample): number {
	if (flags === undefined) {
		return sync === false ? NON_SYNC_SAMPLE_FLAGS : SYNC_SAMPLE_FLAGS
	}

	if (sync !== undefined) {
		failRange('flags', 'no value for a sample with sync', flags)
	}

	return checkInteger('flags', flags, 0, MAX_UINT32)
}

/*
 * Returns the size of the sample auxiliary information of a sample.
 *
 * ISO/IEC 23001-7:2016 - 7.2.3 and 9.1: the samples of a `senc` box have one size of the initialization vector.
 * Each sample has subsamples, or no sample has them.
 */
function getInfoSize(
	{ initializationVector, subsamples }: MediaSegmentSample,
	sampleSize: number,
	ivSize: number,
	hasSubsamples: boolean,
): number {
	let size = 0

	if (initializationVector) {
		checkBytes('initializationVector', initializationVector)
		size = initializationVector.length

		if (size !== 8 && size !== 16) {
			failRange('initializationVector', '8 or 16 bytes', `${size} bytes`)
		}
	}

	if (size !== ivSize) {
		failRange(
			'initializationVector',
			`${ivSize ? `${ivSize} bytes` : 'missing'} in each sample, as in the first sample`,
			initializationVector && `${size} bytes`,
		)
	}

	if (!subsamples === hasSubsamples) {
		failRange(
			'subsamples',
			`${hasSubsamples ? 'a list' : 'missing'} in each sample, as in the first sample`,
			subsamples && `${subsamples.length} subsamples`,
		)
	}

	if (subsamples) {
		// The information has 2 bytes for the count and 6 bytes for each subsample.
		// ISO/IEC 14496-12:2026 - 8.7.8.2: a size in a `saiz` box of version 0 has 8 bits.
		const max = Math.floor((253 - size) / 6)
		let total = 0

		size += 2 + 6 * checkInteger('subsamples.length', subsamples.length, 1, max)

		for (const { bytesOfClearData, bytesOfProtectedData } of subsamples) {
			const bytes =
				checkInteger('bytesOfClearData', bytesOfClearData, 0, 0xffff) +
				checkInteger('bytesOfProtectedData', bytesOfProtectedData, 0, MAX_UINT32)

			if (!bytes) {
				failRange('bytesOfClearData', 'more than 0 for a bytesOfProtectedData of 0', bytes)
			}

			total += bytes
		}

		if (total !== sampleSize) {
			failRange(
				'subsamples',
				`byte counts with the sum ${sampleSize}, the size of the sample`,
				total,
			)
		}
	}

	return size
}

// ISO/IEC 14496-12:2026 - 8.6.1.3.1
function checkCompositionTimes(samples: readonly MediaSegmentSample[]): void {
	const times = new Set<number>()
	let decodeTime = 0

	for (const { duration, compositionTimeOffset } of samples) {
		const time = decodeTime + (compositionTimeOffset ?? 0)

		if (times.has(time)) {
			failRange(
				'compositionTimeOffset',
				'a value that gives each sample its own composition time',
				compositionTimeOffset ?? 0,
			)
		}

		times.add(time)
		decodeTime += duration
	}
}

/**
 * Write a media segment for fragmented MP4: the boxes of `before`, then a `moof` box with one `traf` box, then an `mdat` box.
 *
 * If every sample has the same duration, size, or flags, the function writes that value one time, in the `tfhd` box.
 * It writes no `tfhd` value that is equal to the value in `defaults`. Any other value is in the `trun` box.
 * The `tfdt` box has version 1, and the `tfhd` box has the flag `default-base-is-moof`.
 *
 * The function allocates one buffer for the segment and copies each byte of a sample one time.
 * It keeps no state, so the caller supplies `sequenceNumber` and `baseMediaDecodeTime` for each segment.
 *
 * The function does not encrypt. For samples with `initializationVector` or `subsamples`, it writes the boxes `saiz`, `saio`, and `senc`.
 * The samples of a segment have one protection state. If the first sample has `initializationVector`, each sample has one of the same length.
 * If the first sample has `subsamples`, each sample has a list.
 *
 * @param segment - The media segment
 *
 * @returns The bytes of the segment. The result owns its buffer and shares no memory with the input.
 *
 * @throws RangeError if a value of the input does not fit its field, or `tracks` does not have one track.
 * @throws RangeError if the `moof` box has more than 2^31 - 9 bytes, or the `mdat` box has more than 2^32 - 1 bytes.
 * @throws RangeError if a sample has `data` and `nalUnits`, or `sync` and `flags`, or no data.
 * @throws RangeError if `data`, `initializationVector`, or an item of `nalUnits` or `before` is not a `Uint8Array`.
 * @throws RangeError if a sample before the last one has a `duration` of 0, or two samples have one composition time.
 * @throws RangeError if an item of `before` is not a list of complete boxes.
 * @throws RangeError if the samples have different protection states, or the byte counts of `subsamples` do not give the size of the sample.
 * @throws RangeError if a list of `subsamples` is empty or too long, or a subsample has 0 for both byte counts.
 *
 * @example
 * {@includeCode ../test/writeMediaSegment.test.ts#example}
 *
 * @public
 */
export function writeMediaSegment(segment: MediaSegment): Uint8Array<ArrayBuffer> {
	const { before = [] } = segment
	const tracks: readonly MediaSegmentTrack[] = segment.tracks

	if (tracks.length !== 1) {
		failRange('tracks', 'a list of 1 track', `${tracks.length} tracks`)
	}

	const [{ samples, defaults, baseMediaDecodeTime, trunVersion }] = tracks
	const sequenceNumber = checkInteger('sequenceNumber', segment.sequenceNumber, 0, MAX_UINT32)
	const trackId = checkInteger('trackId', tracks[0].trackId, 1, MAX_UINT32)
	const version = checkInteger('trunVersion', trunVersion ?? 1, 0, 1)

	checkTime(baseMediaDecodeTime)

	const checkDefault = (name: keyof NonNullable<typeof defaults>): number =>
		checkInteger(`defaults.${name}`, defaults?.[name] ?? 0, 0, MAX_UINT32)
	const defaultDuration = checkDefault('defaultSampleDuration')
	const defaultSize = checkDefault('defaultSampleSize')
	const defaultFlags = checkDefault('defaultSampleFlags')

	// ISO/IEC 14496-12:2026 - 8.8.8.2: version 1 has a signed composition offset, and version 0 has an unsigned one.
	const minOffset = version ? -0x80000000 : 0
	const maxOffset = version ? 0x7fffffff : MAX_UINT32
	const count = samples.length
	const sizes = new Uint32Array(count)
	const flags = new Uint32Array(count)
	const infoSizes = new Uint8Array(count)
	const ivSize = samples[0]?.initializationVector?.length ?? 0
	const hasSubsamples = !!samples[0]?.subsamples
	let payloadSize = 0
	let sencSize = 16
	let sameDuration = true
	let sameSize = true
	let sameFlags = true
	let sameFlagsAfterFirst = true
	let sameInfoSize = true
	let hasOffsets = false

	for (let i = 0; i < count; i++) {
		const sample = samples[i]
		const { duration, compositionTimeOffset = 0 } = sample
		const size = getSampleSize(sample)
		const infoSize = getInfoSize(sample, size, ivSize, hasSubsamples)

		// ISO/IEC 14496-12:2026 - 8.6.1.1: only the last sample can have a duration of 0.
		checkInteger('duration', duration, i < count - 1 ? 1 : 0, MAX_UINT32)
		checkInteger('compositionTimeOffset', compositionTimeOffset, minOffset, maxOffset)

		sizes[i] = size
		flags[i] = getSampleFlags(sample)
		infoSizes[i] = infoSize
		payloadSize += size
		sencSize += infoSize
		sameDuration &&= duration === samples[0].duration
		sameSize &&= size === sizes[0]
		sameFlags &&= flags[i] === flags[0]
		sameFlagsAfterFirst &&= i < 2 || flags[i] === flags[1]
		sameInfoSize &&= infoSize === infoSizes[0]
		hasOffsets ||= compositionTimeOffset !== 0
	}

	if (hasOffsets) {
		checkCompositionTimes(samples)
	}

	const hasFirstFlags = !sameFlags && sameFlagsAfterFirst
	let tfhdFlags = TFHD_DEFAULT_BASE_IS_MOOF
	let trunFlags = TRUN_DATA_OFFSET_PRESENT
	let tfhdSize = 16
	let fields = 0

	if (count) {
		if (!sameDuration) {
			trunFlags |= TRUN_SAMPLE_DURATION_PRESENT
			fields++
		} else if (samples[0].duration !== defaultDuration) {
			tfhdFlags |= TFHD_DEFAULT_SAMPLE_DURATION_PRESENT
			tfhdSize += 4
		}

		if (!sameSize) {
			trunFlags |= TRUN_SAMPLE_SIZE_PRESENT
			fields++
		} else if (sizes[0] !== defaultSize) {
			tfhdFlags |= TFHD_DEFAULT_SAMPLE_SIZE_PRESENT
			tfhdSize += 4
		}

		if (!sameFlagsAfterFirst) {
			trunFlags |= TRUN_SAMPLE_FLAGS_PRESENT
			fields++
		} else if (flags[count - 1] !== defaultFlags) {
			tfhdFlags |= TFHD_DEFAULT_SAMPLE_FLAGS_PRESENT
			tfhdSize += 4
		}

		if (hasFirstFlags) {
			trunFlags |= TRUN_FIRST_SAMPLE_FLAGS_PRESENT
		}

		if (hasOffsets) {
			trunFlags |= TRUN_SAMPLE_COMPOSITION_TIME_OFFSETS_PRESENT
			fields++
		}
	}

	const hasInfo = ivSize || hasSubsamples
	const trunSize = 20 + (hasFirstFlags ? 4 : 0) + 4 * fields * count
	const saizSize = 17 + (sameInfoSize ? 0 : count)
	const trafSize = 8 + tfhdSize + 20 + trunSize + (hasInfo ? saizSize + 20 + sencSize : 0)
	// ISO/IEC 14496-12:2026 - 8.8.8.2: `data_offset` is a signed field. Its value is `moofSize + 8`.
	const moofSize = checkInteger('size of the moof box', 24 + trafSize, 0, 0x7ffffff7)
	const mdatSize = checkInteger('size of the mdat box', 8 + payloadSize, 0, MAX_UINT32)
	const moofStart = measureBoxes(before)
	const bytes = new Uint8Array(moofStart + moofSize + mdatSize)
	const view = new DataView(bytes.buffer)
	let pos = 0

	const write32 = (value: number): void => {
		view.setUint32(pos, value)
		pos += 4
	}

	const writeAll = (data: Uint8Array): void => {
		bytes.set(data, pos)
		pos += data.length
	}

	for (const item of before) {
		writeAll(item)
	}

	write32(moofSize)
	write32(MOOF)
	write32(16)
	write32(MFHD)
	write32(0) // version, flags
	write32(sequenceNumber)
	write32(trafSize)
	write32(TRAF)

	write32(tfhdSize)
	write32(TFHD)
	write32(tfhdFlags)
	write32(trackId)

	if (tfhdFlags & TFHD_DEFAULT_SAMPLE_DURATION_PRESENT) {
		write32(samples[0].duration)
	}

	if (tfhdFlags & TFHD_DEFAULT_SAMPLE_SIZE_PRESENT) {
		write32(sizes[0])
	}

	if (tfhdFlags & TFHD_DEFAULT_SAMPLE_FLAGS_PRESENT) {
		write32(flags[count - 1])
	}

	write32(20)
	write32(TFDT)
	write32(0x01000000) // version, flags

	if (typeof baseMediaDecodeTime === 'bigint') {
		view.setBigUint64(pos, baseMediaDecodeTime)
		pos += 8
	} else {
		write32(Math.floor(baseMediaDecodeTime / 0x100000000))
		write32(baseMediaDecodeTime >>> 0)
	}

	write32(trunSize)
	write32(TRUN)
	write32((version << 24) | trunFlags)
	write32(count)
	write32(moofSize + 8) // data_offset

	if (hasFirstFlags) {
		write32(flags[0])
	}

	if (fields) {
		for (let i = 0; i < count; i++) {
			const { duration, compositionTimeOffset } = samples[i]

			if (!sameDuration) {
				write32(duration)
			}

			if (!sameSize) {
				write32(sizes[i])
			}

			if (!sameFlagsAfterFirst) {
				write32(flags[i])
			}

			if (hasOffsets) {
				write32(compositionTimeOffset ?? 0)
			}
		}
	}

	if (hasInfo) {
		write32(saizSize)
		write32(SAIZ)
		write32(0) // version, flags
		view.setUint8(pos++, sameInfoSize ? infoSizes[0] : 0) // default_sample_info_size
		write32(count)

		if (!sameInfoSize) {
			writeAll(infoSizes)
		}

		write32(20)
		write32(SAIO)
		write32(0) // version, flags
		write32(1) // entry_count
		write32(pos + 20 - moofStart) // The first byte after `sample_count` of the `senc` box

		write32(sencSize)
		write32(SENC)
		write32(hasSubsamples ? 2 : 0) // version, flags
		write32(count)

		for (const { initializationVector, subsamples } of samples) {
			if (initializationVector) {
				writeAll(initializationVector)
			}

			if (subsamples) {
				view.setUint16(pos, subsamples.length)
				pos += 2

				for (const { bytesOfClearData, bytesOfProtectedData } of subsamples) {
					view.setUint16(pos, bytesOfClearData)
					pos += 2
					write32(bytesOfProtectedData)
				}
			}
		}
	}

	write32(mdatSize)
	write32(MDAT)

	for (const { data, nalUnits } of samples) {
		if (data) {
			writeAll(data)
		} else {
			for (const unit of nalUnits) {
				write32(unit.length)
				writeAll(unit)
			}
		}
	}

	return bytes
}

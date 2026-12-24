import type { InitSegment } from './InitSegment.ts'
import type { InitSegmentTrack } from './InitSegmentTrack.ts'
import type { IsoBoxStreamable } from './IsoBoxStreamable.ts'
import type { IsoBoxWriteConfig } from './IsoBoxWriteConfig.ts'
import type { IsoBoxWriteCursor } from './IsoBoxWriteCursor.ts'
import { beginIsoBox } from './beginIsoBox.ts'
import { beginIsoFullBox } from './beginIsoFullBox.ts'
import { createIsoBoxWriteCursor } from './createIsoBoxWriteCursor.ts'
import { checkInteger } from './cursor/checkInteger.ts'
import { failRange } from './cursor/failRange.ts'
import { writeFourCc } from './cursor/writeFourCc.ts'
import { writeInt16 } from './cursor/writeInt16.ts'
import { writeTemplate32 } from './cursor/writeTemplate32.ts'
import { writeUint16 } from './cursor/writeUint16.ts'
import { writeUint32 } from './cursor/writeUint32.ts'
import { writeUint8 } from './cursor/writeUint8.ts'
import { endIsoBox } from './endIsoBox.ts'
import { checkBoxes } from './utils/checkBoxes.ts'
import { fourCcToUint32 } from './utils/fourCcToUint32.ts'
import {
	TKHD_TRACK_ENABLED,
	TKHD_TRACK_IN_MOVIE,
	TKHD_TRACK_IN_PREVIEW,
} from './utils/tkhdFlags.ts'
import { writeChildBoxes } from './writeChildBoxes.ts'

const MAX_UINT32 = 0xffffffff

function writeZeros(cursor: IsoBoxWriteCursor, words: number): void {
	for (let i = 0; i < words; i++) {
		writeUint32(cursor, 0)
	}
}

function writeUnityMatrix(cursor: IsoBoxWriteCursor): void {
	for (const value of [0x00010000, 0, 0, 0, 0x00010000, 0, 0, 0, 0x40000000]) {
		writeUint32(cursor, value)
	}
}

// Writes a full box of version 0 with a number of 32-bit zeros.
function writeZeroBox(cursor: IsoBoxWriteCursor, type: string, flags: number, words: number): void {
	const start = beginIsoFullBox(cursor, type, 0, flags)

	writeZeros(cursor, words)
	endIsoBox(cursor, start)
}

// Checks the bytes of each byte array and raw box of the list. A byte array can have more than one box.
function hasBox(boxes: readonly IsoBoxStreamable[], type: string): boolean {
	let found = false

	for (const box of boxes) {
		const match =
			ArrayBuffer.isView(box) || 'bytes' in box
				? checkBoxes('boxes', 'bytes' in box ? box.bytes : box, fourCcToUint32(type))
				: box.type === type

		found ||= match
	}

	return found
}

// ISO/IEC 14496-15:2004 - 5.3.4.1.1 and ISO/IEC 14496-14:2020 - 6.7.2
function checkConfigurationBox({ sampleEntryType, boxes }: InitSegmentTrack): void {
	const type =
		sampleEntryType === 'mp4a'
			? 'esds'
			: sampleEntryType === 'avc1' || sampleEntryType === 'avc3'
				? 'avcC'
				: undefined

	if (type && !hasBox(boxes, type)) {
		failRange('boxes', `a list with the ${type} box`, `${boxes.length} boxes`)
	}
}

// Returns the 15 bits of the `language` field of the `mdhd` box.
function packLanguage(language: string): number {
	if (!/^[a-z]{3}$/.test(language)) {
		failRange('language', '3 letters from a to z', language)
	}

	let packed = 0

	for (let i = 0; i < 3; i++) {
		packed = (packed << 5) | (language.charCodeAt(i) - 0x60)
	}

	return packed
}

// Returns the width of the `tkhd` box.
function getPresentationWidth(width: number, hSpacing: number, vSpacing: number): number {
	checkInteger('hSpacing', hSpacing, 1, MAX_UINT32)
	checkInteger('vSpacing', vSpacing, 1, MAX_UINT32)

	const scaled = (width * hSpacing) / vSpacing

	if (scaled > 0xffff) {
		failRange('pixelAspectRatio', 'a ratio that gives a width of at most 65535', scaled)
	}

	return scaled
}

function writeTrak(cursor: IsoBoxWriteCursor, track: InitSegmentTrack): void {
	const handlerType: string = track.handlerType
	const video = track.handlerType === 'vide'

	if (!video && handlerType !== 'soun') {
		failRange('handlerType', "'vide' or 'soun'", handlerType)
	}

	if (!/^[^\u0100-\uffff]{4}$/.test(track.sampleEntryType)) {
		failRange('sampleEntryType', '4 characters of 1 byte each', track.sampleEntryType)
	}

	const ratio = video ? track.pixelAspectRatio : undefined
	const hasPasp = hasBox(track.boxes, 'pasp')

	if (ratio && hasPasp) {
		failRange('pixelAspectRatio', 'no value for a track with a pasp box in boxes', 'both')
	}

	checkConfigurationBox(track)

	const language = packLanguage(track.language ?? 'und')
	const trak = beginIsoBox(cursor, 'trak')

	const tkhd = beginIsoFullBox(
		cursor,
		'tkhd',
		0,
		TKHD_TRACK_ENABLED | TKHD_TRACK_IN_MOVIE | TKHD_TRACK_IN_PREVIEW,
	)

	writeZeros(cursor, 2) // creation_time, modification_time
	writeUint32(cursor, track.trackId)
	writeZeros(cursor, 5) // reserved, duration, reserved[2], layer, alternate_group
	writeUint16(cursor, video ? 0 : 0x0100) // volume
	writeUint16(cursor, 0) // reserved
	writeUnityMatrix(cursor)

	if (video) {
		const width = checkInteger('width', track.width, 0, 0xffff)
		const height = checkInteger('height', track.height, 0, 0xffff)

		writeTemplate32(
			cursor,
			ratio ? getPresentationWidth(width, ratio.hSpacing, ratio.vSpacing) : width,
		)
		writeTemplate32(cursor, height)
	} else {
		writeZeros(cursor, 2) // width, height
	}

	endIsoBox(cursor, tkhd)

	const mdia = beginIsoBox(cursor, 'mdia')
	const mdhd = beginIsoFullBox(cursor, 'mdhd', 0, 0)

	writeZeros(cursor, 2) // creation_time, modification_time
	writeUint32(cursor, checkInteger('timescale', track.timescale, 1, MAX_UINT32))
	writeUint32(cursor, 0) // duration
	writeUint16(cursor, language)
	writeUint16(cursor, 0) // pre_defined
	endIsoBox(cursor, mdhd)

	const hdlr = beginIsoFullBox(cursor, 'hdlr', 0, 0)

	writeUint32(cursor, 0) // pre_defined
	writeFourCc(cursor, handlerType)
	writeZeros(cursor, 3) // reserved
	writeUint8(cursor, 0) // name
	endIsoBox(cursor, hdlr)

	const minf = beginIsoBox(cursor, 'minf')

	if (video) {
		writeZeroBox(cursor, 'vmhd', 1, 2) // graphicsmode, opcolor
	} else {
		writeZeroBox(cursor, 'smhd', 0, 1) // balance, reserved
	}

	const dinf = beginIsoBox(cursor, 'dinf')
	const dref = beginIsoFullBox(cursor, 'dref', 0, 0)

	writeUint32(cursor, 1) // entry_count
	writeZeroBox(cursor, 'url ', 1, 0)
	endIsoBox(cursor, dref)
	endIsoBox(cursor, dinf)

	const stbl = beginIsoBox(cursor, 'stbl')
	const stsd = beginIsoFullBox(cursor, 'stsd', 0, 0)

	writeUint32(cursor, 1) // entry_count

	const entry = beginIsoBox(cursor, track.sampleEntryType)

	writeUint32(cursor, 0) // reserved
	writeUint32(cursor, 1) // reserved, data_reference_index

	if (video) {
		writeZeros(cursor, 4) // pre_defined, reserved, pre_defined[3]
		writeUint16(cursor, track.width)
		writeUint16(cursor, track.height)
		writeTemplate32(cursor, 72) // horizresolution
		writeTemplate32(cursor, 72) // vertresolution
		writeUint32(cursor, 0) // reserved
		writeUint16(cursor, 1) // frame_count
		writeZeros(cursor, 8) // compressorname
		writeUint16(cursor, 0x0018) // depth
		writeInt16(cursor, -1) // pre_defined
	} else {
		writeZeros(cursor, 2) // reserved[2]
		writeUint16(cursor, checkInteger('channelCount', track.channelCount, 0, 0xffff))
		writeUint16(cursor, 16) // samplesize
		writeUint32(cursor, 0) // pre_defined, reserved
		writeTemplate32(cursor, checkInteger('sampleRate', track.sampleRate, 0, 0xffff))
	}

	writeChildBoxes(cursor, track.boxes)

	if (ratio) {
		const pasp = beginIsoBox(cursor, 'pasp')

		writeUint32(cursor, ratio.hSpacing)
		writeUint32(cursor, ratio.vSpacing)
		endIsoBox(cursor, pasp)
	}

	endIsoBox(cursor, entry)
	endIsoBox(cursor, stsd)
	writeZeroBox(cursor, 'stts', 0, 1) // entry_count

	if (video) {
		writeZeroBox(cursor, 'stss', 0, 1) // entry_count
	}

	writeZeroBox(cursor, 'stsc', 0, 1) // entry_count
	writeZeroBox(cursor, 'stsz', 0, 2) // sample_size, sample_count
	writeZeroBox(cursor, 'stco', 0, 1) // entry_count
	endIsoBox(cursor, stbl)
	endIsoBox(cursor, minf)
	endIsoBox(cursor, mdia)
	endIsoBox(cursor, trak)
}

function writeTrex(cursor: IsoBoxWriteCursor, { trackId, defaults }: InitSegmentTrack): void {
	const start = beginIsoFullBox(cursor, 'trex', 0, 0)

	writeUint32(cursor, trackId)
	writeUint32(cursor, 1) // default_sample_description_index

	for (const name of [
		'defaultSampleDuration',
		'defaultSampleSize',
		'defaultSampleFlags',
	] as const) {
		writeUint32(cursor, checkInteger(`defaults.${name}`, defaults?.[name] ?? 0, 0, MAX_UINT32))
	}

	endIsoBox(cursor, start)
}

/**
 * Write an initialization segment for fragmented MP4: an `ftyp` box, then a `moov` box with one `trak` box for each track.
 *
 * The function writes the header boxes and the sample entry of each track. The caller supplies the child boxes of the sample entry in `boxes`.
 * The brand is `iso6`. Each time and each duration of the header boxes is 0. A `vide` track has an empty `stss` box.
 *
 * An item of `boxes` is a byte array, a raw box, or a box object. A byte array and a raw box need no writer.
 * A container box, such as `sinf`, needs only the writers of its child boxes.
 * The function does not encrypt. A protected track has the entry type `encv` or `enca`, and a `sinf` box in `boxes`.
 *
 * @param init - The tracks, and the boxes after the `mvex` box
 * @param config - The writers of the box objects in `boxes`
 *
 * @returns The bytes of the segment. The result owns its buffer and shares no memory with the input.
 *
 * @throws RangeError if a value of the input does not fit its field, or `tracks` is empty.
 * @throws RangeError if `handlerType` is not `vide` or `soun`, or `pixelAspectRatio` gives a `tkhd` width above 65535.
 * @throws RangeError if two tracks have one `trackId`, or `language` is not three letters from `a` to `z`.
 * @throws RangeError if `boxes` of an `avc1` or `avc3` track has no `avcC` box, or `boxes` of an `mp4a` track has no `esds` box.
 * @throws RangeError if a track has `pixelAspectRatio` and a `pasp` box in `boxes`.
 * @throws RangeError if a byte array or the `bytes` of a raw box in `boxes` of a track is not a list of complete boxes.
 * @throws Error if a box object has no writer in `config`.
 *
 * @example
 * {@includeCode ../test/writeInitSegment.test.ts#example}
 *
 * @public
 */
export function writeInitSegment(
	init: InitSegment,
	config?: IsoBoxWriteConfig,
): Uint8Array<ArrayBuffer> {
	const { tracks } = init
	const ids = new Set<number>()

	if (!tracks.length) {
		failRange('tracks', 'a list of 1 or more tracks', 'an empty list')
	}

	for (const { trackId } of tracks) {
		// ISO/IEC 14496-12:2026 - 8.2.2.3: `next_track_ID` is larger than each track ID.
		if (ids.has(checkInteger('trackId', trackId, 1, MAX_UINT32 - 1))) {
			failRange('trackId', 'unique in tracks', trackId)
		}

		ids.add(trackId)
	}

	const cursor = createIsoBoxWriteCursor(config)
	const ftyp = beginIsoBox(cursor, 'ftyp')

	writeFourCc(cursor, 'iso6') // major_brand
	writeUint32(cursor, 0) // minor_version
	writeFourCc(cursor, 'iso6') // compatible_brands
	endIsoBox(cursor, ftyp)

	const moov = beginIsoBox(cursor, 'moov')
	const mvhd = beginIsoFullBox(cursor, 'mvhd', 0, 0)

	writeZeros(cursor, 2) // creation_time, modification_time
	writeUint32(cursor, checkInteger('timescale', tracks[0].timescale, 1, MAX_UINT32))
	writeUint32(cursor, 0) // duration
	writeUint32(cursor, 0x00010000) // rate
	writeUint32(cursor, 0x01000000) // volume, reserved
	writeZeros(cursor, 2) // reserved
	writeUnityMatrix(cursor)
	writeZeros(cursor, 6) // pre_defined
	writeUint32(cursor, Math.max(...ids) + 1) // next_track_ID
	endIsoBox(cursor, mvhd)

	for (const track of tracks) {
		writeTrak(cursor, track)
	}

	const mvex = beginIsoBox(cursor, 'mvex')

	for (const track of tracks) {
		writeTrex(cursor, track)
	}

	endIsoBox(cursor, mvex)
	writeChildBoxes(cursor, init.boxes ?? [])
	endIsoBox(cursor, moov)

	return cursor.bytes.slice(0, cursor.pos)
}

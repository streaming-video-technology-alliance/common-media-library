import { beginIsoBox } from './beginIsoBox.ts'
import { beginIsoFullBox } from './beginIsoFullBox.ts'
import { checkInteger } from './cursor/checkInteger.ts'
import { failRange } from './cursor/failRange.ts'
import { writeUint32 } from './cursor/writeUint32.ts'
import { createIsoBoxWriteCursor } from './createIsoBoxWriteCursor.ts'
import { endIsoBox } from './endIsoBox.ts'
import type { InitSegmentTrack } from './InitSegmentTrack.ts'
import type { IsoBoxWriteConfig } from './IsoBoxWriteConfig.ts'
import { writeChildBoxes } from './writeChildBoxes.ts'
import { writeFtyp } from './writers/writeFtyp.ts'
import { writeHdlr } from './writers/writeHdlr.ts'
import { writeMdhd } from './writers/writeMdhd.ts'
import { writeMvhd } from './writers/writeMvhd.ts'
import { writeSmhd } from './writers/writeSmhd.ts'
import { writeStco } from './writers/writeStco.ts'
import { writeStsc } from './writers/writeStsc.ts'
import { writeStsd } from './writers/writeStsd.ts'
import { writeStsz } from './writers/writeStsz.ts'
import { writeStts } from './writers/writeStts.ts'
import { writeTkhd } from './writers/writeTkhd.ts'
import { writeTrex } from './writers/writeTrex.ts'
import { writeUrl } from './writers/writeUrl.ts'
import { writeVmhd } from './writers/writeVmhd.ts'

const MATRIX: [number, number, number, number, number, number, number, number, number] = [
	1, 0, 0, 0, 1, 0, 0, 0, 1,
]

// ISO/IEC 14496-12:2026, clause 8.8.7.1, note 2
const FORBIDDEN_BRANDS = ['isom', 'avc1', 'iso2', 'iso3', 'iso4']

/**
 * Write an initialization segment: an `ftyp` box, then a `moov` box with one `trak` box.
 *
 * The function writes every box of the tree other than the sample entry and the `pssh` boxes. The function handles
 * the sample entry and each `pssh` box by the rules of `writeChildBoxes`: it copies a raw box, and it calls the writer
 * in `config.writers` for any other box. The `writers` map needs only the writer of the sample entry, the writers of
 * its child boxes, and `writePssh` for a `pssh` box that is not a raw box.
 *
 * The `moov` box has no sample. The three `duration` fields are 0, and the `stts`, `stsc`, `stsz`, and `stco` boxes
 * have no entry. `creation_time` and `modification_time` of the `mvhd`, `tkhd`, and `mdhd` boxes are 0. The `pssh`
 * boxes follow the `mvex` box.
 *
 * The default brand is `iso6`. The function writes a `compatibleBrands` list of the caller as it is, also if the
 * list has no major brand.
 *
 * The function needs `TextEncoder`, as `writeHdlr` does.
 *
 * @param track - The track of the initialization segment
 * @param config - The writers of the sample entry and of its child boxes
 *
 * @returns The bytes of the initialization segment. The result owns its buffer and shares no memory with the input.
 *
 * @throws RangeError if `trackId` or `timescale` is outside its range, or if `handlerType` is not `vide` or `soun`.
 * The function also throws a `RangeError` for the brands `isom`, `avc1`, `iso2`, `iso3`, and `iso4`.
 * `writeMediaSegment` sets the `default-base-is-moof` flag, and clause 8.8.7.1 of ISO/IEC 14496-12 forbids that flag
 * with these five brands.
 *
 * @throws Error if `config.writers` has no writer for the sample entry, for a child box, or for a `pssh` box object.
 *
 * @example
 * {@includeCode ../test/writeInitSegment.test.ts#example}
 *
 * @public
 */
export function writeInitSegment(
	track: InitSegmentTrack,
	config?: IsoBoxWriteConfig,
): Uint8Array<ArrayBuffer> {
	const { trackId, timescale, handlerType, sampleEntry } = track
	const majorBrand = track.majorBrand ?? 'iso6'
	const compatibleBrands = track.compatibleBrands ?? [majorBrand]
	const video = handlerType === 'vide'
	let width = 0
	let height = 0

	checkInteger('trackId', trackId, 1, 0xfffffffe)
	checkInteger('timescale', timescale, 1, 0xffffffff)

	if (!video && handlerType !== 'soun') {
		failRange('handlerType', "'vide' or 'soun'", handlerType)
	}

	for (const brand of [majorBrand, ...compatibleBrands]) {
		if (FORBIDDEN_BRANDS.includes(brand)) {
			failRange('brand', 'a brand other than isom, avc1, iso2, iso3, and iso4', brand)
		}
	}

	if (video) {
		const entry = 'bytes' in sampleEntry ? undefined : sampleEntry

		width = track.width ?? entry?.width ?? 0
		height = track.height ?? entry?.height ?? 0
	}

	const cursor = createIsoBoxWriteCursor(config)

	writeFtyp(cursor, {
		type: 'ftyp',
		majorBrand,
		minorVersion: 0,
		compatibleBrands: compatibleBrands as string[],
	})

	const moov = beginIsoBox(cursor, 'moov')

	writeMvhd(cursor, {
		type: 'mvhd',
		version: 0,
		flags: 0,
		creationTime: 0,
		modificationTime: 0,
		timescale,
		duration: 0,
		rate: 1,
		volume: 1,
		matrix: MATRIX,
		nextTrackId: trackId + 1,
	})

	const trak = beginIsoBox(cursor, 'trak')

	writeTkhd(cursor, {
		type: 'tkhd',
		version: 0,
		flags: 0x000007,
		creationTime: 0,
		modificationTime: 0,
		trackId,
		duration: 0,
		layer: 0,
		alternateGroup: 0,
		volume: video ? 0 : 1,
		matrix: MATRIX,
		width,
		height,
	})

	const mdia = beginIsoBox(cursor, 'mdia')

	writeMdhd(cursor, {
		type: 'mdhd',
		version: 0,
		flags: 0,
		creationTime: 0,
		modificationTime: 0,
		timescale,
		duration: 0,
		language: 'und',
	})
	writeHdlr(cursor, { type: 'hdlr', version: 0, flags: 0, handlerType, name: '' })

	const minf = beginIsoBox(cursor, 'minf')

	if (video) {
		writeVmhd(cursor, { type: 'vmhd', version: 0, flags: 1, graphicsMode: 0, opColor: [0, 0, 0] })
	} else {
		writeSmhd(cursor, { type: 'smhd', version: 0, flags: 0, balance: 0 })
	}

	const dinf = beginIsoBox(cursor, 'dinf')
	const dref = beginIsoFullBox(cursor, 'dref', 0, 0)

	writeUint32(cursor, 1)
	writeUrl(cursor, { type: 'url ', version: 0, flags: 1 })
	endIsoBox(cursor, dref)
	endIsoBox(cursor, dinf)

	const stbl = beginIsoBox(cursor, 'stbl')

	writeStsd(cursor, { type: 'stsd', version: 0, flags: 0, boxes: [sampleEntry] })
	writeStts(cursor, { type: 'stts', version: 0, flags: 0, entries: [] })
	writeStsc(cursor, { type: 'stsc', version: 0, flags: 0, entries: [] })
	writeStsz(cursor, { type: 'stsz', version: 0, flags: 0, sampleSize: 0, entrySize: [] })
	writeStco(cursor, { type: 'stco', version: 0, flags: 0, chunkOffset: [] })
	endIsoBox(cursor, stbl)
	endIsoBox(cursor, minf)
	endIsoBox(cursor, mdia)
	endIsoBox(cursor, trak)

	const mvex = beginIsoBox(cursor, 'mvex')

	writeTrex(cursor, {
		type: 'trex',
		version: 0,
		flags: 0,
		trackId,
		defaultSampleDescriptionIndex: 1,
		defaultSampleDuration: 0,
		defaultSampleSize: 0,
		defaultSampleFlags: 0,
	})
	endIsoBox(cursor, mvex)

	if (track.pssh) {
		writeChildBoxes(cursor, track.pssh)
	}

	endIsoBox(cursor, moov)

	return cursor.bytes.slice(0, cursor.pos)
}

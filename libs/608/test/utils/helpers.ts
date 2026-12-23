import { readTrun, seekIsoBox } from '@svta/cml-iso-bmff'
import { equal, ok } from 'node:assert'

/**
 * Parse an m4s segment and return the DataView, mdat body start offset, and sample sizes.
 */
export function parseSegment(file: Buffer): {
	view: DataView
	mdatBodyStart: number
	samples: { size: number }[]
} {
	const view = new DataView(file.buffer, file.byteOffset, file.byteLength)

	const moof = seekIsoBox(file, ['moof'])
	ok(moof, 'moof box not found or truncated')
	const trun = seekIsoBox(moof, ['traf', 'trun'])
	ok(trun, 'traf or trun box not found or truncated')

	const box = readTrun(trun)
	ok(box, 'trun box has an unknown version')
	const { dataOffset, samples: records } = box
	ok(dataOffset !== undefined, 'trun box has no data_offset')
	ok(records, 'trun box has no sample records')
	const mdatBodyStart = moof.start + dataOffset
	const samples = records.map(({ sampleSize }) => ({ size: sampleSize ?? 0 }))

	return { view, mdatBodyStart, samples }
}

/** Verify that the bytes at `pos` contain a valid GA94 identifier per ANSI-SCTE 128. */
export function verifyGa94Identifier(view: DataView, pos: number): void {
	equal(view.getUint8(pos), 0xb5, 'country code should be 0xB5')
	equal(view.getUint16(pos + 1), 0x0031, 'provider code should be 0x0031')
	equal(view.getUint32(pos + 3), 0x47413934, 'user identifier should be GA94')
	equal(view.getUint8(pos + 7), 0x03, 'user data type code should be 0x03')
}

import {
	assert,
	createIsoBoxReadCursor,
	describe,
	findIsoBox,
	isIsoBoxType,
	it,
	readAvc1,
	readAvcC,
	readIsoBoxes,
	readStsd,
	type AvcConfigurationBox,
} from '../util/box.ts'
import { avcCBody, avcCBox, PPS, SPS, SPS_EXT } from '../util/codecConfigBoxes.ts'
import { load } from '../util/load.ts'

function read(bytes: Uint8Array): AvcConfigurationBox {
	const [avcC] = readIsoBoxes(bytes, { readers: { avcC: readAvcC } })

	assert.ok(isIsoBoxType('avcC', avcC))

	return avcC
}

describe('readAvcC', function () {
	it('should read the avcC box of an initialization segment', function () {
		const bytes = new Uint8Array(load('spliced_10000.m4v'))

		// #region example
		const boxes = readIsoBoxes(bytes, {
			readers: { stsd: readStsd, avc1: readAvc1, avcC: readAvcC },
		})
		const avcC = findIsoBox(boxes, box => isIsoBoxType('avcC', box))

		// The fields for the `codecs` string of the track: avc1.4d401e
		assert.strictEqual(avcC?.avcProfileIndication, 77)
		assert.strictEqual(avcC?.profileCompatibility, 0x40)
		assert.strictEqual(avcC?.avcLevelIndication, 30)
		assert.strictEqual(avcC?.lengthSizeMinusOne, 3)
		// #endregion example

		assert.ok(avcC)
		assert.strictEqual(avcC.configurationVersion, 1)
		assert.strictEqual(avcC.sequenceParameterSets.length, 1)
		assert.strictEqual(avcC.sequenceParameterSets[0].length, 30)
		assert.deepStrictEqual(avcC.pictureParameterSets, [
			new Uint8Array([0x68, 0xee, 0x06, 0x0c, 0xc8]),
		])
		assert.strictEqual(avcC.chromaFormat, undefined)
	})

	it('should read every field of a box with the last four fields', function () {
		const avcC = read(avcCBox(...avcCBody(100), 0xfd, 0xfa, 0xf9, 1, 0, SPS_EXT.length, ...SPS_EXT))

		assert.deepStrictEqual(avcC, {
			type: 'avcC',
			configurationVersion: 1,
			avcProfileIndication: 100,
			profileCompatibility: 0x40,
			avcLevelIndication: 31,
			lengthSizeMinusOne: 3,
			sequenceParameterSets: [new Uint8Array(SPS)],
			pictureParameterSets: [new Uint8Array(PPS)],
			chromaFormat: 1,
			bitDepthLumaMinus8: 2,
			bitDepthChromaMinus8: 1,
			sequenceParameterSetExts: [new Uint8Array(SPS_EXT)],
		})
	})

	it('rule 9: should accept a reserved bit of 0 or 1', function () {
		const avcC = read(
			avcCBox(1, 66, 0, 30, 0x01, 0x01, 0, SPS.length, ...SPS, 0, 0x02, 0x04, 0x03, 0),
		)

		assert.strictEqual(avcC.lengthSizeMinusOne, 1)
		assert.strictEqual(avcC.sequenceParameterSets.length, 1)
		assert.strictEqual(avcC.chromaFormat, 2)
		assert.strictEqual(avcC.bitDepthLumaMinus8, 4)
		assert.strictEqual(avcC.bitDepthChromaMinus8, 3)
	})

	it('should read empty lists of parameter sets', function () {
		const avcC = read(avcCBox(1, 66, 0, 30, 0xfc, 0xe0, 0))

		assert.deepStrictEqual(avcC.sequenceParameterSets, [])
		assert.deepStrictEqual(avcC.pictureParameterSets, [])
		assert.strictEqual(avcC.lengthSizeMinusOne, 0)
	})

	it('rule 1: should return undefined from a direct call for a configurationVersion other than 1', function () {
		for (const version of [0, 2, 255]) {
			const bytes = avcCBox(version, ...avcCBody(77).slice(1))
			const cursor = createIsoBoxReadCursor(bytes)

			cursor.pos = 8

			assert.strictEqual(readAvcC(cursor), undefined)
		}
	})

	it('rule 1: should return a raw box with every byte from readIsoBoxes for a configurationVersion other than 1', function () {
		const bytes = avcCBox(2, ...avcCBody(77).slice(1))
		const [box] = readIsoBoxes(bytes, { readers: { avcC: readAvcC } })

		assert.ok(box && 'bytes' in box)
		assert.strictEqual(box.type, 'avcC')
		assert.deepStrictEqual(box.bytes, bytes)
	})

	it('rule 2: should return each parameter set as a view of the input', function () {
		const bytes = avcCBox(...avcCBody(100), 0xfd, 0xf8, 0xf8, 1, 0, SPS_EXT.length, ...SPS_EXT)
		const avcC = read(bytes)
		const sets = [
			...avcC.sequenceParameterSets,
			...avcC.pictureParameterSets,
			...(avcC.sequenceParameterSetExts ?? []),
		]

		assert.strictEqual(sets.length, 3)

		for (const set of sets) {
			assert.strictEqual(set.buffer, bytes.buffer)
		}

		assert.strictEqual(avcC.sequenceParameterSets[0].byteOffset, 16)
	})

	it('rule 3: should return undefined for the last four fields of a High profile box with no bytes after the picture parameter sets', function () {
		const avcC = read(avcCBox(...avcCBody(100)))

		assert.strictEqual('chromaFormat' in avcC, true)
		assert.strictEqual(avcC.chromaFormat, undefined)
		assert.strictEqual(avcC.bitDepthLumaMinus8, undefined)
		assert.strictEqual(avcC.bitDepthChromaMinus8, undefined)
		assert.strictEqual(avcC.sequenceParameterSetExts, undefined)
	})

	it('rule 3: should read the last four fields of a Main profile box with bytes after the picture parameter sets', function () {
		const avcC = read(avcCBox(...avcCBody(77), 0xfd, 0xf8, 0xf8, 0))

		assert.strictEqual(avcC.chromaFormat, 1)
		assert.strictEqual(avcC.bitDepthLumaMinus8, 0)
		assert.strictEqual(avcC.bitDepthChromaMinus8, 0)
		assert.deepStrictEqual(avcC.sequenceParameterSetExts, [])
	})

	it('rule 10: should throw a RangeError for a box that ends inside the last four fields', function () {
		assert.throws(
			() => readIsoBoxes(avcCBox(...avcCBody(100), 0xfd, 0xf8), { readers: { avcC: readAvcC } }),
			RangeError,
		)
	})

	it('rule 10: should throw a RangeError for a parameter set that passes the end of the box', function () {
		assert.throws(
			() =>
				readIsoBoxes(avcCBox(1, 77, 0, 30, 0xff, 0xe1, 0, 9, ...SPS), {
					readers: { avcC: readAvcC },
				}),
			RangeError,
		)
	})

	it('rule 8: should return a raw box with every byte for a box with bytes after the last four fields', function () {
		for (const extra of [[0], [1, 2, 3], [0xfd, 0xf8, 0xf8, 0]]) {
			const bytes = avcCBox(...avcCBody(100), 0xfd, 0xf8, 0xf8, 0, ...extra)
			const [box] = readIsoBoxes(bytes, { readers: { avcC: readAvcC } })

			assert.ok(box && 'bytes' in box)
			assert.strictEqual(box.type, 'avcC')
			assert.deepStrictEqual(box.bytes, bytes)
		}
	})

	it('rule 8: should return undefined from a direct call for a box with bytes after the sequence parameter set extensions', function () {
		const bytes = avcCBox(...avcCBody(77), 0xfd, 0xf8, 0xf8, 1, 0, SPS_EXT.length, ...SPS_EXT, 0)
		const cursor = createIsoBoxReadCursor(bytes)

		cursor.pos = 8

		assert.strictEqual(readAvcC(cursor), undefined)
	})

	it('rule 8: should read a box with no last four fields', function () {
		const avcC = read(avcCBox(...avcCBody(77)))

		assert.strictEqual(avcC.chromaFormat, undefined)
		assert.strictEqual(avcC.sequenceParameterSetExts, undefined)
		assert.deepStrictEqual(avcC.pictureParameterSets, [new Uint8Array(PPS)])
	})

	it('rule 7: should return the profile fields of the box and not of the sequence parameter set', function () {
		// SPS has the profile_idc 66 and the level_idc 30. The box has the profile 100 and the level 31.
		const avcC = read(avcCBox(...avcCBody(100)))

		assert.strictEqual(avcC.sequenceParameterSets[0][1], 66)
		assert.strictEqual(avcC.avcProfileIndication, 100)
		assert.strictEqual(avcC.avcLevelIndication, 31)
	})
})

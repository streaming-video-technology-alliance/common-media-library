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

function assertRaw(bytes: Uint8Array): void {
	const [box] = readIsoBoxes(bytes, { readers: { avcC: readAvcC } })

	assert.ok(box && 'bytes' in box)
	assert.strictEqual(box.type, 'avcC')
	assert.deepStrictEqual(box.bytes, bytes)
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
		assert.strictEqual(avcC.sequenceParameterSetNalUnit.length, 1)
		assert.strictEqual(avcC.sequenceParameterSetNalUnit[0].length, 30)
		assert.deepStrictEqual(avcC.pictureParameterSetNalUnit, [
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
			sequenceParameterSetNalUnit: [new Uint8Array(SPS)],
			pictureParameterSetNalUnit: [new Uint8Array(PPS)],
			chromaFormat: 1,
			bitDepthLumaMinus8: 2,
			bitDepthChromaMinus8: 1,
			sequenceParameterSetExtNalUnit: [new Uint8Array(SPS_EXT)],
		})
	})

	it('should accept a reserved bit of 0 or 1', function () {
		const avcC = read(
			avcCBox(1, 100, 0, 30, 0x01, 0x01, 0, SPS.length, ...SPS, 0, 0x02, 0x04, 0x03, 0),
		)

		assert.strictEqual(avcC.lengthSizeMinusOne, 1)
		assert.strictEqual(avcC.sequenceParameterSetNalUnit.length, 1)
		assert.strictEqual(avcC.chromaFormat, 2)
		assert.strictEqual(avcC.bitDepthLumaMinus8, 4)
		assert.strictEqual(avcC.bitDepthChromaMinus8, 3)
	})

	it('should read empty lists of parameter sets', function () {
		const avcC = read(avcCBox(1, 66, 0, 30, 0xfc, 0xe0, 0))

		assert.deepStrictEqual(avcC.sequenceParameterSetNalUnit, [])
		assert.deepStrictEqual(avcC.pictureParameterSetNalUnit, [])
		assert.strictEqual(avcC.lengthSizeMinusOne, 0)
	})

	it('should return undefined from a direct call for a configurationVersion other than 1', function () {
		for (const version of [0, 2, 255]) {
			const bytes = avcCBox(version, ...avcCBody(77).slice(1))
			const cursor = createIsoBoxReadCursor(bytes)

			cursor.pos = 8

			assert.strictEqual(readAvcC(cursor), undefined)
		}
	})

	it('should return a raw box for a configurationVersion other than 1', function () {
		assertRaw(avcCBox(2, ...avcCBody(77).slice(1)))
	})

	it('should return each parameter set as a view of the input', function () {
		const bytes = avcCBox(...avcCBody(100), 0xfd, 0xf8, 0xf8, 1, 0, SPS_EXT.length, ...SPS_EXT)
		const avcC = read(bytes)
		const sets = [
			...avcC.sequenceParameterSetNalUnit,
			...avcC.pictureParameterSetNalUnit,
			...(avcC.sequenceParameterSetExtNalUnit ?? []),
		]

		assert.strictEqual(sets.length, 3)

		for (const set of sets) {
			assert.strictEqual(set.buffer, bytes.buffer)
		}

		assert.strictEqual(avcC.sequenceParameterSetNalUnit[0].byteOffset, 16)
	})

	it('should return undefined for the last four fields of a High profile box with no bytes after the picture parameter sets', function () {
		const avcC = read(avcCBox(...avcCBody(100)))

		assert.strictEqual('chromaFormat' in avcC, true)
		assert.strictEqual(avcC.chromaFormat, undefined)
		assert.strictEqual(avcC.bitDepthLumaMinus8, undefined)
		assert.strictEqual(avcC.bitDepthChromaMinus8, undefined)
		assert.strictEqual(avcC.sequenceParameterSetExtNalUnit, undefined)
	})

	for (const profile of [66, 77, 88]) {
		it(`should return a raw box for a box of the profile ${profile} with bytes after the picture parameter sets`, function () {
			assertRaw(avcCBox(...avcCBody(profile), 0xfd, 0xf8, 0xf8, 0))
		})
	}

	it('should return a raw box for a box that ends inside the last four fields', function () {
		for (const extra of [
			[0xfd],
			[0xfd, 0xf8],
			[0xfd, 0xf8, 0xf8],
			[0xfd, 0xf8, 0xf8, 1],
			[0xfd, 0xf8, 0xf8, 1, 0],
			[0xfd, 0xf8, 0xf8, 1, 0, 9, ...SPS_EXT],
		]) {
			assertRaw(avcCBox(...avcCBody(100), ...extra))
		}
	})

	it('should throw a RangeError for a parameter set that passes the end of the box', function () {
		for (const body of [
			[0xe1, 0, 9, ...SPS],
			[0xe1, 0, 9, 0],
			[0xe1, 0],
			[0xe0, 1, 0, 9, ...PPS],
			[0xe0, 1, 0, 4],
			[0xe0, 1, 0],
		]) {
			assert.throws(
				() => readIsoBoxes(avcCBox(1, 77, 0, 30, 0xff, ...body), { readers: { avcC: readAvcC } }),
				RangeError,
			)
		}
	})

	for (const profile of [44, 110, 118, 122, 144, 244]) {
		it(`should read the last four fields of a box of the profile ${profile}`, function () {
			const avcC = read(avcCBox(...avcCBody(profile), 0xfd, 0xfb, 0xfc, 0))

			assert.strictEqual(avcC.chromaFormat, 1)
			assert.strictEqual(avcC.bitDepthLumaMinus8, 3)
			assert.strictEqual(avcC.bitDepthChromaMinus8, 4)
			assert.deepStrictEqual(avcC.sequenceParameterSetExtNalUnit, [])
		})
	}

	it('should return a raw box for a box with bytes after the last four fields', function () {
		for (const extra of [[0], [1, 2, 3], [0xfd, 0xf8, 0xf8, 0]]) {
			assertRaw(avcCBox(...avcCBody(100), 0xfd, 0xf8, 0xf8, 0, ...extra))
		}
	})

	it('should return undefined from a direct call for a box with bytes after the sequence parameter set extensions', function () {
		const bytes = avcCBox(...avcCBody(100), 0xfd, 0xf8, 0xf8, 1, 0, SPS_EXT.length, ...SPS_EXT, 0)
		const cursor = createIsoBoxReadCursor(bytes)

		cursor.pos = 8

		assert.strictEqual(readAvcC(cursor), undefined)
	})

	it('should read a box with no last four fields', function () {
		const avcC = read(avcCBox(...avcCBody(77)))

		assert.strictEqual(avcC.chromaFormat, undefined)
		assert.strictEqual(avcC.sequenceParameterSetExtNalUnit, undefined)
		assert.deepStrictEqual(avcC.pictureParameterSetNalUnit, [new Uint8Array(PPS)])
	})

	it('should return the profile fields of the box and not of the sequence parameter set', function () {
		// SPS has the profile_idc 66 and the level_idc 30. The box has the profile 100 and the level 31.
		const avcC = read(avcCBox(...avcCBody(100)))

		assert.strictEqual(avcC.sequenceParameterSetNalUnit[0][1], 66)
		assert.strictEqual(avcC.avcProfileIndication, 100)
		assert.strictEqual(avcC.avcLevelIndication, 31)
	})
})

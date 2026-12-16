import { writeWith } from '../util/writeWith.ts'
import {
	assert,
	describe,
	filterIsoBoxes,
	isIsoBoxType,
	it,
	readAvc1,
	readAvcC,
	readIsoBoxes,
	readStsd,
	writeAvcC,
	writeIsoBox,
	type AvcConfigurationBox,
} from '../util/box.ts'
import { avcCBody, avcCBox, PPS, SPS, SPS_EXT } from '../util/codecConfigBoxes.ts'
import { load } from '../util/load.ts'

function avcC(fields: Partial<AvcConfigurationBox>): AvcConfigurationBox {
	return {
		type: 'avcC',
		configurationVersion: 1,
		avcProfileIndication: 66,
		profileCompatibility: 0x40,
		avcLevelIndication: 31,
		lengthSizeMinusOne: 3,
		sequenceParameterSets: [new Uint8Array(SPS)],
		pictureParameterSets: [new Uint8Array(PPS)],
		...fields,
	}
}

function write(box: AvcConfigurationBox): Uint8Array {
	return writeWith(writeAvcC, box)
}

describe('writeAvcC', function () {
	it('should write a Main profile box with one SPS and one PPS', function () {
		// #region example
		const sps = new Uint8Array([0x67, 0x4d, 0x40, 0x1f, 0xab])
		const pps = new Uint8Array([0x68, 0xce, 0x3c, 0x80])
		const bytes = writeIsoBox(
			{
				type: 'avcC',
				configurationVersion: 1,
				avcProfileIndication: 77,
				profileCompatibility: 0x40,
				avcLevelIndication: 31,
				lengthSizeMinusOne: 3,
				sequenceParameterSets: [sps],
				pictureParameterSets: [pps],
			},
			{ writers: { avcC: writeAvcC } },
		)

		// size (28), type (avcC), configurationVersion, the profile, profile_compatibility, the level,
		// lengthSizeMinusOne with the reserved bits, the SPS count with the reserved bits, the SPS length and the SPS,
		// the PPS count, then the PPS length and the PPS
		assert.deepStrictEqual(
			bytes,
			new Uint8Array([
				0, 0, 0, 28, 0x61, 0x76, 0x63, 0x43, 1, 77, 0x40, 31, 0xff, 0xe1, 0, 5, 0x67, 0x4d, 0x40,
				0x1f, 0xab, 1, 0, 4, 0x68, 0xce, 0x3c, 0x80,
			]),
		)
		// #endregion example
	})

	it('should write the source bytes of the avcC box of a fixture that readAvcC reads', function () {
		const bytes = new Uint8Array(load('spliced_10000.m4v'))
		const [raw] = filterIsoBoxes(
			readIsoBoxes(bytes, { readers: { stsd: readStsd, avc1: readAvc1 } }),
			box => box.type === 'avcC',
		)
		const [parsed] = filterIsoBoxes(
			readIsoBoxes(bytes, { readers: { stsd: readStsd, avc1: readAvc1, avcC: readAvcC } }),
			box => isIsoBoxType('avcC', box),
		)

		assert.ok(raw && 'bytes' in raw)
		assert.ok(parsed)
		assert.deepStrictEqual(write(parsed), raw.bytes)
	})

	it('should write the source bytes of a High profile box that readAvcC reads', function () {
		const source = avcCBox(...avcCBody(100), 0xfd, 0xfa, 0xf9, 1, 0, SPS_EXT.length, ...SPS_EXT)
		const [parsed] = readIsoBoxes(source, { readers: { avcC: readAvcC } })

		assert.ok(isIsoBoxType('avcC', parsed))
		assert.deepStrictEqual(write(parsed), source)
	})

	it('rule 9: should write 1 in each reserved bit', function () {
		const bytes = write(
			avcC({
				lengthSizeMinusOne: 0,
				sequenceParameterSets: [],
				pictureParameterSets: [],
				chromaFormat: 0,
				bitDepthLumaMinus8: 0,
				bitDepthChromaMinus8: 0,
			}),
		)

		assert.deepStrictEqual(bytes, avcCBox(1, 66, 0x40, 31, 0xfc, 0xe0, 0, 0xfc, 0xf8, 0xf8, 0))
	})

	it('rule 9: should write 1 in each reserved bit of a box that readAvcC reads with reserved bits of 0', function () {
		const source = avcCBox(
			1,
			66,
			0x40,
			31,
			0x01,
			0x01,
			0,
			SPS.length,
			...SPS,
			0,
			0x02,
			0x04,
			0x03,
			0,
		)
		const [parsed] = readIsoBoxes(source, { readers: { avcC: readAvcC } })

		assert.ok(isIsoBoxType('avcC', parsed))

		const written = write(parsed)
		const expected = source.slice()

		expected[12] = 0xfd
		expected[13] = 0xe1
		expected[22] = 0xfe
		expected[23] = 0xfc
		expected[24] = 0xfb

		assert.deepStrictEqual(written, expected)
	})

	it('rule 4: should not write the last four fields if chromaFormat is undefined', function () {
		const bytes = write(
			avcC({
				avcProfileIndication: 77,
				bitDepthLumaMinus8: 1,
				bitDepthChromaMinus8: 1,
				sequenceParameterSetExts: [new Uint8Array(SPS_EXT)],
			}),
		)

		assert.deepStrictEqual(bytes, avcCBox(...avcCBody(77)))
	})

	it('rule 4: should write the last four fields if chromaFormat is not undefined', function () {
		const bytes = write(
			avcC({
				avcProfileIndication: 77,
				chromaFormat: 1,
				bitDepthLumaMinus8: 2,
				bitDepthChromaMinus8: 1,
				sequenceParameterSetExts: [new Uint8Array(SPS_EXT)],
			}),
		)

		assert.deepStrictEqual(
			bytes,
			avcCBox(...avcCBody(77), 0xfd, 0xfa, 0xf9, 1, 0, SPS_EXT.length, ...SPS_EXT),
		)
	})

	it('rule 4: should write an empty list for no sequenceParameterSetExts', function () {
		const bytes = write(
			avcC({
				avcProfileIndication: 100,
				chromaFormat: 1,
				bitDepthLumaMinus8: 0,
				bitDepthChromaMinus8: 0,
			}),
		)

		assert.deepStrictEqual(bytes, avcCBox(...avcCBody(100), 0xfd, 0xf8, 0xf8, 0))
	})

	it('rule 4: should throw a RangeError if chromaFormat is set and a bit depth field is undefined', function () {
		assert.throws(() => write(avcC({ chromaFormat: 1, bitDepthChromaMinus8: 0 })), {
			name: 'RangeError',
			message: 'bitDepthLumaMinus8 must be an integer from 0 to 7, received undefined',
		})
		assert.throws(() => write(avcC({ chromaFormat: 1, bitDepthLumaMinus8: 0 })), {
			name: 'RangeError',
			message: 'bitDepthChromaMinus8 must be an integer from 0 to 7, received undefined',
		})
	})

	for (const profile of [100, 110, 122, 144]) {
		it(`rule 5: should throw a RangeError for the profile ${profile} with no chromaFormat`, function () {
			assert.throws(() => write(avcC({ avcProfileIndication: profile })), {
				name: 'RangeError',
				message: 'chromaFormat must be an integer from 0 to 3, received undefined',
			})
		})
	}

	it('rule 5: should throw a RangeError for a High profile box from readAvcC with no last four fields', function () {
		const [parsed] = readIsoBoxes(avcCBox(...avcCBody(100)), { readers: { avcC: readAvcC } })

		assert.ok(isIsoBoxType('avcC', parsed))
		assert.throws(() => write(parsed), RangeError)
	})

	for (const profile of [66, 77, 88, 244]) {
		it(`rule 5: should write the profile ${profile} with no chromaFormat`, function () {
			const bytes = write(avcC({ avcProfileIndication: profile }))

			assert.deepStrictEqual(bytes, avcCBox(...avcCBody(profile)))
		})
	}

	const ERRORS: [field: string, box: Partial<AvcConfigurationBox>, message: string][] = [
		[
			'configurationVersion',
			{ configurationVersion: 256 },
			'writeUint8: value must be an integer from 0 to 255, received 256',
		],
		[
			'avcProfileIndication',
			{ avcProfileIndication: -1 },
			'writeUint8: value must be an integer from 0 to 255, received -1',
		],
		[
			'profileCompatibility',
			{ profileCompatibility: 256 },
			'writeUint8: value must be an integer from 0 to 255, received 256',
		],
		[
			'avcLevelIndication',
			{ avcLevelIndication: 1.5 },
			'writeUint8: value must be an integer from 0 to 255, received 1.5',
		],
		[
			'lengthSizeMinusOne',
			{ lengthSizeMinusOne: 4 },
			'lengthSizeMinusOne must be an integer from 0 to 3, received 4',
		],
		[
			'sequenceParameterSets',
			{ sequenceParameterSets: Array.from({ length: 32 }, () => new Uint8Array(SPS)) },
			'avcC sequenceParameterSets.length must be an integer from 0 to 31, received 32',
		],
		[
			'pictureParameterSets',
			{ pictureParameterSets: Array.from({ length: 256 }, () => new Uint8Array(PPS)) },
			'avcC pictureParameterSets.length must be an integer from 0 to 255, received 256',
		],
		[
			'sequenceParameterSetExts',
			{
				chromaFormat: 1,
				bitDepthLumaMinus8: 0,
				bitDepthChromaMinus8: 0,
				sequenceParameterSetExts: Array.from({ length: 256 }, () => new Uint8Array(SPS_EXT)),
			},
			'avcC sequenceParameterSetExts.length must be an integer from 0 to 255, received 256',
		],
		[
			'the length of a parameter set',
			{ sequenceParameterSets: [new Uint8Array(0x10000)] },
			'writeUint16: value must be an integer from 0 to 65535, received 65536',
		],
		[
			'chromaFormat',
			{ chromaFormat: 4, bitDepthLumaMinus8: 0, bitDepthChromaMinus8: 0 },
			'chromaFormat must be an integer from 0 to 3, received 4',
		],
		[
			'bitDepthLumaMinus8',
			{ chromaFormat: 1, bitDepthLumaMinus8: 8, bitDepthChromaMinus8: 0 },
			'bitDepthLumaMinus8 must be an integer from 0 to 7, received 8',
		],
		[
			'bitDepthChromaMinus8',
			{ chromaFormat: 1, bitDepthLumaMinus8: 0, bitDepthChromaMinus8: 8 },
			'bitDepthChromaMinus8 must be an integer from 0 to 7, received 8',
		],
	]

	for (const [field, box, message] of ERRORS) {
		it(`rule 6: should throw a RangeError for ${field} outside its field`, function () {
			assert.throws(() => write(avcC(box)), { name: 'RangeError', message })
		})
	}

	it('rule 6: should write 31 sequence parameter sets, 255 picture parameter sets, and a parameter set of 65,535 bytes', function () {
		const bytes = write(
			avcC({
				sequenceParameterSets: [
					new Uint8Array(0xffff),
					...Array.from({ length: 30 }, () => new Uint8Array(SPS)),
				],
				pictureParameterSets: Array.from({ length: 255 }, () => new Uint8Array(PPS)),
			}),
		)
		const [parsed] = readIsoBoxes(bytes, { readers: { avcC: readAvcC } })

		assert.ok(isIsoBoxType('avcC', parsed))
		assert.strictEqual(parsed.sequenceParameterSets.length, 31)
		assert.strictEqual(parsed.sequenceParameterSets[0].length, 0xffff)
		assert.strictEqual(parsed.pictureParameterSets.length, 255)
	})

	it('rule 7: should write the profile fields of the box and not of the sequence parameter set', function () {
		// SPS has the profile_idc 66 and the level_idc 30.
		const bytes = write(avcC({ avcProfileIndication: 77, avcLevelIndication: 40 }))

		assert.strictEqual(bytes[9], 77)
		assert.strictEqual(bytes[11], 40)
	})
})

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
		avcProfileIndication: 100,
		profileCompatibility: 0x40,
		avcLevelIndication: 31,
		lengthSizeMinusOne: 3,
		sequenceParameterSetNalUnit: [new Uint8Array(SPS)],
		pictureParameterSetNalUnit: [new Uint8Array(PPS)],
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
				sequenceParameterSetNalUnit: [sps],
				pictureParameterSetNalUnit: [pps],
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

	for (const profile of [44, 110, 118, 122, 144, 244]) {
		it(`should write the last four fields of a box of the profile ${profile}`, function () {
			const source = avcCBox(...avcCBody(profile), 0xfd, 0xfb, 0xfc, 0)
			const [parsed] = readIsoBoxes(source, { readers: { avcC: readAvcC } })

			assert.ok(isIsoBoxType('avcC', parsed))
			assert.deepStrictEqual(write(parsed), source)
		})
	}

	it('should write 1 in each reserved bit', function () {
		const bytes = write(
			avcC({
				lengthSizeMinusOne: 0,
				sequenceParameterSetNalUnit: [],
				pictureParameterSetNalUnit: [],
				chromaFormat: 0,
				bitDepthLumaMinus8: 0,
				bitDepthChromaMinus8: 0,
			}),
		)

		assert.deepStrictEqual(bytes, avcCBox(1, 100, 0x40, 31, 0xfc, 0xe0, 0, 0xfc, 0xf8, 0xf8, 0))
	})

	it('should write 1 in each reserved bit of a box that readAvcC reads with reserved bits of 0', function () {
		const source = avcCBox(
			1,
			100,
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

	it('should write no byte after the picture parameter sets if chromaFormat is undefined', function () {
		assert.deepStrictEqual(write(avcC({ chromaFormat: undefined })), avcCBox(...avcCBody(100)))
	})

	it('should write the last four fields if chromaFormat is not undefined', function () {
		const bytes = write(
			avcC({
				avcProfileIndication: 244,
				chromaFormat: 3,
				bitDepthLumaMinus8: 6,
				bitDepthChromaMinus8: 5,
				sequenceParameterSetExtNalUnit: [new Uint8Array(SPS_EXT)],
			}),
		)

		assert.deepStrictEqual(
			bytes,
			avcCBox(...avcCBody(244), 0xff, 0xfe, 0xfd, 1, 0, SPS_EXT.length, ...SPS_EXT),
		)
	})

	it('should write an empty list for no sequenceParameterSetExtNalUnit', function () {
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

	it('should throw a RangeError if only some of chromaFormat and the bit depth fields are present', function () {
		for (const [fields, value] of [
			[{ chromaFormat: 1 }, 1],
			[{ chromaFormat: 1, bitDepthChromaMinus8: 0 }, 1],
			[{ chromaFormat: 1, bitDepthLumaMinus8: 0 }, 1],
			[{ bitDepthLumaMinus8: 0 }, undefined],
			[{ bitDepthChromaMinus8: 0 }, undefined],
			[{ bitDepthLumaMinus8: 0, bitDepthChromaMinus8: 0 }, undefined],
		] as const) {
			assert.throws(
				() => write(avcC(fields)),
				new RangeError(
					`chromaFormat must be present with both bit depth fields, or missing with both, received ${value}`,
				),
			)
		}
	})

	it('should throw a RangeError for sequenceParameterSetExtNalUnit with no chromaFormat', function () {
		assert.throws(
			() => write(avcC({ sequenceParameterSetExtNalUnit: [new Uint8Array(SPS_EXT)] })),
			new RangeError(
				'sequenceParameterSetExtNalUnit must be missing in a box with no chromaFormat, received 1 NAL units',
			),
		)
	})

	for (const profile of [66, 77, 88]) {
		it(`should throw a RangeError for chromaFormat in a box of the profile ${profile}`, function () {
			assert.throws(
				() =>
					write(
						avcC({
							avcProfileIndication: profile,
							chromaFormat: 1,
							bitDepthLumaMinus8: 0,
							bitDepthChromaMinus8: 0,
						}),
					),
				new RangeError('chromaFormat must be missing for the profiles 66, 77, and 88, received 1'),
			)
		})
	}

	it('should throw a RangeError for a sequence parameter set with an identifier below the one before it', function () {
		// The identifier is the first value of byte 4: 0x80 has 0, 0x40 has 1, and 0x60 has 2.
		const sps = (first: number): Uint8Array => new Uint8Array([0x67, 100, 0, 31, first])

		assert.ok(write(avcC({ sequenceParameterSetNalUnit: [sps(0x80), sps(0x40), sps(0x60)] })))
		assert.throws(
			() => write(avcC({ sequenceParameterSetNalUnit: [sps(0x80), sps(0x60), sps(0x40)] })),
			new RangeError(
				'sequenceParameterSetNalUnit must be a list in the ascending order of the identifiers, received 1 after 2',
			),
		)
	})

	it('should throw a RangeError for a picture parameter set with an identifier below the one before it', function () {
		const pps = (first: number): Uint8Array => new Uint8Array([0x68, first])

		// Two sets with one identifier are valid.
		assert.ok(write(avcC({ pictureParameterSetNalUnit: [pps(0x80), pps(0x80), pps(0x40)] })))
		assert.throws(
			() => write(avcC({ pictureParameterSetNalUnit: [pps(0x40), pps(0x80)] })),
			new RangeError(
				'pictureParameterSetNalUnit must be a list in the ascending order of the identifiers, received 0 after 1',
			),
		)
	})

	it('should compare identifiers of more than one byte', function () {
		const pps = (...bytes: number[]): Uint8Array => new Uint8Array([0x68, ...bytes])

		// 000010000 has the value 15, and 000010001 has the value 16.
		assert.ok(write(avcC({ pictureParameterSetNalUnit: [pps(0x08, 0), pps(0x08, 0x80)] })))
		assert.throws(
			() => write(avcC({ pictureParameterSetNalUnit: [pps(0x08, 0x80), pps(0x08, 0)] })),
			/received 15 after 16$/,
		)
		// 0000000 11111111 has the value 254, and 00000000 1 00000000 has the value 255.
		assert.ok(write(avcC({ pictureParameterSetNalUnit: [pps(1, 0xfe), pps(0, 0x80, 0)] })))
	})

	it('should accept a picture parameter set with an identifier above 255 before any identifier', function () {
		// The bytes after the header start with 16 zeros, so the value is above 255.
		const long = new Uint8Array([0x68, 0, 0, 3, 0x80])
		// 0000 0001 0000 0000 0 has the value 127.
		const id127 = new Uint8Array([0x68, 0x01, 0, 0])

		assert.ok(write(avcC({ pictureParameterSetNalUnit: [long, id127] })))
		assert.throws(
			() => write(avcC({ pictureParameterSetNalUnit: [id127, new Uint8Array([0x68, 0x80])] })),
			/received 0 after 127$/,
		)
	})

	it('should write the source bytes of a High profile box from readAvcC with no last four fields', function () {
		const source = avcCBox(...avcCBody(100))
		const [parsed] = readIsoBoxes(source, { readers: { avcC: readAvcC } })

		assert.ok(isIsoBoxType('avcC', parsed))
		assert.deepStrictEqual(write(parsed), source)
	})

	for (const profile of [66, 77, 88, 100, 110, 122, 144, 244]) {
		it(`should write the profile ${profile} with no chromaFormat`, function () {
			const bytes = write(avcC({ avcProfileIndication: profile }))

			assert.deepStrictEqual(bytes, avcCBox(...avcCBody(profile)))
		})
	}

	const ERRORS: [field: string, box: Partial<AvcConfigurationBox>, message: string][] = [
		[
			'configurationVersion',
			{ configurationVersion: 2 },
			'configurationVersion must be 1, received 2',
		],
		[
			'avcProfileIndication',
			{ avcProfileIndication: -1 },
			'avcProfileIndication must be an integer from 0 to 255, received -1',
		],
		[
			'profileCompatibility',
			{ profileCompatibility: 256 },
			'profileCompatibility must be an integer from 0 to 255, received 256',
		],
		[
			'avcLevelIndication',
			{ avcLevelIndication: 1.5 },
			'avcLevelIndication must be an integer from 0 to 255, received 1.5',
		],
		[
			'lengthSizeMinusOne',
			{ lengthSizeMinusOne: 2 },
			'lengthSizeMinusOne must be 0, 1, or 3, received 2',
		],
		[
			'sequenceParameterSetNalUnit',
			{ sequenceParameterSetNalUnit: Array.from({ length: 32 }, () => new Uint8Array(SPS)) },
			'sequenceParameterSetNalUnit.length must be an integer from 0 to 31, received 32',
		],
		[
			'pictureParameterSetNalUnit',
			{ pictureParameterSetNalUnit: Array.from({ length: 256 }, () => new Uint8Array(PPS)) },
			'pictureParameterSetNalUnit.length must be an integer from 0 to 255, received 256',
		],
		[
			'sequenceParameterSetExtNalUnit',
			{
				chromaFormat: 1,
				bitDepthLumaMinus8: 0,
				bitDepthChromaMinus8: 0,
				sequenceParameterSetExtNalUnit: Array.from({ length: 256 }, () => new Uint8Array(SPS_EXT)),
			},
			'sequenceParameterSetExtNalUnit.length must be an integer from 0 to 255, received 256',
		],
		[
			'the length of a parameter set',
			{ sequenceParameterSetNalUnit: [new Uint8Array(0x10000)] },
			'sequenceParameterSetNalUnit: length of a NAL unit must be an integer from 0 to 65535, received 65536',
		],
		[
			'chromaFormat',
			{ chromaFormat: 4, bitDepthLumaMinus8: 0, bitDepthChromaMinus8: 0 },
			'chromaFormat must be an integer from 0 to 3, received 4',
		],
		[
			'bitDepthLumaMinus8',
			{ chromaFormat: 1, bitDepthLumaMinus8: 7, bitDepthChromaMinus8: 0 },
			'bitDepthLumaMinus8 must be an integer from 0 to 6, received 7',
		],
		[
			'bitDepthChromaMinus8',
			{ chromaFormat: 1, bitDepthLumaMinus8: 0, bitDepthChromaMinus8: 7 },
			'bitDepthChromaMinus8 must be an integer from 0 to 6, received 7',
		],
	]

	for (const [field, box, message] of ERRORS) {
		it(`should throw a RangeError for ${field} outside its field`, function () {
			assert.throws(() => write(avcC(box)), { name: 'RangeError', message })
		})
	}

	it('should write 31 sequence parameter sets, 255 picture parameter sets, and a parameter set of 65,535 bytes', function () {
		const bytes = write(
			avcC({
				sequenceParameterSetNalUnit: [
					new Uint8Array(0xffff),
					...Array.from({ length: 30 }, () => new Uint8Array(SPS)),
				],
				pictureParameterSetNalUnit: Array.from({ length: 255 }, () => new Uint8Array(PPS)),
			}),
		)
		const [parsed] = readIsoBoxes(bytes, { readers: { avcC: readAvcC } })

		assert.ok(isIsoBoxType('avcC', parsed))
		assert.strictEqual(parsed.sequenceParameterSetNalUnit.length, 31)
		assert.strictEqual(parsed.sequenceParameterSetNalUnit[0].length, 0xffff)
		assert.strictEqual(parsed.pictureParameterSetNalUnit.length, 255)
	})

	it('should write the profile fields of the box and not of the sequence parameter set', function () {
		// SPS has the profile_idc 66 and the level_idc 30.
		const bytes = write(avcC({ avcProfileIndication: 77, avcLevelIndication: 40 }))

		assert.strictEqual(bytes[9], 77)
		assert.strictEqual(bytes[11], 40)
	})
})

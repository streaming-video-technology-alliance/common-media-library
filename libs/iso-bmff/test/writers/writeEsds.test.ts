import { writeWith } from '../util/writeWith.ts'
import {
	assert,
	describe,
	isIsoBoxType,
	it,
	readEsds,
	readIsoBoxes,
	writeEsds,
	writeIsoBox,
	type EsdBox,
} from '../util/box.ts'
import {
	ASC,
	CONFIG_FIELDS,
	descriptor,
	ES_DESCRIPTOR,
	esdsBox,
	SL_CONFIG,
	sizedDescriptor,
} from '../util/codecConfigBoxes.ts'
import { boxBytes } from '../util/wideBoxes.ts'

function esds(fields: Partial<EsdBox>): EsdBox {
	return {
		type: 'esds',
		version: 0,
		flags: 0,
		esId: 1,
		streamPriority: 0,
		objectTypeIndication: 0x40,
		streamType: 5,
		bufferSizeDb: 0,
		maxBitrate: 128000,
		avgBitrate: 128000,
		decoderSpecificInfo: new Uint8Array(ASC),
		...fields,
	}
}

function write(box: EsdBox): Uint8Array {
	return writeWith(writeEsds, box)
}

describe('writeEsds', function () {
	it('should write the esds box of an AAC track', function () {
		// #region example
		const bytes = writeIsoBox(
			{
				type: 'esds',
				version: 0,
				flags: 0,
				esId: 1,
				streamPriority: 0,
				objectTypeIndication: 0x40,
				streamType: 5,
				bufferSizeDb: 0,
				maxBitrate: 128000,
				avgBitrate: 128000,
				// The AudioSpecificConfig of AAC-LC with 48 kHz and 2 channels.
				decoderSpecificInfo: new Uint8Array([0x11, 0x90]),
			},
			{ writers: { esds: writeEsds } },
		)

		// size (39), type (esds), version, flags,
		// the ES_Descriptor (tag 3, length 25, ES_ID, the flags),
		// the DecoderConfigDescriptor (tag 4, length 17, objectTypeIndication, streamType with the reserved bit,
		// bufferSizeDB, maxBitrate, avgBitrate), the DecoderSpecificInfo (tag 5, length 2, the AudioSpecificConfig),
		// then the SLConfigDescriptor (tag 6, length 1, the value 2)
		assert.deepStrictEqual(
			bytes,
			new Uint8Array([
				0, 0, 0, 39, 0x65, 0x73, 0x64, 0x73, 0, 0, 0, 0, 3, 25, 0, 1, 0, 4, 17, 0x40, 0x15, 0, 0, 0,
				0, 1, 0xf4, 0, 0, 1, 0xf4, 0, 5, 2, 0x11, 0x90, 6, 1, 2,
			]),
		)
		// #endregion example
	})

	it('should write the bytes of the helper box', function () {
		assert.deepStrictEqual(write(esds({})), esdsBox(...ES_DESCRIPTOR))
	})

	it('should write no DecoderSpecificInfo for no decoderSpecificInfo', function () {
		const bytes = write(esds({ decoderSpecificInfo: undefined }))

		assert.deepStrictEqual(
			bytes,
			esdsBox(...descriptor(3, 0, 1, 0, ...descriptor(4, ...CONFIG_FIELDS), ...SL_CONFIG)),
		)
	})

	it('should write an empty DecoderSpecificInfo for an empty decoderSpecificInfo', function () {
		const bytes = write(esds({ decoderSpecificInfo: new Uint8Array() }))

		assert.deepStrictEqual(
			bytes,
			esdsBox(
				...descriptor(
					3,
					0,
					1,
					0,
					...descriptor(4, ...CONFIG_FIELDS, ...descriptor(5)),
					...SL_CONFIG,
				),
			),
		)
	})

	it('should write every field', function () {
		const bytes = write(
			esds({
				flags: 0xabcdef,
				esId: 0xffff,
				streamPriority: 31,
				objectTypeIndication: 0xff,
				streamType: 63,
				upStream: 1,
				bufferSizeDb: 0xffffff,
				maxBitrate: 0xffffffff,
				avgBitrate: 0,
				decoderSpecificInfo: new Uint8Array([7]),
			}),
		)

		assert.deepStrictEqual(
			bytes,
			boxBytes(
				'esds',
				[0, 1],
				[0xabcdef, 3],
				new Uint8Array(
					descriptor(
						3,
						0xff,
						0xff,
						31,
						...descriptor(
							4,
							0xff,
							0xff,
							0xff,
							0xff,
							0xff,
							0xff,
							0xff,
							0xff,
							0xff,
							0,
							0,
							0,
							0,
							...descriptor(5, 7),
						),
						...SL_CONFIG,
					),
				),
			),
		)
	})

	it('should write 0 for no upStream', function () {
		const bytes = write(esds({ upStream: undefined }))

		assert.strictEqual(bytes[20], 0x15)
	})

	it('rule 4: should write the shortest length field', function () {
		// A DecoderSpecificInfo of 127 bytes has a length of 1 byte. The DecoderConfigDescriptor then has
		// 13 + 2 + 127 = 142 bytes, and the ES_Descriptor 3 + 3 + 142 + 3 = 151 bytes. Both need 2 bytes.
		const info = new Uint8Array(127).fill(9)
		const bytes = write(esds({ decoderSpecificInfo: info }))

		assert.deepStrictEqual(
			bytes.subarray(12, 22),
			new Uint8Array([3, 0x81, 151 - 128, 0, 1, 0, 4, 0x81, 142 - 128, 0x40]),
		)
		assert.deepStrictEqual(bytes.subarray(34, 36), new Uint8Array([5, 127]))
		assert.strictEqual(bytes.length, 12 + 3 + 151)
	})

	it('rule 4: should write a length field of 2 bytes for 128 bytes', function () {
		const bytes = write(esds({ decoderSpecificInfo: new Uint8Array(128) }))

		assert.deepStrictEqual(bytes.subarray(34, 37), new Uint8Array([5, 0x81, 0]))
	})

	for (const [length, field] of [
		[0x3fff, [0xff, 0x7f]],
		[0x4000, [0x81, 0x80, 0]],
		[0x1fffff, [0xff, 0xff, 0x7f]],
		[0x200000, [0x81, 0x80, 0x80, 0]],
	] as const) {
		it(`rule 4: should write a length field of ${field.length} bytes for ${length} bytes`, function () {
			const bytes = write(esds({ decoderSpecificInfo: new Uint8Array(length) }))
			const [parsed] = readIsoBoxes(bytes, { readers: { esds: readEsds } })
			const start = bytes.length - 3 - length - field.length

			assert.deepStrictEqual(bytes.subarray(start, start + field.length), new Uint8Array(field))
			assert.ok(isIsoBoxType('esds', parsed))
			assert.strictEqual(parsed.decoderSpecificInfo?.length, length)
		})
	}

	it('rule 6: should write an SLConfigDescriptor with the value 2', function () {
		const bytes = write(esds({}))

		assert.deepStrictEqual(bytes.subarray(-3), new Uint8Array([6, 1, 2]))
	})

	const ERRORS: [field: string, box: Partial<EsdBox>, message: string][] = [
		[
			'esId',
			{ esId: 0x10000 },
			'writeUint16: value must be an integer from 0 to 65535, received 65536',
		],
		[
			'streamPriority',
			{ streamPriority: 32 },
			'streamPriority must be an integer from 0 to 31, received 32',
		],
		[
			'objectTypeIndication',
			{ objectTypeIndication: 256 },
			'writeUint8: value must be an integer from 0 to 255, received 256',
		],
		['streamType', { streamType: 64 }, 'streamType must be an integer from 0 to 63, received 64'],
		['upStream', { upStream: 2 }, 'upStream must be an integer from 0 to 1, received 2'],
		[
			'bufferSizeDb',
			{ bufferSizeDb: 0x1000000 },
			'writeUint24: value must be an integer from 0 to 16777215, received 16777216',
		],
		[
			'maxBitrate',
			{ maxBitrate: -1 },
			'writeUint32: value must be an integer from 0 to 4294967295, received -1',
		],
		[
			'avgBitrate',
			{ avgBitrate: 0.5 },
			'writeUint32: value must be an integer from 0 to 4294967295, received 0.5',
		],
		[
			'version',
			{ version: 256 },
			'writeUint8: value must be an integer from 0 to 255, received 256',
		],
	]

	for (const [field, box, message] of ERRORS) {
		it(`rule 7: should throw a RangeError for ${field} outside its field`, function () {
			assert.throws(() => write(esds(box)), { name: 'RangeError', message })
		})
	}

	it('rule 7: should throw a RangeError for a decoderSpecificInfo that the ES_Descriptor length cannot hold', function () {
		const info = { length: 0x0fffffff - 28 } as unknown as Uint8Array

		assert.throws(() => write(esds({ decoderSpecificInfo: info })), {
			name: 'RangeError',
			message:
				'esds decoderSpecificInfo.length must be an integer from 0 to 268435426, received 268435427',
		})
	})

	it('rule 8: should write the bytes of decoderSpecificInfo that are not an AudioSpecificConfig', function () {
		const bytes = write(esds({ decoderSpecificInfo: new Uint8Array([0xff, 0, 0xff]) }))

		assert.deepStrictEqual(bytes.subarray(34, 37), new Uint8Array([0xff, 0, 0xff]))
	})

	it('rule 9: should write 1 for the reserved bit of the DecoderConfigDescriptor', function () {
		const fields = [...CONFIG_FIELDS]

		fields[1] = 5 << 2

		const source = esdsBox(...descriptor(3, 0, 1, 0, ...descriptor(4, ...fields), ...SL_CONFIG))
		const [parsed] = readIsoBoxes(source, { readers: { esds: readEsds } })

		assert.ok(isIsoBoxType('esds', parsed))

		const bytes = write(parsed)

		assert.strictEqual(source[20], 0x14)
		assert.strictEqual(bytes[20], 0x15)
		assert.deepStrictEqual(
			[...bytes.subarray(0, 20), ...bytes.subarray(21)],
			[...source.subarray(0, 20), ...source.subarray(21)],
		)
	})

	for (const size of [1, 2, 3, 4]) {
		it(`should write each length field with ${size} bytes for the descriptorLengthSize ${size}`, function () {
			const expected = esdsBox(
				...sizedDescriptor(
					3,
					size,
					0,
					1,
					0,
					...sizedDescriptor(4, size, ...CONFIG_FIELDS, ...sizedDescriptor(5, size, ...ASC)),
					...sizedDescriptor(6, size, 2),
				),
			)

			assert.deepStrictEqual(write(esds({ descriptorLengthSize: size })), expected)
		})
	}

	for (const value of [0, 5, 1.5, -1]) {
		it(`should throw a RangeError for the descriptorLengthSize ${value}`, function () {
			assert.throws(() => write(esds({ descriptorLengthSize: value })), {
				name: 'RangeError',
				message: `descriptorLengthSize must be an integer from 1 to 4, received ${value}`,
			})
		})
	}

	it('should throw a RangeError for an ES_Descriptor length that does not fit the descriptorLengthSize', function () {
		// 200 bytes of DecoderSpecificInfo give an ES_Descriptor length of 223.
		const box = esds({ descriptorLengthSize: 1, decoderSpecificInfo: new Uint8Array(200) })

		assert.throws(() => write(box), {
			name: 'RangeError',
			message: 'esds ES_Descriptor length must be an integer from 0 to 127, received 223',
		})
	})

	it('should write a descriptorLengthSize from readEsds with the source bytes', function () {
		for (const size of [2, 3, 4]) {
			const box = esds({ descriptorLengthSize: size })
			const [parsed] = readIsoBoxes(write(box), { readers: { esds: readEsds } })

			assert.ok(isIsoBoxType('esds', parsed))
			assert.strictEqual(parsed.descriptorLengthSize, size)
			assert.deepStrictEqual(write(parsed), write(box))
		}
	})
})

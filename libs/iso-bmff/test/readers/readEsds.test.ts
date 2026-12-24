import {
	assert,
	createIsoBoxReadCursor,
	describe,
	findIsoBox,
	isIsoBoxType,
	it,
	readEsds,
	readIsoBoxes,
	readMp4a,
	readStsd,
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
import { load } from '../util/load.ts'

const READERS = { readers: { esds: readEsds } }

// The ES_Descriptor with ES_ID 1 and no flags, the DecoderConfigDescriptor, and the SLConfigDescriptor.
function es(flags: number, config: number[], ...rest: number[]): number[] {
	return descriptor(3, 0, 1, flags, ...config, ...rest)
}

function config(...rest: number[]): number[] {
	return descriptor(4, ...CONFIG_FIELDS, ...rest)
}

function read(bytes: Uint8Array): EsdBox {
	const [esds] = readIsoBoxes(bytes, READERS)

	assert.ok(isIsoBoxType('esds', esds))

	return esds
}

function assertRaw(bytes: Uint8Array): void {
	const [box] = readIsoBoxes(bytes, READERS)

	assert.ok(box && 'bytes' in box, 'a raw box')
	assert.strictEqual(box.type, 'esds')
	assert.deepStrictEqual(box.bytes, bytes)
}

describe('readEsds', function () {
	it('should read the AudioSpecificConfig of an initialization segment', function () {
		const init = new Uint8Array(load('test_frag.mp4'))

		// #region example
		const boxes = readIsoBoxes(init, {
			readers: { stsd: readStsd, mp4a: readMp4a, esds: readEsds },
		})
		const esds = findIsoBox(boxes, box => isIsoBoxType('esds', box))

		// objectTypeIndication 0x40 is MPEG-4 Audio, and streamType 5 is an audio stream.
		assert.strictEqual(esds?.objectTypeIndication, 0x40)
		assert.strictEqual(esds?.streamType, 5)
		// The AudioSpecificConfig of AAC-LC with 22.05 kHz and 2 channels
		assert.deepStrictEqual(esds?.decSpecificInfo, new Uint8Array([0x13, 0x90]))
		// #endregion example

		assert.deepStrictEqual(
			{ ...esds, decSpecificInfo: undefined },
			{
				type: 'esds',
				version: 0,
				flags: 0,
				esId: 0,
				streamPriority: 0,
				objectTypeIndication: 0x40,
				streamType: 5,
				upStream: 0,
				bufferSizeDb: 37500,
				maxBitrate: 300000,
				avgBitrate: 30021,
				decSpecificInfo: undefined,
				sizeLength: undefined,
			},
		)
	})

	it('should read every field', function () {
		const esds = read(
			esdsBox(
				...descriptor(
					3,
					0x12,
					0x34,
					0x1f,
					...descriptor(
						4,
						0x6b,
						0xfe,
						0xab,
						0xcd,
						0xef,
						0xff,
						0xff,
						0xff,
						0xff,
						0,
						0,
						0,
						1,
						...descriptor(5, 7, 8, 9),
					),
					...SL_CONFIG,
				),
			),
		)

		assert.deepStrictEqual(esds, {
			type: 'esds',
			version: 0,
			flags: 0,
			esId: 0x1234,
			streamPriority: 31,
			objectTypeIndication: 0x6b,
			streamType: 63,
			upStream: 1,
			bufferSizeDb: 0xabcdef,
			maxBitrate: 0xffffffff,
			avgBitrate: 1,
			decSpecificInfo: new Uint8Array([7, 8, 9]),
			sizeLength: undefined,
		})
	})

	it('should read the flags of the full box', function () {
		const esds = read(boxBytes('esds', [0, 1], [0xabcdef, 3], new Uint8Array(ES_DESCRIPTOR)))

		assert.strictEqual(esds.flags, 0xabcdef)
	})

	it('should return undefined for decSpecificInfo with no DecoderSpecificInfo', function () {
		const esds = read(esdsBox(...es(0, config(), ...SL_CONFIG)))

		assert.strictEqual('decSpecificInfo' in esds, true)
		assert.strictEqual(esds.decSpecificInfo, undefined)
	})

	it('should read an empty DecoderSpecificInfo', function () {
		const esds = read(esdsBox(...es(0, config(...descriptor(5)), ...SL_CONFIG)))

		assert.deepStrictEqual(esds.decSpecificInfo, new Uint8Array())
	})

	for (const version of [1, 255]) {
		it(`should return undefined for version ${version}`, function () {
			const bytes = boxBytes('esds', [version, 1], [0, 3], new Uint8Array(ES_DESCRIPTOR))
			const cursor = createIsoBoxReadCursor(bytes)

			cursor.pos = 8

			assert.strictEqual(readEsds(cursor), undefined)
			assertRaw(bytes)
		})
	}

	it('should return undefined for an unknown version of a box that ends after the version', function () {
		const bytes = boxBytes('esds', [1, 1])
		const cursor = createIsoBoxReadCursor(bytes)

		cursor.pos = 8

		assert.strictEqual(readEsds(cursor), undefined)
		assertRaw(bytes)
	})

	const RAW: [name: string, body: number[]][] = [
		['the flag for a dependent stream', es(0x80, config(), ...SL_CONFIG)],
		['the flag for a URL', es(0x40, config(), ...SL_CONFIG)],
		['the flag for an OCR stream', es(0x20, config(), ...SL_CONFIG)],
		['the ID of another stream', es(0x80, [0, 2, ...config()], ...SL_CONFIG)],
		[
			'a descriptor with the tag 9 in place of the SLConfigDescriptor',
			es(0, config(), ...descriptor(9, 2)),
		],
		['no descriptor after the ES_Descriptor fields', es(0, [])],
		[
			'a descriptor with the tag 9 in the ES_Descriptor',
			es(0, config(), ...SL_CONFIG, ...descriptor(9, 1, 2)),
		],
		[
			'a descriptor with the tag 0x43 in the ES_Descriptor',
			es(0, config(), ...descriptor(0x43, 1, 2, 3), ...SL_CONFIG),
		],
		[
			'a second DecoderSpecificInfo',
			es(0, config(...descriptor(5, 1), ...descriptor(5, 2)), ...SL_CONFIG),
		],
		[
			'a descriptor with the tag 6 in the DecoderConfigDescriptor',
			es(0, config(...descriptor(6, 2)), ...SL_CONFIG),
		],
		['no SLConfigDescriptor', es(0, config())],
		['an SLConfigDescriptor with the value 1', es(0, config(), ...descriptor(6, 1))],
		['an SLConfigDescriptor with the value 0', es(0, config(), ...descriptor(6, 0))],
		['an SLConfigDescriptor of 2 bytes', es(0, config(), ...descriptor(6, 2, 0))],
		['an empty SLConfigDescriptor', es(0, config(), ...descriptor(6))],
		['no DecoderConfigDescriptor', es(0, [], ...SL_CONFIG)],
		['a second SLConfigDescriptor', es(0, config(), ...SL_CONFIG, ...SL_CONFIG)],
		['the SLConfigDescriptor before the DecoderConfigDescriptor', es(0, SL_CONFIG, ...config())],
		['a descriptor with the tag 4 in place of the ES_Descriptor', config()],
		['a byte after the ES_Descriptor', [...ES_DESCRIPTOR, 0]],
		[
			'an ES_Descriptor length that passes the end of the box',
			[3, ES_DESCRIPTOR[1] + 1, ...ES_DESCRIPTOR.slice(2)],
		],
		[
			'a DecoderConfigDescriptor length that passes the ES_Descriptor',
			es(0, [4, 17, ...CONFIG_FIELDS], ...SL_CONFIG),
		],
		['a DecoderConfigDescriptor of 12 bytes', es(0, [4, 12, ...CONFIG_FIELDS], ...SL_CONFIG)],
		[
			'a DecoderSpecificInfo length that passes the DecoderConfigDescriptor',
			es(0, config(5, 3, ...ASC), ...SL_CONFIG),
		],
		[
			'a descriptor length of 5 bytes',
			es(0, [4, 0x80, 0x80, 0x80, 0x80, 13, ...CONFIG_FIELDS], ...SL_CONFIG),
		],
	]

	for (const [name, body] of RAW) {
		it(`should return a raw box with every byte for a box with ${name}`, function () {
			const bytes = esdsBox(...body)
			const cursor = createIsoBoxReadCursor(bytes)

			cursor.pos = 8

			assert.strictEqual(readEsds(cursor), undefined)
			assertRaw(bytes)
		})
	}

	it('should throw a RangeError for a box that ends inside the ES_Descriptor fields', function () {
		assert.throws(() => readIsoBoxes(esdsBox(3, 1, 0), READERS), RangeError)
	})

	it('should throw a RangeError for a box that ends inside the DecoderConfigDescriptor fields', function () {
		assert.throws(() => readIsoBoxes(esdsBox(3, 7, 0, 1, 0, 4, 2, 0x40, 0x15), READERS), RangeError)
	})

	it('should throw a RangeError for a box that ends right after the flags', function () {
		assert.throws(() => readIsoBoxes(esdsBox(), READERS), RangeError)
	})

	it('should return a raw box with every byte for an ES_Descriptor length that passes the end of the box', function () {
		const bytes = esdsBox(3, 0x7f, 0, 1, 0)
		const cursor = createIsoBoxReadCursor(bytes)

		cursor.pos = 8

		assert.strictEqual(readEsds(cursor), undefined)
		assertRaw(bytes)
	})

	it('should read a box with each of the four descriptors', function () {
		assert.ok(read(esdsBox(...ES_DESCRIPTOR)))
	})

	for (const size of [1, 2, 3, 4]) {
		it(`should read descriptor length fields of ${size} bytes`, function () {
			const pad = Array.from({ length: size - 1 }, () => 0x80)
			const info = [5, ...pad, ASC.length, ...ASC]
			const configBody = [...CONFIG_FIELDS, ...info]
			const configBytes = [4, ...pad, configBody.length, ...configBody]
			const sl = [6, ...pad, 1, 2]
			const esBody = [0, 1, 0, ...configBytes, ...sl]
			const esds = read(esdsBox(3, ...pad, esBody.length, ...esBody))

			assert.strictEqual(esds.esId, 1)
			assert.deepStrictEqual(esds.decSpecificInfo, new Uint8Array(ASC))
		})
	}

	it('should read a length of 2 bytes with a value above 127', function () {
		const info = Array.from({ length: 200 }, (_, i) => i & 0xff)
		const configBody = [...CONFIG_FIELDS, 5, 0x81, 200 - 128, ...info]
		const esBody = [0, 1, 0, 4, 0x81, configBody.length - 128, ...configBody, ...SL_CONFIG]
		const esds = read(esdsBox(3, 0x81, esBody.length - 128, ...esBody))

		assert.deepStrictEqual(esds.decSpecificInfo, new Uint8Array(info))
	})

	it('should return decSpecificInfo as a view of the input', function () {
		const bytes = esdsBox(...ES_DESCRIPTOR)
		const esds = read(bytes)

		assert.ok(esds.decSpecificInfo)
		assert.strictEqual(esds.decSpecificInfo.buffer, bytes.buffer)
		assert.strictEqual(esds.decSpecificInfo.byteOffset, 34)
	})

	it('should return the bytes of decSpecificInfo that are not an AudioSpecificConfig', function () {
		const esds = read(esdsBox(...es(0, config(...descriptor(5, 0xff, 0xff, 0xff)), ...SL_CONFIG)))

		assert.deepStrictEqual(esds.decSpecificInfo, new Uint8Array([0xff, 0xff, 0xff]))
	})

	for (const reserved of [0, 1]) {
		it(`should read a box with the reserved bit ${reserved} and not return the bit`, function () {
			const fields = [...CONFIG_FIELDS]

			fields[1] = (5 << 2) | reserved

			const esds = read(esdsBox(...es(0, descriptor(4, ...fields), ...SL_CONFIG)))

			assert.strictEqual(esds.streamType, 5)
			assert.strictEqual(esds.upStream, 0)
			assert.deepStrictEqual(Object.keys(esds).sort(), [
				'avgBitrate',
				'bufferSizeDb',
				'decSpecificInfo',
				'esId',
				'flags',
				'maxBitrate',
				'objectTypeIndication',
				'sizeLength',
				'streamPriority',
				'streamType',
				'type',
				'upStream',
				'version',
			])
		})
	}

	// An esds box with a length field of the given size in each descriptor, from the ES_Descriptor to the SLConfigDescriptor.
	function sizedBox(
		es: number,
		dcd: number,
		dsi: number,
		sl: number,
		info: number[] = ASC,
	): Uint8Array<ArrayBuffer> {
		return esdsBox(
			...sizedDescriptor(
				3,
				es,
				0,
				1,
				0,
				...sizedDescriptor(4, dcd, ...CONFIG_FIELDS, ...sizedDescriptor(5, dsi, ...info)),
				...sizedDescriptor(6, sl, 2),
			),
		)
	}

	for (const size of [2, 3, 4]) {
		it(`should return the sizeLength ${size} for length fields of ${size} bytes`, function () {
			const esds = read(sizedBox(size, size, size, size))

			assert.strictEqual(esds.sizeLength, size)
			assert.deepStrictEqual(esds.decSpecificInfo, new Uint8Array(ASC))
		})
	}

	it('should return undefined for sizeLength for length fields of 1 byte', function () {
		assert.strictEqual(read(sizedBox(1, 1, 1, 1)).sizeLength, undefined)
	})

	it('should return undefined for sizeLength for length fields of different sizes with the fewest bytes', function () {
		// The DecoderSpecificInfo has 200 bytes, so the ES_Descriptor and the DecoderConfigDescriptor need 2 bytes.
		const esds = read(sizedBox(2, 2, 2, 1, new Array<number>(200).fill(7)))

		assert.strictEqual(esds.sizeLength, undefined)
		assert.strictEqual(esds.decSpecificInfo?.length, 200)
	})

	const MIXED: [name: string, sizes: [number, number, number, number]][] = [
		['an SLConfigDescriptor of 1 byte', [4, 4, 4, 1]],
		['a DecoderSpecificInfo of 2 bytes', [4, 4, 2, 4]],
		['an ES_Descriptor of 1 byte', [1, 2, 2, 2]],
	]

	for (const [name, sizes] of MIXED) {
		it(`should return a raw box with every byte for padded length fields and ${name}`, function () {
			assertRaw(sizedBox(...sizes))
		})
	}
})

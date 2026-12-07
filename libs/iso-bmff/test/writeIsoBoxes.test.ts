import { deepStrictEqual, doesNotThrow, strictEqual, ok, throws } from 'node:assert'
import { readFile } from 'node:fs/promises'
import {
	describe,
	it,
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	createIsoBoxWriteCursor,
	filterIsoBoxes,
	isIsoBoxType,
	readFtyp,
	readIsoBoxes,
	readStsd,
	readTfdt,
	writeChildBoxes,
	writeFtyp,
	writeIsoBoxes,
	writeMdat,
	writeMfhd,
	writeStyp,
	writeSubs,
	writeTfdt,
	writeTfhd,
	writeTrun,
	type IsoBoxStreamable,
	type IsoBoxWriteConfig,
	type IsoBoxWriter,
	type MovieFragmentHeaderBox,
	type ParsedIsoBox,
} from './util/box.ts'
import { fixtureFiles } from './util/fixtureFiles.ts'
import { load } from './util/load.ts'
import { parseFile } from './util/parseFile.ts'
import { sourceOf } from './util/sources.ts'

function boxBytes(boxes: ParsedIsoBox[], types: string[]): Uint8Array[] {
	return filterIsoBoxes(boxes, box => types.includes(box.type)).map(box => sourceOf(box).bytes)
}

function sampleTableBytes(boxes: ParsedIsoBox[]): Uint8Array[] {
	return boxBytes(boxes, ['stco', 'stsc', 'stsz'])
}

function headerBytes(boxes: ParsedIsoBox[]): Uint8Array[] {
	return boxBytes(boxes, ['mvhd', 'tkhd', 'smhd'])
}

function writeThroughCursor(
	boxes: Iterable<IsoBoxStreamable>,
	config?: IsoBoxWriteConfig,
): Uint8Array {
	const cursor = createIsoBoxWriteCursor(config)

	writeChildBoxes(cursor, boxes)

	return cursor.bytes.slice(0, cursor.pos)
}

function assertCursorBytes(boxes: IsoBoxStreamable[], config?: IsoBoxWriteConfig): Uint8Array {
	const bytes = writeIsoBoxes(boxes, config)

	deepStrictEqual(bytes, writeThroughCursor(boxes, config))
	strictEqual(bytes.byteOffset, 0)
	strictEqual(bytes.buffer.byteLength, bytes.length)

	return bytes
}

describe('writeIsoBoxes', function () {
	it('should write to a parsed file', async function () {
		// #region example
		const isoFile = await readFile(new URL('./fixtures/captions.mp4', import.meta.url))

		const boxes = readIsoBoxes(isoFile, {
			readers: {
				ftyp: readFtyp,
			},
		})

		const bytes = writeIsoBoxes(boxes, {
			writers: {
				ftyp: writeFtyp,
			},
		})

		deepStrictEqual(bytes, new Uint8Array(isoFile))
		// #endregion example
	})

	it('should write from raw boxes', async function () {
		const boxes: IsoBoxStreamable[] = [
			{
				type: 'styp',
				majorBrand: 'cmfs',
				minorVersion: 0,
				compatibleBrands: ['iso9', 'dash'],
			},
			{
				type: 'moof',
				boxes: [
					{
						type: 'mfhd',
						version: 0,
						flags: 0,
						sequenceNumber: 1,
					},
					{
						type: 'traf',
						boxes: [
							{
								type: 'tfhd',
								trackId: 1,
								version: 0,
								flags: 131072,
							},
							{
								type: 'tfdt',
								version: 1,
								flags: 0,
								baseMediaDecodeTime: 0,
							},
							{
								type: 'subs',
								version: 1,
								flags: 0,
								entries: [
									{
										sampleDelta: 1,
										subsamples: [
											{
												subsampleSize: 5,
												subsamplePriority: 0,
												discardable: 0,
												codecSpecificParameters: 0,
											},
											{
												subsampleSize: 6,
												subsamplePriority: 0,
												discardable: 0,
												codecSpecificParameters: 0,
											},
											{
												subsampleSize: 5,
												subsamplePriority: 0,
												discardable: 0,
												codecSpecificParameters: 0,
											},
										],
									},
								],
							},
							{
								type: 'trun',
								version: 0,
								flags: 1793,
								dataOffset: 160,
								samples: [
									{
										sampleDuration: 2000,
										sampleSize: 16,
										sampleFlags: 16777216,
									},
								],
							},
						],
					},
				],
			},
			{
				type: 'mdat',
				data: new Uint8Array([
					102, 105, 114, 115, 116, 115, 101, 99, 111, 110, 100, 116, 104, 105, 114, 100,
				]),
			},
		]

		const bytes = writeIsoBoxes(boxes, {
			writers: {
				styp: writeStyp,
				mfhd: writeMfhd,
				tfhd: writeTfhd,
				tfdt: writeTfdt,
				trun: writeTrun,
				subs: writeSubs,
				mdat: writeMdat,
			},
		})

		const isoFile = await readFile(new URL('./fixtures/subsample.m4s', import.meta.url))
		deepStrictEqual(bytes, new Uint8Array(isoFile))
	})

	it('should write every fixture that the default readers parse', function () {
		const files = fixtureFiles()

		ok(files.length > 0)

		for (const file of files) {
			const boxes = parseFile(file, createDefaultReaderConfig())

			doesNotThrow(() => writeIsoBoxes(boxes, createDefaultWriterConfig()), file)
		}
	})

	it('should keep the bytes of the stco, stsc, and stsz boxes of every fixture', function () {
		let count = 0

		for (const file of fixtureFiles()) {
			const boxes = parseFile(file, createDefaultReaderConfig())
			const original = sampleTableBytes(readIsoBoxes(load(file)))
			const written = writeIsoBoxes(boxes, createDefaultWriterConfig())

			deepStrictEqual(sampleTableBytes(readIsoBoxes(written)), original, file)
			count += original.length
		}

		ok(count > 0)
	})

	it('should keep the bytes of the mvhd, tkhd, and smhd boxes of every fixture', function () {
		let count = 0

		for (const file of fixtureFiles()) {
			const boxes = parseFile(file, createDefaultReaderConfig())
			const original = headerBytes(readIsoBoxes(load(file)))
			const written = writeIsoBoxes(boxes, createDefaultWriterConfig())

			deepStrictEqual(headerBytes(readIsoBoxes(written)), original, file)
			count += original.length
		}

		ok(count > 0)
	})

	it('should exit if boxes are empty', function () {
		const bytes = writeIsoBoxes([], createDefaultWriterConfig())
		strictEqual(bytes.length, 0)
	})

	it('should write the boxes of a read with no configuration', async function () {
		const isoFile = await readFile(new URL('./fixtures/captions.mp4', import.meta.url))

		deepStrictEqual(writeIsoBoxes(readIsoBoxes(isoFile)), new Uint8Array(isoFile))
	})

	it('should write a configuration with no writers map', function () {
		const free = new Uint8Array([0x00, 0x00, 0x00, 0x08, 0x66, 0x72, 0x65, 0x65])

		deepStrictEqual([...writeIsoBoxes([free], {})], [...free])
	})

	it('should copy a box given as a view over a SharedArrayBuffer', function () {
		const bytes = [0x00, 0x00, 0x00, 0x08, 0x66, 0x72, 0x65, 0x65]
		const shared = new Uint8Array(new SharedArrayBuffer(bytes.length))
		shared.set(bytes)

		const result = writeIsoBoxes([shared], createDefaultWriterConfig())

		ok(result.buffer instanceof ArrayBuffer)
		deepStrictEqual([...result], bytes)
	})

	it('should copy a box given as a view over an ArrayBuffer', function () {
		const plain = new Uint8Array([0x00, 0x00, 0x00, 0x08, 0x66, 0x72, 0x65, 0x65])

		const result = writeIsoBoxes([plain], createDefaultWriterConfig())

		ok(result.buffer !== plain.buffer)
		deepStrictEqual(result, plain)
	})

	describe('the bytes of a write through a cursor', function () {
		const FREE = [0x00, 0x00, 0x00, 0x08, 0x66, 0x72, 0x65, 0x65]
		const writers = { mfhd: writeMfhd, tfdt: writeTfdt }

		function mfhd(sequenceNumber: number): MovieFragmentHeaderBox {
			return { type: 'mfhd', version: 0, flags: 0, sequenceNumber }
		}

		function mdat(size: number): Uint8Array {
			const bytes = new Uint8Array(size)

			for (let i = 0; i < bytes.length; i++) {
				bytes[i] = i % 251
			}

			new DataView(bytes.buffer).setUint32(0, bytes.length)
			bytes.set([0x6d, 0x64, 0x61, 0x74], 4)

			return bytes
		}

		function segment(): IsoBoxStreamable[] {
			return [
				{ type: 'free', bytes: new Uint8Array(FREE) },
				{ type: 'moof', boxes: [mfhd(7), { type: 'free', bytes: new Uint8Array(FREE) }] },
				{ type: 'mdat', bytes: mdat(64) },
				mfhd(8),
			]
		}

		it('should write a segment with a raw mdat box', function () {
			const bytes = assertCursorBytes(segment(), { writers })

			strictEqual(bytes.length, 8 + 32 + 64 + 16)
			deepStrictEqual(bytes.subarray(40, 104), mdat(64))
		})

		it('should write a fixture with many raw boxes', function () {
			const file = new Uint8Array(load('dash-chunks-prft.m4s'))
			const boxes = readIsoBoxes(file, { readers: { tfdt: readTfdt } })

			deepStrictEqual(assertCursorBytes(boxes, { writers }), file)
		})

		it('should write a list with ArrayBufferView items', function () {
			const source = mdat(256)
			const boxes: IsoBoxStreamable[] = [
				source.subarray(8, 40),
				new DataView(source.buffer, 64, 16),
				new Uint16Array(source.buffer, 96, 8),
				new Uint8Array(0),
				mfhd(1),
				source.subarray(128, 256),
			]

			const bytes = assertCursorBytes(boxes, { writers })

			strictEqual(bytes.length, 32 + 16 + 16 + 16 + 128)
			deepStrictEqual(bytes.subarray(0, 32), source.subarray(8, 40))
			deepStrictEqual(bytes.subarray(32, 48), source.subarray(64, 80))
			deepStrictEqual(bytes.subarray(48, 64), source.subarray(96, 112))
			deepStrictEqual(bytes.subarray(80), source.subarray(128, 256))
		})

		it('should write a list with only ArrayBufferView items', function () {
			const source = mdat(64)

			assertCursorBytes([source.subarray(0, 10), source.subarray(10, 20)])
		})

		it('should write a tree with only written boxes', function () {
			const boxes = parseFile('hvc1_init.mp4', createDefaultReaderConfig())

			deepStrictEqual(
				assertCursorBytes(boxes, createDefaultWriterConfig()),
				new Uint8Array(load('hvc1_init.mp4')),
			)
		})

		it('should write an empty list', function () {
			const bytes = assertCursorBytes([], { writers })

			strictEqual(bytes.length, 0)
		})

		it('should write the same bytes when the cursor grows between two raw boxes', function () {
			const written = Array.from({ length: 70 }, (_, i) => mfhd(i))
			const boxes = [{ type: 'free', bytes: new Uint8Array(FREE) }, ...written, mdat(64), mfhd(70)]

			const bytes = assertCursorBytes(boxes, { writers })

			strictEqual(bytes.length, 8 + 70 * 16 + 64 + 16)
			deepStrictEqual(bytes.subarray(1128, 1192), mdat(64))
		})

		it('should copy a raw box whose type has a writer', function () {
			const raw = writeIsoBoxes([mfhd(9)], { writers })

			deepStrictEqual(writeIsoBoxes([{ type: 'mfhd', bytes: raw }], { writers }), raw)
		})

		it('should give a writer the position in the cursor, which excludes earlier raw boxes', function () {
			const positions: number[] = []
			const record: IsoBoxWriter<MovieFragmentHeaderBox> = (cursor, box) => {
				positions.push(cursor.pos)
				writeMfhd(cursor, box)
			}

			writeIsoBoxes(
				[{ type: 'free', bytes: new Uint8Array(FREE) }, mfhd(1), new Uint8Array(FREE), mfhd(2)],
				{
					writers: { mfhd: record },
				},
			)

			deepStrictEqual(positions, [0, 16])
		})

		it('should throw for a box with no writer after a raw box', function () {
			const boxes = [new Uint8Array(FREE), mfhd(1)]

			throws(() => writeIsoBoxes(boxes), /No writer found for box type: mfhd/)
		})

		it('should write the boxes of a generator', function () {
			function* generate(): Generator<IsoBoxStreamable> {
				yield* segment()
			}

			deepStrictEqual(writeIsoBoxes(generate(), { writers }), writeIsoBoxes(segment(), { writers }))
		})

		it('should copy each box of a generator at the time of its iteration', function () {
			const shared = new Uint8Array(FREE)

			function* generate(): Generator<IsoBoxStreamable> {
				yield shared
				shared[7] = 0x66
				yield { type: 'free', bytes: shared }
				shared[7] = 0x67
				yield shared
			}

			deepStrictEqual(
				[...writeIsoBoxes(generate())],
				[...FREE, ...FREE.slice(0, 7), 0x66, ...FREE.slice(0, 7), 0x67],
			)
		})

		it('should check the bytes of a raw box that are not a Uint8Array', function () {
			const valid = { type: 'free', bytes: FREE } as unknown as IsoBoxStreamable
			const invalid = { type: 'free', bytes: [...FREE, 256] } as unknown as IsoBoxStreamable

			deepStrictEqual([...writeIsoBoxes([valid, new Uint8Array(FREE)])], [...FREE, ...FREE])
			throws(() => writeIsoBoxes([new Uint8Array(FREE), invalid]), RangeError)
		})
	})

	describe('a box with a boxes field and no writer', function () {
		const FREE = [0x00, 0x00, 0x00, 0x09, 0x66, 0x72, 0x65, 0x65, 0x01]
		const META = [0x00, 0x00, 0x00, 0x15, 0x6d, 0x65, 0x74, 0x61, 0x00, 0x00, 0x00, 0x00, ...FREE]
		const TRAF = [0x00, 0x00, 0x00, 0x11, 0x74, 0x72, 0x61, 0x66, ...FREE]

		function sampleEntry(type: string): Uint8Array {
			const [stsd] = filterIsoBoxes(
				parseFile('hvc1_init.mp4', { readers: { stsd: readStsd } }),
				box => box.type === 'stsd',
			)
			ok(isIsoBoxType('stsd', stsd))
			const bytes = sourceOf(stsd.boxes[0]).bytes.slice()
			bytes.set(
				[...type].map(char => char.charCodeAt(0)),
				4,
			)
			return bytes
		}

		it('should write the bytes of a raw meta box', function () {
			const boxes = readIsoBoxes(new Uint8Array(META))

			const bytes = writeIsoBoxes(boxes, { writers: {} })

			deepStrictEqual([...bytes], META)
		})

		it('should write the bytes of a raw sample entry with no writer', function () {
			const source = sampleEntry('av01')
			const boxes = readIsoBoxes(source, createDefaultReaderConfig())

			const bytes = writeIsoBoxes(boxes, createDefaultWriterConfig())

			strictEqual(bytes.length, 137)
			deepStrictEqual(bytes, source)
		})

		it('should write a parsed container as a container', function () {
			const [traf] = readIsoBoxes(new Uint8Array(TRAF))
			ok(isIsoBoxType('traf', traf))
			traf.boxes.push(new Uint8Array(FREE) as never)

			const bytes = writeIsoBoxes([traf], { writers: {} })

			deepStrictEqual(
				[...bytes],
				[0x00, 0x00, 0x00, 0x1a, 0x74, 0x72, 0x61, 0x66, ...FREE, ...FREE],
			)
		})

		it('should write a container that code builds as a container', function () {
			const box: { type: string; boxes: Uint8Array[] } = {
				type: 'udta',
				boxes: [new Uint8Array(FREE)],
			}

			// A box with a `type` of the type `string` needs a cast.
			const bytes = writeIsoBoxes([box as never], { writers: {} })

			deepStrictEqual([...bytes], [0x00, 0x00, 0x00, 0x11, 0x75, 0x64, 0x74, 0x61, ...FREE])
		})

		it('should throw for a box that code builds with no view and no writer', function () {
			const box: IsoBoxStreamable = { type: 'meta', version: 0, flags: 0, boxes: [] }

			throws(() => writeIsoBoxes([box], { writers: {} }), {
				message: 'No writer found for box type: meta',
			})
		})
	})
})

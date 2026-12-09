import * as isoBmff from '@svta/cml-iso-bmff'
import {
	assert,
	CONTAINERS,
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	describe,
	filterIsoBoxes,
	findIsoBox,
	isContainer,
	isIsoBoxType,
	it,
	readChildBoxes,
	readElst,
	readInt64AsBigInt,
	readIsoBoxes,
	readMfhd,
	readMfro,
	readStrd,
	readStrk,
	readTfra,
	seekIsoBox,
	seekIsoBoxes,
	traverseIsoBoxes,
	writeChildBoxes,
	writeElst,
	writeIsoBoxes,
	writeMfhd,
	writeMfro,
	writeStrd,
	writeStrk,
	writeTfra,
	beginIsoBox,
	endIsoBox,
	type EditListBox,
	type EditListEntry,
	type IsoBoxContainerMap,
	type IsoBoxMap,
	type IsoBoxReadCursor,
	type IsoBoxReaderMap,
	type IsoBoxWriteCursor,
	type IsoBoxWriterMap,
	type IsoInt64,
	type MovieFragmentRandomAccessOffsetBox,
	type ParsedIsoBox,
	type SubTrackBox,
	type SubTrackDefinitionBox,
	type TrackFragmentRandomAccessBox,
	type TrackFragmentRandomAccessEntry,
} from './util/box.ts'
import { expectType, type Equal } from './util/expectType.ts'
import { boxBytes } from './util/wideBoxes.ts'
import { writeWith } from './util/writeWith.ts'

// The type check of the repo is part of this test.
// Every `@ts-expect-error` line must fail to compile, and every other line must compile.

// The test program does not declare `meco` in `IsoCustomBoxMap`. The maps of a custom reader and a custom writer need a cast.
type MecoBox = { type: 'meco'; boxes: ParsedIsoBox[] }

const readMeco = (cursor: IsoBoxReadCursor): MecoBox => ({
	type: 'meco',
	boxes: readChildBoxes(cursor),
})

const writeMeco = (cursor: IsoBoxWriteCursor, box: MecoBox): void => {
	const start = beginIsoBox(cursor, box.type)
	writeChildBoxes(cursor, box.boxes)
	endIsoBox(cursor, start)
}

const MECO_READERS = { mfhd: readMfhd, meco: readMeco } as IsoBoxReaderMap
const MECO_WRITERS = { mfhd: writeMfhd, meco: writeMeco } as IsoBoxWriterMap

// An mfhd box with the sequence number 1.
const MFHD = boxBytes('mfhd', Uint8Array.of(0, 0, 0, 0, 0, 0, 0, 1))
const MFHD_VALUES = { type: 'mfhd', version: 0, flags: 0, sequenceNumber: 1 }

// A meco box with one child box.
const MECO = boxBytes('meco', MFHD)

// An elst box of version 0 with one entry.
const ELST = boxBytes('elst', [0, 4], [1, 4], [1000, 4], [1024, 4], [1, 2], [0, 2])

// A tfra box of version 0 with one entry. `trafNumber`, `trunNumber`, and `sampleDelta` have 1 byte each.
const TFRA = boxBytes(
	'tfra',
	[0, 4],
	[1, 4],
	[0, 4],
	[1, 4],
	[100, 4],
	[200, 4],
	[1, 1],
	[2, 1],
	[3, 1],
)

// An mfro box with the `parentSize` 105.
const MFRO = boxBytes('mfro', [0, 4], [105, 4])

describe('names of ISO/IEC 14496-12:2026', function () {
	describe('elst', function () {
		it('should read the duration of an entry as editDuration', function () {
			// #region example
			const [box] = readIsoBoxes(ELST, { readers: { elst: readElst } })
			// #endregion example

			assert.ok(isIsoBoxType('elst', box))
			assert.deepStrictEqual(box.entries, [
				{ editDuration: 1000, mediaTime: 1024, mediaRateInteger: 1, mediaRateFraction: 0 },
			])
		})

		it('should write editDuration', function () {
			const box: EditListBox = {
				type: 'elst',
				version: 0,
				flags: 0,
				entries: [
					{ editDuration: 1000, mediaTime: 1024, mediaRateInteger: 1, mediaRateFraction: 0 },
				],
			}

			assert.deepStrictEqual(writeWith(writeElst, box), ELST)
		})

		it('should have no segmentDuration field in the entry type', function () {
			expectType<Equal<'segmentDuration' extends keyof EditListEntry ? true : false, false>>(true)

			const entry: EditListEntry = {
				editDuration: 1,
				mediaTime: 0,
				mediaRateInteger: 1,
				mediaRateFraction: 0,
			}

			// @ts-expect-error The field has the name `editDuration`.
			assert.strictEqual(entry.segmentDuration, undefined)
		})

		for (const version of [0, 1]) {
			it(`should throw a RangeError for a version ${version} entry with segmentDuration`, function () {
				const box = {
					type: 'elst',
					version,
					flags: 0,
					entries: [
						{ segmentDuration: 1, mediaTime: 0, mediaRateInteger: 1, mediaRateFraction: 0 },
					],
				} as unknown as EditListBox

				assert.throws(() => writeWith(writeElst, box), /^RangeError: .* received undefined$/)
			})
		}
	})

	describe('tfra', function () {
		it('should read the sample number of an entry as sampleDelta', function () {
			const [box] = readIsoBoxes(TFRA, { readers: { tfra: readTfra } })

			assert.ok(isIsoBoxType('tfra', box))
			assert.deepStrictEqual(box.entries, [
				{ time: 100, moofOffset: 200, trafNumber: 1, trunNumber: 2, sampleDelta: 3 },
			])
		})

		it('should write sampleDelta', function () {
			const box: TrackFragmentRandomAccessBox = {
				type: 'tfra',
				version: 0,
				flags: 0,
				trackId: 1,
				lengthSizeOfTrafNum: 0,
				lengthSizeOfTrunNum: 0,
				lengthSizeOfSampleNum: 0,
				entries: [{ time: 100, moofOffset: 200, trafNumber: 1, trunNumber: 2, sampleDelta: 3 }],
			}

			assert.deepStrictEqual(writeWith(writeTfra, box), TFRA)
		})

		it('should have no sampleNumber field in the entry type', function () {
			expectType<
				Equal<'sampleNumber' extends keyof TrackFragmentRandomAccessEntry ? true : false, false>
			>(true)

			const entry: TrackFragmentRandomAccessEntry = {
				time: 0,
				moofOffset: 0,
				trafNumber: 1,
				trunNumber: 1,
				sampleDelta: 1,
			}

			// @ts-expect-error The field has the name `sampleDelta`.
			assert.strictEqual(entry.sampleNumber, undefined)
		})

		it('should throw a RangeError for an entry with sampleNumber', function () {
			const box = {
				type: 'tfra',
				version: 0,
				flags: 0,
				trackId: 1,
				lengthSizeOfTrafNum: 0,
				lengthSizeOfTrunNum: 0,
				lengthSizeOfSampleNum: 0,
				entries: [{ time: 0, moofOffset: 0, trafNumber: 1, trunNumber: 1, sampleNumber: 1 }],
			} as unknown as TrackFragmentRandomAccessBox

			assert.throws(() => writeWith(writeTfra, box), /^RangeError: .* received undefined$/)
		})
	})

	describe('mfro', function () {
		it('should read the size of the mfra box as parentSize', function () {
			const [box] = readIsoBoxes(MFRO, { readers: { mfro: readMfro } })

			assert.deepStrictEqual(box, { type: 'mfro', version: 0, flags: 0, parentSize: 105 })
		})

		it('should write parentSize', function () {
			const box: MovieFragmentRandomAccessOffsetBox = {
				type: 'mfro',
				version: 0,
				flags: 0,
				parentSize: 105,
			}

			assert.deepStrictEqual(writeWith(writeMfro, box), MFRO)
		})

		it('should have no mfraSize field in the box type', function () {
			expectType<
				Equal<'mfraSize' extends keyof MovieFragmentRandomAccessOffsetBox ? true : false, false>
			>(true)

			const box: MovieFragmentRandomAccessOffsetBox = {
				type: 'mfro',
				version: 0,
				flags: 0,
				parentSize: 105,
			}

			// @ts-expect-error The field has the name `parentSize`.
			assert.strictEqual(box.mfraSize, undefined)
		})

		it('should throw a RangeError for a box with mfraSize', function () {
			const box = {
				type: 'mfro',
				version: 0,
				flags: 0,
				mfraSize: 105,
			} as unknown as MovieFragmentRandomAccessOffsetBox

			assert.throws(() => writeWith(writeMfro, box), /^RangeError: .* received undefined$/)
		})
	})

	describe('strk and strd', function () {
		it('should have the types SubTrackBox and SubTrackDefinitionBox in the box maps', function () {
			expectType<Equal<IsoBoxMap['strk'], SubTrackBox>>(true)
			expectType<Equal<IsoBoxMap['strd'], SubTrackDefinitionBox>>(true)
			expectType<Equal<IsoBoxContainerMap<bigint>['strk'], SubTrackBox<bigint>>>(true)
			expectType<Equal<IsoBoxContainerMap<bigint>['strd'], SubTrackDefinitionBox<bigint>>>(true)

			assert.ok(CONTAINERS.includes('strk'))
			assert.ok(CONTAINERS.includes('strd'))
		})

		it('should use the types in the readers and the writers', function () {
			expectType<Equal<ReturnType<typeof readStrk<number>>, SubTrackBox>>(true)
			expectType<Equal<ReturnType<typeof readStrd<number>>, SubTrackDefinitionBox>>(true)
			expectType<Equal<Parameters<typeof writeStrk>[1], SubTrackBox<IsoInt64>>>(true)
			expectType<Equal<Parameters<typeof writeStrd>[1], SubTrackDefinitionBox<IsoInt64>>>(true)

			const source = boxBytes('strk', boxBytes('strd', MFHD))
			const boxes = readIsoBoxes(source, { readers: { mfhd: readMfhd } })

			assert.deepStrictEqual(boxes, [
				{ type: 'strk', boxes: [{ type: 'strd', boxes: [MFHD_VALUES] }] },
			])
			assert.deepStrictEqual(writeIsoBoxes(boxes, { writers: { mfhd: writeMfhd } }), source)
		})

		it('should have no type with the name SubTrack or SubTrackDefinition', function () {
			// @ts-expect-error The type has the name `SubTrackBox`.
			type Strk = isoBmff.SubTrack
			// @ts-expect-error The type has the name `SubTrackDefinitionBox`.
			type Strd = isoBmff.SubTrackDefinition

			expectType<Equal<Strk, Strd>>(true)
		})
	})

	describe('meco', function () {
		it('should have no meco reader, writer, type, or key', function () {
			// @ts-expect-error The package has no type for the `meco` box.
			type Meco = isoBmff.AdditionalMetadataContainerBox

			expectType<Equal<Meco, Meco>>(true)
			expectType<Equal<'meco' extends keyof IsoBoxMap ? true : false, false>>(true)
			expectType<Equal<'meco' extends keyof IsoBoxReaderMap ? true : false, false>>(true)
			expectType<Equal<'meco' extends keyof IsoBoxWriterMap ? true : false, false>>(true)
			expectType<Equal<'meco' extends keyof IsoBoxContainerMap ? true : false, false>>(true)

			assert.strictEqual('readMeco' in isoBmff, false)
			assert.strictEqual('writeMeco' in isoBmff, false)
			assert.strictEqual(CONTAINERS.includes('meco'), false)
		})

		it('should report a meco key with no declaration in IsoCustomBoxMap', function () {
			// @ts-expect-error `IsoBoxReaderMap` has no `meco` key.
			const readers: IsoBoxReaderMap = { meco: readMeco }
			// @ts-expect-error `IsoBoxWriterMap` has no `meco` key.
			const writers: IsoBoxWriterMap = { meco: writeMeco }

			const boxes = readIsoBoxes(MECO, { readers })

			// @ts-expect-error `IsoBoxMap` has no `meco` key.
			assert.strictEqual(isIsoBoxType('meco', boxes[0]), true)
			assert.deepStrictEqual(writeIsoBoxes(boxes, { writers }), MECO)
		})

		it('should read a meco box as a raw box', function () {
			const boxes = readIsoBoxes(MECO, createDefaultReaderConfig())

			assert.deepStrictEqual(boxes, [{ type: 'meco', bytes: MECO, headerSize: 8 }])
		})

		it('should write the raw box back to the same bytes', function () {
			const boxes = readIsoBoxes(MECO, createDefaultReaderConfig())

			assert.deepStrictEqual(writeIsoBoxes(boxes, createDefaultWriterConfig()), MECO)
		})

		it('should not report the raw box as a container', function () {
			const [box] = readIsoBoxes(MECO, createDefaultReaderConfig())

			assert.strictEqual(isContainer(box), false)
		})

		it('should not find a box inside the raw box', function () {
			const boxes = readIsoBoxes(MECO, createDefaultReaderConfig())

			assert.strictEqual(
				findIsoBox(boxes, box => box.type === 'mfhd'),
				null,
			)
			assert.deepStrictEqual(
				filterIsoBoxes(boxes, box => box.type === 'mfhd'),
				[],
			)
			assert.deepStrictEqual(
				[...traverseIsoBoxes(boxes)].map(box => box.type),
				['meco'],
			)
		})

		it('should find a box at a path through the meco box with seekIsoBox and seekIsoBoxes', function () {
			const cursor = seekIsoBox(MECO, ['meco', 'mfhd'])

			assert.ok(cursor)
			assert.deepStrictEqual(readMfhd(cursor), MFHD_VALUES)
			assert.strictEqual([...seekIsoBoxes(MECO, ['meco', 'mfhd'])].length, 1)
		})

		it('should read the child boxes with a custom reader', function () {
			const boxes = readIsoBoxes(MECO, { readers: MECO_READERS })
			const [box] = boxes

			assert.deepStrictEqual(boxes, [{ type: 'meco', boxes: [MFHD_VALUES] }])
			assert.strictEqual(isContainer(box), true)
			assert.deepStrictEqual(
				findIsoBox(boxes, box => box.type === 'mfhd'),
				MFHD_VALUES,
			)
		})

		it('should write the result of a custom reader with a custom writer', function () {
			const boxes = readIsoBoxes(MECO, { readers: MECO_READERS })

			assert.deepStrictEqual(writeIsoBoxes(boxes, { writers: MECO_WRITERS }), MECO)
		})

		it('should read and write the child boxes with readInt64AsBigInt', function () {
			// A meco box with one tfdt box of version 1.
			const source = boxBytes('meco', boxBytes('tfdt', [0x01000000, 4], [0, 4], [1, 4]))
			const readBigMeco = (cursor: IsoBoxReadCursor<bigint>) => ({
				type: 'meco',
				boxes: readChildBoxes(cursor),
			})
			const readConfig = createDefaultReaderConfig({ int64: readInt64AsBigInt })
			const writeConfig = createDefaultWriterConfig()

			const boxes = readIsoBoxes(source, {
				...readConfig,
				readers: { ...readConfig.readers, meco: readBigMeco } as IsoBoxReaderMap<bigint>,
			})

			expectType<Equal<typeof boxes, ParsedIsoBox<bigint>[]>>(true)
			assert.deepStrictEqual(boxes, [
				{
					type: 'meco',
					boxes: [{ type: 'tfdt', version: 1, flags: 0, baseMediaDecodeTime: BigInt(1) }],
				},
			])
			assert.deepStrictEqual(
				writeIsoBoxes(boxes, {
					...writeConfig,
					writers: { ...writeConfig.writers, meco: writeMeco } as IsoBoxWriterMap,
				}),
				source,
			)
		})

		it('should throw for the result of a custom reader with no writer', function () {
			const boxes = readIsoBoxes(MECO, { readers: MECO_READERS })

			assert.throws(() => writeIsoBoxes(boxes, createDefaultWriterConfig()), {
				name: 'Error',
				message: 'No writer found for box type: meco',
			})
		})
	})
})

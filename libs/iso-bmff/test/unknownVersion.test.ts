import {
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	isIsoBoxType,
	readArdi,
	readCo64,
	readCtts,
	readDref,
	readElng,
	readElst,
	readEmsg,
	readHdlr,
	readInt64AsBigInt,
	readIsoBoxes,
	readKind,
	readLabl,
	readMdhd,
	readMehd,
	readMeta,
	readMfhd,
	readMfro,
	readMvhd,
	readPrft,
	readPrsl,
	readPssh,
	readSaio,
	readSaiz,
	readSchm,
	readSdtp,
	readSenc,
	readSidx,
	readSmhd,
	readSsix,
	readSsrt,
	readStco,
	readSthd,
	readStsc,
	readStsd,
	readStss,
	readStsz,
	readStts,
	readStz2,
	readSubs,
	readTenc,
	readTfdt,
	readTfhd,
	readTfra,
	readTkhd,
	readTrex,
	readTrun,
	readUrl,
	readUrn,
	readVmhd,
	seekIsoBox,
	writeIsoBoxes,
	type IsoBoxReadCursor,
	type IsoBoxReader,
	type IsoBoxReaderMap,
	type IsoInt64,
	type IsoRawBox,
	type MovieFragmentHeaderBox,
	type ParsedIsoBox,
	type TrackFragmentBaseMediaDecodeTimeBox,
} from '@svta/cml-iso-bmff'
import assert from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { expectType, type Equal } from './util/expectType.ts'
import { psshBox } from './util/psshBoxes.ts'
import { KID, tencBox } from './util/tencBoxes.ts'
import { boxBytes } from './util/wideBoxes.ts'

type Reader = (cursor: IsoBoxReadCursor<IsoInt64>) => { type: string; version: number } | undefined

// Each line: the box type, the reader, the size of a box body of zero bytes, and the highest known version.
// A body of zero bytes is a complete box of version 0.
const ROWS: [type: string, reader: Reader, size: number, last: number][] = [
	['ctts', readCtts, 8, 1],
	['elst', readElst, 8, 1],
	['emsg', readEmsg, 22, 1],
	['mdhd', readMdhd, 24, 1],
	['mehd', readMehd, 8, 1],
	['mvhd', readMvhd, 100, 1],
	['prft', readPrft, 20, 1],
	['saio', readSaio, 8, 1],
	['sidx', readSidx, 24, 1],
	['subs', readSubs, 8, 2],
	['tfdt', readTfdt, 8, 1],
	['tfra', readTfra, 16, 1],
	['tkhd', readTkhd, 84, 1],
	['trun', readTrun, 8, 1],
	['saiz', readSaiz, 9, 2],
	['stsd', readStsd, 8, 1],
	['ardi', readArdi, 5, 0],
	['co64', readCo64, 8, 0],
	['dref', readDref, 8, 0],
	['elng', readElng, 4, 0],
	['hdlr', readHdlr, 24, 0],
	['kind', readKind, 4, 0],
	['labl', readLabl, 6, 0],
	['meta', readMeta, 4, 0],
	['mfhd', readMfhd, 8, 0],
	['mfro', readMfro, 8, 0],
	['prsl', readPrsl, 12, 0],
	['schm', readSchm, 12, 0],
	['sdtp', readSdtp, 4, 0],
	['senc', readSenc, 8, 0],
	['smhd', readSmhd, 8, 0],
	['ssix', readSsix, 8, 0],
	['ssrt', readSsrt, 6, 0],
	['stco', readStco, 8, 0],
	['sthd', readSthd, 4, 0],
	['stsc', readStsc, 8, 0],
	['stss', readStss, 8, 0],
	['stsz', readStsz, 12, 0],
	['stts', readStts, 8, 0],
	['stz2', readStz2, 12, 0],
	['tfhd', readTfhd, 8, 0],
	['trex', readTrex, 24, 0],
	['url ', readUrl, 4, 0],
	['urn ', readUrn, 4, 0],
	['vmhd', readVmhd, 12, 0],
]

function box(type: string, size: number, version: number): Uint8Array<ArrayBuffer> {
	const body = new Uint8Array(size)

	body[0] = version

	return boxBytes(type, body)
}

describe('unknown box version', function () {
	it('should return undefined from a direct call and a raw box from a list read', function () {
		// #region example
		// A tfdt box of version 2. ISO/IEC 14496-12 defines versions 0 and 1.
		const bytes = new Uint8Array([0, 0, 0, 16, 0x74, 0x66, 0x64, 0x74, 2, 0, 0, 0, 0, 0, 0, 1])

		const cursor = seekIsoBox(bytes, ['tfdt'])
		const time = cursor ? readTfdt(cursor)?.baseMediaDecodeTime : undefined

		const [raw] = readIsoBoxes(bytes, { readers: { tfdt: readTfdt } })
		// #endregion example

		assert.strictEqual(time, undefined)
		assert.deepStrictEqual(raw, { type: 'tfdt', bytes, headerSize: 8 })
		assert.strictEqual(isIsoBoxType('tfdt', raw), false)
	})

	// Each box type of the default configuration, with the result for a box of version 255.
	// The body has 200 bytes, so no reader reads past the end of the box.
	function readVersion255(): [type: string, result: ParsedIsoBox][] {
		const config = createDefaultReaderConfig()

		return Object.keys(config.readers ?? {}).map(type => [
			type,
			readIsoBoxes(box(type, 200, 255), config)[0],
		])
	}

	it('should have a line for each box type that the default configuration reads as a raw box for version 255', function () {
		const types = readVersion255()
			.filter(([, result]) => 'bytes' in result)
			.map(([type]) => type)

		// readAvcC returns undefined for a configurationVersion of 255, and readEsds for a version of 255.
		// Their own test files test both readers.
		assert.deepStrictEqual(types.sort(), [...ROWS.map(([type]) => type), 'avcC', 'esds'].sort())
	})

	it('should read version 255 as a box object only for a pssh box and a tenc box', function () {
		const types = readVersion255()
			.filter(([, result]) => 'version' in result)
			.map(([type]) => type)

		assert.deepStrictEqual(types.sort(), ['pssh', 'tenc'])
	})

	for (const [type, reader, size, last] of ROWS) {
		const readers = { [type]: reader } as IsoBoxReaderMap & IsoBoxReaderMap<bigint>

		for (let version = 0; version <= last; version++) {
			it(`should read a ${type} box of version ${version} as a box object`, function () {
				// A box of version 1 has at most three fields with 4 more bytes.
				const source = box(type, size + 12 * version, version)
				const cursor = seekIsoBox(source, [type])

				assert.ok(cursor)

				const direct = reader(cursor)
				const [listed] = readIsoBoxes(source, { readers })

				assert.strictEqual(direct?.type, type)
				assert.strictEqual(direct.version, version)
				assert.deepStrictEqual(listed, direct)
			})
		}

		for (const version of [last + 1, 128, 255]) {
			it(`should return undefined from a direct call for a ${type} box of version ${version}`, function () {
				// The body has only the version byte.
				const cursor = seekIsoBox(box(type, 1, version), [type])

				assert.ok(cursor)

				const start = cursor.pos

				assert.strictEqual(reader(cursor), undefined)
				assert.strictEqual(cursor.pos, start + 1)
			})

			it(`should read a ${type} box of version ${version} in a list as a raw box with the source bytes`, function () {
				const source = box(type, size, version)
				const boxes = readIsoBoxes(source, { readers })
				const [raw] = boxes

				assert.strictEqual(boxes.length, 1)
				assert.deepStrictEqual(raw, { type, bytes: source, headerSize: 8 })
				assert.strictEqual((raw as IsoRawBox).bytes.buffer, source.buffer)
				assert.strictEqual(isIsoBoxType(type as 'tfdt', raw), false)
				assert.deepStrictEqual(writeIsoBoxes(boxes), source)
				assert.deepStrictEqual(writeIsoBoxes(boxes, createDefaultWriterConfig()), source)
				assert.deepStrictEqual(readIsoBoxes(source, { readers, int64: readInt64AsBigInt }), boxes)
			})
		}
	}

	it('should read the other boxes of a traf box with a tfdt box of version 2', function () {
		const tfhd = boxBytes('tfhd', [0, 1], [0, 3], [7, 4])
		const tfdt = boxBytes('tfdt', [2, 1], [0, 3], [1, 4], [2, 4])
		const trun = boxBytes('trun', [1, 1], [0, 3], [3, 4])
		const source = boxBytes('moof', boxBytes('traf', tfhd, tfdt, trun))
		const boxes = readIsoBoxes(source, createDefaultReaderConfig())

		assert.deepStrictEqual(boxes, [
			{
				type: 'moof',
				boxes: [
					{
						type: 'traf',
						boxes: [
							{
								type: 'tfhd',
								version: 0,
								flags: 0,
								trackId: 7,
								baseDataOffset: undefined,
								sampleDescriptionIndex: undefined,
								defaultSampleDuration: undefined,
								defaultSampleSize: undefined,
								defaultSampleFlags: undefined,
							},
							{ type: 'tfdt', bytes: tfdt, headerSize: 8 },
							{
								type: 'trun',
								version: 1,
								flags: 0,
								dataOffset: undefined,
								firstSampleFlags: undefined,
								sampleCount: 3,
								samples: undefined,
							},
						],
					},
				],
			},
		])
		assert.deepStrictEqual(writeIsoBoxes(boxes, createDefaultWriterConfig()), source)
	})

	it('should count a url box of version 1 as an entry of a dref box', function () {
		const url = boxBytes('url ', [1, 1], [1, 3])
		const source = boxBytes('dref', [0, 1], [0, 3], [1, 4], url)
		const boxes = readIsoBoxes(source, createDefaultReaderConfig())

		assert.deepStrictEqual(boxes, [
			{ type: 'dref', version: 0, flags: 0, boxes: [{ type: 'url ', bytes: url, headerSize: 8 }] },
		])
		assert.deepStrictEqual(writeIsoBoxes(boxes, createDefaultWriterConfig()), source)
	})

	it('should read no child box of a meta box of version 1', function () {
		const source = boxBytes('meta', [1, 1], [0, 3], boxBytes('free', new Uint8Array(4)))
		const [meta] = readIsoBoxes(source, createDefaultReaderConfig())

		assert.deepStrictEqual(meta, { type: 'meta', bytes: source, headerSize: 8 })
	})

	it('should read a pssh box of version 2 as a box object', function () {
		// ISO/IEC 23001-7:2016 - 8.1.2: every version above 0 has the KID list.
		const source = psshBox(2, [0, 0, 0, 0, 0, 0, 0, 0])
		const cursor = seekIsoBox(source, ['pssh'])

		assert.ok(cursor)

		const pssh = readPssh(cursor)
		const [listed] = readIsoBoxes(source, { readers: { pssh: readPssh } })

		expectType<Equal<undefined extends typeof pssh ? true : false, false>>(true)
		assert.strictEqual(pssh.version, 2)
		assert.ok(isIsoBoxType('pssh', listed))
	})

	it('should read a tenc box of version 2 as a box object', function () {
		// ISO/IEC 23001-7:2016 - 8.2.2: every version above 0 has the pattern.
		const source = tencBox(2, 0, 0, 0, 0, 0x19, 1, 8, ...KID)
		const cursor = seekIsoBox(source, ['tenc'])

		assert.ok(cursor)

		const tenc = readTenc(cursor)
		const [listed] = readIsoBoxes(source, { readers: { tenc: readTenc } })

		expectType<Equal<undefined extends typeof tenc ? true : false, false>>(true)
		assert.strictEqual(tenc.version, 2)
		assert.ok(isIsoBoxType('tenc', listed))
	})

	it('should read a raw box if a custom reader returns undefined', function () {
		const source = boxBytes('mfhd', [0, 1], [0, 3], [9, 4])
		const [raw] = readIsoBoxes(source, { readers: { mfhd: () => undefined } })

		assert.deepStrictEqual(raw, { type: 'mfhd', bytes: source, headerSize: 8 })
	})
})

describe('unknown box version types', function () {
	it('should add undefined to the result type of the readers', function () {
		expectType<Equal<ReturnType<typeof readMfhd>, MovieFragmentHeaderBox | undefined>>(true)
		assert.strictEqual(typeof readMfhd, 'function')
	})

	it('should add undefined to the result type of IsoBoxReader', function () {
		expectType<
			Equal<ReturnType<IsoBoxReader<MovieFragmentHeaderBox>>, MovieFragmentHeaderBox | undefined>
		>(true)

		const reader: IsoBoxReader<MovieFragmentHeaderBox> = readMfhd
		const custom: IsoBoxReader<MovieFragmentHeaderBox> = () => undefined

		assert.strictEqual(typeof reader, 'function')
		assert.strictEqual(custom(undefined as unknown as IsoBoxReadCursor, 'mfhd'), undefined)
	})

	it('should accept a reader that returns undefined for each key of IsoBoxReaderMap', function () {
		expectType<IsoBoxReaderMap>({
			mfhd: readMfhd,
			tfdt: readTfdt,
			url: readUrl,
			urn: readUrn,
			free: () => undefined,
			moof: () => undefined,
			uuid: () => undefined,
		})
		expectType<IsoBoxReaderMap<bigint>>({ tfdt: readTfdt, emsg: readEmsg, mfhd: readMfhd })
		expectType<
			Record<keyof IsoBoxReaderMap, () => undefined> extends IsoBoxReaderMap &
				IsoBoxReaderMap<bigint>
				? true
				: false
		>(true)
		expectType<
			Equal<
				ReturnType<NonNullable<IsoBoxReaderMap['tfdt']>>,
				TrackFragmentBaseMediaDecodeTimeBox | undefined
			>
		>(true)
	})

	it('should reject a field read on the result of a direct call', function () {
		const cursor = seekIsoBox(boxBytes('tfdt', [2, 1], [0, 3], [1, 4]), ['tfdt'])

		assert.ok(cursor)
		// @ts-expect-error The result of readTfdt can be undefined.
		assert.throws(() => readTfdt(cursor).baseMediaDecodeTime, TypeError)
	})
})

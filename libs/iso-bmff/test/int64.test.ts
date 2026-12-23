import { writeWith } from './util/writeWith.ts'
import {
	assert,
	createInt64OverflowReader,
	createIsoBoxReadableStream,
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	describe,
	isIsoBoxType,
	it,
	createIsoBoxReadCursor,
	readChildBoxes,
	readInt64AsBigInt,
	readIsoBoxes,
	writeIsoBox,
	writeIsoBoxes,
	writeTfdt,
} from './util/box.ts'
import { bigintFields, boxBytes, valueAt, WIDE_BOXES, wideValues } from './util/wideBoxes.ts'
import { record, sourceOf } from './util/sources.ts'

// 2^54 + 1. A `number` cannot hold this value or the values 2 apart from it.
const HIGH = BigInt('18014398509481985')
// A value that fits in a 4-byte field.
const LOW = BigInt(1000)
const MESSAGE = '64-bit value is outside the safe integer range'

describe('int64 option', function () {
	for (const box of WIDE_BOXES) {
		const { type, paths } = box
		const high = wideValues(box, HIGH)
		const low = wideValues(box, LOW)
		const expected = (values: bigint[]): Record<string, bigint> =>
			Object.fromEntries(paths.map((path, i) => [path, values[i]]))

		describe(type, function () {
			it('should read every 64-bit field above 2^53 exactly with readInt64AsBigInt', function () {
				const [parsed] = readIsoBoxes(
					box.bytes(high, 8),
					record(createDefaultReaderConfig({ int64: readInt64AsBigInt })),
				)

				assert.ok(parsed)
				assert.strictEqual(parsed.type, type)
				assert.strictEqual(sourceOf(parsed).remaining, 0)
				assert.deepStrictEqual(bigintFields(parsed), expected(high))
			})

			it('should read the rounded number with no option', function () {
				const [parsed] = readIsoBoxes(box.bytes(high, 8), record(createDefaultReaderConfig()))

				assert.ok(parsed)
				assert.strictEqual(sourceOf(parsed).remaining, 0)
				assert.deepStrictEqual(bigintFields(parsed), {})

				for (const [i, path] of paths.entries()) {
					assert.strictEqual(valueAt(parsed, path), Number(high[i]))
					assert.notStrictEqual(BigInt(Number(high[i])), high[i])
				}
			})

			it('should read the same fields with and without the overflow function', function () {
				const errors: RangeError[] = []
				const [checked] = readIsoBoxes(
					box.bytes(high, 8),
					record(
						createDefaultReaderConfig({
							int64: createInt64OverflowReader(error => void errors.push(error)),
						}),
					),
				)
				const [plain] = readIsoBoxes(box.bytes(high, 8), record(createDefaultReaderConfig()))

				assert.ok(checked && plain)
				assert.strictEqual(sourceOf(checked).remaining, 0)
				assert.deepStrictEqual(checked, plain)
				assert.strictEqual(errors.length, paths.length)

				for (const error of errors) {
					assert.ok(error instanceof RangeError)
					assert.strictEqual(error.message, MESSAGE)
				}
			})

			it('should not call the overflow callback for values in the safe range', function () {
				const safe = wideValues(box, BigInt(Number.MAX_SAFE_INTEGER) - BigInt(8), BigInt(1))
				const [parsed] = readIsoBoxes(
					box.bytes(safe, 8),
					createDefaultReaderConfig({
						int64: createInt64OverflowReader(() => assert.fail('no value overflows')),
					}),
				)

				assert.ok(parsed)

				for (const [i, path] of paths.entries()) {
					assert.strictEqual(valueAt(parsed, path), Number(safe[i]))
					assert.strictEqual(BigInt(Number(safe[i])), safe[i])
				}
			})

			it('should stop the read when the overflow callback throws', function () {
				const errors: RangeError[] = []

				assert.throws(
					() =>
						readIsoBoxes(
							box.bytes(high, 8),
							createDefaultReaderConfig({
								int64: createInt64OverflowReader(error => {
									errors.push(error)
									throw error
								}),
							}),
						),
					(error: unknown) => error === errors[0],
				)
				assert.strictEqual(errors.length, 1)
			})

			it('should write a box with bigint fields back to the same bytes', function () {
				const source = box.bytes(high, 8)
				const config = createDefaultReaderConfig({ int64: readInt64AsBigInt })
				const [parsed] = readIsoBoxes(source, config)

				assert.ok(parsed)

				const written = writeIsoBox(parsed, createDefaultWriterConfig())

				assert.deepStrictEqual(written, source)
				assert.deepStrictEqual(bigintFields(readIsoBoxes(written, config)[0]), expected(high))
			})

			it('should write a box with number fields back to the same bytes', function () {
				const safe = wideValues(box, BigInt(Number.MAX_SAFE_INTEGER) - BigInt(8), BigInt(1))
				const source = box.bytes(safe, 8)
				const [parsed] = readIsoBoxes(source, createDefaultReaderConfig())

				assert.ok(parsed)
				assert.deepStrictEqual(writeIsoBox(parsed, createDefaultWriterConfig()), source)
			})

			it('should read 8-byte fields with all bits set', function () {
				const source = box.bytes(
					paths.map(() => BigInt('0xffffffffffffffff')),
					8,
				)
				const [big] = readIsoBoxes(source, createDefaultReaderConfig({ int64: readInt64AsBigInt }))
				const [plain] = readIsoBoxes(source, createDefaultReaderConfig())

				for (const [i, path] of paths.entries()) {
					const signed = box.signed?.includes(i)

					// An unsigned field is 2^64 - 1, and a number rounds that value to 2^64. A signed field is -1.
					assert.strictEqual(
						valueAt(big, path),
						signed ? BigInt(-1) : BigInt('18446744073709551615'),
					)
					assert.strictEqual(valueAt(plain, path), signed ? -1 : 2 ** 64)
				}
			})

			it('should write 8-byte bigint fields with all bits set back to the same bytes', function () {
				const source = box.bytes(
					paths.map(() => BigInt('0xffffffffffffffff')),
					8,
				)
				const [parsed] = readIsoBoxes(
					source,
					createDefaultReaderConfig({ int64: readInt64AsBigInt }),
				)

				assert.ok(parsed)
				assert.deepStrictEqual(writeIsoBox(parsed, createDefaultWriterConfig()), source)
			})

			if (box.fixed) {
				return
			}

			it('should read 4-byte fields with all bits set', function () {
				const source = box.bytes(
					paths.map(() => 0xffffffff),
					4,
				)
				const [big] = readIsoBoxes(source, createDefaultReaderConfig({ int64: readInt64AsBigInt }))
				const [plain] = readIsoBoxes(source, createDefaultReaderConfig())

				for (const [i, path] of paths.entries()) {
					const signed = box.signed?.includes(i)

					// An unsigned field is 2^32 - 1. A signed field is -1.
					assert.strictEqual(valueAt(big, path), signed ? BigInt(-1) : BigInt(4294967295))
					assert.strictEqual(valueAt(plain, path), signed ? -1 : 4294967295)
				}
			})

			it('should write a version 0 box with bigint fields back to the same bytes', function () {
				const source = box.bytes(low, 4)
				const [parsed] = readIsoBoxes(
					source,
					createDefaultReaderConfig({ int64: readInt64AsBigInt }),
				)

				assert.ok(parsed)
				assert.deepStrictEqual(writeIsoBox(parsed, createDefaultWriterConfig()), source)
			})

			it('should write a version 0 box with number fields back to the same bytes', function () {
				const source = box.bytes(low, 4)
				const [parsed] = readIsoBoxes(source, createDefaultReaderConfig())

				assert.ok(parsed)
				assert.deepStrictEqual(writeIsoBox(parsed, createDefaultWriterConfig()), source)
			})

			it('should throw a RangeError for a bigint that does not fit a version 0 field', function () {
				const [parsed] = readIsoBoxes(
					box.bytes(high, 8),
					record(createDefaultReaderConfig({ int64: readInt64AsBigInt })),
				)

				assert.ok(parsed)
				assert.throws(
					() =>
						writeIsoBox({ ...parsed, version: 0 } as typeof parsed, createDefaultWriterConfig()),
					RangeError,
				)
			})

			it('should read a version 0 field as a bigint with readInt64AsBigInt', function () {
				const [parsed] = readIsoBoxes(
					box.bytes(low, 4),
					record(createDefaultReaderConfig({ int64: readInt64AsBigInt })),
				)

				assert.ok(parsed)
				assert.strictEqual(sourceOf(parsed).remaining, 0)
				assert.strictEqual(valueAt(parsed, 'version'), 0)
				assert.deepStrictEqual(bigintFields(parsed), expected(low))
			})

			it('should read a version 0 field as a number with no option', function () {
				const [parsed] = readIsoBoxes(box.bytes(low, 4), record(createDefaultReaderConfig()))

				assert.ok(parsed)
				assert.deepStrictEqual(bigintFields(parsed), {})

				for (const [i, path] of paths.entries()) {
					assert.strictEqual(valueAt(parsed, path), Number(low[i]))
				}
			})

			it('should not call the overflow callback for a version 0 box', function () {
				const [parsed] = readIsoBoxes(
					box.bytes(low, 4),
					createDefaultReaderConfig({
						int64: createInt64OverflowReader(() => assert.fail('a 4-byte field never overflows')),
					}),
				)

				assert.ok(parsed)

				for (const [i, path] of paths.entries()) {
					assert.strictEqual(valueAt(parsed, path), Number(low[i]))
				}
			})
		})
	}

	it('should cover the twelve box types with 64-bit fields', function () {
		assert.deepStrictEqual(WIDE_BOXES.map(box => box.type).sort(), [
			'elst',
			'emsg',
			'mdhd',
			'mehd',
			'mvhd',
			'prft',
			'saio',
			'sidx',
			'tfdt',
			'tfhd',
			'tfra',
			'tkhd',
		])
	})

	it('should read the signed mediaTime of an elst box exactly', function () {
		const elst = WIDE_BOXES.find(box => box.type === 'elst')
		assert.ok(elst)

		const min = -(BigInt(2) ** BigInt(63))
		const max = BigInt(2) ** BigInt(63) - BigInt(1)
		const [parsed] = readIsoBoxes(
			elst.bytes([BigInt(1), BigInt(-1), BigInt(2), min], 8),
			createDefaultReaderConfig({ int64: readInt64AsBigInt }),
		)
		const [other] = readIsoBoxes(
			elst.bytes([max, max, BigInt(0), -HIGH], 8),
			createDefaultReaderConfig({ int64: readInt64AsBigInt }),
		)

		assert.ok(parsed && other)
		assert.ok(isIsoBoxType('elst', parsed))
		assert.ok(isIsoBoxType('elst', other))
		assert.strictEqual(parsed.entries[0].mediaTime, BigInt(-1))
		assert.strictEqual(parsed.entries[1].mediaTime, min)
		assert.strictEqual(other.entries[0].editDuration, max)
		assert.strictEqual(other.entries[0].mediaTime, max)
		assert.strictEqual(other.entries[1].mediaTime, -HIGH)
		assert.strictEqual(parsed.entries[0].mediaRateInteger, 1)
	})

	it('should read the version 0 mediaTime of an elst box as a negative bigint', function () {
		const elst = WIDE_BOXES.find(box => box.type === 'elst')
		assert.ok(elst)

		const [parsed] = readIsoBoxes(
			elst.bytes([1, -1, 0xffffffff, -2147483648], 4),
			createDefaultReaderConfig({ int64: readInt64AsBigInt }),
		)

		assert.ok(parsed)
		assert.ok(isIsoBoxType('elst', parsed))
		assert.deepStrictEqual(
			parsed.entries.map(entry => [entry.editDuration, entry.mediaTime]),
			[
				[BigInt(1), BigInt(-1)],
				[BigInt(0xffffffff), BigInt(-2147483648)],
			],
		)
	})

	it('should leave an absent baseDataOffset undefined in both modes', function () {
		const bytes = boxBytes('tfhd', [0, 1], [0, 3], [1, 4])
		const [big] = readIsoBoxes(bytes, createDefaultReaderConfig({ int64: readInt64AsBigInt }))
		const [plain] = readIsoBoxes(bytes, createDefaultReaderConfig())

		assert.ok(big && plain)
		assert.ok(isIsoBoxType('tfhd', big))
		assert.ok(isIsoBoxType('tfhd', plain))
		assert.strictEqual(big.baseDataOffset, undefined)
		assert.strictEqual(plain.baseDataOffset, undefined)
	})

	it('should keep the version 0 fields of an emsg box as numbers', function () {
		const bytes = boxBytes(
			'emsg',
			[0, 1],
			[0, 3],
			new Uint8Array([0x75, 0x00, 0x76, 0x00]),
			[90000, 4],
			[5, 4],
			[10, 4],
			[1, 4],
		)
		const [parsed] = readIsoBoxes(bytes, createDefaultReaderConfig({ int64: readInt64AsBigInt }))

		assert.ok(parsed)
		assert.ok(isIsoBoxType('emsg', parsed))
		assert.strictEqual(parsed.version, 0)
		assert.strictEqual(parsed.presentationTimeDelta, 5)
		assert.deepStrictEqual(bigintFields(parsed), {})
	})

	it('should apply the option to the child boxes of a container', function () {
		const tfdt = WIDE_BOXES.find(box => box.type === 'tfdt')
		assert.ok(tfdt)

		const traf = boxBytes('traf', tfdt.bytes([HIGH], 8))
		const moof = boxBytes('moof', boxBytes('mfhd', [0, 1], [0, 3], [7, 4]), traf)
		const [parsed] = readIsoBoxes(moof, createDefaultReaderConfig({ int64: readInt64AsBigInt }))

		assert.ok(parsed)
		assert.ok(isIsoBoxType('moof', parsed))
		assert.deepStrictEqual(bigintFields(parsed), { 'boxes.1.boxes.0.baseMediaDecodeTime': HIGH })

		const [, child] = parsed.boxes
		assert.ok(isIsoBoxType('traf', child))
		const [time] = child.boxes
		assert.ok(isIsoBoxType('tfdt', time))
		assert.strictEqual(time.baseMediaDecodeTime, HIGH)
	})

	it('should write a container with bigint fields back to the same bytes', function () {
		const tfdt = WIDE_BOXES.find(box => box.type === 'tfdt')
		const tfhd = WIDE_BOXES.find(box => box.type === 'tfhd')
		assert.ok(tfdt && tfhd)

		const traf = boxBytes('traf', tfhd.bytes([HIGH], 8), tfdt.bytes([HIGH + BigInt(2)], 8))
		const moof = boxBytes('moof', boxBytes('mfhd', [0, 1], [0, 3], [7, 4]), traf)
		const boxes = readIsoBoxes(moof, createDefaultReaderConfig({ int64: readInt64AsBigInt }))

		assert.deepStrictEqual(writeIsoBoxes(boxes, createDefaultWriterConfig()), moof)
	})

	it('should write a box object with a bigint field', function () {
		const writer = writeWith(writeTfdt, {
			type: 'tfdt',
			version: 1,
			flags: 0,
			baseMediaDecodeTime: HIGH,
		})
		const bytes = writeIsoBox(
			{ type: 'tfdt', version: 1, flags: 0, baseMediaDecodeTime: HIGH },
			createDefaultWriterConfig(),
		)

		assert.deepStrictEqual(
			new Uint8Array(writer.buffer),
			boxBytes('tfdt', [1, 1], [0, 3], [HIGH, 8]),
		)
		assert.deepStrictEqual(bytes, boxBytes('tfdt', [1, 1], [0, 3], [HIGH, 8]))
	})

	it('should write boxes with number fields and bigint fields in one list', function () {
		const tfdt = WIDE_BOXES.find(box => box.type === 'tfdt')
		assert.ok(tfdt)

		const source = tfdt.bytes([HIGH], 8)
		const [big] = readIsoBoxes(source, createDefaultReaderConfig({ int64: readInt64AsBigInt }))
		const [plain] = readIsoBoxes(tfdt.bytes([LOW], 8), createDefaultReaderConfig())

		assert.ok(big && plain)
		assert.deepStrictEqual(
			writeIsoBoxes([big, plain], createDefaultWriterConfig()),
			new Uint8Array([...source, ...tfdt.bytes([LOW], 8)]),
		)
	})

	it('should write boxes with bigint fields to a readable stream', async function () {
		const tfdt = WIDE_BOXES.find(box => box.type === 'tfdt')
		const elst = WIDE_BOXES.find(box => box.type === 'elst')
		assert.ok(tfdt && elst)

		const source = [tfdt.bytes([HIGH], 8), elst.bytes(wideValues(elst, HIGH), 8)]
		const boxes = source.flatMap(bytes =>
			readIsoBoxes(bytes, createDefaultReaderConfig({ int64: readInt64AsBigInt })),
		)
		const chunks: Uint8Array[] = []

		for await (const chunk of createIsoBoxReadableStream(boxes, createDefaultWriterConfig())) {
			chunks.push(chunk)
		}

		assert.deepStrictEqual(chunks, source)
	})

	it('should apply the option to a cursor that the caller creates', function () {
		const tfdt = WIDE_BOXES.find(box => box.type === 'tfdt')
		assert.ok(tfdt)

		const config = createDefaultReaderConfig({ int64: readInt64AsBigInt })
		const [parsed] = readChildBoxes(createIsoBoxReadCursor(tfdt.bytes([HIGH], 8), config))

		assert.ok(parsed)
		assert.ok(isIsoBoxType('tfdt', parsed))
		assert.strictEqual(parsed.baseMediaDecodeTime, HIGH)
	})

	it('should read the header of a box with a largesize', function () {
		const mdat = new Uint8Array(24)
		const view = new DataView(mdat.buffer)
		view.setUint32(0, 1)
		mdat.set([0x6d, 0x64, 0x61, 0x74], 4)
		view.setBigUint64(8, BigInt(24))

		const [parsed] = readIsoBoxes(mdat)

		assert.ok(parsed)
		assert.ok('bytes' in parsed)
		assert.strictEqual(parsed.headerSize, 16)
		assert.strictEqual(parsed.bytes.length, 24)
	})
})

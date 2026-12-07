import {
	assert,
	createDefaultReaderConfig,
	createInt64OverflowReader,
	describe,
	findIsoBox,
	isIsoBoxType,
	it,
	readInt64AsBigInt,
	readIsoBoxes,
	readAudioSampleEntry,
	readTfdt,
	readVisualSampleEntry,
} from '../util/box.ts'
import { readFile } from 'node:fs/promises'
import { audioSampleEntryBytes, visualSampleEntryBytes } from '../util/sampleEntryBytes.ts'
import { boxBytes } from '../util/wideBoxes.ts'

// A version 1 tfdt box. baseMediaDecodeTime is 2^53 + 1, which a number cannot hold.
const TFDT_V1 = boxBytes('tfdt', [1, 1], [0, 3], [BigInt('9007199254740993'), 8])

describe('createDefaultReaderConfig', function () {
	it('should read 64-bit fields as bigint with the int64 option', function () {
		// #region example
		// A moof box that holds a traf box with a version 1 tfdt box.
		// baseMediaDecodeTime is 2^53 + 1, which a number cannot hold.
		const bytes = new Uint8Array([
			0,
			0,
			0,
			36,
			0x6d,
			0x6f,
			0x6f,
			0x66, // moof
			0,
			0,
			0,
			28,
			0x74,
			0x72,
			0x61,
			0x66, // traf
			0,
			0,
			0,
			20,
			0x74,
			0x66,
			0x64,
			0x74,
			1,
			0,
			0,
			0, // tfdt, version 1
			0,
			0x20,
			0,
			0,
			0,
			0,
			0,
			1, // baseMediaDecodeTime
		])
		const boxes = readIsoBoxes(bytes, createDefaultReaderConfig({ int64: readInt64AsBigInt }))

		// The field is a bigint with the exact value.
		const tfdt = findIsoBox(boxes, box => isIsoBoxType('tfdt', box))
		// #endregion example

		assert.ok(tfdt)
		assert.strictEqual(tfdt.baseMediaDecodeTime, BigInt('9007199254740993'))
	})

	it('should read 64-bit fields as numbers with no argument', function () {
		const [box] = readIsoBoxes(TFDT_V1, createDefaultReaderConfig())

		assert.ok(box)
		assert.ok(isIsoBoxType('tfdt', box))
		assert.strictEqual(box.baseMediaDecodeTime, 2 ** 53)
	})

	it('should return a configuration with no int64 key by default', function () {
		const config = createDefaultReaderConfig()

		assert.deepStrictEqual(Object.keys(config), ['readers'])
		assert.deepStrictEqual(Object.keys(createDefaultReaderConfig({})), ['readers'])
		assert.strictEqual(config.readers?.['tfdt'], readTfdt)
	})

	it('should return the same readers with the option', function () {
		const int64 = createInt64OverflowReader(error => {
			throw error
		})
		const config = createDefaultReaderConfig({ int64 })

		assert.strictEqual(config.int64, int64)
		assert.deepStrictEqual(config.readers, createDefaultReaderConfig().readers)
	})

	it('should read each audio sample entry type of IsoBoxMap as a parsed entry', function () {
		const config = createDefaultReaderConfig()

		for (const type of ['ac-3', 'ac-4', 'ec-3', 'fLaC', 'Opus'] as const) {
			const [entry] = readIsoBoxes(audioSampleEntryBytes(type), config)

			assert.strictEqual(config.readers?.[type], readAudioSampleEntry, type)
			assert.ok(entry && isIsoBoxType(type, entry), type)
			assert.strictEqual(entry.channelCount, 2, type)
			assert.strictEqual(entry.sampleRate, 48000, type)
		}
	})

	it('should read each visual sample entry type of IsoBoxMap as a parsed entry', function () {
		const config = createDefaultReaderConfig()

		for (const type of ['av01', 'dav1', 'dva1', 'dvav', 'dvh1', 'dvhe', 'vp09'] as const) {
			const [entry] = readIsoBoxes(visualSampleEntryBytes(type), config)

			assert.strictEqual(config.readers?.[type], readVisualSampleEntry, type)
			assert.ok(entry && isIsoBoxType(type, entry), type)
			assert.strictEqual(entry.width, 1920, type)
			assert.strictEqual(entry.height, 1080, type)
		}
	})

	it('should read the ac-4 sample entry of a file as a parsed entry', async function () {
		const isoFile = await readFile(new URL('../fixtures/SRMP_AC4.mp4', import.meta.url))
		const boxes = readIsoBoxes(isoFile, createDefaultReaderConfig())
		const stsd = findIsoBox(boxes, box => isIsoBoxType('stsd', box))
		const entry = stsd?.boxes[0]

		assert.ok(entry && isIsoBoxType('ac-4', entry))
		assert.ok(entry.channelCount > 0)
	})
})

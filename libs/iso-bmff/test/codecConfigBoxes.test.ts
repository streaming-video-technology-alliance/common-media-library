import { fileURLToPath } from 'node:url'
import ts from 'typescript'
import {
	assert,
	createDefaultReaderConfig,
	createDefaultWriterConfig,
	describe,
	filterIsoBoxes,
	isIsoBoxType,
	it,
	readAvcC,
	readEsds,
	readIsoBoxes,
	writeAvcC,
	writeEsds,
	writeIsoBox,
	type IsoBoxReadConfig,
	type ParsedIsoBox,
} from './util/box.ts'
import { avcCBody, avcCBox, ES_DESCRIPTOR, esdsBox } from './util/codecConfigBoxes.ts'
import { load } from './util/load.ts'

const CONFIG = createDefaultReaderConfig()

const WRITERS = createDefaultWriterConfig()

// The default readers with no reader for avcC and esds, so that both boxes stay raw boxes
const RAW = createDefaultReaderConfig()

delete RAW.readers?.avcC
delete RAW.readers?.esds

function hex(bytes: Uint8Array): string {
	return Buffer.from(bytes).toString('hex')
}

function codecBoxes(file: string, config: IsoBoxReadConfig): ParsedIsoBox[] {
	const boxes = readIsoBoxes(new Uint8Array(load(file)), config)

	return filterIsoBoxes(boxes, box => box.type === 'avcC' || box.type === 'esds')
}

// Compiles a program that declares `key` in `IsoCustomBoxMap` with a box type of its own, and returns the error codes.
function compileCustomKey(key: string): number[] {
	const fileName = fileURLToPath(new URL('./customCodecKey.mts', import.meta.url))
	const source = `
import { readIsoBoxes, type IsoBoxMap, type IsoBoxReadCursor } from '@svta/cml-iso-bmff'

type LegacyBox = { type: '${key}'; data: Uint8Array }

declare module '@svta/cml-iso-bmff' {
	interface IsoCustomBoxMap {
		'${key}': LegacyBox
	}
}

const readLegacy = (cursor: IsoBoxReadCursor): LegacyBox => ({ type: '${key}', data: new Uint8Array(cursor.view.buffer) })

export const boxes = readIsoBoxes(new Uint8Array(), { readers: { '${key}': readLegacy } })

export const box: IsoBoxMap['${key}'] = { type: '${key}', data: new Uint8Array() }
`
	const options: ts.CompilerOptions = {
		strict: true,
		noEmit: true,
		skipLibCheck: true,
		module: ts.ModuleKind.NodeNext,
		moduleResolution: ts.ModuleResolutionKind.NodeNext,
		target: ts.ScriptTarget.ES2022,
		lib: ['lib.esnext.d.ts'],
		types: [],
	}
	const host = ts.createCompilerHost(options)
	const base = ts.createCompilerHost(options)

	host.getSourceFile = (name, version, ...rest) =>
		name === fileName
			? ts.createSourceFile(name, source, version)
			: base.getSourceFile(name, version, ...rest)
	host.fileExists = name => name === fileName || base.fileExists(name)
	host.readFile = name => (name === fileName ? source : base.readFile(name))

	const program = ts.createProgram([fileName], options, host)

	return ts
		.getPreEmitDiagnostics(program)
		.map(diagnostic => diagnostic.code)
		.sort()
}

describe('avcC and esds boxes', function () {
	it('should read both boxes as box objects with createDefaultReaderConfig', function () {
		const boxes = codecBoxes('test_frag.mp4', createDefaultReaderConfig())

		assert.deepStrictEqual(
			boxes.map(box => box.type),
			['avcC', 'esds'],
		)

		for (const box of boxes) {
			assert.ok(!('bytes' in box))
		}

		const [avcC] = readIsoBoxes(avcCBox(...avcCBody(77)), createDefaultReaderConfig())
		const [esds] = readIsoBoxes(esdsBox(...ES_DESCRIPTOR), createDefaultReaderConfig())

		assert.ok(avcC && isIsoBoxType('avcC', avcC) && !('bytes' in avcC))
		assert.ok(esds && isIsoBoxType('esds', esds) && !('bytes' in esds))
	})

	it('should have readAvcC, readEsds, writeAvcC, and writeEsds in the default configurations', function () {
		const { readers } = createDefaultReaderConfig()
		const { writers } = createDefaultWriterConfig()

		assert.strictEqual(readers?.avcC, readAvcC)
		assert.strictEqual(readers?.esds, readEsds)
		assert.strictEqual(writers.avcC, writeAvcC)
		assert.strictEqual(writers.esds, writeEsds)
	})

	it('should read every avcC box and every esds box of the fixtures with the new readers', function () {
		const counts: Record<string, number> = {}

		for (const file of [
			'240fps_go_pro_hero_4.mp4',
			'editlist.mp4',
			'spliced_10000.m4v',
			'test_frag.mp4',
			'time_to_sample.mp4',
		]) {
			for (const box of codecBoxes(file, CONFIG)) {
				assert.ok(!('bytes' in box), `${file}: ${box.type} is a raw box`)
				counts[box.type] = (counts[box.type] ?? 0) + 1
			}
		}

		assert.deepStrictEqual(counts, { avcC: 4, esds: 4 })
	})

	it('should write the source bytes of an avcC box and an esds box with descriptor length fields of 1 byte', function () {
		for (const file of ['spliced_10000.m4v', 'test_frag.mp4']) {
			const raw = codecBoxes(file, RAW)
			const parsed = codecBoxes(file, CONFIG).filter(
				box => box.type === 'esds' || file === 'spliced_10000.m4v',
			)

			for (const box of parsed) {
				const source = raw.find(item => item.type === box.type)

				assert.ok(source && 'bytes' in source)
				assert.deepStrictEqual(writeIsoBox(box, WRITERS), source.bytes)
			}
		}
	})

	it('should write the source bytes of an esds box with length fields of 3 or 4 bytes', function () {
		for (const [file, size] of [
			['240fps_go_pro_hero_4.mp4', 3],
			['editlist.mp4', 4],
			['time_to_sample.mp4', 4],
		] as const) {
			const source = codecBoxes(file, RAW).find(box => box.type === 'esds')
			const parsed = codecBoxes(file, CONFIG).find(box => isIsoBoxType('esds', box))

			assert.ok(source && 'bytes' in source)
			assert.ok(parsed && isIsoBoxType('esds', parsed))
			assert.strictEqual(parsed.descriptorLengthSize, size, file)
			assert.deepStrictEqual(writeIsoBox(parsed, WRITERS), source.bytes, file)
		}
	})

	it('should write the shortest descriptor length fields for an esds box with no descriptorLengthSize, and change no other byte', function () {
		const [source] = codecBoxes('editlist.mp4', RAW)
		const [found] = codecBoxes('editlist.mp4', CONFIG)

		assert.ok(source && 'bytes' in source)
		assert.ok(found && isIsoBoxType('esds', found))

		const parsed = { ...found, descriptorLengthSize: undefined }
		// The source: size, type, version and flags,
		// ES_Descriptor (tag 03, length 80 80 80 25, ES_ID, flags),
		// DecoderConfigDescriptor (tag 04, length 80 80 80 17, 13 bytes of fields),
		// DecoderSpecificInfo (tag 05, length 80 80 80 05, 5 bytes), SLConfigDescriptor (tag 06, length 80 80 80 01, 02)
		assert.strictEqual(
			hex(source.bytes),
			'00000036' +
				'65736473' +
				'00000000' +
				'03' +
				'80808025' +
				'000100' +
				'04' +
				'80808017' +
				'40150000000002354000023540' +
				'05' +
				'80808005' +
				'119056e500' +
				'06' +
				'80808001' +
				'02',
		)
		// The written box: the same bytes with a length field of 1 byte in each descriptor
		assert.strictEqual(
			hex(writeIsoBox(parsed, WRITERS)),
			'0000002a' +
				'65736473' +
				'00000000' +
				'03' +
				'1c' +
				'000100' +
				'04' +
				'14' +
				'40150000000002354000023540' +
				'05' +
				'05' +
				'119056e500' +
				'06' +
				'01' +
				'02',
		)
	})

	it('should show the compiler error TS2322 for a custom avcC key in IsoCustomBoxMap', function () {
		// The reader of the key and the box object both fail to compile.
		assert.deepStrictEqual(compileCustomKey('avcC'), [2322, 2322])
	}, 30000)

	it('should show the compiler error TS2322 for a custom esds key in IsoCustomBoxMap', function () {
		assert.deepStrictEqual(compileCustomKey('esds'), [2322, 2322])
	}, 30000)

	it('should compile a custom key that the package does not name', function () {
		assert.deepStrictEqual(compileCustomKey('cdc1'), [])
	}, 30000)
})

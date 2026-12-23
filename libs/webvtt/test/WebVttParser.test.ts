import type {
	WebVttCue,
	WebVttParserOptions,
	WebVttParsingError,
	WebVttRegion,
} from '@svta/cml-webvtt'
import { createWebVttCue, createWebVttRegion, WebVttParser } from '@svta/cml-webvtt'
import assert from 'node:assert'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { describe, it } from 'vite-plus/test'
import { options } from './utils/options.ts'
import './utils/pollyfill.ts'

describe('WebVttParser examples', () => {
	it('provides a valid example', () => {
		//#region example
		const vtt = `WEBVTT\n\nREGION\nid:test\n\nSTYLE\n::cue {}\n\nCUE_1\n00:00:00.000 --> 00:00:35.000\nWevVTT Sample\n`
		const cues = [] as WebVttCue[]
		const errors = [] as WebVttParsingError[]
		const regions = [] as WebVttRegion[]
		const styles = [] as string[]

		const parser = new WebVttParser()
		parser.oncue = cue => cues.push(cue)
		parser.onparsingerror = error => errors.push(error)
		parser.onregion = region => regions.push(region)
		parser.onstyle = style => styles.push(style)
		parser.parse(vtt)
		parser.flush()

		assert(cues[0].id === 'CUE_1')
		assert(cues[0].text === 'WevVTT Sample')
		assert(errors.length === 0)
		assert(regions[0].id === 'test')
		assert(styles.length === 1)
		//#endregion example
	})
})

describe('WebVttParser chunks', () => {
	type ParseOutput = {
		cues: WebVttCue[]
		regions: WebVttRegion[]
		styles: string[]
		errors: string[]
	}

	function parseChunks(chunks: string[]): ParseOutput {
		const output: ParseOutput = { cues: [], regions: [], styles: [], errors: [] }
		const parser = new WebVttParser(options)
		parser.oncue = cue => output.cues.push(cue)
		parser.onregion = region => output.regions.push(region)
		parser.onstyle = style => output.styles.push(style)
		parser.onparsingerror = error => output.errors.push(error.message)
		for (const chunk of chunks) {
			parser.parse(chunk)
		}
		parser.flush()
		return output
	}

	const readFixture = (file: string): string =>
		readFileSync(resolve(import.meta.dirname, file), 'utf-8')

	const inputs: [string, string][] = [
		['test.vtt', readFixture('test.vtt')],
		['region.vtt', readFixture('regions/region.vtt')],
		['id.vtt', readFixture('integration/id.vtt')],
		['arrows.vtt', readFixture('integration/arrows.vtt')],
		[
			'CRLF line breaks',
			'WEBVTT\r\n\r\nNOTE x\r\n\r\nREGION\r\nid:r\r\n\r\nSTYLE\r\n::cue {}\r\n\r\n' +
				'00:00.000 --> 00:01.000\r\na\r\nb\r\n\r\nid\r\n00:01.000 --> 00:02.000\r\nc\r\n',
		],
		[
			'blocks that end at a timing line',
			'WEBVTT\n\nREGION\nid:r\n00:00.000 --> 00:01.000\na\n00:01.000 --> 00:02.000\nb\n\n' +
				'NOTE x\n00:02.000 --> 00:03.000\nc\n',
		],
	]

	for (const [name, input] of inputs) {
		it(`gives the same result for ${name} at every split position`, () => {
			const expected = parseChunks([input])

			for (let i = 1; i < input.length; i++) {
				assert.deepStrictEqual(
					parseChunks([input.slice(0, i), input.slice(i)]),
					expected,
					`split at ${i}`,
				)
			}
		})
	}

	it('keeps the cue text that arrives in a later chunk', () => {
		const { cues, errors } = parseChunks(['WEBVTT\n\n00:00.000 --> 00:01.000\n', 'a\n\n'])

		assert.deepStrictEqual(
			cues.map(cue => cue.text),
			['a'],
		)
		assert.deepStrictEqual(errors, [])
	})

	it('keeps a timing line that ends one chunk', () => {
		const { cues } = parseChunks([
			'WEBVTT\n\n00:00.000 --> 00:01.000\na\n00:01.000 --> 00:02.000\n',
			'b\n',
		])

		assert.deepStrictEqual(
			cues.map(cue => [cue.startTime, cue.text]),
			[
				[0, 'a'],
				[1, 'b'],
			],
		)
	})

	it('ignores a REGION block after a cue and a NOTE block in a later chunk', () => {
		const { cues, regions } = parseChunks([
			'WEBVTT\n\n00:00.000 --> 00:01.000\na\n\nNOTE x\n\n',
			'REGION\nid:foo\n\n',
		])

		assert.deepStrictEqual(regions, [])
		assert.strictEqual(cues.length, 1)
	})
})

describe('WebVttParser factories', () => {
	const vtt = 'WEBVTT\n\nREGION\nid:r1\nwidth:40%\n\n00:00.000 --> 00:01.000 region:r1\nhello\n'

	function parseWith(options: WebVttParserOptions): { cues: WebVttCue[]; regions: WebVttRegion[] } {
		const cues: WebVttCue[] = []
		const regions: WebVttRegion[] = []
		const parser = new WebVttParser(options)
		parser.oncue = cue => cues.push(cue)
		parser.onregion = region => regions.push(region)
		parser.parse(vtt)
		parser.flush()
		return { cues, regions }
	}

	for (const useDomTypes of [undefined, true, false]) {
		it(`calls the createCue and createRegion options if useDomTypes is ${useDomTypes}`, () => {
			const createdCues: WebVttCue[] = []
			const createdRegions: WebVttRegion[] = []
			const { cues, regions } = parseWith({
				useDomTypes,
				createCue: () => {
					const cue = createWebVttCue()
					createdCues.push(cue)
					return cue
				},
				createRegion: () => {
					const region = createWebVttRegion()
					createdRegions.push(region)
					return region
				},
			})

			assert.strictEqual(createdCues.length, 1)
			assert.strictEqual(createdRegions.length, 1)
			assert.strictEqual(cues[0], createdCues[0])
			assert.strictEqual(regions[0], createdRegions[0])
			assert.strictEqual(cues[0].region, createdRegions[0])
			assert.strictEqual(cues[0].text, 'hello')
			assert.strictEqual(regions[0].id, 'r1')
		})
	}

	it('uses the DOM types if useDomTypes is true and no factory is passed', () => {
		const { cues, regions } = parseWith({ useDomTypes: true })

		assert(cues[0] instanceof VTTCue)
		assert(regions[0] instanceof VTTRegion)
	})

	it('uses generic objects if useDomTypes is false and no factory is passed', () => {
		const { cues, regions } = parseWith({ useDomTypes: false })

		assert(!(cues[0] instanceof VTTCue))
		assert(!(regions[0] instanceof VTTRegion))
	})
})

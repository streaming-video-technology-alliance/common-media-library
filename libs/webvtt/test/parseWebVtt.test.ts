import { parseWebVtt } from '@svta/cml-webvtt'
import assert from 'node:assert'
import { describe, it } from 'vite-plus/test'
import './utils/pollyfill.ts'

describe('parseWebVtt examples', () => {
	it('provides a valid example', async () => {
		//#region example
		const vtt = `WEBVTT\n\nREGION\nid:test\n\nSTYLE\n::cue {}\n\nCUE_1\n00:00:00.000 --> 00:00:35.000\nWevVTT Sample\n`

		const { cues, errors, regions, styles } = await parseWebVtt(vtt)

		assert(cues[0].id === 'CUE_1')
		assert(cues[0].text === 'WevVTT Sample')
		assert(errors.length === 0)
		assert(regions[0].id === 'test')
		assert(styles.length === 1)
		//#endregion example
	})
})

describe('parseWebVtt block parsing', () => {
	type Case = {
		name: string
		input: string
		cues?: string[]
		regions?: string[]
		styles?: string[]
		errors?: string[]
	}

	const cases: Case[] = [
		{
			name: 'starts a cue at a timing line after a bad timing line',
			input:
				'WEBVTT\n\n-->\n00:00:00.000 --> 00:00:01.000\ntext0\n\n00:00:01.000 --> 00:00:02.000\ntext1\n',
			cues: ['text0', 'text1'],
			errors: ['Malformed time stamp.-->'],
		},
		{
			name: 'ends the header at a timing line after a space line',
			input: 'WEBVTT\n \n00:00:00.000 --> 00:00:01.000\ntext\n',
			cues: ['text'],
		},
		{
			name: 'ends the header at a timing line after a tab line',
			input: 'WEBVTT\n\t\n00:00:00.000 --> 00:00:01.000\ntext\n',
			cues: ['text'],
		},
		{
			name: 'ends the header at a timing line after the signature',
			input: 'WEBVTT\n00:00:00.000 --> 00:00:01.000\ntext\n',
			cues: ['text'],
		},
		{
			name: 'parses a region after a NOTE block',
			input: 'WEBVTT\n\nNOTE\nnote text\n\nREGION\nid:foo\n\n00:00:00.000 --> 00:00:01.000\ntext\n',
			cues: ['text'],
			regions: ['foo'],
		},
		{
			name: 'parses a style after a NOTE block',
			input: 'WEBVTT\n\nNOTE x\n\nSTYLE\n::cue {}\n\n00:00:00.000 --> 00:00:01.000\ntext\n',
			cues: ['text'],
			styles: ['::cue {}\n'],
		},
		{
			name: 'accepts a signature with no line break',
			input: 'WEBVTT',
		},
		{
			name: 'accepts a signature and a space with no line break',
			input: 'WEBVTT ',
		},
		{
			name: 'parses a region at the end of the input',
			input: 'WEBVTT\n\nREGION\nid:foo',
			regions: ['foo'],
		},
		{
			name: 'parses a style at the end of the input',
			input: 'WEBVTT\n\nSTYLE\n::cue {}',
			styles: ['::cue {}\n'],
		},
		{
			name: 'parses a timing line at the end of the input',
			input: 'WEBVTT\n\n00:00.000 --> 00:01.000',
			cues: [''],
		},
		{
			name: 'parses a timing line that ends the cue text on the last line',
			input: 'WEBVTT\n\n00:00.000 --> 00:01.000\na\n00:01.000 --> 00:02.000\n',
			cues: ['a', ''],
		},
		{
			name: 'ignores a REGION line with no settings',
			input: 'WEBVTT\n\nREGION\n\n00:00.000 --> 00:01.000\ntext\n',
			cues: ['text'],
		},
		{
			name: 'ignores a STYLE line with no style sheet',
			input: 'WEBVTT\n\nSTYLE\n\n00:00.000 --> 00:01.000\ntext\n',
			cues: ['text'],
		},
		{
			name: 'ignores a REGION line at the end of the input',
			input: 'WEBVTT\n\nREGION',
		},
		{
			name: 'ignores a STYLE line at the end of the input',
			input: 'WEBVTT\n\nSTYLE',
		},
		{
			name: 'keeps a cue with an identifier that starts with REGION',
			input: 'WEBVTT\n\nREGIONchapter\n00:00.000 --> 00:01.000\ntext\n',
			cues: ['text'],
		},
		{
			name: 'keeps a cue with an identifier that starts with REGION after a NOTE block',
			input: 'WEBVTT\n\nNOTE x\n\nREGIONchapter\n00:00.000 --> 00:01.000\ntext\n',
			cues: ['text'],
		},
		{
			name: 'keeps a cue with an identifier that starts with STYLE after a NOTE block',
			input: 'WEBVTT\n\nNOTE x\n\nSTYLEchapter\n00:00.000 --> 00:01.000\ntext\n',
			cues: ['text'],
		},
		{
			name: 'parses a REGION line with trailing white space',
			input: 'WEBVTT\n\nREGION \t\nid:foo\n\n',
			regions: ['foo'],
		},
		{
			name: 'parses a STYLE line with trailing white space',
			input: 'WEBVTT\n\nSTYLE \n::cue {}\n\n',
			styles: ['::cue {}\n'],
		},
		{
			name: 'ends a STYLE block at a timing line',
			input: 'WEBVTT\n\nSTYLE\n::cue {}\n00:00.000 --> 00:01.000\ntext\n',
			cues: ['text'],
			styles: ['::cue {}\n'],
		},
		{
			name: 'ends a REGION block at a timing line',
			input: 'WEBVTT\n\nREGION\nid:foo\n00:00.000 --> 00:01.000\ntext\n',
			cues: ['text'],
			regions: ['foo'],
		},
		{
			name: 'ends a NOTE block at a timing line',
			input: 'WEBVTT\n\nNOTE\nnote text\n00:00.000 --> 00:01.000\ntext',
			cues: ['text'],
		},
		{
			name: 'parses a file with only CR line breaks',
			input: 'WEBVTT\r\rREGION\rid:foo\r\r00:00.000 --> 00:01.000\rtext\r',
			cues: ['text'],
			regions: ['foo'],
		},
		{
			name: 'reports a bad signature for empty input',
			input: '',
			errors: ['Malformed WebVTT signature.'],
		},
	]

	for (const { name, input, cues = [], regions = [], styles = [], errors = [] } of cases) {
		it(name, async () => {
			const result = await parseWebVtt(input, { useDomTypes: false })

			assert.deepStrictEqual(
				result.cues.map(cue => cue.text),
				cues,
			)
			assert.deepStrictEqual(
				result.regions.map(region => region.id),
				regions,
			)
			assert.deepStrictEqual(result.styles, styles)
			assert.deepStrictEqual(
				result.errors.map(error => error.message),
				errors,
			)
		})
	}
})

describe('parseWebVtt repeated settings', () => {
	const parseCueSettings = async (settings: string) => {
		const { cues } = await parseWebVtt(`WEBVTT\n\n00:00.000 --> 00:01.000 ${settings}\ntext\n`, {
			useDomTypes: false,
		})
		return cues[0]
	}

	it('uses the last value of a region setting', async () => {
		const { cues, regions } = await parseWebVtt(
			'WEBVTT\n\nREGION\nid:foo\nid:bar\nlines:1\n\nREGION\nid:bar id:foo\nlines:2\n\n' +
				'00:00.000 --> 00:01.000 region:foo\na\n\n00:00.000 --> 00:01.000 region:bar\nb\n',
			{ useDomTypes: false },
		)

		assert.deepStrictEqual(
			regions.map(region => [region.id, region.lines]),
			[
				['bar', 1],
				['foo', 2],
			],
		)
		assert.strictEqual(cues[0].region?.lines, 2)
		assert.strictEqual(cues[1].region?.lines, 1)
	})

	it('uses the last valid value of a region anchor setting', async () => {
		const { regions } = await parseWebVtt(
			'WEBVTT\n\nREGION\nregionanchor:10%,20% regionanchor:30%,40% regionanchor:nope\n' +
				'viewportanchor:50%,60% viewportanchor:70%\n\n',
			{ useDomTypes: false },
		)

		assert.deepStrictEqual([regions[0].regionAnchorX, regions[0].regionAnchorY], [30, 40])
		assert.deepStrictEqual([regions[0].viewportAnchorX, regions[0].viewportAnchorY], [50, 60])
	})

	it('uses the last valid value of the cue region setting', async () => {
		const { cues } = await parseWebVtt(
			'WEBVTT\n\nREGION\nid:foo\n\nREGION\nid:bar\n\n' +
				'00:00.000 --> 00:01.000 region:foo region:bar\na\n\n' +
				'00:00.000 --> 00:01.000 region:foo region:nope\nb\n',
			{ useDomTypes: false },
		)

		assert.strictEqual(cues[0].region?.id, 'bar')
		assert.strictEqual(cues[1].region?.id, 'foo')
	})

	it('uses the last valid value of the vertical setting', async () => {
		assert.strictEqual((await parseCueSettings('vertical:rl vertical:lr')).vertical, 'lr')
		assert.strictEqual((await parseCueSettings('vertical:rl vertical:nope')).vertical, 'rl')
	})

	it('uses the last value of a cue setting', async () => {
		const cue = await parseCueSettings('align:start align:end size:50% size:60%')

		assert.strictEqual(cue.align, 'end')
		assert.strictEqual(cue.size, 60)
	})

	it('sets the snap-to-lines flag from the last line setting', async () => {
		const cue = await parseCueSettings('line:10% line:5')

		assert.strictEqual(cue.line, 5)
		assert.strictEqual(cue.snapToLines, true)
	})

	it('ignores a line setting with no digit', async () => {
		const cue = await parseCueSettings('line:5 line:auto')

		assert.strictEqual(cue.line, 5)
	})

	it('keeps the line alignment if a later line setting is invalid', async () => {
		const cue = await parseCueSettings('line:5,center line:auto,end')

		assert.strictEqual(cue.line, 5)
		assert.strictEqual(cue.lineAlign, 'center')
	})

	it('keeps the position alignment if a later position setting is invalid', async () => {
		const cue = await parseCueSettings('position:10%,line-left position:nope,line-right')

		assert.strictEqual(cue.position, 10)
		assert.strictEqual(cue.positionAlign, 'line-left')
	})

	it('ignores a line setting with an invalid alignment', async () => {
		const cue = await parseCueSettings('line:5,foo')

		assert.strictEqual(cue.line, 'auto')
	})

	it('splits a line setting at the first comma', async () => {
		const cue = await parseCueSettings('line:5,center,end')

		assert.strictEqual(cue.line, 'auto')
	})

	it('ignores a position setting with the alignment auto', async () => {
		const cue = await parseCueSettings('position:10%,auto')

		assert.strictEqual(cue.position, 'auto')
	})

	it('keeps the position alignment if the last position setting has none', async () => {
		const cue = await parseCueSettings('position:10%,line-left position:20%')

		assert.strictEqual(cue.position, 20)
		assert.strictEqual(cue.positionAlign, 'line-left')
	})
})

describe('parseWebVtt cue text', () => {
	it('replaces a paragraph separator with a line break', async () => {
		const { cues } = await parseWebVtt('WEBVTT\n\n00:00.000 --> 00:01.000\na b\n', {
			useDomTypes: false,
		})

		assert.strictEqual(cues[0].text, 'a\nb')
	})

	it('keeps the text u2029', async () => {
		const { cues } = await parseWebVtt('WEBVTT\n\n00:00.000 --> 00:01.000\nau2029b\n', {
			useDomTypes: false,
		})

		assert.strictEqual(cues[0].text, 'au2029b')
	})
})

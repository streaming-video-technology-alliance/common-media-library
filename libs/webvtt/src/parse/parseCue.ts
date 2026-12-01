import type { WebVttCue } from '../WebVttCue.ts'
import { WebVttParsingError } from '../WebVttParsingError.ts'
import type { WebVttRegion } from '../WebVttRegion.ts'
import { parseOptions } from './parseOptions.ts'
import { parseTimeStamp } from './parseTimestamp.ts'
import { Settings } from './Settings.ts'

const BAD_TIMESTAMP = 'Malformed time stamp.'
const LINE_ALIGN = ['start', 'center', 'end']
const POSITION_ALIGN = ['line-left', 'center', 'line-right']

// Split a value at the first comma, as the WebVTT cue settings parsing rules require.
function splitAtComma(value: string): [string, string | null] {
	const comma = value.indexOf(',')
	return comma === -1 ? [value, null] : [value.slice(0, comma), value.slice(comma + 1)]
}

export function parseCue(input: string, cue: WebVttCue, regionList: WebVttRegion[]): void {
	// Remember the original input if we need to throw an error.
	const oInput = input
	// 4.1 WebVTT timestamp
	function consumeTimeStamp() {
		const ts = parseTimeStamp(input)
		if (ts === null) {
			throw new WebVttParsingError(BAD_TIMESTAMP + oInput)
		}
		// Remove time stamp from input.
		input = input.replace(/^[^\sa-zA-Z-]+/, '')
		return ts
	}

	// 4.4.2 WebVTT cue settings
	function consumeCueSettings(input: string, cue: WebVttCue): void {
		const settings = new Settings()

		parseOptions(
			input,
			function (k, v) {
				switch (k) {
					case 'region': {
						// Find the last region we parsed with the same region id.
						for (let i = regionList.length - 1; i >= 0; i--) {
							if (regionList[i].id === v) {
								settings.set(k, regionList[i])
								break
							}
						}
						break
					}
					case 'vertical': {
						settings.alt(k, v, ['rl', 'lr'])
						break
					}
					case 'line': {
						const [linePos, lineAlign] = splitAtComma(v)
						if (lineAlign !== null && !LINE_ALIGN.includes(lineAlign)) {
							break
						}
						if (settings.integer(k, linePos)) {
							settings.set('snapToLines', true)
						} else if (settings.percent(k, linePos)) {
							settings.set('snapToLines', false)
						} else {
							break
						}
						if (lineAlign !== null) {
							settings.set('lineAlign', lineAlign)
						}
						break
					}
					case 'position': {
						const [colPos, colAlign] = splitAtComma(v)
						if (colAlign !== null && !POSITION_ALIGN.includes(colAlign)) {
							break
						}
						if (!settings.percent(k, colPos)) {
							break
						}
						if (colAlign !== null) {
							settings.set('positionAlign', colAlign)
						}
						break
					}
					case 'size': {
						settings.percent(k, v)
						break
					}
					case 'align': {
						settings.alt(k, v, ['start', 'center', 'end', 'left', 'right'])
						break
					}
				}
			},
			/:/,
			/\s/,
		)

		// Apply default values for any missing fields.
		cue.region = settings.get('region', null)
		cue.vertical = settings.get('vertical', '')
		try {
			cue.line = settings.get('line', 'auto')
		} catch (e) {
			// eslint-ignore-line
		}
		cue.lineAlign = settings.get('lineAlign', 'start')
		cue.snapToLines = settings.get('snapToLines', true)
		cue.size = settings.get('size', 100)
		// Safari still uses the old middle value and won't accept center
		try {
			cue.align = settings.get('align', 'center')
		} catch (e) {
			cue.align = settings.get('align', 'middle' as AlignSetting)
		}
		try {
			cue.position = settings.get('position', 'auto')
		} catch (e) {
			const positions = {
				start: 0,
				left: 0,
				center: 50,
				middle: 50,
				end: 100,
				right: 100,
			}

			cue.position = settings.get('position', positions[cue.align])
		}

		cue.positionAlign = settings.get('positionAlign', 'auto')
	}

	function skipWhitespace() {
		input = input.replace(/^\s+/, '')
	}

	// 4.1 WebVTT cue timings.
	skipWhitespace()
	cue.startTime = consumeTimeStamp() // (1) collect cue start time
	skipWhitespace()
	if (input.substr(0, 3) !== '-->') {
		// (3) next characters must match "-->"
		throw new WebVttParsingError(BAD_TIMESTAMP + " (time stamps must be separated by '-->'): ")
	}
	input = input.substr(3)
	skipWhitespace()
	cue.endTime = consumeTimeStamp() // (5) collect cue end time

	// 4.1 WebVTT cue settings list.
	skipWhitespace()
	consumeCueSettings(input, cue)
}

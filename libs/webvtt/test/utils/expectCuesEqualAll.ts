import type { WebVttParsingError } from '@svta/cml-webvtt'
import { parseWebVtt } from '@svta/cml-webvtt'
import { deepEqual } from 'node:assert'
import { readFile } from 'node:fs/promises'
import path from 'node:path'
import { options } from './options.ts'

const PACKAGE_ROOT = path.resolve(import.meta.dirname, '..', '..')

type ExpectedJson = {
	cues?: unknown[]
	regions?: unknown[]
	styles?: unknown[]
	errors?: unknown[]
}

export async function expectCuesEqualAll(
	vttFile: string,
	jsonFile: string,
	message?: string,
): Promise<void> {
	const [vttText, json] = await Promise.all([
		readFile(path.resolve(PACKAGE_ROOT, vttFile), 'utf-8'),
		readFile(path.resolve(PACKAGE_ROOT, jsonFile), 'utf-8').then(
			text => JSON.parse(text) as ExpectedJson,
		),
	])

	const { cues, regions, styles, errors } = await parseWebVtt(vttText, options)

	deepEqual(
		[cues.length, regions.length, styles.length, errors.length],
		[
			json.cues?.length ?? 0,
			json.regions?.length ?? 0,
			json.styles?.length ?? 0,
			json.errors?.length ?? 0,
		],
		message ?? `counts of cues, regions, styles, and errors in ${vttFile}`,
	)

	for (let i = 0; i < cues.length; i++) {
		deepEqual(cues[i], json.cues?.[i], message)
	}

	for (let i = 0; i < regions.length; i++) {
		deepEqual(regions[i], json.regions?.[i], message)
	}

	for (let i = 0; i < styles.length; i++) {
		deepEqual(styles[i], json.styles?.[i], message)
	}

	const messages = errors.map((error: WebVttParsingError) => error.toString())
	for (let i = 0; i < errors.length; i++) {
		deepEqual(messages[i], json.errors?.[i], message)
	}

	// deepEqual(cues, json, message);
}

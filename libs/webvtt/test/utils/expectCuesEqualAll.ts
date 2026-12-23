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

	deepEqual(cues, json.cues ?? [], message)
	deepEqual(regions, json.regions ?? [], message)
	deepEqual(styles, json.styles ?? [], message)
	deepEqual(
		errors.map((error: WebVttParsingError) => error.toString()),
		json.errors ?? [],
		message,
	)
}

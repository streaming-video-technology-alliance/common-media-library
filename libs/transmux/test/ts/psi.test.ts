import { deepEqual, equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { createPsiSectionState } from '../../src/ts/createPsiSectionState.ts'
import { readPat } from '../../src/ts/readPat.ts'
import { readPmt } from '../../src/ts/readPmt.ts'
import { readPsiSections } from '../../src/ts/readPsiSections.ts'
import { buildPat, buildPmt, buildSection, concat, withPointer } from './tsBytes.ts'

function read(payloads: [Uint8Array, boolean][]): Uint8Array[] {
	const state = createPsiSectionState()
	const sections: Uint8Array[] = []
	for (const [payload, unitStart] of payloads) {
		readPsiSections(state, payload, 0, payload.length, unitStart, section => sections.push(section))
	}
	return sections
}

describe('readPsiSections', () => {
	it('returns a section inside one payload as a view', () => {
		const pat = buildPat([[1, 0x1000]])
		const payload = concat([withPointer(pat), new Uint8Array(20).fill(0xff)])
		const sections = read([[payload, true]])
		equal(sections.length, 1)
		equal(sections[0]?.buffer, payload.buffer)
		deepEqual(Array.from(sections[0]), Array.from(pat))
	})

	it('joins a section that spans two payloads', () => {
		const pmt = buildPmt([
			{ streamType: 0x1b, pid: 0x100, descriptors: new Array<number>(200).fill(1) },
		])
		const payload = withPointer(pmt)
		const sections = read([
			[payload.subarray(0, 184), true],
			[payload.subarray(184), false],
		])
		deepEqual(Array.from(sections[0]), Array.from(pmt))
	})

	it('completes the section in progress with the bytes before the pointer_field target', () => {
		const first = buildPat([[1, 0x1000]])
		const second = buildPat([[2, 0x1001]])
		const tail = first.subarray(10)
		const payload = concat([new Uint8Array([tail.length]), tail, second])
		const sections = read([
			[withPointer(first).subarray(0, 11), true],
			[payload, true],
		])
		equal(sections.length, 2)
		deepEqual(Array.from(sections[0]), Array.from(first))
		deepEqual(Array.from(sections[1]), Array.from(second))
	})

	it('reads no bytes before the first payload_unit_start_indicator', () => {
		equal(read([[buildPat([[1, 0x1000]]), false]]).length, 0)
	})
})

describe('readPat', () => {
	it('returns the PID of the first program and skips program 0', () => {
		equal(
			readPat(
				buildPat([
					[0, 0x10],
					[1, 0x1000],
					[2, 0x1001],
				]),
			),
			0x1000,
		)
	})

	it('returns undefined for another table_id, a section that is not current, or no program', () => {
		equal(readPat(buildSection(0x02, [0, 1, 0xe1, 0])), undefined)
		equal(readPat(buildSection(0x00, [0, 1, 0xe1, 0], false)), undefined)
		equal(readPat(buildPat([[0, 0x10]])), undefined)
	})
})

describe('readPmt', () => {
	it('returns the PID, the stream_type, and the descriptors of each stream', () => {
		const streams = readPmt(
			buildPmt([
				{ streamType: 0x1b, pid: 0x100 },
				{ streamType: 0x0f, pid: 0x101, descriptors: [0x0a, 0x04, 0x65, 0x6e, 0x67, 0x00] },
				{ streamType: 0x15, pid: 0x102 },
			]),
		)
		deepEqual(
			streams?.map(stream => [stream.pid, stream.streamType, Array.from(stream.descriptors)]),
			[
				[0x100, 0x1b, []],
				[0x101, 0x0f, [0x0a, 0x04, 0x65, 0x6e, 0x67, 0x00]],
				[0x102, 0x15, []],
			],
		)
	})

	it('returns undefined for another table_id or a section that is not current', () => {
		equal(
			readPmt(
				buildPat([
					[1, 0x1000],
					[2, 0x1001],
				]),
			),
			undefined,
		)
		equal(readPmt(buildPmt([{ streamType: 0x1b, pid: 0x100 }], false)), undefined)
	})

	it('returns undefined for a stream entry with an ES_info_length that passes the end of the section', () => {
		const section = buildPmt([
			{ streamType: 0x1b, pid: 0x100 },
			{ streamType: 0x0f, pid: 0x101 },
		])
		section[12 + 5 + 4] = 0x40
		equal(readPmt(section), undefined)

		// The descriptors can end at the CRC_32.
		const exact = buildPmt([
			{ streamType: 0x1b, pid: 0x100 },
			{ streamType: 0x0f, pid: 0x101, descriptors: [0x0a, 0x04, 0x65, 0x6e, 0x67, 0x00] },
		])
		equal(readPmt(exact)?.length, 2)
		exact[12 + 5 + 4] = 7
		equal(readPmt(exact), undefined)
	})

	it('returns undefined for a stream entry with fewer than 5 bytes before the CRC_32', () => {
		const section = buildPmt([
			{ streamType: 0x1b, pid: 0x100 },
			{ streamType: 0x0f, pid: 0x101 },
		])
		// The section_length loses 2 bytes, so the second entry has 3 bytes.
		section[2] -= 2
		equal(readPmt(section), undefined)
	})

	it('returns an empty list for a section with no stream entry', () => {
		deepEqual(readPmt(buildPmt([])), [])
	})
})

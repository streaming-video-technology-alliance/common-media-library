import { deepEqual, equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import { createPsiSectionState } from '../../src/ts/createPsiSectionState.ts'
import { readPat } from '../../src/ts/readPat.ts'
import { readPmt } from '../../src/ts/readPmt.ts'
import { readPsiSectionEnd } from '../../src/ts/readPsiSectionEnd.ts'
import { readPsiSections } from '../../src/ts/readPsiSections.ts'
import { isCrc32Valid } from '../../src/ts/isCrc32Valid.ts'
import {
	buildPat,
	buildPmt,
	buildSection,
	concat,
	crc32,
	withPointer,
	writeCrc32,
} from './tsBytes.ts'

function toArray(bytes: Uint8Array): number[] {
	return Array.from(bytes)
}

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

	it('reads each section that starts in a payload', () => {
		const list = [
			buildPat([[1, 0x1000]]),
			buildPat([[2, 0x1001]], { sectionNumber: 1 }),
			buildPat([[3, 0x1002]], { sectionNumber: 2 }),
		]
		const payload = concat([new Uint8Array(1), ...list])
		const sections = read([[payload, true]])

		deepEqual(sections.map(toArray), list.map(toArray))
		equal(sections[2]?.buffer, payload.buffer)
	})

	it('ends the read of a payload at a stuffing byte 0xFF', () => {
		const first = buildPat([[1, 0x1000]])
		const payload = concat([withPointer(first), new Uint8Array([0xff]), buildPat([[2, 0x1001]])])

		deepEqual(read([[payload, true]]).map(toArray), [toArray(first)])
	})

	it('joins a section that starts after another section and ends in the next payload', () => {
		const first = buildPat([[1, 0x1000]])
		const second = buildPmt([
			{ streamType: 0x1b, pid: 0x100, descriptors: new Array<number>(200).fill(1) },
		])
		const payload = concat([withPointer(first), second])
		const sections = read([
			[payload.subarray(0, 184), true],
			[payload.subarray(184), false],
		])

		deepEqual(sections.map(toArray), [toArray(first), toArray(second)])
	})

	it('keeps a section header of fewer than 3 bytes at the end of a payload for the next payload', () => {
		const first = buildPat([[1, 0x1000]])
		const second = buildPat([[2, 0x1001]], { sectionNumber: 1 })
		const payload = concat([withPointer(first), second])
		const cut = 1 + first.length + 2
		const sections = read([
			[payload.subarray(0, cut), true],
			[payload.subarray(cut), false],
		])

		deepEqual(sections.map(toArray), [toArray(first), toArray(second)])
	})
})

describe('readPsiSectionEnd', () => {
	it('returns the offset of the CRC_32', () => {
		const section = buildPat([[1, 0x1000]])
		equal(readPsiSectionEnd(section, 0x00, 12), section.length - 4)
	})

	it('returns -1 for another table_id, a section that is not current, or a section with fewer bytes than the smallest section', () => {
		const section = buildPat([[1, 0x1000]])
		equal(readPsiSectionEnd(section, 0x02, 12), -1)
		equal(readPsiSectionEnd(buildSection(0x00, [0, 1, 0xe1, 0], false), 0x00, 12), -1)
		equal(readPsiSectionEnd(section, 0x00, 17), -1)
	})

	it('returns -1 for a section_syntax_indicator of 0', () => {
		const section = buildPat([[1, 0x1000]])
		section[1] &= 0x7f
		equal(readPsiSectionEnd(writeCrc32(section), 0x00, 12), -1)
	})

	it('returns -1 for a section with a wrong CRC_32', () => {
		const section = buildPat([[1, 0x1000]])
		// Each bit of the section, with the bits of the CRC_32.
		for (let bit = 0; bit < section.length * 8; bit++) {
			const changed = section.slice()
			changed[bit >> 3] ^= 0x80 >> (bit & 7)
			equal(readPsiSectionEnd(changed, changed[0], 12), -1)
		}
		equal(readPsiSectionEnd(section.fill(0, section.length - 4), 0x00, 12), -1)
	})

	it('returns -1 for a section_length above 1021', () => {
		const largest = buildSection(0x00, new Array<number>(1021 - 9).fill(0))
		equal(largest.length, 1024)
		equal(readPsiSectionEnd(largest, 0x00, 12), 1020)
		equal(readPsiSectionEnd(buildSection(0x00, new Array<number>(1022 - 9).fill(0)), 0x00, 12), -1)
	})

	it('returns -1 for a section_length whose first two bits are not 00', () => {
		for (const bit of [0x08, 0x04]) {
			const section = buildPat([[1, 0x1000]])
			section[1] |= bit
			equal(readPsiSectionEnd(writeCrc32(section), 0x00, 12), -1)
		}
	})
})

describe('isCrc32Valid', () => {
	const text = (value: string): number[] => Array.from(value, character => character.charCodeAt(0))

	it('returns true for the bytes 123456789 and their CRC_32 0x0376e6e7', () => {
		const bytes = new Uint8Array([...text('123456789'), 0x03, 0x76, 0xe6, 0xe7])
		equal(isCrc32Valid(bytes, bytes.length), true)
		equal(crc32(bytes.subarray(0, 9)), 0x0376e6e7)
		equal(crc32(bytes), 0)
	})

	it('reads the bytes before `end` only', () => {
		const section = buildPat([[1, 0x1000]])
		const bytes = concat([section, new Uint8Array([1, 2, 3])])
		equal(isCrc32Valid(bytes, section.length), true)
		equal(isCrc32Valid(bytes, bytes.length), false)
	})

	it('returns false for a section with one other bit', () => {
		const section = buildPmt([{ streamType: 0x1b, pid: 0x100 }])
		equal(isCrc32Valid(section, section.length), true)
		for (let bit = 0; bit < section.length * 8; bit++) {
			const changed = section.slice()
			changed[bit >> 3] ^= 0x80 >> (bit & 7)
			equal(isCrc32Valid(changed, changed.length), false)
		}
	})
})

describe('readPat', () => {
	it('returns the first program of the section and skips program 0', () => {
		deepEqual(
			readPat(
				buildPat([
					[0, 0x10],
					[1, 0x1000],
					[2, 0x1001],
				]),
			),
			{ version: 0, sectionNumber: 0, lastSectionNumber: 0, programNumber: 1, pid: 0x1000 },
		)
	})

	it('returns the version_number, the section_number, and the last_section_number', () => {
		const fields = { version: 21, sectionNumber: 3, lastSectionNumber: 5 }
		deepEqual(readPat(buildPat([[7, 0x1234]], fields)), {
			version: 21,
			sectionNumber: 3,
			lastSectionNumber: 5,
			programNumber: 7,
			pid: 0x1234,
		})
	})

	it('returns the PID -1 for a section with no program', () => {
		const empty = { version: 0, sectionNumber: 0, lastSectionNumber: 0, programNumber: 0, pid: -1 }
		deepEqual(readPat(buildPat([[0, 0x10]])), empty)
		deepEqual(readPat(buildPat([])), empty)
	})

	it('returns undefined for another table_id or a section that is not current', () => {
		equal(readPat(buildSection(0x02, [0, 1, 0xe1, 0])), undefined)
		equal(readPat(buildSection(0x00, [0, 1, 0xe1, 0], false)), undefined)
	})

	it('returns undefined for a section_syntax_indicator of 0', () => {
		const section = buildPat([[1, 0x1000]])
		section[1] &= 0x7f
		equal(readPat(writeCrc32(section)), undefined)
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
			1,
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
				1,
			),
			undefined,
		)
		equal(readPmt(buildPmt([{ streamType: 0x1b, pid: 0x100 }], false), 1), undefined)
	})

	it('returns undefined for a section with another program_number', () => {
		const section = buildPmt([{ streamType: 0x1b, pid: 0x100 }], true, { id: 0x1234 })
		equal(readPmt(section, 1), undefined)
		equal(readPmt(section, 0x1234)?.length, 1)
	})

	it('returns undefined for a program_info_length that passes the end of the section', () => {
		const section = buildPmt([{ streamType: 0x1b, pid: 0x100 }])
		// The stream entry has 5 bytes before the CRC_32. With a length of 5, those bytes are program descriptors.
		section[11] = 5
		deepEqual(readPmt(writeCrc32(section), 1), [])
		section[11] = 6
		equal(readPmt(writeCrc32(section), 1), undefined)
	})

	it('returns undefined for a length field whose first two bits are not 00', () => {
		const section = buildPmt([{ streamType: 0x1b, pid: 0x100 }])
		// The section_length, the program_info_length, and the ES_info_length.
		for (const offset of [1, 10, 15]) {
			for (const bit of [0x08, 0x04]) {
				const changed = section.slice()
				changed[offset] |= bit
				equal(readPmt(writeCrc32(changed), 1), undefined)
			}
		}
		equal(readPmt(section, 1)?.length, 1)
	})

	it('returns undefined for a stream entry with an ES_info_length that passes the end of the section', () => {
		const section = buildPmt([
			{ streamType: 0x1b, pid: 0x100 },
			{ streamType: 0x0f, pid: 0x101 },
		])
		section[12 + 5 + 4] = 0x40
		equal(readPmt(writeCrc32(section), 1), undefined)

		// The descriptors can end at the CRC_32.
		const exact = buildPmt([
			{ streamType: 0x1b, pid: 0x100 },
			{ streamType: 0x0f, pid: 0x101, descriptors: [0x0a, 0x04, 0x65, 0x6e, 0x67, 0x00] },
		])
		equal(readPmt(exact, 1)?.length, 2)
		exact[12 + 5 + 4] = 7
		equal(readPmt(writeCrc32(exact), 1), undefined)
	})

	it('returns undefined for a stream entry with fewer than 5 bytes before the CRC_32', () => {
		const section = buildPmt([
			{ streamType: 0x1b, pid: 0x100 },
			{ streamType: 0x0f, pid: 0x101 },
		])
		// The section_length loses 2 bytes, so the second entry has 3 bytes.
		section[2] -= 2
		equal(readPmt(writeCrc32(section), 1), undefined)
	})

	it('returns an empty list for a section with no stream entry', () => {
		deepEqual(readPmt(buildPmt([]), 1), [])
	})
})

import { equal, ok } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import type { AvcSps } from '../../src/avc/AvcSps.ts'
import { readAvcSps } from '../../src/avc/readAvcSps.ts'
import {
	addEmulationPrevention,
	createBitWriter,
	toRbsp,
	writeSe,
	writeU,
	writeUe,
} from './bitWriter.ts'
import { buildSps, type SpsFields } from './buildSps.ts'

function checkSps(actual: AvcSps | undefined, expected: AvcSps): void {
	ok(actual)
	equal(actual.profileIdc, expected.profileIdc)
	equal(actual.constraintSetFlags, expected.constraintSetFlags)
	equal(actual.levelIdc, expected.levelIdc)
	equal(actual.seqParameterSetId, expected.seqParameterSetId)
	equal(actual.chromaFormatIdc, expected.chromaFormatIdc)
	equal(actual.bitDepthLumaMinus8, expected.bitDepthLumaMinus8)
	equal(actual.bitDepthChromaMinus8, expected.bitDepthChromaMinus8)
	equal(actual.width, expected.width)
	equal(actual.height, expected.height)
	equal(actual.hSpacing, expected.hSpacing)
	equal(actual.vSpacing, expected.vSpacing)
}

const HIGH_1080: SpsFields = {
	profileIdc: 100,
	levelIdc: 40,
	chromaFormatIdc: 1,
	picWidthInMbsMinus1: 119,
	picHeightInMapUnitsMinus1: 67,
	crop: [0, 0, 0, 4],
}

describe('readAvcSps', () => {
	it('reads a Baseline SPS of 1280x720', () => {
		const sps = buildSps({
			profileIdc: 66,
			constraintSetFlags: 0xc0,
			levelIdc: 31,
			picWidthInMbsMinus1: 79,
			picHeightInMapUnitsMinus1: 44,
		})
		checkSps(readAvcSps(sps), {
			profileIdc: 66,
			constraintSetFlags: 0xc0,
			levelIdc: 31,
			seqParameterSetId: 0,
			chromaFormatIdc: 1,
			bitDepthLumaMinus8: 0,
			bitDepthChromaMinus8: 0,
			width: 1280,
			height: 720,
			hSpacing: undefined,
			vSpacing: undefined,
		})
	})

	it('reads a Main SPS of 640x360 with picture order count type 1', () => {
		const sps = buildSps({
			profileIdc: 77,
			constraintSetFlags: 0x40,
			levelIdc: 30,
			seqParameterSetId: 3,
			picOrderCntType: 1,
			offsetsForRefFrame: [2, -5, 0],
			picWidthInMbsMinus1: 39,
			picHeightInMapUnitsMinus1: 22,
			crop: [0, 0, 0, 4],
		})
		checkSps(readAvcSps(sps), {
			profileIdc: 77,
			constraintSetFlags: 0x40,
			levelIdc: 30,
			seqParameterSetId: 3,
			chromaFormatIdc: 1,
			bitDepthLumaMinus8: 0,
			bitDepthChromaMinus8: 0,
			width: 640,
			height: 360,
			hSpacing: undefined,
			vSpacing: undefined,
		})
	})

	it('reads a High SPS of 1920x1080 coded as 1920x1088', () => {
		checkSps(readAvcSps(buildSps(HIGH_1080)), {
			profileIdc: 100,
			constraintSetFlags: 0,
			levelIdc: 40,
			seqParameterSetId: 0,
			chromaFormatIdc: 1,
			bitDepthLumaMinus8: 0,
			bitDepthChromaMinus8: 0,
			width: 1920,
			height: 1080,
			hSpacing: undefined,
			vSpacing: undefined,
		})
	})

	it('skips the scaling lists of a High SPS', () => {
		const sps = buildSps({
			...HIGH_1080,
			// List 0 ends at its first delta (nextScale 0). List 6 has 64 values.
			// List 1 ends at its third delta, which makes nextScale 0.
			scalingLists: [
				[-8],
				[5, 3, -16],
				undefined,
				undefined,
				undefined,
				undefined,
				new Array<number>(64).fill(1),
				undefined,
			],
		})
		checkSps(readAvcSps(sps), {
			profileIdc: 100,
			constraintSetFlags: 0,
			levelIdc: 40,
			seqParameterSetId: 0,
			chromaFormatIdc: 1,
			bitDepthLumaMinus8: 0,
			bitDepthChromaMinus8: 0,
			width: 1920,
			height: 1080,
			hSpacing: undefined,
			vSpacing: undefined,
		})
	})

	it('reads a High 4:2:2 10-bit SPS with interlaced crop units', () => {
		const sps = buildSps({
			profileIdc: 122,
			levelIdc: 41,
			seqParameterSetId: 1,
			chromaFormatIdc: 2,
			bitDepthLumaMinus8: 2,
			bitDepthChromaMinus8: 2,
			picWidthInMbsMinus1: 119,
			picHeightInMapUnitsMinus1: 33,
			frameMbsOnlyFlag: 0,
			// CropUnitX is 2 and CropUnitY is 2 for 4:2:2 fields.
			crop: [1, 1, 0, 4],
		})
		checkSps(readAvcSps(sps), {
			profileIdc: 122,
			constraintSetFlags: 0,
			levelIdc: 41,
			seqParameterSetId: 1,
			chromaFormatIdc: 2,
			bitDepthLumaMinus8: 2,
			bitDepthChromaMinus8: 2,
			width: 1916,
			height: 1080,
			hSpacing: undefined,
			vSpacing: undefined,
		})
	})

	it('reads a 4:4:4 SPS with 12 scaling lists and separate colour planes', () => {
		const lists = new Array<number[] | undefined>(12).fill(undefined)
		lists[11] = [-8]
		const sps = buildSps({
			profileIdc: 244,
			levelIdc: 40,
			chromaFormatIdc: 3,
			separateColourPlaneFlag: 1,
			bitDepthLumaMinus8: 6,
			bitDepthChromaMinus8: 6,
			scalingLists: lists,
			picWidthInMbsMinus1: 79,
			picHeightInMapUnitsMinus1: 44,
			// ChromaArrayType is 0: CropUnitX is 1 and CropUnitY is 1.
			crop: [3, 1, 2, 2],
		})
		checkSps(readAvcSps(sps), {
			profileIdc: 244,
			constraintSetFlags: 0,
			levelIdc: 40,
			seqParameterSetId: 0,
			chromaFormatIdc: 3,
			bitDepthLumaMinus8: 6,
			bitDepthChromaMinus8: 6,
			width: 1276,
			height: 716,
			hSpacing: undefined,
			vSpacing: undefined,
		})
	})

	it('reads a monochrome SPS', () => {
		const sps = buildSps({
			profileIdc: 100,
			levelIdc: 30,
			chromaFormatIdc: 0,
			picWidthInMbsMinus1: 39,
			picHeightInMapUnitsMinus1: 22,
			crop: [0, 0, 0, 8],
		})
		const result = readAvcSps(sps)
		equal(result?.chromaFormatIdc, 0)
		equal(result?.height, 360)
	})

	it('removes emulation prevention bytes and reads values above 2^31', () => {
		const sps = buildSps({
			profileIdc: 66,
			levelIdc: 0,
			picWidthInMbsMinus1: 4294967294,
			picHeightInMapUnitsMinus1: 0,
		})
		ok(hasEmulationPrevention(sps))
		const result = readAvcSps(sps)
		equal(result?.levelIdc, 0)
		equal(result?.width, 4294967295 * 16)
		equal(result?.height, 16)
	})

	it('returns undefined for a truncated SPS', () => {
		const sps = buildSps(HIGH_1080)
		for (let length = 0; length < sps.length - 1; length++) {
			equal(readAvcSps(sps.subarray(0, length)), undefined, `length ${length}`)
		}
	})

	it('returns undefined for a NAL unit that is not an SPS', () => {
		const sps = buildSps(HIGH_1080)
		sps[0] = 0x68
		equal(readAvcSps(sps), undefined)
	})

	it('returns undefined for an Exp-Golomb code with more than 31 leading zero bits', () => {
		const writer = createBitWriter()
		writeU(writer, 0x67, 8)
		writeU(writer, 66, 8)
		writeU(writer, 0, 8)
		writeU(writer, 30, 8)
		writeU(writer, 0, 32)
		writeU(writer, 1, 1)
		writeU(writer, 0, 40)
		equal(readAvcSps(addEmulationPrevention(toRbsp(writer))), undefined)
	})

	it('returns undefined for an invalid value', () => {
		equal(readAvcSps(buildSps({ ...HIGH_1080, chromaFormatIdc: 4 })), undefined)
		equal(readAvcSps(buildSps({ ...HIGH_1080, bitDepthLumaMinus8: 7 })), undefined)
		equal(readAvcSps(buildSps({ ...HIGH_1080, bitDepthChromaMinus8: 7 })), undefined)
		equal(readAvcSps(buildSps({ ...HIGH_1080, picOrderCntType: 3 })), undefined)
		equal(readAvcSps(buildSps({ ...HIGH_1080, crop: [480, 480, 0, 0] })), undefined)
		equal(readAvcSps(buildSps({ ...HIGH_1080, crop: [0, 0, 272, 272] })), undefined)
	})

	it('returns undefined when a long picture order count cycle runs past the end', () => {
		const writer = createBitWriter()
		writeU(writer, 0x67, 8)
		writeU(writer, 66, 8)
		writeU(writer, 0, 8)
		writeU(writer, 30, 8)
		writeUe(writer, 0) // seq_parameter_set_id
		writeUe(writer, 0) // log2_max_frame_num_minus4
		writeUe(writer, 1) // pic_order_cnt_type
		writeU(writer, 0, 1)
		writeSe(writer, 0)
		writeSe(writer, 0)
		writeUe(writer, 4294967294) // num_ref_frames_in_pic_order_cnt_cycle
		writeSe(writer, 0)
		equal(readAvcSps(addEmulationPrevention(toRbsp(writer))), undefined)
	})

	it('reads no aspect ratio from an SPS with no VUI parameters or with no aspect ratio', () => {
		equal(readAvcSps(buildSps(HIGH_1080))?.hSpacing, undefined)
		equal(readAvcSps(buildSps({ ...HIGH_1080, vui: {} }))?.hSpacing, undefined)
		equal(readAvcSps(buildSps({ ...HIGH_1080, vui: {} }))?.vSpacing, undefined)
	})

	it('reads each aspect_ratio_idc of Table E-1', () => {
		const table = [
			[1, 1],
			[12, 11],
			[10, 11],
			[16, 11],
			[40, 33],
			[24, 11],
			[20, 11],
			[32, 11],
			[80, 33],
			[18, 11],
			[15, 11],
			[64, 33],
			[160, 99],
			[4, 3],
			[3, 2],
			[2, 1],
		]

		table.forEach(([hSpacing, vSpacing], index) => {
			const sps = readAvcSps(buildSps({ ...HIGH_1080, vui: { aspectRatioIdc: index + 1 } }))
			equal(sps?.hSpacing, hSpacing)
			equal(sps?.vSpacing, vSpacing)
			equal(sps?.width, 1920)
		})
	})

	it('reads an Extended_SAR', () => {
		const sps = readAvcSps(
			buildSps({ ...HIGH_1080, vui: { aspectRatioIdc: 255, sarWidth: 110, sarHeight: 109 } }),
		)
		equal(sps?.hSpacing, 110)
		equal(sps?.vSpacing, 109)
	})

	it('reads no aspect ratio from an unspecified or reserved aspect_ratio_idc', () => {
		for (const aspectRatioIdc of [0, 17, 254]) {
			const sps = readAvcSps(buildSps({ ...HIGH_1080, vui: { aspectRatioIdc } }))
			ok(sps)
			equal(sps.hSpacing, undefined)
			equal(sps.vSpacing, undefined)
		}
	})

	it('reads no aspect ratio from an Extended_SAR with a width or a height of 0', () => {
		for (const [sarWidth, sarHeight] of [
			[0, 9],
			[16, 0],
		]) {
			const sps = readAvcSps(
				buildSps({ ...HIGH_1080, vui: { aspectRatioIdc: 255, sarWidth, sarHeight } }),
			)
			ok(sps)
			equal(sps.hSpacing, undefined)
			equal(sps.vSpacing, undefined)
		}
	})

	it('returns undefined for an SPS that ends inside the aspect ratio fields', () => {
		const sps = buildSps({ ...HIGH_1080, vui: { aspectRatioIdc: 255, sarWidth: 4, sarHeight: 3 } })
		equal(readAvcSps(sps.subarray(0, sps.length - 4)), undefined)
	})
})

function hasEmulationPrevention(data: Uint8Array): boolean {
	for (let i = 2; i < data.length; i++) {
		if (data[i - 2] === 0 && data[i - 1] === 0 && data[i] === 3) {
			return true
		}
	}
	return false
}

import { AVC_NAL_UNIT_TYPE_SPS } from './AvcNalUnitType.ts'
import type { AvcSps } from './AvcSps.ts'
import type { BitReader } from './BitReader.ts'
import { createBitReader } from './createBitReader.ts'
import { readBits } from './readBits.ts'
import { readSe } from './readSe.ts'
import { readUe } from './readUe.ts'
import { removeEmulationPrevention } from './removeEmulationPrevention.ts'

// The sample aspect ratios of aspect_ratio_idc 1 to 16. ITU-T H.264 (03/2010), Table E-1.
const SAR_WIDTHS = [1, 12, 10, 16, 40, 24, 20, 32, 80, 18, 15, 64, 160, 4, 3, 2]
const SAR_HEIGHTS = [1, 11, 11, 11, 33, 11, 11, 11, 33, 11, 11, 33, 99, 3, 2, 1]
const EXTENDED_SAR = 255

/**
 * Read the fields of an H.264 sequence parameter set (SPS).
 *
 * The function returns `undefined` for a NAL unit that is not an SPS, for an SPS
 * that ends before `vui_parameters_present_flag` or inside the aspect ratio fields,
 * and for an SPS with an invalid value. The invalid values are an Exp-Golomb code with more than 31 leading zero
 * bits, a `chroma_format_idc` above 3, a bit depth above 6, a `pic_order_cnt_type`
 * above 2, and a frame cropping that leaves no sample. Of the VUI parameters, the
 * function reads the sample aspect ratio only. An `aspect_ratio_idc` of 0 or of a
 * reserved value states no ratio. So does an `Extended_SAR` with a width or a height of 0.
 *
 * Source: ITU-T H.264 (03/2010), clauses 7.3.2.1.1, 7.3.2.1.1.1, 7.4.2.1.1, E.1.1, and Table E-1.
 *
 * @param nalUnit - One SPS NAL unit, with its 1-byte header and no start code.
 * @returns The fields of the SPS, or `undefined`.
 *
 * @internal
 */
export function readAvcSps(nalUnit: Uint8Array): AvcSps | undefined {
	if (nalUnit.length === 0 || (nalUnit[0] & 0x1f) !== AVC_NAL_UNIT_TYPE_SPS) {
		return undefined
	}

	const reader = createBitReader(removeEmulationPrevention(nalUnit), 8)
	const profileIdc = readBits(reader, 8)
	const constraintSetFlags = readBits(reader, 8)
	const levelIdc = readBits(reader, 8)
	const seqParameterSetId = readUe(reader)

	let chromaFormatIdc = 1
	let separateColourPlaneFlag = 0
	let bitDepthLumaMinus8 = 0
	let bitDepthChromaMinus8 = 0
	if (hasChromaFormat(profileIdc)) {
		chromaFormatIdc = readUe(reader)
		if (chromaFormatIdc > 3) {
			return undefined
		}
		if (chromaFormatIdc === 3) {
			separateColourPlaneFlag = readBits(reader, 1)
		}
		bitDepthLumaMinus8 = readUe(reader)
		bitDepthChromaMinus8 = readUe(reader)
		if (bitDepthLumaMinus8 > 6 || bitDepthChromaMinus8 > 6) {
			return undefined
		}
		readBits(reader, 1) // qpprime_y_zero_transform_bypass_flag
		if (readBits(reader, 1) === 1) {
			// seq_scaling_matrix_present_flag
			const listCount = chromaFormatIdc === 3 ? 12 : 8
			for (let i = 0; i < listCount; i++) {
				if (readBits(reader, 1) === 1) {
					skipScalingList(reader, i < 6 ? 16 : 64)
				}
			}
		}
	}

	readUe(reader) // log2_max_frame_num_minus4
	const picOrderCntType = readUe(reader)
	if (picOrderCntType === 0) {
		readUe(reader) // log2_max_pic_order_cnt_lsb_minus4
	} else if (picOrderCntType === 1) {
		readBits(reader, 1) // delta_pic_order_always_zero_flag
		readSe(reader) // offset_for_non_ref_pic
		readSe(reader) // offset_for_top_to_bottom_field
		const cycleLength = readUe(reader) // num_ref_frames_in_pic_order_cnt_cycle
		for (let i = 0; i < cycleLength && !reader.error; i++) {
			readSe(reader) // offset_for_ref_frame
		}
	} else if (picOrderCntType > 2) {
		return undefined
	}

	readUe(reader) // max_num_ref_frames
	readBits(reader, 1) // gaps_in_frame_num_value_allowed_flag
	const picWidthInMbs = readUe(reader) + 1
	const picHeightInMapUnits = readUe(reader) + 1
	const frameMbsOnlyFlag = readBits(reader, 1)
	if (frameMbsOnlyFlag === 0) {
		readBits(reader, 1) // mb_adaptive_frame_field_flag
	}
	readBits(reader, 1) // direct_8x8_inference_flag

	let cropLeft = 0
	let cropRight = 0
	let cropTop = 0
	let cropBottom = 0
	if (readBits(reader, 1) === 1) {
		// frame_cropping_flag
		cropLeft = readUe(reader)
		cropRight = readUe(reader)
		cropTop = readUe(reader)
		cropBottom = readUe(reader)
	}
	let hSpacing: number | undefined
	let vSpacing: number | undefined
	// vui_parameters_present_flag, then aspect_ratio_info_present_flag
	if (readBits(reader, 1) === 1 && readBits(reader, 1) === 1) {
		const aspectRatioIdc = readBits(reader, 8)
		if (aspectRatioIdc === EXTENDED_SAR) {
			hSpacing = readBits(reader, 16)
			vSpacing = readBits(reader, 16)
		} else if (aspectRatioIdc > 0 && aspectRatioIdc <= SAR_WIDTHS.length) {
			hSpacing = SAR_WIDTHS[aspectRatioIdc - 1]
			vSpacing = SAR_HEIGHTS[aspectRatioIdc - 1]
		}
		if (!hSpacing || !vSpacing) {
			hSpacing = undefined
			vSpacing = undefined
		}
	}
	if (reader.error) {
		return undefined
	}

	// ChromaArrayType is 0 for monochrome and for separate colour planes.
	const chromaArrayType = separateColourPlaneFlag === 1 ? 0 : chromaFormatIdc
	const fieldFactor = 2 - frameMbsOnlyFlag
	const cropUnitX = chromaArrayType === 1 || chromaArrayType === 2 ? 2 : 1
	const cropUnitY = (chromaArrayType === 1 ? 2 : 1) * fieldFactor
	const width = picWidthInMbs * 16 - cropUnitX * (cropLeft + cropRight)
	const height = fieldFactor * picHeightInMapUnits * 16 - cropUnitY * (cropTop + cropBottom)
	if (width <= 0 || height <= 0) {
		return undefined
	}

	return {
		profileIdc,
		constraintSetFlags,
		levelIdc,
		seqParameterSetId,
		chromaFormatIdc,
		bitDepthLumaMinus8,
		bitDepthChromaMinus8,
		width,
		height,
		hSpacing,
		vSpacing,
	}
}

/**
 * The profiles with `chroma_format_idc` and the fields after it. ITU-T H.264
 * (03/2010) lists 100, 110, 122, 244, 44, 83, 86, 118, and 128. FFmpeg adds 138.
 * ITU-T H.264 (03/2005) lists 144.
 */
function hasChromaFormat(profileIdc: number): boolean {
	switch (profileIdc) {
		case 100:
		case 110:
		case 122:
		case 244:
		case 44:
		case 83:
		case 86:
		case 118:
		case 128:
		case 138:
		case 144:
			return true
		default:
			return false
	}
}

function skipScalingList(reader: BitReader, size: number): void {
	let lastScale = 8
	let nextScale = 8
	for (let j = 0; j < size; j++) {
		if (nextScale !== 0) {
			const deltaScale = readSe(reader)
			nextScale = (lastScale + deltaScale + 256) % 256
		}
		lastScale = nextScale === 0 ? lastScale : nextScale
	}
}

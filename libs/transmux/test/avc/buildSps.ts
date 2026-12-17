import {
	addEmulationPrevention,
	type BitWriter,
	createBitWriter,
	toRbsp,
	writeSe,
	writeU,
	writeUe,
} from './bitWriter.ts'

export type SpsFields = {
	profileIdc: number
	constraintSetFlags?: number
	levelIdc: number
	seqParameterSetId?: number
	chromaFormatIdc?: number
	separateColourPlaneFlag?: number
	bitDepthLumaMinus8?: number
	bitDepthChromaMinus8?: number
	/** One entry for each scaling list: `undefined` for no list, or the delta_scale values. */
	scalingLists?: (number[] | undefined)[]
	picOrderCntType?: number
	offsetsForRefFrame?: number[]
	picWidthInMbsMinus1: number
	picHeightInMapUnitsMinus1: number
	frameMbsOnlyFlag?: number
	crop?: [left: number, right: number, top: number, bottom: number]
	/** Writes the VUI parameters with these aspect ratio fields. An `aspectRatioIdc` of `undefined` writes no aspect ratio. */
	vui?: { aspectRatioIdc?: number; sarWidth?: number; sarHeight?: number }
}

export function writeSpsFields(writer: BitWriter, fields: SpsFields): void {
	writeU(writer, fields.profileIdc, 8)
	writeU(writer, fields.constraintSetFlags ?? 0, 8)
	writeU(writer, fields.levelIdc, 8)
	writeUe(writer, fields.seqParameterSetId ?? 0)
	if (fields.chromaFormatIdc !== undefined) {
		writeUe(writer, fields.chromaFormatIdc)
		if (fields.chromaFormatIdc === 3) {
			writeU(writer, fields.separateColourPlaneFlag ?? 0, 1)
		}
		writeUe(writer, fields.bitDepthLumaMinus8 ?? 0)
		writeUe(writer, fields.bitDepthChromaMinus8 ?? 0)
		writeU(writer, 0, 1) // qpprime_y_zero_transform_bypass_flag
		const lists = fields.scalingLists
		writeU(writer, lists ? 1 : 0, 1)
		if (lists) {
			for (const list of lists) {
				writeU(writer, list ? 1 : 0, 1)
				for (const delta of list ?? []) {
					writeSe(writer, delta)
				}
			}
		}
	}
	writeUe(writer, 0) // log2_max_frame_num_minus4
	const picOrderCntType = fields.picOrderCntType ?? 0
	writeUe(writer, picOrderCntType)
	if (picOrderCntType === 0) {
		writeUe(writer, 2) // log2_max_pic_order_cnt_lsb_minus4
	} else if (picOrderCntType === 1) {
		const offsets = fields.offsetsForRefFrame ?? []
		writeU(writer, 0, 1) // delta_pic_order_always_zero_flag
		writeSe(writer, -1) // offset_for_non_ref_pic
		writeSe(writer, 3) // offset_for_top_to_bottom_field
		writeUe(writer, offsets.length)
		for (const offset of offsets) {
			writeSe(writer, offset)
		}
	}
	writeUe(writer, 4) // max_num_ref_frames
	writeU(writer, 0, 1) // gaps_in_frame_num_value_allowed_flag
	writeUe(writer, fields.picWidthInMbsMinus1)
	writeUe(writer, fields.picHeightInMapUnitsMinus1)
	const frameMbsOnlyFlag = fields.frameMbsOnlyFlag ?? 1
	writeU(writer, frameMbsOnlyFlag, 1)
	if (frameMbsOnlyFlag === 0) {
		writeU(writer, 1, 1) // mb_adaptive_frame_field_flag
	}
	writeU(writer, 1, 1) // direct_8x8_inference_flag
	writeU(writer, fields.crop ? 1 : 0, 1)
	if (fields.crop) {
		for (const offset of fields.crop) {
			writeUe(writer, offset)
		}
	}
}

function writeVui(writer: BitWriter, vui: SpsFields['vui']): void {
	writeU(writer, vui ? 1 : 0, 1) // vui_parameters_present_flag
	if (!vui) {
		return
	}
	const { aspectRatioIdc } = vui
	writeU(writer, aspectRatioIdc === undefined ? 0 : 1, 1) // aspect_ratio_info_present_flag
	if (aspectRatioIdc !== undefined) {
		writeU(writer, aspectRatioIdc, 8)
		if (aspectRatioIdc === 255) {
			writeU(writer, vui.sarWidth ?? 0, 16)
			writeU(writer, vui.sarHeight ?? 0, 16)
		}
	}
	writeU(writer, 0, 8) // The 8 flags from overscan_info_present_flag to bitstream_restriction_flag.
}

/** Build an SPS NAL unit: header 0x67, the fields, the VUI of `fields.vui`, the trailing bits, and emulation prevention. */
export function buildSps(fields: SpsFields): Uint8Array {
	const writer = createBitWriter()
	writeU(writer, 0x67, 8)
	writeSpsFields(writer, fields)
	writeVui(writer, fields.vui)
	return addEmulationPrevention(toRbsp(writer))
}

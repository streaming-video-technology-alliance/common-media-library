import { equal } from 'node:assert'
import { describe, it } from 'vite-plus/test'
import {
	AVC_NAL_UNIT_TYPE_AUD,
	AVC_NAL_UNIT_TYPE_IDR_SLICE,
	AVC_NAL_UNIT_TYPE_NON_IDR_SLICE,
	AVC_NAL_UNIT_TYPE_PPS,
	AVC_NAL_UNIT_TYPE_SEI,
	AVC_NAL_UNIT_TYPE_SPS,
} from '../../src/avc/AvcNalUnitType.ts'
import { readNalUnitType } from '../../src/avc/readNalUnitType.ts'

describe('readNalUnitType', () => {
	it('reads the low 5 bits of the first byte', () => {
		equal(readNalUnitType(new Uint8Array([0x67, 0x42])), AVC_NAL_UNIT_TYPE_SPS)
		equal(readNalUnitType(new Uint8Array([0x68])), AVC_NAL_UNIT_TYPE_PPS)
		equal(readNalUnitType(new Uint8Array([0x65])), AVC_NAL_UNIT_TYPE_IDR_SLICE)
		equal(readNalUnitType(new Uint8Array([0x41])), AVC_NAL_UNIT_TYPE_NON_IDR_SLICE)
		equal(readNalUnitType(new Uint8Array([0x06])), AVC_NAL_UNIT_TYPE_SEI)
		equal(readNalUnitType(new Uint8Array([0x09])), AVC_NAL_UNIT_TYPE_AUD)
		equal(readNalUnitType(new Uint8Array([0xff])), 31)
	})
})

import type { SampleAuxiliaryInformationSizesBox } from '../boxes/SampleAuxiliaryInformationSizesBox.ts'
import type { IsoBoxReadCursor } from '../IsoBoxReadCursor.ts'
import type { IsoInt64 } from '../IsoInt64.ts'
import { readFourCc } from '../cursor/readFourCc.ts'
import { readUint8 } from '../cursor/readUint8.ts'
import { readUint16 } from '../cursor/readUint16.ts'
import { readUint24 } from '../cursor/readUint24.ts'
import { readUint32 } from '../cursor/readUint32.ts'

/**
 * Read the `saiz` box (`SampleAuxiliaryInformationSizesBox`).
 *
 * ISO/IEC 14496-12:2026 - 8.7.8
 *
 * When `defaultSampleInfoSize` is not 0, `sampleInfoSize` is `undefined`.
 *
 * @param cursor - The read cursor at the first byte after the box header
 *
 * @returns A parsed `SampleAuxiliaryInformationSizesBox`, or `undefined` for a box version above 2
 *
 * @example
 * {@includeCode ../../test/readers/readSaiz.test.ts#example}
 *
 * @public
 */
export function readSaiz(
	cursor: IsoBoxReadCursor<IsoInt64>,
): SampleAuxiliaryInformationSizesBox | undefined {
	const version = readUint8(cursor)

	if (version > 2) {
		return
	}

	const readSize = version === 2 ? readUint32 : version === 1 ? readUint16 : readUint8
	const flags = readUint24(cursor)
	const hasType = flags & 1
	const auxInfoType = hasType ? readFourCc(cursor) : undefined
	const auxInfoTypeParameter = hasType ? readUint32(cursor) : undefined
	const defaultSampleInfoSize = readSize(cursor)
	const sampleCount = readUint32(cursor)
	const fields = {
		type: 'saiz' as const,
		version,
		flags,
		auxInfoType,
		auxInfoTypeParameter,
		defaultSampleInfoSize,
	}

	if (defaultSampleInfoSize !== 0) {
		return { ...fields, sampleCount, sampleInfoSize: undefined }
	}

	const sampleInfoSize: number[] = []

	for (let i = 0; i < sampleCount; i++) {
		sampleInfoSize.push(readSize(cursor))
	}

	return { ...fields, sampleCount: undefined, sampleInfoSize }
}

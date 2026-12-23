import type { SampleEncryptionBox } from '../boxes/SampleEncryptionBox.ts'
import type { SampleEncryptionSample } from '../boxes/SampleEncryptionSample.ts'
import type { SampleEncryptionSubsample } from '../boxes/SampleEncryptionSubsample.ts'
import { failRange } from '../cursor/failRange.ts'

/**
 * Decodes the samples of a `senc` box.
 *
 * ISO/IEC 23001-7:2016 - 7.2
 *
 * `perSampleIvSize` applies to every sample of the box. The function does not decode a box whose samples have different sizes.
 *
 * The function creates one object for each sample. With a `perSampleIvSize` of 0 and no subsample lists, a sample has no bytes.
 * The size of that box sets no limit on `sampleCount`. For data from the network, check `sampleCount` before the call.
 *
 * @param box - The `senc` box.
 * @param perSampleIvSize - The size of each initialization vector in bytes: 0, 8, or 16. The value is `defaultPerSampleIvSize` of the `tenc` box, or the value of the sample group of the samples.
 * @returns The samples. Each `initializationVector` is a view of `box.data`.
 *
 * @throws RangeError if `perSampleIvSize` is not 0, 8, or 16.
 * @throws RangeError if the samples do not have the same number of bytes as `box.data`.
 *
 * @example
 * {@includeCode ../../test/sencSamples.test.ts#decode}
 *
 * @public
 */
export function decodeSencSamples(
	box: SampleEncryptionBox,
	perSampleIvSize: number,
): SampleEncryptionSample[] {
	const { data, sampleCount } = box
	const { length } = data
	const view = new DataView(data.buffer, data.byteOffset, length)
	const hasSubsamples = box.flags & 2
	const samples: SampleEncryptionSample[] = []
	let pos = 0
	const fail = (): never =>
		failRange(
			'decodeSencSamples: box.data',
			`the bytes of ${sampleCount} samples with a perSampleIvSize of ${perSampleIvSize}`,
			`${length} bytes`,
		)

	if (perSampleIvSize !== 0 && perSampleIvSize !== 8 && perSampleIvSize !== 16) {
		failRange('decodeSencSamples: perSampleIvSize', '0, 8, or 16', perSampleIvSize)
	}

	if (!hasSubsamples && sampleCount * perSampleIvSize !== length) {
		fail()
	}

	for (let i = 0; i < sampleCount && pos <= length; i++) {
		const initializationVector = perSampleIvSize
			? data.subarray(pos, pos + perSampleIvSize)
			: undefined
		let subsamples: SampleEncryptionSubsample[] | undefined

		pos += perSampleIvSize

		if (hasSubsamples) {
			const end = pos + 2 <= length ? pos + 2 + view.getUint16(pos) * 6 : Infinity

			subsamples = []

			if (end <= length) {
				for (pos += 2; pos < end; pos += 6) {
					subsamples.push({
						bytesOfClearData: view.getUint16(pos),
						bytesOfProtectedData: view.getUint32(pos + 2),
					})
				}
			}

			pos = end
		}

		samples.push({ initializationVector, subsamples })
	}

	if (pos !== length) {
		fail()
	}

	return samples
}

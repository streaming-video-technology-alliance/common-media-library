import type { SampleEncryptionBox } from '../boxes/SampleEncryptionBox.ts'
import type { SampleEncryptionSample } from '../boxes/SampleEncryptionSample.ts'
import { checkUint } from '../cursor/checkUint.ts'
import { failRange } from '../cursor/failRange.ts'

/**
 * Creates a `senc` box from a list of samples.
 *
 * ISO/IEC 23001-7:2016 - 7.2
 *
 * If the samples have `subsamples`, the box has flag 0x000002. Each list then has at least one entry, as ISO/IEC 23001-7:2016, clause 9.1, requires.
 * For a fully protected sample in such a box, pass one entry with 0 clear bytes and the size of the sample.
 *
 * @param samples - The samples. Each `initializationVector` has the same size: 8 or 16 bytes, or no bytes for a constant initialization vector.
 * @returns The `senc` box.
 *
 * @throws RangeError if the size of an initialization vector is not 0, 8, or 16, or differs from the size in the first sample.
 * @throws RangeError if one sample has `subsamples` and another sample has none, or a list is empty.
 * @throws RangeError if a sample has more than 65535 subsamples, or a value does not fit its field.
 *
 * @example
 * {@includeCode ../../test/sencSamples.test.ts#encode}
 *
 * @public
 */
export function encodeSencSamples(samples: readonly SampleEncryptionSample[]): SampleEncryptionBox {
	const ivSize = samples[0]?.initializationVector?.length ?? 0
	const hasSubsamples = samples.some(sample => sample.subsamples)
	let length = 0

	if (ivSize !== 0 && ivSize !== 8 && ivSize !== 16) {
		failRange('encodeSencSamples: initializationVector.length', '0, 8, or 16', ivSize)
	}

	for (const { initializationVector, subsamples } of samples) {
		const size = initializationVector?.length ?? 0

		if (size !== ivSize) {
			failRange('encodeSencSamples: initializationVector.length', `${ivSize} in every sample`, size)
		}

		if (hasSubsamples && !subsamples?.length) {
			failRange(
				'encodeSencSamples: subsamples',
				'a list with an entry in every sample, or undefined in every sample',
				subsamples ? 'an empty list' : subsamples,
			)
		}

		length += ivSize

		if (subsamples) {
			length += 2 + 6 * checkUint('subsamples.length', subsamples.length, 0xffff)
		}
	}

	const data = new Uint8Array(length)
	const view = new DataView(data.buffer)
	let pos = 0

	for (const { initializationVector, subsamples } of samples) {
		if (initializationVector) {
			data.set(initializationVector, pos)
			pos += ivSize
		}

		if (subsamples) {
			view.setUint16(pos, subsamples.length)
			pos += 2

			for (const { bytesOfClearData, bytesOfProtectedData } of subsamples) {
				view.setUint16(pos, checkUint('bytesOfClearData', bytesOfClearData, 0xffff))
				view.setUint32(pos + 2, checkUint('bytesOfProtectedData', bytesOfProtectedData, 0xffffffff))
				pos += 6
			}
		}
	}

	return {
		type: 'senc',
		version: 0,
		flags: hasSubsamples ? 2 : 0,
		sampleCount: samples.length,
		data,
	}
}

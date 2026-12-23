import type { FullBox } from './FullBox.ts'

/**
 * Track Kind Box (`kind`).
 *
 * ISO/IEC 14496-12:2015 - 8.10.4
 *
 * @public
 */
export type KindBox = FullBox & {
	type: 'kind'
	schemeUri: string
	/** The optional name from the scheme. The field is `undefined` when the box has no bytes after `schemeUri`. */
	value?: string
}

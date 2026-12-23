import type { IsoInt64 } from '../IsoInt64.ts'
import type { FullBox } from './FullBox.ts'

/**
 * Event Message Box (`emsg`).
 *
 * ISO/IEC 23009-1:2022 - 5.10.3.3
 *
 * The type is a union on `version`.
 * A box of version 0 has `presentationTimeDelta`, and a box of version 1 has `presentationTime`.
 * A test of `version` selects the time field.
 *
 * @public
 */
export type EventMessageBox<V extends IsoInt64 = number> = {
	type: 'emsg'
	/** The URI that identifies the message scheme. The box stores a null-terminated UTF-8 string. */
	schemeIdUri: string
	/** The value of the event. The box stores a null-terminated UTF-8 string. */
	value: string
	timescale: number
	eventDuration: number
	id: number
	/** The message bytes. The bytes are a view over the input buffer. */
	messageData: Uint8Array
} & (
	| (FullBox<0> & {
			/** The presentation time relative to the earliest presentation time of the segment. Only a box of version 0 has the field. */
			presentationTimeDelta: number
			presentationTime?: undefined
	  })
	| (FullBox<1> & {
			presentationTimeDelta?: undefined
			/** The 64-bit absolute presentation time. Only a box of version 1 has the field. */
			presentationTime: V
	  })
)

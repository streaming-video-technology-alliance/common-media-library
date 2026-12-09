import type { IsoBoxType } from './IsoBoxType.ts'
import type { IsoInt64 } from './IsoInt64.ts'
import type { IsoInt64Reader } from './IsoInt64Reader.ts'

/**
 * A position in the bytes of ISO BMFF data, for the read field functions and the box readers.
 *
 * `start`, `pos`, and `end` count bytes from the first byte of `view`.
 * A field function reads at `pos` and moves `pos` past the field.
 * A field function that reads past `end` throws a `RangeError`.
 *
 * The type parameter `V` is the type of every 64-bit integer field that the built-in readers return.
 * A cursor of either mode is assignable to `IsoBoxReadCursor<IsoInt64>`.
 *
 * @public
 */
export type IsoBoxReadCursor<V extends IsoInt64 = number> = {
	/**
	 * The bytes to read.
	 */
	readonly view: DataView

	/**
	 * The first byte of the box header, or 0 for a new cursor.
	 */
	readonly start: number

	/**
	 * The position of the next read. A reader can move the position, as in `cursor.pos += 4`.
	 */
	pos: number

	/**
	 * The first byte after the box, or the byte length of the data for a new cursor.
	 */
	readonly end: number

	/**
	 * The first byte of the header of the parent box. The value is `undefined` for a box with no parent box, and for a new cursor.
	 * The value is also `undefined` for a box that a function reads from a cursor that the package did not create.
	 * A reader can read a field of the parent box from `view` at this position.
	 */
	readonly parent?: number

	/**
	 * Map of each box type to the reader of that box. `readChildBoxes` uses the map.
	 * If a reader returns `undefined`, `readChildBoxes` returns a raw box. `IsoBoxReaderMap` allows `undefined` only for the `uuid` key.
	 */
	readonly readers?: Record<
		IsoBoxType,
		{ r(cursor: IsoBoxReadCursor<V>, type: IsoBoxType): { type: IsoBoxType } | undefined }['r']
	>

	/**
	 * What a function that reads a list of boxes does before a truncated box: `'stop'` or `'throw'`. The default is `'stop'`.
	 * `IsoBoxReadConfig` has the rules of the option. Each cursor that a function creates from this cursor has the same option.
	 */
	readonly truncated?: 'stop' | 'throw'
} & ([V] extends [bigint]
	? {
			/**
			 * The function that reads every 64-bit integer field of the built-in readers.
			 */
			readonly int64: IsoInt64Reader<V>
		}
	: {
			/**
			 * The function that reads every 64-bit integer field of the built-in readers.
			 * With no function, the readers return each field as a `number`.
			 */
			readonly int64?: IsoInt64Reader<V>
		})

/**
 * Full Box Type (has version and flags)
 *
 * @typeParam Ver - The type of `version`. The default is `number`.
 *
 * @public
 */
export type FullBox<Ver extends number = number> = {
	version: Ver
	flags: number
}

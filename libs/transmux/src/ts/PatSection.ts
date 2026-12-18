/**
 * The fields of one PAT section that the demuxer needs.
 *
 * @internal
 */
export type PatSection = {
	/** The version_number of the PAT. */
	readonly version: number
	/** The section_number. */
	readonly sectionNumber: number
	/** The last_section_number, which is the section_number of the last section of the PAT. */
	readonly lastSectionNumber: number
	/** The program_number of the first program of the section with a program_number other than 0. 0 if the section has none. */
	readonly programNumber: number
	/** The program_map_PID of that program. -1 if the section has none. */
	readonly pid: number
}

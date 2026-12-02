// Pure text matching helpers (no Discord or Valenced imports).

export type Range = [start: number, end: number]

export interface ParsedQuery {
	/** Quoted segments: only ever matched as whole phrases. */
	phrases: string[]
	/** Everything outside quotes. */
	loose: string
}

const QUOTED = /"([^"]*)"|\u201C([^\u201D]*)\u201D|\u00AB([^\u00BB]*)\u00BB/g

/** `text` is the query with search filters already removed. */
export function parseQuery(text: string): ParsedQuery {
	const phrases: string[] = []
	const loose = text
		.replace(QUOTED, (_match, a, b, c) => {
			const phrase = String(a ?? b ?? c ?? '').trim()
			if (phrase) phrases.push(phrase)
			return ' '
		})
		.replace(/\s+/g, ' ')
		.trim()
	return { phrases, loose }
}

// Latin, Greek and Cyrillic letters and digits. Scripts written without
// spaces (CJK, Thai...) are left out, so they match as substrings.
const WORD_CHAR =
	// biome-ignore lint/suspicious/noMisleadingCharacterClass: ranges of combining marks are intended
	/[0-9A-Za-z_\u00AA\u00BA\u00C0-\u00D6\u00D8-\u00F6\u00F8-\u024F\u0300-\u036F\u0370-\u03FF\u0400-\u04FF\u1E00-\u1EFF]/

const isWordChar = (char: string | undefined) => !!char && WORD_CHAR.test(char)

// Both folds keep one code unit per code unit, so indexes stay valid.
function lowerChar(char: string): string {
	const lower = char.toLowerCase()
	return lower.length === 1 ? lower : char
}

function foldChar(char: string): string {
	const lower = lowerChar(char)
	if (lower < '\u00C0') return lower
	const decomposed = lower.normalize('NFD')
	// biome-ignore lint/suspicious/noMisleadingCharacterClass: ranges of combining marks are intended
	return /^[^\u0300-\u036F][\u0300-\u036F]+$/.test(decomposed)
		? decomposed[0]
		: lower
}

interface Normalized {
	text: string
	/** Original index of every normalized code unit. */
	map: number[]
}

/** Folds case (and optionally accents) and collapses whitespace runs. */
function normalize(source: string, fold: (char: string) => string): Normalized {
	let text = ''
	const map: number[] = []
	for (let i = 0; i < source.length; i++) {
		if (/\s/.test(source[i])) {
			if (text.endsWith(' ')) continue
			text += ' '
		} else text += fold(source[i])
		map.push(i)
	}
	return { text, map }
}

function findAll(
	source: string,
	needle: string,
	fold: (char: string) => string,
): Range[] {
	const hay = normalize(source, fold)
	const target = normalize(needle.trim(), fold).text
	const ranges: Range[] = []
	if (!target) return ranges

	const checkStart = isWordChar(target[0])
	const checkEnd = isWordChar(target[target.length - 1])

	let from = 0
	while (from <= hay.text.length - target.length) {
		const at = hay.text.indexOf(target, from)
		if (at < 0) break
		const end = at + target.length
		if (
			(checkStart && isWordChar(hay.text[at - 1])) ||
			(checkEnd && isWordChar(hay.text[end]))
		) {
			from = at + 1
			continue
		}
		ranges.push([hay.map[at], hay.map[end - 1] + 1])
		from = end
	}
	return ranges
}

/**
 * Finds `needle` in every text: ignoring case first, and ignoring accents only
 * when the case-insensitive search finds nothing anywhere in the message.
 */
function search(texts: string[], needle: string): Range[][] | null {
	for (const fold of [lowerChar, foldChar]) {
		const found = texts.map(text => findAll(text, needle, fold))
		if (found.some(ranges => ranges.length)) return found
	}
	return null
}

function words(loose: string): string[] {
	const all = loose
		.split(/\s+/)
		.map(word =>
			word.replace(
				/^[.,;:!?\u00BF\u00A1()[\]{}"'*_~`|<>-]+|[.,;:!?()[\]{}"'*_~`|<>-]+$/g,
				'',
			),
		)
		.filter(Boolean)
	// One-letter words would light up half of the message.
	const long = all.filter(
		word => word.length > 1 || !/^[a-z\u00C0-\u024F]$/i.test(word),
	)
	return long.length ? long : all
}

export function mergeRanges(ranges: Range[]): Range[] {
	const merged: Range[] = []
	for (const [start, end] of ranges.sort(
		(a, b) => a[0] - b[0] || a[1] - b[1],
	)) {
		const last = merged[merged.length - 1]
		if (last && start <= last[1]) last[1] = Math.max(last[1], end)
		else merged.push([start, end])
	}
	return merged
}

/**
 * Returns the ranges to highlight in each text of one message.
 * The unquoted part is matched as a whole phrase; its separate words are used
 * only when the phrase appears nowhere in the message.
 */
export function findHighlights(texts: string[], query: ParsedQuery): Range[][] {
	const result: Range[][] = texts.map(() => [])
	const add = (found: Range[][] | null) =>
		found?.forEach((ranges, i) => result[i].push(...ranges))

	for (const phrase of query.phrases) add(search(texts, phrase))

	if (query.loose) {
		const whole = search(texts, query.loose)
		if (whole) add(whole)
		else for (const word of words(query.loose)) add(search(texts, word))
	}

	return result.map(mergeRanges)
}

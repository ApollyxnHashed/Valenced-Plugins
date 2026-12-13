import type { ValueMap } from './profiles'

const MinContainsLength = 3
const MaxContainsTextLength = 80
// Display names, pronouns and statuses are short. Skipping long texts (messages, bios)
// keeps this cheap, because it runs for every Text in the app.
const MaxTextLength = 200
const MaxNesting = 3

// Separators between the username and the pronouns on the line under the display name.
const Delimiter = /[•·|]/

const NoIds: string[] = []

function visit(children: unknown, texts: string[], depth: number): void {
	if (typeof children === 'string') {
		if (children.length > MaxTextLength) return

		const text = children.trim()
		if (text) texts.push(text)
		return
	}
	if (depth >= MaxNesting || !children || typeof children !== 'object') return

	if (Array.isArray(children)) {
		for (const child of children) visit(child, texts, depth + 1)
		return
	}

	const inner = (children as { props?: { children?: unknown } }).props?.children
	if (inner !== undefined) visit(inner, texts, depth + 1)
}

/** Reads the trimmed strings of a Text's children once, a few levels deep. */
export function collectTexts(children: unknown): string[] | null {
	const texts: string[] = []
	visit(children, texts, 0)
	return texts.length ? texts : null
}

function addIds(ids: Set<string> | undefined, found: Set<string>) {
	ids ??= new Set()
	for (const id of found) ids.add(id)
	return ids
}

/** Ids of the users that have exactly one of `texts` as a value. */
export function matchExact(map: ValueMap, texts: string[]): string[] {
	if (!map.size) return NoIds

	let ids: Set<string> | undefined
	for (const text of texts) {
		const found = map.get(text)
		if (found) ids = addIds(ids, found)
	}
	return ids ? [...ids] : NoIds
}

// Pronouns can share a line with other text, so allow "contains" for short texts.
export function matchContains(map: ValueMap, texts: string[]): string[] {
	if (!map.size) return NoIds

	let ids: Set<string> | undefined
	for (const text of texts)
		for (const [value, found] of map)
			if (
				text === value ||
				(text.length <= MaxContainsTextLength &&
					value.length >= MinContainsLength &&
					text.includes(value))
			)
				ids = addIds(ids, found)
	return ids ? [...ids] : NoIds
}

// Strict on purpose: this decides that "a profile is open". The line is
// "username • pronouns", so the username is the whole text or its first or last part.
export function matchAnchor(texts: string[], ...maps: ValueMap[]): string[] {
	if (maps.every(map => !map.size)) return NoIds

	let ids: Set<string> | undefined
	for (const text of texts) {
		const parts = Delimiter.test(text) ? text.split(Delimiter) : []
		const candidates = parts.length
			? [text, parts[0].trim(), parts[parts.length - 1].trim()]
			: [text]

		for (const map of maps)
			for (const candidate of candidates) {
				const found = map.get(candidate)
				if (found) ids = addIds(ids, found)
			}
	}
	return ids ? [...ids] : NoIds
}

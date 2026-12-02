// Pure helpers that read and mark generated chat rows. Everything is
// copy-on-write: Discord caches and shares the parsed ASTs.

import { findHighlights } from './matching'
import type { ParsedQuery, Range } from './matching'

// Invisible separator pairs, turned into real highlight spans by the native side.
export const MARK_START = '\u2063\u2062'
export const MARK_END = '\u2063\u2064'

/** `real` text can be rewritten; the rest only takes part in matching. */
type Leaf = (text: string, real: boolean) => string

const TEXT_NODES = new Set(['text', 'inlineCode', 'codeBlock'])
const BLOCK_NODES = new Set([
	'paragraph',
	'heading',
	'subtext',
	'blockQuote',
	'codeBlock',
	'list',
])
const TEXT_DISPLAY_COMPONENT = 10

const isObject = (value: unknown): value is Record<string, any> =>
	!!value && typeof value === 'object' && !Array.isArray(value)

function mapArray<T>(array: T[], map: (item: T, index: number) => T): T[] {
	let changed = false
	const next = array.map((item, index) => {
		const result = map(item, index)
		if (result !== item) changed = true
		return result
	})
	return changed ? next : array
}

function set<T extends Record<string, any>>(
	object: T,
	key: string,
	value: unknown,
): T {
	return value === object[key] ? object : { ...object, [key]: value }
}

/** Walks a markup AST (or a plain string) in reading order. */
export function mapMarkup(value: any, leaf: Leaf): any {
	if (typeof value === 'string') return leaf(value, true)
	if (Array.isArray(value)) return mapArray(value, node => mapNode(node, leaf))
	return isObject(value) ? mapNode(value, leaf) : value
}

function mapNode(node: any, leaf: Leaf): any {
	if (Array.isArray(node)) return mapArray(node, child => mapNode(child, leaf))
	if (!isObject(node)) return node

	const type = node.type as string
	if (BLOCK_NODES.has(type)) leaf('\n', false)

	let next = node
	if (TEXT_NODES.has(type) && typeof node.content === 'string') {
		next = set(node, 'content', leaf(node.content, true))
	} else if (type === 'br' || type === 'newline') {
		leaf('\n', false)
	} else if (type === 'emoji' && typeof node.surrogate === 'string') {
		leaf(node.surrogate, false)
	} else if (type === 'customEmoji') {
		leaf('\uFFFC', false)
	} else {
		if (Array.isArray(node.content))
			next = set(next, 'content', mapMarkup(node.content, leaf))
		if (Array.isArray(node.items)) {
			next = set(
				next,
				'items',
				mapArray(node.items, (item: any) => {
					leaf('\n', false)
					return mapNode(item, leaf)
				}),
			)
		}
	}

	if (BLOCK_NODES.has(type)) leaf('\n', false)
	return next
}

/** Applies `part` to every independent block of text of a message row. */
function mapParts(message: any, part: (value: any) => any): any {
	const visit = (object: any, key: string) =>
		object[key] ? set(object, key, part(object[key])) : object
	const visitChild = (object: any, key: string, childKey: string) =>
		isObject(object[key])
			? set(object, key, visit(object[key], childKey))
			: object

	const mapEmbed = (embed: any) => {
		if (!isObject(embed)) return embed
		let next = visitChild(embed, 'provider', 'name')
		next = visitChild(next, 'author', 'name')
		next = visit(next, 'title')
		next = visit(next, 'description')
		if (Array.isArray(next.fields)) {
			next = set(
				next,
				'fields',
				mapArray(next.fields, (field: any) =>
					isObject(field) ? visit(visit(field, 'name'), 'value') : field,
				),
			)
		}
		return visitChild(next, 'footer', 'content')
	}

	// Text of "components v2" messages, commonly sent by bots and webhooks.
	const mapComponent = (component: any): any => {
		if (!isObject(component)) return component
		let next = component
		if (next.type === TEXT_DISPLAY_COMPONENT) next = visit(next, 'content')
		if (Array.isArray(next.components)) {
			next = set(next, 'components', mapArray(next.components, mapComponent))
		}
		if (isObject(next.accessory))
			next = set(next, 'accessory', mapComponent(next.accessory))
		return next
	}

	let next = visit(message, 'content')
	if (Array.isArray(next.embeds))
		next = set(next, 'embeds', mapArray(next.embeds, mapEmbed))
	if (Array.isArray(next.components)) {
		next = set(next, 'components', mapArray(next.components, mapComponent))
	}
	return next
}

interface Segment {
	start: number
	length: number
	real: boolean
}

function insertMarks(segments: Segment[], ranges: Range[]) {
	// Per segment index: [offset, marker] in ascending order.
	const inserts = new Map<number, [number, string][]>()
	const push = (index: number, offset: number, marker: string) => {
		const list = inserts.get(index)
		if (list) list.push([offset, marker])
		else inserts.set(index, [[offset, marker]])
	}

	for (const [start, end] of ranges) {
		let first = -1
		let last = -1
		segments.forEach((segment, index) => {
			if (
				!segment.real ||
				segment.start >= end ||
				segment.start + segment.length <= start
			)
				return
			if (first < 0) first = index
			last = index
		})
		if (first < 0) continue
		push(first, Math.max(start - segments[first].start, 0), MARK_START)
		push(
			last,
			Math.min(end - segments[last].start, segments[last].length),
			MARK_END,
		)
	}
	return inserts
}

function applyInserts(text: string, inserts: [number, string][]): string {
	let result = ''
	let from = 0
	for (const [offset, marker] of inserts) {
		result += text.slice(from, offset) + marker
		from = offset
	}
	return result + text.slice(from)
}

/** Returns a marked copy of `message`, or `message` itself when nothing matches. */
export function markMessage<T>(message: T, query: ParsedQuery): T {
	const texts: string[] = []
	const layouts: Segment[][] = []

	mapParts(message, value => {
		let text = ''
		const segments: Segment[] = []
		mapMarkup(value, (chunk, real) => {
			segments.push({ start: text.length, length: chunk.length, real })
			text += chunk
			return chunk
		})
		texts.push(text)
		layouts.push(segments)
		return value
	})

	const highlights = findHighlights(texts, query)
	if (!highlights.some(ranges => ranges.length)) return message

	let partIndex = 0
	return mapParts(message, value => {
		const index = partIndex++
		if (!highlights[index].length) return value
		const inserts = insertMarks(layouts[index], highlights[index])
		let segment = 0
		return mapMarkup(value, chunk => {
			const marks = inserts.get(segment++)
			return marks ? applyInserts(chunk, marks) : chunk
		})
	})
}

import { getStore, Stores } from '@valenced/discord/flux'
import { getModules } from '@valenced/modules/finders'
import { withName, withProps } from '@valenced/modules/finders/filters'
import { callNativeMethodSync } from '@valenced/modules/native'
import { before, instead } from '@valenced/patcher'
import { processColor } from 'react-native'
import { markMessage } from './marking'
import { parseQuery } from './matching'
import SettingsComponent from './settings'
import {
	colorBus,
	DefaultSettings,
	groupOfTheme,
	normalizeSettings,
} from './shared'
import { lookupTokens } from './tokens'
import type { ParsedQuery } from './matching'
import type { Settings } from './shared'

declare module '@valenced/modules/native' {
	export interface NativeMethods {
		'axonyum.search-highlighter.configure': [[color: number], boolean]
	}
}

/** Highlight color for the active theme: the user's pick, or the theme's accent color. */
function highlightColor(settings: Settings): number | null {
	const tokens = lookupTokens()
	const theme: unknown = (Stores.ThemeStore as { theme?: string }).theme
	const accent = tokens?.default.colors.BACKGROUND_BRAND
	if (!theme || !tokens || !accent) return null

	const group = groupOfTheme(theme)
	const picked = group === 'light' ? settings.lightColor : settings.darkColor
	const opacity =
		group === 'light' ? settings.lightOpacity : settings.darkOpacity
	const hex =
		picked ??
		tokens.default.internal.resolveSemanticColor(String(theme), accent)
	const color = Number(processColor(`#${hex.slice(1, 7)}`))
	if (!Number.isFinite(color)) return null
	return (Math.round((opacity / 100) * 255) << 24) | (color & 0xffffff) | 0
}

export default plugin<{ jsonStorage: Settings }>({
	jsonStorage: { load: true, default: DefaultSettings },
	start({ cleanup, jsonStorage, plugin }) {
		const reported = new Set<string>()
		const guard = (where: string, run: () => void) => {
			try {
				run()
			} catch (error) {
				if (reported.has(where)) return
				reported.add(where)
				plugin.reportError(
					error instanceof Error ? error : new Error(String(error)),
				)
			}
		}

		// Whether the native side has a color and can draw highlights.
		let ready = false
		let nativeColor: number | undefined

		/**
		 * Resolves the color and sends it to the native side when it changed. It only runs when
		 * the theme or the settings change, not for every row.
		 */
		function syncColor(): boolean {
			const color = highlightColor(normalizeSettings(jsonStorage.cache))
			if (color === null) return ready
			if (color === nativeColor && ready) return true
			ready = callNativeMethodSync('axonyum.search-highlighter.configure', [
				color,
			])
			if (!ready) throw new Error('The native highlighter could not be started')
			nativeColor = color
			return true
		}

		colorBus.refresh = () => guard('color refresh', syncColor)
		cleanup(() => {
			colorBus.refresh = undefined
		})

		cleanup(
			getStore<any>('ThemeStore', (store: any) => {
				const onChange = () => guard('theme color', syncColor)
				onChange()
				store.addChangeListener(onChange)
				cleanup(() => store.removeChangeListener(onChange))
			}),
		)

		// Message records drawn as search results. Normal chat uses other objects.
		const searchResults = new WeakSet<object>()
		// Search context (server, DM, channel...) whose results were read last.
		let searchContext: unknown
		let searchUtils: any
		let parsed: { raw: string; query: ParsedQuery | null } | undefined

		function currentQuery(): ParsedQuery | null {
			const store: any = Stores.NativeSearchQueryStore
			if (!store || !searchContext || !searchUtils) return null
			const raw: unknown = store.getSearchResultsQuery(searchContext)
			if (typeof raw !== 'string' || !raw.trim()) return null
			if (parsed?.raw !== raw) {
				// Discord's own parser drops filters such as from: or in: in any language.
				const text: unknown = searchUtils.getQueryContentString(
					searchUtils.getSearchQueryFromTokens(searchUtils.tokenizeQuery(raw)),
				)
				const query = typeof text === 'string' ? parseQuery(text) : null
				parsed = {
					raw,
					query: query && (query.loose || query.phrases.length) ? query : null,
				}
			}
			return parsed!.query
		}

		function shouldHighlight(record: any): boolean {
			if (searchResults.has(record)) return true
			// The "jump to message" preview opened from a result. Its list is empty
			// outside of the preview, which keeps this cheap for every other row.
			const preview: any = Stores.MessagePreviewStore
			const messages = preview?.messages
			if (!messages?.length || !messages.includes(record)) return false
			const target = preview.jumpTargetId
			return target == null || record.id === target
		}

		cleanup(
			getModules(
				withProps(
					'tokenizeQuery',
					'getSearchQueryFromTokens',
					'getQueryContentString',
				),
				exports => {
					searchUtils = exports
				},
			),
		)

		cleanup(
			// The search screens read the submitted query through this method while rendering.
			getStore<any>('NativeSearchQueryStore', (store: any) => {
				guard('query store', () => {
					cleanup(
						before(store, 'getSearchResultsQuery', (args: any[]) => {
							if (args[0]) searchContext = args[0]
							return args
						}),
					)
				})
			}),
		)

		cleanup(
			getModules(
				withProps('NativeMessageChannelRowPreview'),
				(exports: any) => {
					guard('result row', () => {
						cleanup(
							before(
								exports.NativeMessageChannelRowPreview,
								'type',
								(args: any[]) => {
									guard('result record', () => {
										const message = args[0]?.message
										if (message) searchResults.add(message)
									})
									return args
								},
							),
						)
					})
				},
			),
			getModules(withName<any>('RowManager'), (RowManager: any) => {
				guard('row manager', () => {
					cleanup(
						instead(
							RowManager.prototype,
							'generate',
							function (this: unknown, args: any[], original: any) {
								const row: any = Reflect.apply(original, this, args)
								guard('row', () => {
									const record = args[0]?.message
									// Only message rows come out with a `message` field.
									if (!record || !row?.message) return
									if (!shouldHighlight(record)) return
									const query = currentQuery()
									// Invisible markers are only safe to add while the native side can draw them.
									if (query && (ready || syncColor()))
										row.message = markMessage(row.message, query)
								})
								return row
							},
						),
					)
				})
			}),
		)
	},
	SettingsComponent,
})

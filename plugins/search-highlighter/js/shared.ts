export interface Settings {
	/** `#rrggbb` for light themes, or `null` for the theme's accent color. */
	lightColor: string | null
	/** `#rrggbb` for dark themes, or `null` for the theme's accent color. */
	darkColor: string | null
	/** Opacity of the highlight on light themes, from 5 to 100. */
	lightOpacity: number
	/** Opacity of the highlight on dark themes, from 5 to 100. */
	darkOpacity: number
}

export const DefaultOpacity = 32

export const DefaultSettings: Settings = {
	lightColor: null,
	darkColor: null,
	lightOpacity: DefaultOpacity,
	darkOpacity: DefaultOpacity,
}

export type ThemeGroup = 'light' | 'dark'

/** Discord's `light` theme is the only light one. `dark`, `darker` and `midnight` are dark. */
export const groupOfTheme = (theme: unknown): ThemeGroup =>
	theme === 'light' ? 'light' : 'dark'

export function clamp(value: number, min: number, max: number) {
	return Math.min(max, Math.max(min, value))
}

/** `#rrggbb` (lowercase) from input with or without the `#`, or `undefined`. */
export function normalizeHex(input: string) {
	const match = /^#?([0-9a-f]{6})$/i.exec(input.trim())
	return match ? `#${match[1]!.toLowerCase()}` : undefined
}

export function intToHex(value: number) {
	return `#${(value & 0xffffff).toString(16).padStart(6, '0')}`
}

export function hexToInt(hex: string) {
	const normalized = normalizeHex(hex)
	return normalized ? Number.parseInt(normalized.slice(1), 16) : undefined
}

/** `rgba()` of a HEX color at `opacity` percent. */
export function withOpacity(hex: string, opacity: number) {
	const value = hexToInt(hex) ?? 0
	return `rgba(${(value >> 16) & 0xff}, ${(value >> 8) & 0xff}, ${value & 0xff}, ${opacity / 100})`
}

/** Merges stored values over defaults and drops anything invalid. */
export function normalizeSettings(stored?: Partial<Settings>): Settings {
	const merged = { ...DefaultSettings, ...stored }
	const opacity = (value: unknown) =>
		clamp(Number(value) || DefaultOpacity, 5, 100)
	return {
		lightColor:
			(typeof merged.lightColor === 'string' &&
				normalizeHex(merged.lightColor)) ||
			null,
		darkColor:
			(typeof merged.darkColor === 'string' &&
				normalizeHex(merged.darkColor)) ||
			null,
		lightOpacity: opacity(merged.lightOpacity),
		darkOpacity: opacity(merged.darkOpacity),
	}
}

/** Lets the settings screen tell the running plugin to redraw with new colors. */
export const colorBus: { refresh?: () => void } = {}

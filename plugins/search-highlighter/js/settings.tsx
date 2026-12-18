import Page from '@valenced/components/Page'
import { Design } from '@valenced/discord/design'
import { Stores } from '@valenced/discord/flux'
import { lookupGeneratedIconComponent } from '@valenced/utils/discord'
import { useRef, useState, useSyncExternalStore } from 'react'
import { Animated, ScrollView, StyleSheet } from 'react-native'
import { openColorPicker } from './colorPicker'
import {
	DefaultOpacity,
	GroupKeys,
	groupOfTheme,
	hexToInt,
	intToHex,
	normalizeSettings,
	withOpacity,
} from './shared'
import { sliderProps } from './slider'
import { lookupTokens } from './tokens'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { Settings, ThemeGroup } from './shared'

const { Button, Card, Slider, Stack, TableRow, TableRowGroup, Text } = Design

type SettingsComponentProps = ComponentProps<
	PluginSettingsComponent<{ jsonStorage: Settings }>
>

const styles = StyleSheet.create({
	scroll: { flex: 1 },
	content: { paddingBottom: 48 },
	swatch: { minWidth: 24, height: 24, borderRadius: 3 },
	sample: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' },
	pill: { borderRadius: 4, paddingHorizontal: 2 },
})

interface ThemeStore {
	theme?: string
	addChangeListener(listener: () => void): void
	removeChangeListener(listener: () => void): void
}

const themeStore = () => Stores.ThemeStore as unknown as ThemeStore

function subscribeTheme(listener: () => void) {
	themeStore().addChangeListener(listener)
	return () => themeStore().removeChangeListener(listener)
}

const currentGroup = () => groupOfTheme(themeStore().theme)

let MinusIcon: ReturnType<typeof lookupGeneratedIconComponent> | null
let PlusIcon: ReturnType<typeof lookupGeneratedIconComponent> | null

function sliderIcons() {
	MinusIcon ??= lookupGeneratedIconComponent('CircleMinusIcon') ?? null
	PlusIcon ??= lookupGeneratedIconComponent('CirclePlusIcon') ?? null
	return {
		start: MinusIcon ? <MinusIcon /> : undefined,
		end: PlusIcon ? <PlusIcon /> : undefined,
	}
}

/** The theme's own accent color, which the highlight uses until you pick one. */
function accentOf(group: ThemeGroup) {
	const tokens = lookupTokens()
	const token = tokens?.default.colors.BACKGROUND_BRAND
	if (!tokens || !token) return null
	const resolved = tokens.default.internal.resolveSemanticColor(group, token)
	return `#${resolved.slice(1, 7)}`
}

const GroupOrder: Record<ThemeGroup, ThemeGroup[]> = {
	light: ['light', 'dark'],
	dark: ['dark', 'light'],
}

const GroupText = {
	light: {
		title: 'Light themes',
		subtitle: 'Used while the Light theme is active.',
	},
	dark: {
		title: 'Dark themes',
		subtitle: 'Used by the Dark, Darker and Midnight themes.',
	},
}

interface GroupProps {
	group: ThemeGroup
	title: string
	subtitle: string
	color: string | null
	opacity: number
	onColor(color: string | null): void
	onOpacityCommit(opacity: number): void
}

function ColorGroup({
	group,
	title,
	subtitle,
	color,
	opacity,
	onColor,
	onOpacityCommit,
}: GroupProps) {
	const accent = accentOf(group)
	// Without the tokens module there is no theme color to show or to start the picker from
	const hex = color ?? accent
	const [current, setCurrent] = useState(opacity)
	const saved = useRef(opacity)
	const icons = sliderIcons()

	// The slider reports a release under two names, so repeats of one value are skipped
	const commit = (next: number) => {
		if (next === saved.current) return
		saved.current = next
		onOpacityCommit(next)
	}

	return (
		<Stack spacing={12}>
			<Stack spacing={4}>
				<Text variant="heading-md/semibold" color="text-strong">
					{title}
				</Text>
				<Text variant="text-sm/medium" color="text-muted">
					{subtitle}
				</Text>
			</Stack>
			<TableRowGroup>
				<TableRow
					label="Color"
					subLabel={color ? hex : hex ? `${hex} (theme color)` : 'Theme color'}
					arrow
					trailing={
						<Animated.View
							style={[styles.swatch, { backgroundColor: hex ?? 'transparent' }]}
						/>
					}
					onPress={() =>
						openColorPicker({
							color: (hex && hexToInt(hex)) || 0,
							defaultColor: (accent && hexToInt(accent)) || 0,
							onSelect: picked => onColor(intToHex(picked)),
						})
					}
				/>
			</TableRowGroup>
			<Card shadow="none" border="none">
				<Stack spacing={12}>
					<Stack direction="horizontal" justify="space-between" align="center">
						<Text variant="text-md/semibold" color="text-default">
							Intensity
						</Text>
						<Text variant="text-md/semibold" color="text-muted">
							{Math.round(current)}%
						</Text>
					</Stack>
					<Slider
						{...sliderProps({
							value: current,
							min: 5,
							max: 100,
							step: 5,
							label: 'Intensity',
							onChange: setCurrent,
							onCommit: commit,
							startIcon: icons.start,
							endIcon: icons.end,
						})}
					/>
					<Animated.View style={styles.sample}>
						<Text variant="text-md/normal" color="text-default">
							{'Search for a '}
						</Text>
						<Animated.View
							style={[
								styles.pill,
								{
									backgroundColor: hex
										? withOpacity(hex, current)
										: 'transparent',
								},
							]}
						>
							<Text variant="text-md/normal" color="text-default">
								nice
							</Text>
						</Animated.View>
						<Text variant="text-md/normal" color="text-default">
							{' word'}
						</Text>
					</Animated.View>
					<Button
						variant="secondary"
						size="sm"
						text="Reset to theme color"
						disabled={color === null && current === DefaultOpacity}
						onPress={() => {
							setCurrent(DefaultOpacity)
							commit(DefaultOpacity)
							onColor(null)
						}}
					/>
				</Stack>
			</Card>
		</Stack>
	)
}

export default function SettingsComponent({
	api: { jsonStorage: storage },
}: SettingsComponentProps) {
	const settings = normalizeSettings(storage.use())
	// Re-renders only when the theme changes; the current theme is read when the screen opens
	const active = useSyncExternalStore(subscribeTheme, currentGroup)

	const save = (update: Partial<Settings>) => {
		// The running plugin follows the storage and redraws with the new color
		storage.set(update)
	}

	return (
		<ScrollView
			style={styles.scroll}
			contentContainerStyle={styles.content}
			showsVerticalScrollIndicator={false}
		>
			<Page>
				<Stack spacing={32}>
					<Text variant="text-sm/medium" color="text-muted">
						{`The highlight color is chosen by theme type. Your current theme type is listed first. Changes apply right away.`}
					</Text>
					{(active === 'light' ? GroupOrder.light : GroupOrder.dark).map(
						group => (
							<ColorGroup
								key={group}
								group={group}
								{...GroupText[group]}
								color={settings[GroupKeys[group].color]}
								opacity={settings[GroupKeys[group].opacity]}
								onColor={color => save({ [GroupKeys[group].color]: color })}
								onOpacityCommit={opacity =>
									save({ [GroupKeys[group].opacity]: opacity })
								}
							/>
						),
					)}
				</Stack>
			</Page>
		</ScrollView>
	)
}

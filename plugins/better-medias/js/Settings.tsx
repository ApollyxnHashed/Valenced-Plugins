import Page from '@valenced/components/Page'
import TableRowAssetIcon from '@valenced/components/TableRowAssetIcon'
import { ToastActionCreators } from '@valenced/discord/actions'
import { Design } from '@valenced/discord/design'
import { Clipboard } from '@valenced/externals/react-native-clipboard'
import { useEffect, useState } from 'react'
import { ScrollView } from 'react-native'
import { call, sendConfig } from './native'
import { buildReport } from './report'
import { defaults } from './config'
import type { PluginSettingsComponent } from '@valenced/plugins/types'
import type { ComponentProps } from 'react'
import type { MediaSettings } from './config'

type SettingsProps = ComponentProps<PluginSettingsComponent<{ jsonStorage: MediaSettings }>>

interface Row {
	key: keyof MediaSettings
	label: string
	subLabel: string
	icon: string
}

const BACKGROUND: Row[] = [
	{
		key: 'backgroundVideo',
		label: 'Videos',
		subLabel: 'Keep playing, with sound, when you leave Discord or lock the screen, and in a floating Picture-in-Picture window',
		icon: 'VideoIcon',
	},
	{ key: 'backgroundAudio', label: 'Audio files', subLabel: 'Keep audio attachments playing in the background', icon: 'MusicIcon' },
	{ key: 'backgroundVoice', label: 'Voice messages', subLabel: 'Keep voice messages playing in the background', icon: 'MicrophoneIcon' },
]

const PLAYBACK: Row[] = [
	{
		key: 'simultaneous',
		label: 'Play several at once',
		subLabel: 'Videos, audio and voice messages play side by side while Discord is open. When you leave, only the newest keeps playing; the others pause.',
		icon: 'LayersIcon',
	},
	{
		key: 'crossChat',
		label: 'Keep videos playing across chats',
		subLabel: 'A video you leave while it plays carries on in a small player you can drag, tap to pause, or close.',
		icon: 'WindowLaunchIcon',
	},
]

const CONTROLS: Row[] = [
	{ key: 'notification', label: 'Notification controls', subLabel: 'Play, pause, a seek bar and the time in your notifications, for the kinds of media kept playing in the background', icon: 'BellIcon' },
]

interface SwitchesProps {
	title: string
	description?: string
	rows: Row[]
	saved: Partial<MediaSettings>
	onChange(key: keyof MediaSettings, value: boolean): void
}

function Switches({ title, description, rows, saved, onChange }: SwitchesProps) {
	return (
		<Design.TableRowGroup title={title} description={description}>
			{rows.map(row => (
				<Design.TableSwitchRow
					key={row.key}
					label={row.label}
					subLabel={row.subLabel}
					icon={<TableRowAssetIcon name={row.icon} />}
					value={typeof saved[row.key] === 'boolean' ? (saved[row.key] as boolean) : defaults[row.key]}
					onValueChange={(value: boolean) => onChange(row.key, value)}
				/>
			))}
		</Design.TableRowGroup>
	)
}

export default function Settings({ api: { jsonStorage: storage } }: SettingsProps) {
	const saved: Partial<MediaSettings> = storage.use() ?? storage.cache ?? {}
	const [status, setStatus] = useState<{ pip?: string; version?: string } | null>(null)
	useEffect(() => {
		void call('status', []).then(text => {
			try {
				setStatus(text ? JSON.parse(text) : {})
			} catch {
				setStatus({})
			}
		})
	}, [])
	const nativeLoaded = !!status?.version

	// The change reaches the native half through the storage subscription in index.tsx; this makes sure it is there once saved.
	const change = (key: keyof MediaSettings, value: boolean) => {
		void storage.set({ [key]: value } as Partial<MediaSettings>).then(sendConfig)
	}

	return (
		<ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 38 }}>
			<Page>
				<Switches title="Keep playing in the background" description="Also with the screen locked." rows={BACKGROUND} saved={saved} onChange={change} />
				<Switches title="Playback" rows={PLAYBACK} saved={saved} onChange={change} />
				<Switches title="Controls" rows={CONTROLS} saved={saved} onChange={change} />
				<Design.TableRowGroup title="Status">
					<Design.TableRow
						label={status === null ? 'Checking…' : nativeLoaded ? 'Native part loaded' : 'Native part not loaded'}
						subLabel={
							nativeLoaded
								? `Picture-in-Picture: ${status?.pip ?? 'unknown'}`
								: 'Notification controls, Picture-in-Picture, the small player and some background playback need it. Restart Discord after installing.'
						}
						icon={<TableRowAssetIcon name={nativeLoaded ? 'CircleCheckIcon' : 'CircleErrorIcon'} />}
					/>
					<Design.TableRow
						label="Copy report"
						subLabel="What the plugin found on this phone. Paste it in the chat if something does not work."
						icon={<TableRowAssetIcon name="CopyIcon" />}
						arrow
						onPress={() => {
							void buildReport().then(text => {
								try {
									Clipboard.setString(text)
									ToastActionCreators.open(`BETTER_MEDIAS_REPORT_${Date.now()}`, { text: 'Report copied' })
								} catch {}
							})
						}}
					/>
				</Design.TableRowGroup>
			</Page>
		</ScrollView>
	)
}

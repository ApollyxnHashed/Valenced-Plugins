import { lookupModule } from '@valenced/modules/finders'
import { withProps } from '@valenced/modules/finders/filters'

// ../discord_common/js/packages/tokens/native.tsx
export interface TokensModule {
	RawColor: Record<string, string>
	SemanticColor: Record<string, unknown>
	default: {
		colors: Record<string, object>
		internal: {
			resolveSemanticColor(theme: string, color: object): string
		}
	}
}

export const tokensFilter = () =>
	withProps<TokensModule>('RawColor', 'SemanticColor')

let cached: TokensModule | undefined

/** The tokens module, or `undefined` when it is not loaded. */
export function lookupTokens() {
	if (cached) return cached
	const [module, id] = lookupModule(tokensFilter(), { cached: true })
	if (id !== undefined) cached = module
	return cached
}

/**
 * 用户配置接口返回结构兼容。
 *
 * 历史版本返回 { userConfig, pageSizeConfig } 嵌套结构，
 * 当前版本直接返回扁平的用户配置（可能是 JSON 字符串）。
 * 统一在这里归一化，避免调用方各自判断结构导致配置被静默忽略。
 */

export interface NormalizedUserConfig {
	userConfig: Record<string, any>
	pageSizeConfig: Record<string, any>
}

function toRecord(value: unknown): Record<string, any> | null {
	if (typeof value === 'string') {
		try {
			return toRecord(JSON.parse(value))
		} catch {
			return null
		}
	}
	if (!value || typeof value !== 'object' || Array.isArray(value)) return null
	return value as Record<string, any>
}

export function normalizeUserConfigPayload(raw: unknown): NormalizedUserConfig | null {
	const record = toRecord(raw)
	if (!record) return null

	const nestedUserConfig = toRecord(record.userConfig)
	if (nestedUserConfig) {
		return {
			userConfig: nestedUserConfig,
			pageSizeConfig: toRecord(record.pageSizeConfig) || {},
		}
	}

	// 扁平结构：除 pageSizeConfig 外的字段都属于用户配置。
	const { pageSizeConfig, ...userConfig } = record
	return {
		userConfig,
		pageSizeConfig: toRecord(pageSizeConfig) || {},
	}
}

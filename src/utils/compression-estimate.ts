export const coverPresets = {
	high: { maxWidth: 600, maxHeight: 900, quality: 85 },
	balanced: { maxWidth: 480, maxHeight: 720, quality: 75 },
	compact: { maxWidth: 360, maxHeight: 540, quality: 65 },
} as const

export const readerPresets = {
	high: { width: 1600, quality: 85 },
	balanced: { width: 1200, quality: 75 },
	compact: { width: 800, quality: 65 },
} as const

export function estimateCompressionSize(maxWidth: number, quality: number, maxHeight?: number) {
	const pixels = maxWidth * (maxHeight ?? maxWidth * 1.5)
	if (!Number.isFinite(pixels) || pixels <= 0 || !Number.isFinite(quality) || quality < 40 || quality > 95) return null
	const density = Math.exp((quality - 75) * 0.037)
	const typicalKB = (pixels / (480 * 720)) * density * (maxHeight === undefined ? 27 : 42)
	const minKB = Math.max(1, Math.round(typicalKB * 0.65))
	const maxKB = Math.max(minKB, Math.round(typicalKB * 1.45))
	return { minKB, maxKB, minMB: Math.round(minKB * 10_000 / 1024), maxMB: Math.round(maxKB * 10_000 / 1024) }
}

export function inIntegerRange(value: unknown, min: number, max: number): boolean {
	if (typeof value !== 'number' && typeof value !== 'string') return false
	const amount = Number(value)
	return Number.isInteger(amount) && amount >= min && amount <= max
}

export const readerCustomWidth = (value: unknown) => inIntegerRange(value, 400, 3200) ? Number(value) : 1200
export const readerCustomQuality = (value: unknown) => inIntegerRange(value, 40, 95) ? Number(value) : 75

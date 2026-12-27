import type { CatalogFile } from '../../src/catalog/types'

export const DEFAULT_NAMES: string
export const MAX_LENGTH: number
export function loadNames(path?: string): Record<string, string>
export function namesMark(names: Record<string, string>): string | null
export function validateNames(names: Record<string, string>, rows: { id: string; name_sq?: string | null; common_rank?: number | null }[]): string[]
export function withNames<T extends Record<string, unknown>>(rows: T[], names: Record<string, string>): T[]
export function nameFile(file: CatalogFile, common: CatalogFile, names: Record<string, string>): CatalogFile

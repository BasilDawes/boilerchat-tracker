import type { Resident, RoomGroup } from "./types"

const RESIDENTS_STORAGE_KEY = "boilerchat_residents"
export const YEARS_STORAGE_KEY = "boilerchat_years"
export const CURRENT_YEAR_STORAGE_KEY = "boilerchat_current_year"

export function loadSavedYears(): string[] {
  try {
    const stored = localStorage.getItem(YEARS_STORAGE_KEY)
    if (stored) {
      const parsed = JSON.parse(stored)
      if (Array.isArray(parsed) && parsed.length > 0) return parsed
    }
  } catch (e) {
    console.error("Failed to load years from localStorage:", e)
  }
  return []
}

export function getResidentsStorageKey(year: string): string {
  return `boilerchat_residents_${year}`
}

export function loadCurrentYear(availableYears: string[]): string {
  try {
    const stored = localStorage.getItem(CURRENT_YEAR_STORAGE_KEY)
    if (stored && availableYears.includes(stored)) return stored
  } catch (e) {
    console.error("Failed to load current year:", e)
  }
  return availableYears[0] ?? ""
}

export function loadSavedResidentsForYear(year: string): Resident[] {
  if (!year) return []
  try {
    const stored = localStorage.getItem(getResidentsStorageKey(year))
    if (stored) {
      const parsed = JSON.parse(stored)
      if (Array.isArray(parsed)) return parsed as Resident[]
    }
    // Backward compatibility for legacy key
    const legacy = localStorage.getItem(RESIDENTS_STORAGE_KEY)
    if (legacy) {
      const parsed = JSON.parse(legacy)
      if (Array.isArray(parsed)) {
        if (parsed.length > 0 && "residents" in parsed[0] && Array.isArray(parsed[0].residents)) {
          return parsed.flatMap((g: RoomGroup) => g.residents)
        }
        return parsed as Resident[]
      }
    }
  } catch (e) {
    console.error("Failed to load residents from localStorage:", e)
  }
  return []
}

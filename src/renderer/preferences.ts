import type { Preferences } from '../shared/preferences'
import { DEFAULT_PREFERENCES } from '../shared/preferences'

let current: Preferences = { ...DEFAULT_PREFERENCES }

export const preferences = (): Preferences => current

export async function loadPreferences(): Promise<Preferences> {
  current = await window.api.getPreferences()
  return current
}

/** Applique un changement localement puis le fait écrire par le process principal. */
export async function updatePreferences(patch: Partial<Preferences>): Promise<Preferences> {
  current = await window.api.setPreferences(patch)
  return current
}

/** Prend en compte un changement décidé ailleurs (menu Apparence). */
export function adoptPreferences(next: Preferences): Preferences {
  current = next
  return current
}

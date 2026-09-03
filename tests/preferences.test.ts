import { describe, expect, it } from 'vitest'
import { DEFAULT_PREFERENCES, mergePreferences } from '../src/core/preferences'

describe('mergePreferences', () => {
  it('renvoie les défauts pour un contenu absent ou aberrant', () => {
    expect(mergePreferences(undefined)).toEqual(DEFAULT_PREFERENCES)
    expect(mergePreferences('cassé')).toEqual(DEFAULT_PREFERENCES)
    expect(mergePreferences(42)).toEqual(DEFAULT_PREFERENCES)
  })

  it('conserve les valeurs valides', () => {
    const merged = mergePreferences({ theme: 'dark', dedupe: false, csvSeparator: ',' })
    expect(merged).toMatchObject({ theme: 'dark', dedupe: false, csvSeparator: ',' })
  })

  it('écarte une valeur hors du domaine autorisé', () => {
    expect(mergePreferences({ theme: 'néon' }).theme).toBe('system')
    expect(mergePreferences({ csvSeparator: '|' }).csvSeparator).toBe(';')
  })

  it('ignore les clés inconnues, y compris d’une version future', () => {
    const merged = mergePreferences({ theme: 'light', futureOption: { deep: true } })
    expect(merged.theme).toBe('light')
    expect(Object.keys(merged).sort()).toEqual(Object.keys(DEFAULT_PREFERENCES).sort())
  })

  it('filtre les colonnes d’export inconnues', () => {
    expect(mergePreferences({ exportColumns: ['email', 'motDePasse'] }).exportColumns).toEqual([
      'email'
    ])
  })

  it('revient au défaut si toutes les colonnes sont invalides', () => {
    expect(mergePreferences({ exportColumns: [] }).exportColumns).toEqual(
      DEFAULT_PREFERENCES.exportColumns
    )
  })

  it('conserve la préférence de restauration de session', () => {
    expect(mergePreferences({ restoreSession: false }).restoreSession).toBe(false)
    expect(mergePreferences({ restoreSession: 'oui' }).restoreSession).toBe(true)
  })
})

import { describe, expect, it } from 'vitest'
import {
  DEFAULT_PREFERENCES,
  fitBoundsToScreens,
  mergePreferences,
  MIN_WINDOW
} from '../src/shared/preferences'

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

  it('impose une taille de fenêtre minimale', () => {
    const merged = mergePreferences({ window: { width: 100, height: 50, x: 10, y: 20 } })
    expect(merged.window).toMatchObject({ width: MIN_WINDOW.width, height: MIN_WINDOW.height })
  })

  it('rejette une géométrie non numérique', () => {
    expect(mergePreferences({ window: { width: 'grand' } }).window).toBeNull()
  })

  it('ignore un dossier d’export vide', () => {
    expect(mergePreferences({ lastExportDirectory: '' }).lastExportDirectory).toBeNull()
  })
})

describe('fitBoundsToScreens', () => {
  const screen = { x: 0, y: 0, width: 1920, height: 1080 }

  it('conserve une position visible', () => {
    const result = fitBoundsToScreens(
      { width: 1200, height: 800, x: 100, y: 80, maximized: false },
      [screen]
    )
    expect(result).toEqual({ width: 1200, height: 800, x: 100, y: 80 })
  })

  it('recentre une fenêtre restée sur un écran débranché', () => {
    const result = fitBoundsToScreens(
      { width: 1200, height: 800, x: 3000, y: 400, maximized: false },
      [screen]
    )
    expect(result.x).toBe(360)
    expect(result.y).toBe(140)
  })

  it('recentre aussi une fenêtre aux coordonnées négatives', () => {
    const result = fitBoundsToScreens(
      { width: 1200, height: 800, x: -2000, y: -900, maximized: false },
      [screen]
    )
    expect(result.x).toBeGreaterThanOrEqual(0)
    expect(result.y).toBeGreaterThanOrEqual(0)
  })

  it('accepte un second écran à gauche', () => {
    const left = { x: -1920, y: 0, width: 1920, height: 1080 }
    const result = fitBoundsToScreens(
      { width: 1000, height: 700, x: -1500, y: 100, maximized: false },
      [screen, left]
    )
    expect(result).toMatchObject({ x: -1500, y: 100 })
  })

  it('réduit une fenêtre plus grande que l’écran', () => {
    const small = { x: 0, y: 0, width: 1024, height: 768 }
    const result = fitBoundsToScreens(
      { width: 2000, height: 1400, x: 5000, y: 5000, maximized: false },
      [small]
    )
    expect(result.width).toBe(1024)
    expect(result.height).toBe(768)
  })

  it('omet la position quand elle n’a jamais été enregistrée', () => {
    const result = fitBoundsToScreens(
      { width: 1200, height: 800, x: null, y: null, maximized: false },
      [screen]
    )
    expect(result).toEqual({ width: 1200, height: 800 })
  })
})

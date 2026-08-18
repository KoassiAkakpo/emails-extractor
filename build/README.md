# build/

Ressources consommées par electron-builder (`directories.buildResources`).

- `icon.png` — 1024×1024, source unique des icônes. electron-builder en dérive
  le `.icns` (macOS) et le `.ico` (Windows) au moment du packaging ; il n'y a
  donc aucun fichier binaire d'icône à maintenir à la main.
  Régénérer avec `npm run icon` (voir `scripts/make-icon.mjs`).
- `entitlements.mac.plist` — entitlements du hardened runtime. Ils ne sont
  appliqués que lorsqu'une identité de signature est fournie.

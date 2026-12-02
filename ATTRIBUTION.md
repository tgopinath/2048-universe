# Asset attribution

Everything in 2048 Universe is either original work made for this project or a permissively licensed open-source resource. No paid assets were used and no third-party images, audio or art files were downloaded.

| Asset | Source | Licence | Commercial use | Attribution |
|---|---|---|---|---|
| Orbitron font | Google Fonts (Matt McInerney) | SIL Open Font License 1.1 | Yes | Not required in-app; noted here |
| Rajdhani font | Google Fonts (Indian Type Foundry) | SIL Open Font License 1.1 | Yes | Not required in-app; noted here |
| Inter font | Google Fonts (Rasmus Andersson) | SIL Open Font License 1.1 | Yes | Not required in-app; noted here |
| Icons | Lucide (`lucide-react`) | ISC | Yes | Licence notice kept in `node_modules/lucide-react/LICENSE` |
| Sound effects + music | Original, synthesized at runtime with WebAudio (`src/lib/sound.ts`) | Project-owned | Yes | — |
| Tiles, glows, particles, grid backgrounds, podiums | Original CSS / SVG / canvas (`src/app/globals.css`, `src/components/Board.tsx`) | Project-owned | Yes | — |
| Avatars and frames | Original generated SVG (`src/components/ui.tsx`) | Project-owned | Yes | — |
| App icon + splash | Original SVG (`public/icon.svg`), rendered to PNG | Project-owned | Yes | — |
| Share cards | Rendered on-device with canvas (`src/lib/share-card.ts`) | Project-owned | Yes | — |

Fonts (latin subset woff2 from Google Fonts) are committed in `src/fonts/` and self-hosted at build time by `next/font/local`, so the web build and the Android/iOS apps work fully offline.

## Libraries (runtime)
Next.js (MIT), React (MIT), Framer Motion (MIT), Supabase JS (MIT), Capacitor + plugins (MIT), Tailwind CSS (MIT).

## Adding assets later
Before adding anything from Kenney, Mixkit, itch.io, Poly Haven, OpenUse or Pixabay, check that specific asset's licence page, confirm commercial use if the game will be monetized, store the file under `public/`, and add a row to the table above.

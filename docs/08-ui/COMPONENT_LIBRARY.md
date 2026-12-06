# Component Library

> **Version:** 1.0

## Shadcn UI Components

Available components from Shadcn UI:

| Component | Location |
|-----------|----------|
| Button | `components/ui/button.tsx` |
| Input | `components/ui/input.tsx` |
| Card | `components/ui/card.tsx` |
| Dialog | `components/ui/dialog.tsx` |
| Table | `components/ui/table.tsx` |
| Dropdown Menu | `components/ui/dropdown-menu.tsx` |
| Avatar | `components/ui/avatar.tsx` |
| Badge | `components/ui/badge.tsx` |
| Select | `components/ui/select.tsx` |
| Tabs | `components/ui/tabs.tsx` |

## Application Components

| Component | Location | Purpose |
|-----------|----------|---------|
| DataTable | `components/shared/data-table.tsx` | Paginated table with sorting |
| EmptyState | `components/shared/empty-state.tsx` | Empty state display |
| ErrorState | `components/shared/error-state.tsx` | Error display with retry |
| ConfirmDialog | `components/shared/confirm-dialog.tsx` | Confirmation dialog |
| SearchInput | `components/shared/search-input.tsx` | Debounced search |
| SectionTitle | `src/app/(admin)/admin/features/ui.tsx` | Numbered section heading `§ 01 — Titre` (Registre charter) |

## SectionTitle — sections numérotées « § 01 »

Charte « Le Registre » : les pages longues numérotent leurs sections en mono
(`§ 01`, `§ 02`…), filet fin dessous + filet signature `via-primary/30`.

```tsx
import { SectionTitle } from "./ui"

<SectionTitle index={1}>Inscriptions — 7 derniers jours</SectionTitle>
<SectionTitle index={2}>Signaux publiés — 7 derniers jours</SectionTitle>
```

- `index` (optionnel) : numéro de section, affiché sur deux chiffres
  (`§ 01`). Sans `index`, le titre seul est rendu (rétro-compatible).
- Le numéro est décoratif : `aria-hidden="true"` pour ne pas être lu en
  doublon par les lecteurs d'écran.
- Numérotation manuelle par page (ordre des sections), pas de compteur CSS :
  explicite et stable quel que soit le rendu conditionnel.
- Pendant email : `sectionTitle(text, index?)` dans `src/lib/email.ts`
  (même rendu `§ NN — Titre`, filet uni `EMAIL_BRAND.line` car les clients
  mail ne supportent pas les dégradés).

## Adding Components

```bash
npx shadcn@latest add button
npx shadcn@latest add dialog
```

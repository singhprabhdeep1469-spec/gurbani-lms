# Contributing

Thank you for helping (sewa). Volunteers of every skill level are welcome: code,
translation, accessibility testing, design, and teaching.

## Ground rules

1. **Never add Gurbani text by hand**: not in code, tests, seeds, translation files or
   screenshots for docs. Scripture enters only through the importer, from a source whose
   licence is verified ([docs/CONTENT_SOURCING.md](docs/CONTENT_SOURCING.md)). Tests use
   neutral placeholder strings.
2. **Never use AI to generate or "fix" Gurbani, translations or meanings.** If you are unsure
   about religious accuracy, open an issue tagged `needs-giani-review`. Don't guess.
3. **No ads, trackers, or Gurbani in playful/decorative places** (footers, animations, 404 pages).
4. **Accessibility is not optional:** keyboard reachable, labelled controls, AA contrast,
   works at 200% zoom.
5. **UI text goes in `src/i18n/messages/`**, never inline.

## Workflow

- Fork, branch, and open a PR. CI must pass: lint, typecheck, unit tests, build, e2e.
- Put authorization checks in `src/lib/auth/rbac.ts` and use `requireUser()` /
  `requirePermission()` in every page and server action. Add a unit test when you add a permission.
- Keep `src/lib/` free of framework and database code so it stays easy to test.
- Schema changes: edit `prisma/schema.prisma`, run `npm run db:migrate -- --name <what>`, and commit the migration.

## Translating the UI

Copy `src/i18n/messages/en.ts` to your language, translate the values only, and open a PR.
A native speaker reviews every translation before it ships.

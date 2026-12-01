# src/core: Mep's pure logic, waiting for its slice

These modules came from Mep (`mep-baseline-2026-12`) with their tests: allergens, costing, stock, scheduler, prep, timings, food safety, techniques, menus, services, sheet, lists, money, names, time, dishes.

They stay here, tested, until the slice that adopts each one moves it into `src/domain` in Gus's vocabulary (GUS_ROADMAP §5; DEVELOPMENT.md §8). Nothing new may import from `src/core`; the guards in `tests/guards` check this.

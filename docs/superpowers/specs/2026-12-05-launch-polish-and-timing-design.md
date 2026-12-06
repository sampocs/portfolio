# Launch polish + backend timing — design

Date: 2026-12-05 · Tier: Medium

## Problem

Recording of a cold launch on device (and a fresh simulator install) showed:

1. **Stale launch snapshot** — iOS kept the launch screen from an earlier build (full-screen splash squeezed into
   Expo's default 100pt box → ~17pt pie). Not a code bug; clears on reinstall/reboot and on the next storyboard change.
2. **Splash → "black" → skeleton** — the native splash auto-hides on the first JS frame; the skeleton then fades in
   from 30% opacity on `#000`, which reads as a blank black screen, and the splash bg (`#050A07`) doesn't match `#000`.
3. **Slow first load** — `get_cached_asset_prices` refreshes when the 5-min TTL lapses, and the 11 Finnhub quotes are
   fetched sequentially (~2.1s measured). Railway app-sleeping is off, so it is not a container cold start.
   Rate limits are strict, so no background keep-warm job.

## Design

### A. Seamless launch (mobile)

- Background is pure black `#000` everywhere: `app.json` (`backgroundColor` + splash plugin), `App.tsx` root view.
- `App.tsx` calls `SplashScreen.preventAutoHideAsync()` at module load.
- New `src/components/LaunchScreen.tsx`: full-screen `#000` view with the pie mark drawn with `react-native-svg`
  at exactly the native splash geometry — 150pt square, centered (same tight-cropped `viewBox="20 20 60 60"` and
  slice paths as `assets/brand/mark-pie.svg`, mint gradient). On its first `onLayout` it calls
  `SplashScreen.hideAsync()` so the native → JS handoff is pixel-identical.
- Animation (reanimated): the three slices brighten in turn — a slow wave (each slice opacity 1 → 0.45 → 1,
  staggered, ~1.2s cycle). Starts at full opacity so frame 0 equals the native splash.
- `AppContent` shows `LaunchScreen` while `isCheckingAuth`, or while authenticated live mode is doing its first
  positions load (`isLoading` and no positions yet). When ready, the launch overlay fades out (~250ms) over the
  rendered app. No minimum display time.
- The skeleton stays for per-screen loads and later fetches; only the initial launch path changes.
- Welcome/demo paths: once `isCheckingAuth` is false and no live fetch is pending, the overlay fades straight away.

### B. Backend timing logs

- `backend/backend/timing.py` (new): logging setup + helpers.
  - FastAPI HTTP middleware: one line per request — `method path status duration_ms`.
  - SQLAlchemy `before_cursor_execute`/`after_cursor_execute` listeners on the engine: log queries slower than
    50ms with duration and the first ~120 chars of SQL (whitespace-collapsed).
- `prices.get_cached_asset_prices`: log when a refresh happens, with Finnhub and CoinGecko durations.
- Logger name `portfolio.timing`, INFO to stdout so it appears in Railway logs.

### C. Parallel Finnhub fetch

- `_get_current_stock_prices` uses a `ThreadPoolExecutor` (max 11 workers, one per ticker) — same number of API
  calls, so rate-limit usage is unchanged. Any `InvalidPriceResponse` still propagates (caller already falls back
  to stale prices).

## Testing

- Backend: pytest for the parallel fetch (mock `_get_current_stock_price`, assert all tickers returned and
  exceptions propagate) and for the slow-query/request log lines (caplog).
- Mobile: `npx tsc --noEmit`; rebuild Release on the simulator and record a launch (frames must go
  splash → identical pie → content with no blank frames); install on device via `make install-ios`.

## Build plan

### Chunk 1 — Mobile launch (Depends on: none)
- Files: `frontend/mobile/App.tsx`, `frontend/mobile/app.json`, new `frontend/mobile/src/components/LaunchScreen.tsx`.
- Slice geometry: reuse the path data from `assets/brand/mark-pie.svg` (copy the three `d` strings + gradient).
- Interfaces consumed: `useData()` → `isCheckingAuth`, `isLoading`, `isAuthenticated`, `dataMode`, `positions`.
- Key decisions: overlay rendered above the app (absolute fill) so the app mounts underneath and the fade reveals it;
  `hideAsync` only after LaunchScreen's first layout.
- Tests: `tsc --noEmit`; simulator recording.

### Chunk 2 — Backend timing + parallel prices (Depends on: none)
- Files: new `backend/backend/timing.py`, `backend/backend/main.py` (install middleware + listeners),
  `backend/backend/scrapers/prices.py` (parallel fetch, refresh timing log), new `backend/tests/test_timing.py`,
  `backend/tests/test_prices_parallel.py`.
- Follow repo Python conventions (module-qualified imports, typed signatures, named args).
- Tests: the pytest files above; full backend suite passes.

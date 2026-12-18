# Portfolio Google Sheet

`Portfolio.gs` is a Google Apps Script that fills a "Portfolio" tab from the app's `/positions`
API, so the sheet shows the same numbers as the app. It only refreshes when you pick
**Portfolio → Refresh** from the menu; nothing runs on a schedule.

## Setup (once)

1. Open the spreadsheet → **Extensions → Apps Script**.
2. Replace the contents of `Code.gs` with `Portfolio.gs` from this folder and click **Save**.
3. Reload the spreadsheet. A **Portfolio** menu appears.
4. **Portfolio → Set API token…** and paste the backend's `FASTAPI_SECRET` (the access code the app
   used before it switched to Sign in with Apple; the API still accepts it).
   The first menu click asks you to authorize the script (it needs to edit this spreadsheet
   and call the API).
5. **Portfolio → Refresh**.

## What survives a refresh

- **Periodic Buy** (cell E2): your monthly budget; the Periodic Buy column is `E2 × target`.
- **Adjusted Periodic Buy** (column N): matched by ticker, so it follows the asset if rows move.

Everything else on the "Portfolio" tab is rewritten each time. Other tabs are never touched.

## Layout

Summary row (Total Cost, Total Value, Return %, Return $, Periodic Buy, Last Refreshed) covering every
position, like the app. Below it, only assets with a non-zero target are listed (so sold-off or
parked assets like ETH, TIA and the crypto stocks drop out), grouped by market (Stocks blue, Crypto orange, Alternatives purple) and segment. Group and
segment rows sum the rows beneath them. Drift is current minus target (green = over target,
red = under). The Allocation bar shows current allocation, with the gap to target in grey or the
overshoot in red.

Return $ / Return % are cash out over cash in (value + sells − buys), the same as the app.

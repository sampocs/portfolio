/**
 * Portfolio -> Google Sheet sync (Google Apps Script).
 *
 * Adds a "Portfolio" menu to the spreadsheet. "Refresh" pulls /positions from the portfolio API
 * and rewrites the "Portfolio" tab: a summary row, then assets with a non-zero target grouped by
 * market and segment, with targets, allocation drift, periodic buys, holdings and returns. Numbers
 * match the app because they come from the same endpoint.
 *
 * Your inputs survive a refresh: the Periodic Buy budget (E2) and each asset's Adjusted Periodic
 * Buy (column N, matched by ticker). Everything else on the tab is rewritten.
 *
 * Setup: see sheets/README.md.
 */

const API_URL = 'https://portfolio-backend-production-29dc.up.railway.app';
const TOKEN_PROPERTY = 'PORTFOLIO_API_TOKEN';
const SHEET_NAME = 'Portfolio';
const DEFAULT_PERIODIC_BUY = 1000;

const SUMMARY_HEADER_ROW = 1;
const SUMMARY_VALUE_ROW = 2;
const TABLE_HEADER_ROW = 4;
const FIRST_DATA_ROW = 5;
const PERIODIC_BUY_CELL = '$E$2';

const SUMMARY_HEADERS = ['Total Cost', 'Total Value', 'Return %', 'Return $', 'Periodic Buy', 'Last Refreshed'];
const COLUMNS = [
  'Asset', 'Description', 'Asset Target', 'Current Allocation', 'Drift', 'Shares', 'Price', 'Average Buy Price',
  'Value', 'Return $', 'Return %', 'Allocation', 'Periodic Buy', 'Adjusted Periodic Buy',
];
const COL = {
  ASSET: 1, DESCRIPTION: 2, TARGET: 3, CURRENT: 4, DRIFT: 5, SHARES: 6, PRICE: 7, AVERAGE: 8,
  VALUE: 9, RETURN: 10, RETURN_PCT: 11, BAR: 12, BUY: 13, ADJUSTED: 14,
};
const ADJUSTED_HEADER = 'Adjusted Periodic Buy';

// Sections are listed in this order; anything the API adds later goes after them, alphabetically
const MARKET_ORDER = ['Stocks', 'Crypto', 'Alternatives'];
const SEGMENT_ORDER = ['Stock ETFs', 'Crypto Tokens', 'Crypto Stocks', 'Gold', 'Real Estate'];

const PALETTES = {
  Stocks: { strong: '#1a73e8', group: '#d2e3fc', segment: '#e8f0fe', bar: '#8ab4f8', text: '#174ea6' },
  Crypto: { strong: '#e37400', group: '#fde3c4', segment: '#feefe3', bar: '#fbbc66', text: '#b06000' },
  Alternatives: { strong: '#9334e6', group: '#e9d2fd', segment: '#f3e8fd', bar: '#c58af9', text: '#681da8' },
};
const FALLBACK_PALETTE = { strong: '#5f6368', group: '#e8eaed', segment: '#f1f3f4', bar: '#bdc1c6', text: '#3c4043' };
const BAR_UNDER_TARGET_COLOR = '#dadce0';
const BAR_OVER_TARGET_COLOR = '#f28b82';
const GAIN_COLOR = '#188038';
const LOSS_COLOR = '#d93025';
const TEXT_COLOR = '#202124';
const MUTED_COLOR = '#80868b';

const FORMAT = {
  PERCENT: '0%',
  SIGNED_PERCENT: '+0.0%;-0.0%;0.0%',
  USD: '$#,##0',
  USD_CENTS: '$#,##0.00',
  SIGNED_USD: '+$#,##0;-$#,##0;$0',
  WHOLE_SHARES: '#,##0',
  FRACTIONAL_SHARES: '#,##0.00##',
  TEXT: '@',
  TIMESTAMP: 'mmm d, h:mm am/pm',
};

const ROW_KIND = { GROUP: 'group', SEGMENT: 'segment', ASSET: 'asset', TOTAL: 'total' };
const SEGMENT_INDENT = '  ';
const ASSET_INDENT = '    ';

// ---------------------------------------------------------------------------------------------
// Menu actions
// ---------------------------------------------------------------------------------------------

function onOpen() {
  SpreadsheetApp.getUi()
    .createMenu('Portfolio')
    .addItem('Refresh', 'refreshPortfolio')
    .addItem('Set API token…', 'setApiToken')
    .addToUi();
}

function setApiToken() {
  const ui = SpreadsheetApp.getUi();
  const response = ui.prompt('Portfolio API token', 'Paste the same password you use to log in to the app.', ui.ButtonSet.OK_CANCEL);
  if (response.getSelectedButton() !== ui.Button.OK) return;

  PropertiesService.getScriptProperties().setProperty(TOKEN_PROPERTY, response.getResponseText().trim());
  ui.alert('Saved. Run Portfolio → Refresh to load your positions.');
}

function refreshPortfolio() {
  const sheet = getOrCreateSheet_();

  // Read the user's inputs before anything is cleared
  const periodicBuy = readPeriodicBuy_(sheet);
  const adjustedByAsset = readAdjustedBuys_(sheet);

  const positions = fetchPositions_();
  const layout = buildLayout(positions, adjustedByAsset);

  writeSummary_(sheet, layout.summary, periodicBuy);
  writeTable_(sheet, layout);
  SpreadsheetApp.getActive().toast(`Loaded ${positions.length} positions`, 'Portfolio', 3);
}

// ---------------------------------------------------------------------------------------------
// Layout (pure: no Sheets calls, so it can be checked outside Apps Script)
// ---------------------------------------------------------------------------------------------

/**
 * Turns API positions into the sheet's rows. Each row carries its cell values (formulas as
 * "=..." strings), number formats, and the market palette used to colour it.
 */
function buildLayout(rawPositions, adjustedByAsset) {
  const allPositions = rawPositions.map(normalizePosition_);

  // Only assets you're still buying get a row; the summary row still covers everything, like the app
  const positions = allPositions.filter((p) => p.target > 0);
  const maxBarValue = barScaleMax_(positions);
  const rows = [];
  const groupRowNumbers = [];
  const nextRowNumber = () => FIRST_DATA_ROW + rows.length;

  for (const market of orderedKeys_(positions.map((p) => p.market), MARKET_ORDER)) {
    const palette = PALETTES[market] || FALLBACK_PALETTE;
    const marketPositions = positions.filter((p) => p.market === market);
    const groupRow = { kind: ROW_KIND.GROUP, palette, rowNumber: nextRowNumber() };
    rows.push(groupRow);
    groupRowNumbers.push(groupRow.rowNumber);

    // Each segment row sums the asset rows directly beneath it
    const segmentRowNumbers = [];
    for (const segment of orderedKeys_(marketPositions.map((p) => p.segment), SEGMENT_ORDER)) {
      const segmentPositions = marketPositions
        .filter((p) => p.segment === segment)
        .sort((a, b) => b.target - a.target || b.value - a.value || a.asset.localeCompare(b.asset));
      const segmentRow = { kind: ROW_KIND.SEGMENT, palette, rowNumber: nextRowNumber() };
      rows.push(segmentRow);
      segmentRowNumbers.push(segmentRow.rowNumber);

      for (const position of segmentPositions) {
        rows.push(assetRow_(position, nextRowNumber(), palette, adjustedByAsset[position.asset], maxBarValue));
      }
      const assetRange = { first: segmentRow.rowNumber + 1, last: nextRowNumber() - 1 };
      Object.assign(segmentRow, subtotalRow_(SEGMENT_INDENT + segment, segmentPositions, sumRange_(assetRange)));
    }

    Object.assign(groupRow, subtotalRow_(market.toUpperCase(), marketPositions, sumCells_(segmentRowNumbers)));
  }

  const totalRow = totalRow_(positions, nextRowNumber(), groupRowNumbers);
  rows.push(totalRow);
  return { rows, summary: summarize_(allPositions) };
}

function assetRow_(position, rowNumber, palette, adjustedBuy, maxBarValue) {
  const target = cell_(COL.TARGET, rowNumber);
  const current = cell_(COL.CURRENT, rowNumber);
  const hasHoldings = position.quantity !== 0;
  const hasBuys = position.buys !== 0;

  // Bar = current allocation; the second segment shows the gap to target (grey) or the overshoot (red)
  const bar = `=SPARKLINE({MIN(${target},${current}),ABS(${current}-${target})},` +
    `{"charttype","bar";"max",${maxBarValue};"color1","${palette.bar}";` +
    `"color2",IF(${current}>${target},"${BAR_OVER_TARGET_COLOR}","${BAR_UNDER_TARGET_COLOR}")})`;

  const cells = {
    [COL.ASSET]: [ASSET_INDENT + position.asset, FORMAT.TEXT],
    [COL.DESCRIPTION]: [position.description, FORMAT.TEXT],
    [COL.TARGET]: [position.target / 100, FORMAT.PERCENT],
    [COL.CURRENT]: [position.currentAllocation / 100, FORMAT.PERCENT],
    [COL.DRIFT]: [`=${current}-${target}`, FORMAT.SIGNED_PERCENT],
    [COL.BUY]: [`=${PERIODIC_BUY_CELL}*${target}`, FORMAT.USD],
    [COL.ADJUSTED]: [adjustedBuy === undefined ? '' : adjustedBuy, FORMAT.USD],
    [COL.SHARES]: [hasHoldings ? position.quantity : '', Number.isInteger(position.quantity) ? FORMAT.WHOLE_SHARES : FORMAT.FRACTIONAL_SHARES],
    [COL.PRICE]: [position.price || '', FORMAT.USD_CENTS],
    [COL.AVERAGE]: [hasHoldings ? position.averagePrice : '', FORMAT.USD_CENTS],
    [COL.VALUE]: [hasHoldings ? position.value : '', FORMAT.USD],
    [COL.RETURN]: [hasBuys ? position.totalReturn : '', FORMAT.SIGNED_USD],
    [COL.RETURN_PCT]: [hasBuys ? position.returns / 100 : '', FORMAT.SIGNED_PERCENT],
    [COL.BAR]: [bar, FORMAT.TEXT],
  };
  return { kind: ROW_KIND.ASSET, palette, rowNumber, ...toRowArrays_(cells) };
}

// Group and segment rows: allocation and value columns are formulas over the rows they cover;
// Return % needs total buys, which the sheet doesn't show, so it is written as a value
function subtotalRow_(label, positions, sumOf) {
  const cells = {
    [COL.ASSET]: [label, FORMAT.TEXT],
    [COL.TARGET]: [sumOf(COL.TARGET), FORMAT.PERCENT],
    [COL.CURRENT]: [sumOf(COL.CURRENT), FORMAT.PERCENT],
    [COL.VALUE]: [sumOf(COL.VALUE), FORMAT.USD],
    [COL.RETURN]: [sumOf(COL.RETURN), FORMAT.SIGNED_USD],
    [COL.RETURN_PCT]: [returnFraction_(positions), FORMAT.SIGNED_PERCENT],
  };
  const arrays = toRowArrays_(cells);
  return { ...arrays, driftFromRow: true };
}

function totalRow_(positions, rowNumber, groupRowNumbers) {
  const sumGroups = sumCells_(groupRowNumbers);
  const lastAssetRow = rowNumber - 1;
  const sumColumn = (column) => `=SUM(${cell_(column, FIRST_DATA_ROW)}:${cell_(column, lastAssetRow)})`;
  const cells = {
    [COL.DESCRIPTION]: ['Total', FORMAT.TEXT],
    [COL.TARGET]: [sumGroups(COL.TARGET), FORMAT.PERCENT],
    [COL.CURRENT]: [sumGroups(COL.CURRENT), FORMAT.PERCENT],
    [COL.BUY]: [sumColumn(COL.BUY), FORMAT.USD],
    [COL.ADJUSTED]: [sumColumn(COL.ADJUSTED), FORMAT.USD],
    [COL.VALUE]: [sumGroups(COL.VALUE), FORMAT.USD],
    [COL.RETURN]: [sumGroups(COL.RETURN), FORMAT.SIGNED_USD],
    [COL.RETURN_PCT]: [returnFraction_(positions), FORMAT.SIGNED_PERCENT],
  };
  return { kind: ROW_KIND.TOTAL, palette: null, rowNumber, ...toRowArrays_(cells) };
}

// Same totals the app shows: cost basis, market value, and cash-out over cash-in return
function summarize_(positions) {
  const sum = (field) => positions.reduce((total, p) => total + p[field], 0);
  return {
    totalCost: sum('cost'),
    totalValue: sum('value'),
    totalReturn: sum('totalReturn'),
    returnFraction: returnFraction_(positions),
  };
}

function normalizePosition_(position) {
  return {
    asset: position.asset,
    market: position.market,
    segment: position.segment,
    description: position.description,
    target: Number(position.target_allocation),
    currentAllocation: Number(position.current_allocation),
    price: Number(position.current_price),
    averagePrice: Number(position.average_price),
    quantity: Number(position.quantity),
    cost: Number(position.cost),
    value: Number(position.value),
    buys: Number(position.buys),
    totalReturn: Number(position.total_return),
    returns: Number(position.returns),
  };
}

function returnFraction_(positions) {
  const buys = positions.reduce((total, p) => total + p.buys, 0);
  const totalReturn = positions.reduce((total, p) => total + p.totalReturn, 0);
  return buys === 0 ? '' : totalReturn / buys;
}

// Bars share one scale, rounded up to the next 5% so the biggest one doesn't touch the edge
function barScaleMax_(positions) {
  const largest = Math.max(0.05, ...positions.map((p) => Math.max(p.target, p.currentAllocation) / 100));
  return Math.ceil(largest * 20) / 20;
}

function orderedKeys_(keys, preferredOrder) {
  const unique = [...new Set(keys)];
  const known = preferredOrder.filter((key) => unique.includes(key));
  const extra = unique.filter((key) => !preferredOrder.includes(key)).sort();
  return [...known, ...extra];
}

function toRowArrays_(cellsByColumn) {
  const values = COLUMNS.map((_, index) => (cellsByColumn[index + 1] || [''])[0]);
  const formats = COLUMNS.map((_, index) => (cellsByColumn[index + 1] || ['', FORMAT.TEXT])[1]);
  return { values, formats };
}

function sumRange_(range) {
  return (column) => `=SUM(${cell_(column, range.first)}:${cell_(column, range.last)})`;
}

function sumCells_(rowNumbers) {
  return (column) => (rowNumbers.length ? '=' + rowNumbers.map((row) => cell_(column, row)).join('+') : 0);
}

function cell_(column, row) {
  return String.fromCharCode(64 + column) + row;
}

// ---------------------------------------------------------------------------------------------
// Sheets I/O
// ---------------------------------------------------------------------------------------------

function getOrCreateSheet_() {
  const spreadsheet = SpreadsheetApp.getActive();
  return spreadsheet.getSheetByName(SHEET_NAME) || spreadsheet.insertSheet(SHEET_NAME);
}

function readPeriodicBuy_(sheet) {
  const value = sheet.getRange(PERIODIC_BUY_CELL).getValue();
  return value === '' ? DEFAULT_PERIODIC_BUY : value;
}

// Adjusted buys are keyed by ticker so they follow the asset if rows move between refreshes.
// The column is found by its header, so inputs carry over even if the column layout changed.
function readAdjustedBuys_(sheet) {
  const lastRow = sheet.getLastRow();
  const lastColumn = sheet.getLastColumn();
  if (lastRow < FIRST_DATA_ROW || lastColumn === 0) return {};

  const headers = sheet.getRange(TABLE_HEADER_ROW, 1, 1, lastColumn).getValues()[0];
  const adjustedColumn = headers.indexOf(ADJUSTED_HEADER) + 1;
  if (adjustedColumn === 0) return {};

  const rowCount = lastRow - FIRST_DATA_ROW + 1;
  const tickers = sheet.getRange(FIRST_DATA_ROW, COL.ASSET, rowCount, 1).getValues();
  const adjusted = sheet.getRange(FIRST_DATA_ROW, adjustedColumn, rowCount, 1).getValues();
  const result = {};
  tickers.forEach(([ticker], index) => {
    const value = adjusted[index][0];
    if (String(ticker).startsWith(ASSET_INDENT) && value !== '') result[String(ticker).trim()] = value;
  });
  return result;
}

function fetchPositions_() {
  const token = PropertiesService.getScriptProperties().getProperty(TOKEN_PROPERTY);
  if (!token) throw new Error('No API token yet. Run Portfolio → Set API token… first.');

  const response = UrlFetchApp.fetch(`${API_URL}/positions`, {
    headers: { Authorization: `Bearer ${token}` },
    muteHttpExceptions: true,
  });
  const status = response.getResponseCode();
  if (status === 401) throw new Error('The API rejected the token. Run Portfolio → Set API token… again.');
  if (status !== 200) throw new Error(`The API returned ${status}: ${response.getContentText().slice(0, 200)}`);
  return JSON.parse(response.getContentText());
}

function writeSummary_(sheet, summary, periodicBuy) {
  sheet.getRange(SUMMARY_HEADER_ROW, 1, 1, SUMMARY_HEADERS.length)
    .setValues([SUMMARY_HEADERS])
    .setFontWeight('bold')
    .setBorder(null, null, true, null, null, null);

  const values = sheet.getRange(SUMMARY_VALUE_ROW, 1, 1, SUMMARY_HEADERS.length);
  values.setValues([[summary.totalCost, summary.totalValue, summary.returnFraction, summary.totalReturn, periodicBuy, new Date()]]);
  values.setNumberFormats([[FORMAT.USD_CENTS, FORMAT.USD_CENTS, FORMAT.SIGNED_PERCENT, FORMAT.SIGNED_USD, FORMAT.USD, FORMAT.TIMESTAMP]]);
  values.setFontColors([[TEXT_COLOR, TEXT_COLOR, signColor_(summary.returnFraction), signColor_(summary.totalReturn), TEXT_COLOR, MUTED_COLOR]]);
}

function writeTable_(sheet, layout) {
  const width = COLUMNS.length;

  // Wipe the old table (values, formats, borders) so removed assets don't linger
  const staleRows = Math.max(sheet.getMaxRows() - TABLE_HEADER_ROW + 1, 1);
  sheet.getRange(TABLE_HEADER_ROW, 1, staleRows, Math.max(sheet.getMaxColumns(), width)).clear();

  sheet.getRange(TABLE_HEADER_ROW, 1, 1, width)
    .setValues([COLUMNS])
    .setFontWeight('bold')
    .setBorder(null, null, true, null, null, null, TEXT_COLOR, SpreadsheetApp.BorderStyle.SOLID_MEDIUM);

  // Subtotal rows get their drift formula here, now that every row number is final
  const rows = layout.rows.map((row) => {
    if (!row.driftFromRow) return row;
    const values = [...row.values];
    values[COL.DRIFT - 1] = `=${cell_(COL.CURRENT, row.rowNumber)}-${cell_(COL.TARGET, row.rowNumber)}`;
    const formats = [...row.formats];
    formats[COL.DRIFT - 1] = FORMAT.SIGNED_PERCENT;
    return { ...row, values, formats };
  });

  // Values, number formats and colours go in as whole blocks: one call each instead of per cell
  const range = sheet.getRange(FIRST_DATA_ROW, 1, rows.length, width);
  range.setNumberFormats(rows.map((row) => row.formats));
  range.setValues(rows.map((row) => row.values));
  range.setBackgrounds(rows.map((row) => Array(width).fill(rowBackground_(row))));
  range.setFontWeights(rows.map((row) => Array(width).fill(row.kind === ROW_KIND.ASSET ? 'normal' : 'bold')));
  range.setFontColors(rows.map((row) => Array(width).fill(rowTextColor_(row))));

  drawSectionEdges_(sheet, rows);
  applySignColors_(sheet, rows.length);
  sheet.setFrozenRows(TABLE_HEADER_ROW);
  sheet.autoResizeColumns(1, width);
  sheet.setColumnWidth(COL.BAR, 160);
}

// A thick coloured line down column A marks each market's section
function drawSectionEdges_(sheet, rows) {
  let start = 0;
  rows.forEach((row, index) => {
    const next = rows[index + 1];
    const sectionEnds = !next || next.kind === ROW_KIND.GROUP || next.kind === ROW_KIND.TOTAL;
    if (row.kind === ROW_KIND.GROUP) start = index;
    if (!sectionEnds || !row.palette) return;
    sheet.getRange(FIRST_DATA_ROW + start, COL.ASSET, index - start + 1, 1)
      .setBorder(null, true, null, null, null, null, row.palette.strong, SpreadsheetApp.BorderStyle.SOLID_THICK);
  });
}

// Drift: green when over target, red when under. Returns: green for gains, red for losses.
function applySignColors_(sheet, rowCount) {
  const columnRange = (column) => sheet.getRange(FIRST_DATA_ROW, column, rowCount, 1);
  const rule = (range, condition, color) => SpreadsheetApp.newConditionalFormatRule()
    .setRanges([range])[condition](0)
    .setFontColor(color)
    .build();

  const drift = columnRange(COL.DRIFT);
  const returns = [columnRange(COL.RETURN), columnRange(COL.RETURN_PCT)];
  sheet.setConditionalFormatRules([
    rule(drift, 'whenNumberGreaterThan', GAIN_COLOR),
    rule(drift, 'whenNumberLessThan', LOSS_COLOR),
    ...returns.flatMap((range) => [
      rule(range, 'whenNumberGreaterThan', GAIN_COLOR),
      rule(range, 'whenNumberLessThan', LOSS_COLOR),
    ]),
  ]);
}

function rowBackground_(row) {
  if (row.kind === ROW_KIND.GROUP) return row.palette.group;
  if (row.kind === ROW_KIND.SEGMENT) return row.palette.segment;
  return '#ffffff';
}

function rowTextColor_(row) {
  return row.kind === ROW_KIND.GROUP ? row.palette.text : TEXT_COLOR;
}

function signColor_(value) {
  if (value === '' || value === 0) return TEXT_COLOR;
  return value > 0 ? GAIN_COLOR : LOSS_COLOR;
}

// Lets the layout be checked with Node outside Apps Script; ignored by Apps Script itself
if (typeof module !== 'undefined') module.exports = { buildLayout };

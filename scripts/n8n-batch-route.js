/**
 * After "Read Master sheet rows" — tag rows for Validate sheet row.
 * Schedule batch path sets batch_go_only; sheet trigger path does not.
 */
const rows = $input.all().map((i) => i.json).filter((r) => r && typeof r === 'object');

let batchGoOnly = false;
try {
  batchGoOnly = $('Schedule batch').all().length > 0;
} catch {
  batchGoOnly = false;
}

function rowNum(r) {
  const n = r.row_number ?? r.__rowNumber ?? r.__row;
  const num = Number(n);
  return Number.isFinite(num) ? num : 999999;
}

let list = rows.filter((r) => {
  const url = String(r['Product URL'] || '').trim();
  if (url === 'Product URL' || url.toLowerCase() === 'product url') return false;
  return true;
});

if (batchGoOnly) {
  list = list.filter((r) => /^go$/i.test(String(r['Batch run'] || '').trim()));
  if (list.length === 0) {
    return [{
      json: {
        _workflow_status: 'nothing_to_process',
        _message: 'No rows with Batch run = GO. Set GO on rows you want, then wait for the schedule.',
        _rows_checked: rows.length,
        _batch_go_only: true,
      },
    }];
  }
}

list.sort((a, b) => rowNum(a) - rowNum(b));

// Google Sheets read often omits row_number — stamp stable sheet order (row 2 = first data row).
let nextRow = 2;
const stamped = list.map((r) => {
  let rowNumber = r.row_number ?? r.__rowNumber ?? r.__row;
  if (!Number.isFinite(Number(rowNumber))) {
    rowNumber = nextRow;
    nextRow += 1;
  } else {
    nextRow = Math.max(nextRow, Number(rowNumber) + 1);
  }
  return {
    ...r,
    row_number: Number(rowNumber),
  };
});

// One product per schedule tick — avoids racing row 2 while you only marked row 10 GO.
const toEmit = batchGoOnly && stamped.length > 0 ? [stamped[0]] : stamped;

return toEmit.map((r) => ({
  json: {
    ...r,
    _batch_go_only: batchGoOnly,
    _batch_row_pick: batchGoOnly ? r.row_number : null,
  },
}));

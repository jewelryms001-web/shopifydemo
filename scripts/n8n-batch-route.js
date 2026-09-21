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

return list.map((r) => ({
  json: {
    ...r,
    _batch_go_only: batchGoOnly,
  },
}));

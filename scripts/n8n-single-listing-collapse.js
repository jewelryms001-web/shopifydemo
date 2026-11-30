// Collapse parallel items to one listing run (n8n vision / IF fan-out).
const items = $input.all();
const primary = items[0]?.json ?? {};
const row = $('Active product row').first().json;
return [{ json: { ...row, ...primary } }];
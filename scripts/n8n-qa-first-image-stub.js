// QA-first images pilot — copy/listing phase before Photoroom/mannequin.
const row = $('Active product row').first().json;
const url = String(row['Product image URL'] || row.validated_image_url || '').trim();
if (!url) {
  throw new Error(
    'QA-first pilot: missing Product image URL from scrape — cannot run copy-only phase',
  );
}

return [
  {
    json: {
      ...row,
      qa_first_pilot: true,
      qa_first_copy_phase: true,
      skip_photoroom: true,
      image_views_status: 'PENDING_QA',
      data: {
        image: { url },
        url,
        display_url: url,
      },
      frontUrl: url,
      reused_photoroom: false,
      gateway_mannequin_views: false,
    },
  },
];
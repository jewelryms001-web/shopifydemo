// QA-first images pilot — copy/listing phase before Photoroom/mannequin.
const row = $('Active product row').first().json;
const url = String(row['Product image URL'] || row.validated_image_url || '').trim();
if (!url) {
  throw new Error(
    'QA-first pilot: missing Product image URL from scrape — cannot run copy-only phase',
  );
}

const qa = String(row['QA Status'] || '').trim().toUpperCase();
const score = Number(row['AI Score'] || 0);
const shopifyUrl = String(row['Shopify Product URL'] || '').trim();

/** Listing + QA only while copy is missing or failed — not after PASS (post-QA image path). */
const needsCopyPhase =
  !shopifyUrl &&
  !['PASS', 'PASS_NO_IMAGE'].includes(qa) &&
  (qa === '' || qa === 'FAIL' || qa === 'FAIL_COPY' || qa === 'RETRY' || score < 90);

if (needsCopyPhase) {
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
}

return [
  {
    json: {
      ...row,
      qa_first_pilot: true,
      qa_first_copy_phase: false,
      skip_photoroom: false,
      image_views_status: String(row['Image views status'] || 'PENDING_QA').trim() || 'PENDING_QA',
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
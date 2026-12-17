// The sidebar badge for a client (Chris 2026-12-03): the live Arive stage,
// the same one My Pipeline shows, never the label saved on the client when it
// was created (that label was never updated: a file in Conditions still read
// "Lead").
//
//   Lead          Arive Application or Qualification
//   Pre-Approved  Arive Pre-Approved
//   Live          in process: Submitted through Clear to Close
//   Funded        funded / closed
//   (no badge)    no Arive file in the pipeline: a Blueprint-only client.
//                 A client saved as a lead (flyer, Ops share) with no file
//                 yet still reads Lead.
//
// `row` is the client's My Pipeline row (pipelineRowFor in api.js) or null.
// `snapshot` is the client's live loan (`live_loan`, what the "Conditionally
// approved" banner reads) when the client is open. It wins over a missing or
// lead row, so the badge and the banner never disagree (Chris 2026-12-16).
// `answered` is false while My Pipeline could not be read: the saved label is
// not trusted then. William Morthel, conditionally approved, read Lead.

// `short` is the sidebar badge, where a row has little room (Pre-Approved
// took a third of it, Chris 2026-12-03); `label` everywhere else.
export const STAGES = {
  lead: { label: 'Lead', color: '#8b7bf0' },
  pre_approved: { label: 'Pre-Approved', short: 'Pre-Appr', color: '#0ea5a4' },
  live: { label: 'Live', color: '#3B6BF5' },
  funded: { label: 'Funded', color: '#12a150' },
};

const FUNDED = new Set(['LOAN_FUNDED', 'BROKER_CHECK_RECEIVED', 'COMMISSION_PAID']);

export function clientStage(row, savedStatus = '', { snapshot = null, answered = true } = {}) {
  if (snapshot?.stage && (!row || row.class === 'lead')) return FUNDED.has(snapshot.stage) ? 'funded' : 'live';
  if (row) {
    if (row.class === 'funded') return 'funded';
    if (row.class === 'lead') return row.status === 'PREAPPROVED' ? 'pre_approved' : 'lead';
    return 'live';
  }
  return answered && savedStatus === 'lead' ? 'lead' : '';
}

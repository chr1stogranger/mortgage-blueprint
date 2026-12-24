// A made-up closed Arive file in the shape Ops' blueprint-import answers. Tests only.
export const closedFile = (prefill = {}, loan = {}, borrower = {}) => ({
  borrower: { name: "Sample Person", email: "sample@example.com", phone: "", credit_score: 760, first_time_buyer: false, ...borrower },
  coborrower: null,
  prefill: { isRefi: false, loanType: "Conventional", loanPurpose: "Purchase Primary", propType: "Single Family", term: 30, creditScore: 760, rate: 6.625,
    city: "Oakland", propertyState: "California", salesPrice: 800000, downPct: 25, includeEscrow: true, escrowInsWaived: false, ...prefill },
  deal_team: [],
  loan: { arive_loan_id: "1", status: "FUNDED", mortgage_type: "Conventional", purpose: "Purchase", funded_date: "2026-04-24", base_loan_amount: 600000, total_loan_amount: 600000, property_value: 800000, occupancy: "Primary", ...loan },
});

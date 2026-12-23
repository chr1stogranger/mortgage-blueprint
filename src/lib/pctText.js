// A percent as people read it: two decimals at most, and none it does not
// need ("20", "55.56"). A down payment typed in dollars is stored as an uneven
// percent (55.555556), which must never reach the screen or a PDF as is.
export const pctText = (v) => String(+(Number(v) || 0).toFixed(2));

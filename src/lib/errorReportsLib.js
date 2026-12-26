// The two Sentry calls the app makes, named one by one so the build keeps only
// what they need. Asking for the whole library by a dynamic import would pull
// in replay, tracing and feedback too (about 450 KB against about 100 KB).
export { init, captureException } from '@sentry/react';

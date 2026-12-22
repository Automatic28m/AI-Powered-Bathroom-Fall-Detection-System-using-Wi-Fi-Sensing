// model_version values that mark falls which are NOT real detections. Plain data, so
// the scripts, the server and the browser can all import it.

/** Written by the seed script and npm run db:fall:test */
export const TEST_MODEL_VERSION = 'test-seed'

/** Written by the admin's "จำลองการล้ม" button (/api/simulate-fall) */
export const SIMULATED_MODEL_VERSION = 'simulated'

export const TEST_MODEL_VERSIONS = [TEST_MODEL_VERSION, SIMULATED_MODEL_VERSION]

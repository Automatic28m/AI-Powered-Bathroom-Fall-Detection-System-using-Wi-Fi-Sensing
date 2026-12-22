// The demo button "จำลองการล้ม" makes fall events that look real to the whole system
// (banner, alarm, and real emails when ai-service is sending them), so it is off unless
// ALLOW_FALL_SIMULATION=1. Never set it on the real server outside a demo.

/** Read at request time, so one build works with the button on or off */
export const simulationAllowed = () => process.env.ALLOW_FALL_SIMULATION === '1'

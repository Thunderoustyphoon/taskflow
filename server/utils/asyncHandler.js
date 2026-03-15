// ------------------------------------------------------------------
// asyncHandler — Chai aur Code pattern
// Wraps async route handlers so thrown errors are forwarded to next()
// rather than crashing the process or returning unhandled rejections.
//
// Before (every controller):
//   export async function getBoards(req, res, next) {
//     try { ... } catch (err) { next(err); }
//   }
//
// After:
//   export const getBoards = asyncHandler(async (req, res) => { ... });
// ------------------------------------------------------------------
export const asyncHandler = (fn) => (req, res, next) =>
  Promise.resolve(fn(req, res, next)).catch(next);

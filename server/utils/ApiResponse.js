// ------------------------------------------------------------------
// ApiResponse — Chai aur Code pattern
// Standardised success envelope so every success response has the
// same shape: { success, statusCode, message, data }.
//
// Usage:
//   res.status(200).json(new ApiResponse(200, boards, "Boards fetched"));
//   res.status(201).json(new ApiResponse(201, { board }, "Board created"));
// ------------------------------------------------------------------
export class ApiResponse {
  /**
   * @param {number} statusCode  HTTP status code
   * @param {any}    data        Response payload
   * @param {string} message     Human-readable message
   */
  constructor(statusCode, data, message = "Success") {
    this.success = statusCode < 400;
    this.statusCode = statusCode;
    this.message = message;
    this.data = data;
  }
}

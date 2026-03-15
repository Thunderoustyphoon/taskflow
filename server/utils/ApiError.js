// ------------------------------------------------------------------
// ApiError — Chai aur Code pattern
// Standardised error class. Controllers throw ApiError instances;
// the global errorHandler serialises them consistently.
//
// Usage:
//   throw new ApiError(404, "Board not found");
//   throw new ApiError(403, "Access denied", [], "FORBIDDEN");
// ------------------------------------------------------------------
export class ApiError extends Error {
  /**
   * @param {number} statusCode   HTTP status code
   * @param {string} message      Human-readable message
   * @param {string[]} errors     Optional array of field-level errors
   * @param {string} [errorCode]  Optional machine-readable code (e.g. "TOKEN_EXPIRED")
   */
  constructor(statusCode, message = "Something went wrong", errors = [], errorCode = null) {
    super(message);
    this.statusCode = statusCode;
    this.errors = errors;
    this.errorCode = errorCode;
    this.success = false;

    // Capture stack for debugging without polluting every thrown error
    if (Error.captureStackTrace) {
      Error.captureStackTrace(this, this.constructor);
    }
  }

  toJSON() {
    return {
      success: false,
      statusCode: this.statusCode,
      message: this.message,
      ...(this.errors.length > 0 && { errors: this.errors }),
      ...(this.errorCode && { code: this.errorCode }),
    };
  }
}

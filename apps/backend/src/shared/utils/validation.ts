/**
 * Input Validation Utilities
 *
 * Prevents NoSQL injection and ensures data type safety
 */

/**
 * Validate that a value is a non-empty string
 * Prevents object injection attacks
 */
export function validateString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${fieldName} must be a string`);
  }
  if (value.trim().length === 0) {
    throw new Error(`${fieldName} cannot be empty`);
  }
  return value;
}

/**
 * Validate that a value is a valid ID format
 * Prevents NoSQL injection via special characters
 */
export function validateId(value: unknown, fieldName: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${fieldName} must be a string`);
  }

  // Allow alphanumeric, hyphens, and underscores only
  const idPattern = /^[a-zA-Z0-9_-]+$/;
  if (!idPattern.test(value)) {
    throw new Error(`${fieldName} contains invalid characters`);
  }

  if (value.length < 3 || value.length > 100) {
    throw new Error(`${fieldName} must be between 3 and 100 characters`);
  }

  return value;
}

/**
 * Validate that a value is a valid email format
 */
export function validateEmail(value: unknown, fieldName: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${fieldName} must be a string`);
  }

  const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailPattern.test(value)) {
    throw new Error(`${fieldName} must be a valid email address`);
  }

  return value.toLowerCase();
}

/**
 * Validate that a value is a valid phone number
 */
export function validatePhone(value: unknown, fieldName: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${fieldName} must be a string`);
  }

  // Remove spaces and common separators
  const cleaned = value.replace(/[\s\-\(\)\.]/g, '');

  // French phone numbers (10 digits) or international format
  const phonePattern = /^(\+?33|0)[1-9](\d{8})$/;
  if (!phonePattern.test(cleaned)) {
    throw new Error(`${fieldName} must be a valid phone number`);
  }

  return cleaned;
}

/**
 * Validate that a value is a valid date string (ISO 8601)
 */
export function validateDateString(value: unknown, fieldName: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${fieldName} must be a string`);
  }

  const date = new Date(value);
  if (isNaN(date.getTime())) {
    throw new Error(`${fieldName} must be a valid date`);
  }

  return date.toISOString();
}

/**
 * Validate that a value is an array of strings
 */
export function validateStringArray(value: unknown, fieldName: string): string[] {
  if (!Array.isArray(value)) {
    throw new Error(`${fieldName} must be an array`);
  }

  for (const item of value) {
    if (typeof item !== 'string') {
      throw new Error(`All items in ${fieldName} must be strings`);
    }
  }

  return value;
}

/**
 * Validate that a value is a valid MongoDB ObjectId format
 */
export function validateObjectId(value: unknown, fieldName: string): string {
  if (typeof value !== 'string') {
    throw new Error(`${fieldName} must be a string`);
  }

  // MongoDB ObjectId is 24 hex characters
  const objectIdPattern = /^[0-9a-fA-F]{24}$/;
  if (!objectIdPattern.test(value)) {
    throw new Error(`${fieldName} must be a valid ObjectId`);
  }

  return value;
}

/**
 * Sanitize user input to prevent NoSQL injection
 * Removes MongoDB operators and special characters
 */
export function sanitizeInput(value: unknown): any {
  if (typeof value === 'string') {
    return value;
  }

  if (typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map(sanitizeInput);
  }

  if (value && typeof value === 'object') {
    const sanitized: Record<string, any> = {};

    for (const [key, val] of Object.entries(value)) {
      // Skip MongoDB operators
      if (key.startsWith('$')) {
        continue;
      }

      sanitized[key] = sanitizeInput(val);
    }

    return sanitized;
  }

  return value;
}

/**
 * Validate pagination parameters
 */
export function validatePagination(params: {
  page?: unknown;
  limit?: unknown;
}): { page: number; limit: number } {
  let page = 1;
  let limit = 20;

  if (params.page !== undefined) {
    const pageNum = Number(params.page);
    if (isNaN(pageNum) || pageNum < 1) {
      throw new Error('Page must be a positive number');
    }
    page = Math.floor(pageNum);
  }

  if (params.limit !== undefined) {
    const limitNum = Number(params.limit);
    if (isNaN(limitNum) || limitNum < 1 || limitNum > 100) {
      throw new Error('Limit must be between 1 and 100');
    }
    limit = Math.floor(limitNum);
  }

  return { page, limit };
}

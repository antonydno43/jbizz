/** Errors safe to show to end users. Anything else is treated as an internal error and sanitized. */
export class DomainError extends Error {
  constructor(
    message: string,
    public readonly code: string = "domain_error",
  ) {
    super(message);
    this.name = "DomainError";
  }
}

export function userMessage(err: unknown): string {
  if (err instanceof DomainError) return err.message;
  return "Something went wrong. Please try again.";
}

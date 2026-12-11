"""Domain exceptions mapped cleanly to HTTP error responses."""


class AppError(Exception):
    """Base application exception carrying an HTTP status code and detail message."""

    def __init__(self, status_code: int, detail: str) -> None:
        super().__init__(detail)
        self.status_code = status_code
        self.detail = detail


class BadRequestError(AppError):
    """Raised when a request violates a domain or validation rule (HTTP 400)."""

    def __init__(self, detail: str) -> None:
        super().__init__(400, detail)


class UnauthorizedError(AppError):
    """Raised when authentication fails or credentials are invalid (HTTP 401)."""

    def __init__(self, detail: str = "Could not validate credentials") -> None:
        super().__init__(401, detail)


class ForbiddenError(AppError):
    """Raised when the authenticated user lacks permission (HTTP 403)."""

    def __init__(self, detail: str = "Not authorized") -> None:
        super().__init__(403, detail)


class NotFoundError(AppError):
    """Raised when a requested resource does not exist (HTTP 404)."""

    def __init__(self, detail: str) -> None:
        super().__init__(404, detail)

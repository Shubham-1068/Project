class AppError(Exception):
    code = "upstream"
    status = 502

    def __init__(self, message: str):
        super().__init__(message)
        self.message = message


class UpstreamError(AppError):
    pass


class NoRouteError(AppError):
    code = "no_route"
    status = 422


class ValidationAppError(AppError):
    code = "validation"
    status = 400

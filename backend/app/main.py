"""FastAPI application entrypoint, middleware, and exception handlers."""

from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import settings
from app.database import Base, engine, get_db
from app.exceptions import AppError
from app.routers import auth, bookings, events


@asynccontextmanager
async def lifespan(fastapi_app: FastAPI):
    """Initialize database tables on startup when not overridden in tests."""
    if get_db not in fastapi_app.dependency_overrides:
        Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(title="Event Ticket Booking API", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=list(settings.cors_origins),
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.exception_handler(AppError)
async def app_error_handler(_request: Request, exc: AppError) -> JSONResponse:
    """Translate domain AppError instances into FastAPI JSON error responses."""
    return JSONResponse(status_code=exc.status_code, content={"detail": exc.detail})


app.include_router(auth.router)
app.include_router(events.router)
app.include_router(bookings.router)


@app.get("/health")
def health_check() -> dict[str, str]:
    """Lightweight liveness check."""
    return {"status": "ok"}

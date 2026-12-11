from contextlib import asynccontextmanager

from fastapi import FastAPI

from app.database import Base, engine, get_db
from app.routers import auth, bookings, events


@asynccontextmanager
async def lifespan(fastapi_app: FastAPI):
    if get_db not in fastapi_app.dependency_overrides:
        Base.metadata.create_all(bind=engine)
    yield


app = FastAPI(lifespan=lifespan)
app.include_router(auth.router)
app.include_router(events.router)
app.include_router(bookings.router)


@app.get("/health")
def health_check():
    return {"status": "ok"}

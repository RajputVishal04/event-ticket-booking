"""Authentication HTTP endpoints."""

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.schemas import LoginRequest, TokenResponse, UserCreate, UserResponse
from app.services import auth_service

router = APIRouter(prefix="/api/auth", tags=["auth"])


@router.post("/register", response_model=UserResponse, status_code=status.HTTP_201_CREATED)
def register_user(
    payload: UserCreate, db: Session = Depends(get_db)
) -> UserResponse:
    """Register a new user account."""
    return auth_service.register_user(db, payload)


@router.post("/login", response_model=TokenResponse)
def login_user(
    payload: LoginRequest, db: Session = Depends(get_db)
) -> TokenResponse:
    """Authenticate credentials and issue a JWT access token."""
    return auth_service.authenticate_user(db, payload)

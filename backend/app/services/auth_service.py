"""Authentication business logic for user registration and login."""

from sqlalchemy.orm import Session

from app.exceptions import BadRequestError, UnauthorizedError
from app.models import User
from app.schemas import LoginRequest, TokenResponse, UserCreate
from app.security import create_access_token, hash_password, verify_password


def register_user(db: Session, payload: UserCreate) -> User:
    """Create a new user with a hashed password, rejecting duplicate emails."""
    existing_user = db.query(User).filter(User.email == payload.email).first()
    if existing_user is not None:
        raise BadRequestError("Email already registered")

    user = User(
        email=payload.email,
        hashed_password=hash_password(payload.password),
        role=payload.role,
    )
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def authenticate_user(db: Session, payload: LoginRequest) -> TokenResponse:
    """Verify credentials and return a signed JWT bearer token."""
    user = db.query(User).filter(User.email == payload.email).first()
    if user is None or not verify_password(payload.password, user.hashed_password):
        raise UnauthorizedError("Invalid email or password")

    token = create_access_token(
        data={"sub": str(user.id), "email": user.email, "role": user.role}
    )
    return TokenResponse(access_token=token)

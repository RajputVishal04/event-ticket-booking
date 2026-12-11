from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field, StrictInt

UserRole = Literal["user", "admin"]


class UserCreate(BaseModel):
    email: str = Field(min_length=3)
    password: str = Field(min_length=1)
    role: UserRole = "user"


class UserResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    email: str
    role: str


class LoginRequest(BaseModel):
    email: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"


class EventBase(BaseModel):
    event_code: str = Field(min_length=1)
    name: str = Field(min_length=1)
    venue: str = Field(min_length=1)
    category: str = Field(min_length=1)
    date_time: datetime
    ticket_price: float = Field(ge=0)
    seats_available: int = Field(ge=0)


class EventCreate(EventBase):
    pass


class EventUpdate(EventBase):
    pass


class EventResponse(EventBase):
    model_config = ConfigDict(from_attributes=True)

    id: int


class BookingCreate(BaseModel):
    tickets: StrictInt = Field(gt=0)


class AddSeatsRequest(BaseModel):
    seats: StrictInt = Field(gt=0)


class BookingResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    user_id: int
    event_id: int
    tickets: int
    total_price: float
    booked_at: datetime
    status: str

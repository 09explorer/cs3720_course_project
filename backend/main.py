# Imports
import logging
import os
import traceback
from base64 import b64encode
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from hashlib import sha256
from pathlib import Path
from typing import Annotated, Literal, Self

import bcrypt
import jwt
from bson import ObjectId
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.exceptions import RequestValidationError
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import AfterValidator, AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints, model_validator
from pymongo import DESCENDING, MongoClient, ReturnDocument
from pymongo.database import Database
from pymongo.errors import DuplicateKeyError, PyMongoError
from starlette.concurrency import run_in_threadpool


# Settings
load_dotenv(Path(__file__).with_name(".env"))

MONGODB_URI = os.getenv("MONGODB_URI", "").strip()
JWT_SECRET = os.getenv("JWT_SECRET", "")
JWT_ALGORITHM = os.getenv("JWT_ALGORITHM", "HS256")
DB_NAME = os.getenv("DB_NAME", "cs3720db")
USERS_COLLECTION = os.getenv("USERS_COLLECTION", "final_users")
PATHS_COLLECTION = os.getenv("PATHS_COLLECTION", "final_paths")
CORS_ORIGINS = [origin.strip() for origin in os.getenv("CORS_ORIGINS", "*").split(",") if origin.strip()]

if not MONGODB_URI:
    raise RuntimeError("MONGODB_URI is required. See backend/.env.example.")
if len(JWT_SECRET) < 32 or not JWT_SECRET.strip():
    raise RuntimeError("JWT_SECRET must contain at least 32 characters. See backend/.env.example.")
if JWT_ALGORITHM not in {"HS256", "HS384", "HS512"}:
    raise RuntimeError("JWT_ALGORITHM must be HS256, HS384, or HS512.")

logger = logging.getLogger(__name__)


# Database setup
def create_indexes(db: Database):
    db[USERS_COLLECTION].create_index("username", unique=True)
    db[PATHS_COLLECTION].create_index("userId")


@asynccontextmanager
async def lifespan(app: FastAPI):
    try:
        client = await run_in_threadpool(
            MongoClient, MONGODB_URI, tz_aware=True, serverSelectionTimeoutMS=5000
        )
        try:
            app.state.db = client[DB_NAME]
            await run_in_threadpool(create_indexes, app.state.db)
            yield
        finally:
            await run_in_threadpool(client.close)
    except (PyMongoError, ValueError) as exc:
        raise RuntimeError(f"MongoDB startup failed ({type(exc).__name__}). Check backend database settings.") from None


def get_db(request: Request) -> Database:
    return request.app.state.db


DB = Annotated[Database, Depends(get_db)]


# Pydantic schemas
Username = Annotated[
    str,
    StringConstraints(min_length=3, max_length=32, pattern=r"^[a-zA-Z0-9_]+$"),
    AfterValidator(str.lower),
]
Password = Annotated[str, StringConstraints(min_length=8, max_length=128)]
UserName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=64)]
PathName = Annotated[str, StringConstraints(strip_whitespace=True, min_length=1, max_length=100)]
Team = Annotated[str, StringConstraints(max_length=100)]
Coordinate = Annotated[float, Field(strict=True, allow_inf_nan=False)]


class RequestBody(BaseModel):
    model_config = ConfigDict(extra="forbid")


class LoginRequest(RequestBody):
    username: Username
    password: Password


class RegisterRequest(LoginRequest):
    name: UserName


class UserOut(BaseModel):
    id: str
    name: str
    username: str


class AuthResponse(BaseModel):
    access_token: str
    token_type: Literal["bearer"] = "bearer"
    user: UserOut


class Point(RequestBody):
    id: Annotated[str, StringConstraints(min_length=1, max_length=64)]
    label: Annotated[str, StringConstraints(max_length=32)]
    x: Coordinate
    y: Coordinate
    h: Coordinate


Points = Annotated[list[Point], Field(max_length=200)]


class PathCreate(RequestBody):
    name: PathName
    team: Team = ""
    points: Points = Field(default_factory=list)


class PathUpdate(RequestBody):
    name: PathName | None = None
    team: Team | None = None
    points: Points | None = None

    @model_validator(mode="after")
    def validate_changes(self) -> Self:
        if not self.model_fields_set:
            raise ValueError("Provide at least one path field to update.")
        if any(getattr(self, field) is None for field in self.model_fields_set):
            raise ValueError("Path fields cannot be null.")
        return self


class PathOut(BaseModel):
    id: str
    name: str
    team: str
    points: list[Point]
    createdAt: AwareDatetime
    updatedAt: AwareDatetime


# Security helpers
bearer = HTTPBearer(auto_error=False)
DUMMY_HASH = bcrypt.hashpw(b"unused password", bcrypt.gensalt())


def bcrypt_input(password: str) -> bytes:
    # Fit the full UTF-8 password into bcrypt's 72-byte input limit.
    return b64encode(sha256(password.encode("utf-8")).digest())


def public_user(user: dict) -> UserOut:
    return UserOut(id=str(user["_id"]), name=user["name"], username=user["username"])


def auth_response(user: dict) -> AuthResponse:
    profile = public_user(user)
    token = jwt.encode(
        {"sub": profile.id, "username": profile.username, "iat": datetime.now(timezone.utc)},
        JWT_SECRET,
        algorithm=JWT_ALGORITHM,
    )
    return AuthResponse(access_token=token, user=profile)


def get_current_user(
    db: DB,
    credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)],
) -> UserOut:
    unauthorized = HTTPException(401, "Invalid or missing authentication token", headers={"WWW-Authenticate": "Bearer"})
    if credentials is None:
        raise unauthorized
    try:
        claims = jwt.decode(
            credentials.credentials,
            JWT_SECRET,
            algorithms=[JWT_ALGORITHM],
            options={"require": ["sub", "username", "iat"]},
        )
    except jwt.InvalidTokenError:
        raise unauthorized from None
    if not ObjectId.is_valid(claims["sub"]):
        raise unauthorized
    user = db[USERS_COLLECTION].find_one(
        {"_id": ObjectId(claims["sub"])}, {"name": 1, "username": 1}
    )
    if user is None:
        raise unauthorized
    return public_user(user)


CurrentUser = Annotated[UserOut, Depends(get_current_user)]


# FastAPI app and CORS
app = FastAPI(title="VEX Robotics Path Planner", lifespan=lifespan)


# Exception handlers
@app.exception_handler(RequestValidationError)
async def validation_error(_request: Request, exc: RequestValidationError):
    # Keep FastAPI's detail list without echoing submitted passwords or raw input.
    errors = [{key: error[key] for key in ("loc", "msg", "type")} for error in exc.errors()]
    return JSONResponse(status_code=422, content={"detail": errors})


@app.exception_handler(PyMongoError)
async def database_error(request: Request, exc: PyMongoError):
    logger.error("Database error during %s (%s)", request.method, type(exc).__name__)
    return JSONResponse(status_code=503, content={"detail": "Database unavailable"})


@app.exception_handler(Exception)
async def unexpected_error(request: Request, exc: Exception):
    frames = traceback.extract_tb(exc.__traceback__)
    locations = " -> ".join(f"{frame.name}:{frame.lineno}" for frame in frames)
    logger.error("Unexpected error during %s (%s) at %s", request.method, type(exc).__name__, locations)
    return JSONResponse(status_code=500, content={"detail": "Internal server error"})


@app.middleware("http")
async def handle_unexpected_errors(request: Request, call_next):
    # Handle the exception before the ASGI server can log its raw message.
    try:
        return await call_next(request)
    except Exception as exc:
        return await unexpected_error(request, exc)


app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ORIGINS,
    allow_methods=["GET", "POST", "PUT", "DELETE"],
    allow_headers=["Authorization", "Content-Type"],
)


@app.get("/health")
def health():
    return {"status": "ok"}


# Auth routes
@app.post("/auth/register", status_code=201)
def register(body: RegisterRequest, db: DB) -> AuthResponse:
    user = {
        "name": body.name,
        "username": body.username,
        "hashedPassword": bcrypt.hashpw(bcrypt_input(body.password), bcrypt.gensalt()).decode("ascii"),
        "createdAt": datetime.now(timezone.utc),
    }
    try:
        user["_id"] = db[USERS_COLLECTION].insert_one(user).inserted_id
    except DuplicateKeyError:
        raise HTTPException(409, "That username is taken") from None
    return auth_response(user)


@app.post("/auth/login")
def login(body: LoginRequest, db: DB) -> AuthResponse:
    user = db[USERS_COLLECTION].find_one({"username": body.username})
    password_hash = DUMMY_HASH if user is None else user["hashedPassword"].encode("ascii")
    password_matches = bcrypt.checkpw(bcrypt_input(body.password), password_hash)
    if user is None or not password_matches:
        raise HTTPException(401, "Invalid username or password")
    return auth_response(user)


@app.get("/auth/me")
def get_me(user: CurrentUser) -> UserOut:
    return user


# Path routes
def owned_path_filter(path_id: str, user: UserOut) -> dict:
    if not ObjectId.is_valid(path_id):
        raise HTTPException(400, "Invalid path ID")
    return {"_id": ObjectId(path_id), "userId": ObjectId(user.id)}


def public_path(path: dict | None) -> PathOut:
    if path is None:
        raise HTTPException(404, "Path not found")
    return PathOut(id=str(path["_id"]), **path)


@app.get("/paths")
def list_paths(user: CurrentUser, db: DB) -> list[PathOut]:
    paths = db[PATHS_COLLECTION].find({"userId": ObjectId(user.id)}).sort("updatedAt", DESCENDING)
    return [public_path(path) for path in paths]


@app.get("/paths/{id}")
def get_path(id: str, user: CurrentUser, db: DB) -> PathOut:
    return public_path(db[PATHS_COLLECTION].find_one(owned_path_filter(id, user)))


@app.post("/paths", status_code=201)
def create_path(body: PathCreate, user: CurrentUser, db: DB) -> PathOut:
    now = datetime.now(timezone.utc)
    now = now.replace(microsecond=now.microsecond // 1000 * 1000)
    path = {**body.model_dump(), "userId": ObjectId(user.id), "createdAt": now, "updatedAt": now}
    path["_id"] = db[PATHS_COLLECTION].insert_one(path).inserted_id
    return public_path(path)


@app.put("/paths/{id}")
def update_path(id: str, body: PathUpdate, user: CurrentUser, db: DB) -> PathOut:
    changes = body.model_dump(exclude_unset=True)
    changes["updatedAt"] = datetime.now(timezone.utc)
    path = db[PATHS_COLLECTION].find_one_and_update(
        owned_path_filter(id, user), {"$set": changes}, return_document=ReturnDocument.AFTER
    )
    return public_path(path)


@app.delete("/paths/{id}", status_code=204)
def delete_path(id: str, user: CurrentUser, db: DB) -> Response:
    result = db[PATHS_COLLECTION].delete_one(owned_path_filter(id, user))
    if not result.deleted_count:
        raise HTTPException(404, "Path not found")
    return Response(status_code=204)

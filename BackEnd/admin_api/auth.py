from datetime import timedelta

import jwt
from django.conf import settings
from django.contrib.auth.hashers import check_password, make_password
from django.utils import timezone

from .models import Trainer


def issue_admin_jwt(admin: Trainer) -> dict:
    now = timezone.now()
    base = {
        "role": "admin",
        "user_id": admin.id,
        "trainer_id": admin.id,
        "username": admin.username,
        "iat": int(now.timestamp()),
    }
    access = jwt.encode(
        {**base, "exp": int((now + timedelta(seconds=settings.ACCESS_TOKEN_LIFETIME_SECONDS)).timestamp())},
        settings.JWT_SECRET,
        algorithm="HS256",
    )
    refresh = jwt.encode(
        {**base, "token_type": "refresh", "exp": int((now + timedelta(seconds=settings.REFRESH_TOKEN_LIFETIME_SECONDS)).timestamp())},
        settings.JWT_SECRET,
        algorithm="HS256",
    )
    return {"access": access, "refresh": refresh}


def parse_token_claims(token: str) -> dict | None:
    try:
        return jwt.decode(token, settings.JWT_SECRET, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None


def authenticate_admin(username: str, password: str) -> Trainer | None:
    admin = Trainer.objects.filter(username__iexact=username.strip(), is_superuser=True).first()
    if not admin or not admin.is_active:
        return None
    if not check_password(password, admin.password or ""):
        return None
    return admin


def admin_from_token(token: str) -> Trainer | None:
    claims = parse_token_claims(token)
    if not claims or claims.get("role") != "admin":
        return None
    admin = Trainer.objects.filter(pk=claims.get("user_id"), is_superuser=True).first()
    if not admin or not admin.is_active:
        return None
    return admin


def create_trainer_user(
    username: str,
    password: str,
    email: str,
    full_name: str = "",
    gym_name: str = "",
    phone: str = "",
) -> Trainer:
    return Trainer.objects.create(
        username=username,
        password=make_password(password),
        email=email,
        full_name=full_name,
        gym_name=gym_name,
        phone=phone,
        is_active=True,
        is_staff=False,
        is_superuser=False,
    )

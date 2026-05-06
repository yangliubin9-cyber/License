import re

import bcrypt


def hash_password(password: str) -> str:
    return bcrypt.hashpw(password.encode(), bcrypt.gensalt(rounds=12)).decode()


def verify_password(password: str, hashed: str) -> bool:
    return bcrypt.checkpw(password.encode(), hashed.encode())


def validate_password_strength(password: str) -> list[str]:
    """Return a list of validation errors; empty list means password is strong enough."""
    errors: list[str] = []
    if len(password) < 12:
        errors.append("至少 12 个字符")
    if not re.search(r"[A-Z]", password):
        errors.append("至少一个大写字母")
    if not re.search(r"[a-z]", password):
        errors.append("至少一个小写字母")
    if not re.search(r"\d", password):
        errors.append("至少一个数字")
    if not re.search(r"[!@#$%^&*()\-_=+\[\]{};:'\",.<>?/\\|`~]", password):
        errors.append("至少一个特殊字符")
    return errors

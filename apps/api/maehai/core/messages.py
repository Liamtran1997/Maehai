"""What the API can tell a person. English here; the wording people read belongs to the front ends.

Each message is a constant whose code is its own name. The response carries the code and the values
({"code", "detail", "params"}, see core/errors.py), and packages/api-client/src/text/messages.ts turns the code into Thai or English.
"""

from .errors import Message

FORBIDDEN = Message("FORBIDDEN", "You are not allowed to do this")
MUST_CHANGE_PASSWORD = Message("MUST_CHANGE_PASSWORD", "Change your password first")
WRONG_LOGIN = Message("WRONG_LOGIN", "Wrong username or password")
WRONG_CURRENT_PASSWORD = Message("WRONG_CURRENT_PASSWORD", "The current password is wrong")
PASSWORD_UNCHANGED = Message("PASSWORD_UNCHANGED", "The new password must be different from the old one")
PASSWORD_WEAK = Message("PASSWORD_WEAK", "This password is not safe enough.")
OWN_PASSWORD_ELSEWHERE = Message("OWN_PASSWORD_ELSEWHERE", "Use “Change password” for your own password")
UNKNOWN_BRANCHES = Message("UNKNOWN_BRANCHES", "One of the branches is unknown or hidden")
BRANCH_MANAGER_NEEDS_ONE_STORE = Message("BRANCH_MANAGER_NEEDS_ONE_STORE", "A branch manager must have exactly one shop branch")
BAD_USERNAME = Message("BAD_USERNAME", "A username uses a-z, numbers, dots, hyphens or underscores, 3 to 30 characters")
BAD_ROLE = Message("BAD_ROLE", "This role is not valid")
USERNAME_TAKEN = Message("USERNAME_TAKEN", "This username already exists")
CANNOT_DEMOTE_YOURSELF = Message("CANNOT_DEMOTE_YOURSELF", "You cannot change your own role or close your own account. Ask another owner")
LAST_OWNER = Message("LAST_OWNER", "There must be at least 1 active owner")
TOO_MANY_REQUESTS = Message("TOO_MANY_REQUESTS", "Too many requests. Please wait a moment and try again")
NOT_AN_IMAGE = Message("NOT_AN_IMAGE", "This file is not a picture")
IMAGE_TOO_BIG = Message("IMAGE_TOO_BIG", "The picture is larger than {max_mb} MB")
BAD_PERCENT = Message("BAD_PERCENT", "The discount must be 1 to 90 percent")
END_BEFORE_START = Message("END_BEFORE_START", "The end date must be after the start date")
BAD_DISCOUNT_KIND = Message("BAD_DISCOUNT_KIND", "This discount type is not valid")
ITEM_QUANTITY_RANGE = Message("ITEM_QUANTITY_RANGE", "Quantity must be between 1 and {max}")
BAD_CART = Message("BAD_CART", "The cart is empty or has too many items")
BAD_SHIPPING_METHOD = Message("BAD_SHIPPING_METHOD", "This delivery option is not valid")
TERMS_REQUIRED = Message("TERMS_REQUIRED", "Please accept the privacy policy and the order terms first")
ITEMS_UNAVAILABLE = Message("ITEMS_UNAVAILABLE", "Some items are sold out or not in the shop: {skus}")
PASSWORD_REFUSED = Message("PASSWORD_REFUSED", "This password cannot be used: {problems}")
PASSWORD_TOO_SHORT = Message("PASSWORD_TOO_SHORT", "The password is too short. Use at least 10 characters.")
PASSWORD_TOO_COMMON = Message("PASSWORD_TOO_COMMON", "This password is very common and easy to guess.")
PASSWORD_ALL_DIGITS = Message("PASSWORD_ALL_DIGITS", "The password cannot be only numbers.")
PASSWORD_TOO_SIMILAR = Message("PASSWORD_TOO_SIMILAR", "The password is too similar to the username.")
UNAUTHORIZED = Message("UNAUTHORIZED", "Sign in first")
NOT_FOUND = Message("NOT_FOUND", "Not found")
INVALID_INPUT = Message("INVALID_INPUT", "Some of the input is not valid")
REQUEST_REFUSED = Message("REQUEST_REFUSED", "The request was refused")

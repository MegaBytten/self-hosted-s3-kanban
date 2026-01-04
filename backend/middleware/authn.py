"""
Authentication Middleware

This module provides token-based authentication functions.
Token file extensions are loaded from config.yaml.
"""

import boto3
import typing
from ..config_loader import get_files_config


@typing.no_type_check
def token_authn(s3: boto3.resource, token: str, username: str, BUCKETNAME: str, AUTHN_FOLDER: str) -> bool:
    """
    Authenticates a user token by comparing it with the stored token in S3.

    Args:
        s3: Boto3 S3 resource object
        token: The token to authenticate
        username: The username associated with the token
        BUCKETNAME: The S3 bucket name
        AUTHN_FOLDER: The folder path in S3 where auth files are stored

    Returns:
        bool: True if token is valid, False otherwise
    """
    # Get token extension from config
    files_config = get_files_config()
    token_extension = files_config.get("token_extension", ".tkn")
    TOKEN_FILEPATH = f"{AUTHN_FOLDER}/{username}{token_extension}"

    try:
        tokenS3File = s3.Object(BUCKETNAME, TOKEN_FILEPATH)
        expected_token = tokenS3File.get()["Body"].read().decode("utf-8")
    except Exception as e:
        print(f"Error accessing user {username}'s token: {e}")
        return False

    if token != expected_token:
        print(f"{username} failed token authentication.")
        return False

    return True

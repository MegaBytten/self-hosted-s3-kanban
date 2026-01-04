"""
Configuration Loader Module

This module provides a centralized way to load and access configuration values
from config.yaml. It can be imported by any module in the backend that needs
configuration values.

Usage:
    from .config_loader import get_config, get_token_length, get_thread_pool_workers

    config = get_config()
    token_length = get_token_length()
    workers = get_thread_pool_workers()
"""

import os
import yaml
from typing import Any


# Global cache for configuration
_config: dict[str, Any] = None


def read_config() -> dict[str, Any]:
    """
    Reads the configuration file from the backend directory.

    The config file path can be overridden using the CONFIG_PATH environment variable.
    If CONFIG_PATH is not set, defaults to 'config.yaml' in the backend directory.

    Returns:
        dict: The parsed configuration dictionary

    Raises:
        FileNotFoundError: If the config file cannot be found
        yaml.YAMLError: If the config file is invalid YAML
        ValueError: If the config file is empty
    """
    # Get config file path from environment variable or use default
    config_path = os.getenv("CONFIG_PATH", "config.yaml")

    # If path is relative, assume it's relative to the backend directory
    if not os.path.isabs(config_path):
        # Get the directory where this script is located
        backend_dir = os.path.dirname(os.path.abspath(__file__))
        config_path = os.path.join(backend_dir, config_path)

    with open(config_path, "r") as file:
        config = yaml.safe_load(file)
        if not config:
            raise ValueError("Configuration file is empty or invalid")
        return config


def get_config() -> dict[str, Any]:
    """
    Gets the configuration dictionary.

    The configuration is loaded once and cached for subsequent calls.

    Returns:
        dict: The configuration dictionary

    Raises:
        FileNotFoundError: If the config file cannot be found
        yaml.YAMLError: If the config file is invalid YAML
    """
    global _config
    if _config is None:
        _config = read_config()
    return _config


def get_s3_config() -> dict[str, Any]:
    """
    Gets the S3 configuration section.

    Returns:
        dict: S3 configuration (bucket_name, authn_folder, tasks_folder)
    """
    config = get_config()
    s3_config = config.get("s3", {})

    # Backward compatibility: check root level if not in s3 section
    if not s3_config.get("bucket_name"):
        s3_config["bucket_name"] = config.get("bucket_name", "")
    if not s3_config.get("authn_folder"):
        s3_config["authn_folder"] = config.get("authn_folder", "secrets")
    if not s3_config.get("tasks_folder"):
        s3_config["tasks_folder"] = config.get("tasks_folder", "tasks")

    return s3_config


def get_files_config() -> dict[str, Any]:
    """
    Gets the file extensions configuration section.

    Returns:
        dict: File extensions configuration
    """
    config = get_config()
    return config.get(
        "files",
        {
            "salt_extension": ".slt",
            "password_extension": ".psw",
            "token_extension": ".tkn",
            "task_extension": ".json",
            "init_extension": ".init",
        },
    )


def get_security_config() -> dict[str, Any]:
    """
    Gets the security configuration section.

    Returns:
        dict: Security configuration (token_length, password_hash_algorithm)
    """
    config = get_config()
    return config.get("security", {"token_length": 25, "password_hash_algorithm": "md5"})


def get_performance_config() -> dict[str, Any]:
    """
    Gets the performance configuration section.

    Returns:
        dict: Performance configuration (thread_pool_max_workers)
    """
    config = get_config()
    return config.get("performance", {"thread_pool_max_workers": 10})


def get_date_format_config() -> dict[str, Any]:
    """
    Gets the date format configuration section.

    Returns:
        dict: Date format configuration
    """
    config = get_config()
    return config.get("date_format", {"task_timestamp_format": "%Y%m%d%H%M%S", "iso_timestamp_format": "iso"})


# Convenience functions for commonly used config values


def get_token_length() -> int:
    """Gets the token length from configuration."""
    return get_security_config().get("token_length", 25)


def get_thread_pool_workers() -> int:
    """Gets the thread pool max workers from configuration."""
    return get_performance_config().get("thread_pool_max_workers", 10)


def get_task_timestamp_format() -> str:
    """Gets the task timestamp format string from configuration."""
    return get_date_format_config().get("task_timestamp_format", "%Y%m%d%H%M%S")


def get_task_extension() -> str:
    """Gets the task file extension from configuration."""
    return get_files_config().get("task_extension", ".json")

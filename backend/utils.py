import string
import random
import json
import boto3
import hashlib
from typing import Any
from datetime import datetime
from concurrent.futures import ThreadPoolExecutor  # used for concurrency
from fastapi import HTTPException
from .config_loader import get_token_length, get_thread_pool_workers, get_task_extension, get_s3_config


s3 = boto3.resource("s3")
s3_client = boto3.client("s3")


def generate_token(length=None):
    """
    Generate a random authentication token.

    Args:
        length: Length of the token. If None, uses value from config.yaml.
                Defaults to 25 if config is not available.

    Returns:
        str: A random string token
    """
    # Use token length from config if not specified
    if length is None:
        length = get_token_length()
    characters = string.ascii_letters + string.digits
    random_string = "".join(random.choice(characters) for _ in range(length))
    return random_string


def generate_task_id(title: str, description: str | None, timestamp: datetime) -> str:
    """
    Generate a unique task ID by hashing the timestamp, title, and description.

    Args:
        title: Task title
        description: Task description (can be None)
        timestamp: Creation timestamp

    Returns:
        A unique hexadecimal hash string
    """
    # Convert timestamp to ISO format string
    timestamp_str = timestamp.isoformat()
    # Use empty string if description is None
    desc_str = description if description else ""
    # Combine all components
    combined = f"{timestamp_str}|{title}|{desc_str}"
    # Generate SHA256 hash
    hash_obj = hashlib.sha256(combined.encode("utf-8"))
    return hash_obj.hexdigest()


def get_board_structure(bucket: str, board: str) -> dict:
    """
    Returns complete board structure with columns and tasks in parallel
    New example response:
    {
        "columns": [
            {
                "name": "column1",
                "tasks": [task1_dict, task2_dict]
            },
            {
                "name": "column2",
                "tasks": [task3_dict, task4_dict]
            }
        ]
    }
    """
    try:
        # Get all columns for the board
        columns = get_directories_in_level(bucket, f"tasks/{board}/")
        if not columns:
            return {"columns": []}  # Return empty array instead of object

        # Parallel execution for task loading
        max_workers = get_thread_pool_workers()
        with ThreadPoolExecutor(max_workers=max_workers) as executor:
            # Create futures preserving column order
            column_futures = [
                (column, executor.submit(get_tasks_from_bucket, bucket, f"tasks/{board}/{column}/"))
                for column in columns
            ]

            # Build ordered columns list
            columns_list = []
            for column, future in column_futures:
                try:
                    tasks = future.result()
                    columns_list.append({"name": column, "tasks": tasks})
                except Exception as e:
                    print(f"Error loading column {column}: {str(e)}")
                    # Optionally include failed columns with empty tasks
                    columns_list.append({"name": column, "tasks": [], "error": str(e)})

            return {"columns": columns_list}

    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to load board structure: {str(e)}") from e


def get_directories_in_level(bucket: str, folder: str = "tasks/") -> list[str]:
    """Given a directory s3:// path, will return all of the directories within that path.
    Eg. folder_prefix="tasks/", s3://bucket/tasks/ contains ./home ./test ./src. This function
    will return ["home", "test", "src"].

    Args:
        bucket (str): The S3 bucket name
        folder (str): The folder path to list directories from (default: "tasks/")

    Returns:
        list[str]: List of directory names at the specified level
    """
    try:
        # Ensure folder ends with a slash
        if not folder.endswith("/"):
            folder += "/"

        # Initialize S3 request
        paginator = s3_client.get_paginator("list_objects_v2")
        page_iterator = paginator.paginate(Bucket=bucket, Prefix=folder, Delimiter="/")

        # Get all directories
        directories = []
        for page in page_iterator:
            if "CommonPrefixes" in page:
                for prefix in page["CommonPrefixes"]:
                    # Get the directory name by removing the parent folder path and trailing slash
                    dir_name = prefix["Prefix"][len(folder) : -1]
                    if dir_name:  # Only add non-empty directory names
                        directories.append(dir_name)

        return directories

    except Exception as e:
        print(f"Error listing directories in {folder}: {e}")
        return []


def get_tasks_from_bucket(bucket: str, folder: str) -> list[dict[str, Any]]:
    """For a given s3 folder, returns data from every file object in folder as JSON"""

    # get all objects in given s3 folder
    s3_response = s3_client.list_objects_v2(Bucket=bucket, Prefix=folder)

    # iterate over every object in s3 response, get the full path (key) and load data as json
    tasks = []
    task_extension = get_task_extension()
    if "Contents" in s3_response:
        for item in s3_response["Contents"]:
            if not item["Key"].endswith(task_extension):
                continue

            file_key = item["Key"]
            taskS3File = s3.Object(bucket, file_key)

            try:
                file_data = json.loads(taskS3File.get()["Body"].read().decode("utf-8"))
                tasks.append(file_data)
            except Exception as e:
                print(f"Error loading {file_key}: {str(e)}")

    return tasks


def find_task_file_by_id(bucket: str, board_name: str, column_name: str, task_id: str):
    """
    Finds the S3 key for a task given its unique ID.
    Returns the key if found, otherwise None.
    """
    tasks_folder = get_s3_config().get("tasks_folder", "tasks")
    task_extension = get_task_extension()
    prefix = f"{tasks_folder}/{board_name}/{column_name}/"
    objects = s3_client.list_objects_v2(Bucket=bucket, Prefix=prefix)

    if "Contents" not in objects:
        return None

    for obj in objects["Contents"]:
        key = obj["Key"]

        if not key.endswith(task_extension):
            continue

        s3_object = s3.Object(bucket, key)
        content = s3_object.get()["Body"].read().decode("utf-8")
        task_data = json.loads(content)

        if task_data.get("id") == task_id:
            return key  # Found matching file

    return None  # No matching file found


def list_all_objects(bucket_name: str, prefix: str) -> list[str]:
    """
    Recursively list all S3 object keys under a given prefix.
    """
    paginator = s3_client.get_paginator("list_objects_v2")

    keys = []

    for page in paginator.paginate(Bucket=bucket_name, Prefix=prefix):
        if "Contents" in page:
            for obj in page["Contents"]:
                key = obj["Key"]
                if not key.endswith("/"):  # Ignore folder markers
                    keys.append(key)

    return keys


def rename_s3_directory(bucket_name, old_prefix, new_prefix):
    """Rename a board directory in S3 by copying all objects to a new prefix and deleting the old ones.

    Args:
        bucket_name (str): Name of the S3 bucket (s3://bucket_name)
        old_prefix (str): Current board prefix (e.g., 'tasks/home/')
        new_prefix (str): New board prefix (e.g., 'tasks/work/')

    Returns:
        bool: True if successful, False otherwise
    """
    files = list_all_objects(bucket_name, old_prefix)

    if not files:
        return False

    try:
        for old_key in files:
            # Create new key by replacing the old prefix with the new one
            new_key = old_key.replace(old_prefix, new_prefix, 1)

            # Copy object to new location
            s3.Object(bucket_name, new_key).copy_from(CopySource={"Bucket": bucket_name, "Key": old_key})

            # Delete old object
            s3.Object(bucket_name, old_key).delete()

        return True

    except Exception as e:
        print(f"Error during rename: {e}")
        return False


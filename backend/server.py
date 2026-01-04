from dotenv import load_dotenv
from fastapi import FastAPI, Response, status, Header
from fastapi import HTTPException
from pydantic import BaseModel
from typing import List, Dict, Any
from datetime import datetime
from fastapi.responses import JSONResponse
from fastapi.encoders import jsonable_encoder
import boto3
import json
import hashlib
from urllib.parse import quote
from .utils import (
    generate_token,
    generate_task_id,
    get_directories_in_level,
    get_board_structure,
    rename_s3_directory,
    list_all_objects,
    find_task_file_by_id,
)
from .config_loader import (
    get_config,
    get_s3_config,
    get_files_config,
    get_security_config,
    get_performance_config,
    get_date_format_config,
    get_token_length,
    get_thread_pool_workers,
    get_task_timestamp_format,
    get_task_extension,
)
from .middleware.authn import token_authn
import yaml  # type: ignore
from fastapi.middleware.cors import CORSMiddleware

# CONFIG Initialisation
load_dotenv()
config = get_config()

s3_config = get_s3_config()
BUCKETNAME = s3_config.get("bucket_name", "")
AUTHN_FOLDER = s3_config.get("authn_folder", "secrets")
TASKS_FOLDER = s3_config.get("tasks_folder", "tasks")

cors_config = config.get("cors", {})
CORS_ALLOW_ORIGINS = cors_config.get("allow_origins", ["*"])
CORS_ALLOW_CREDENTIALS = cors_config.get("allow_credentials", True)
CORS_ALLOW_METHODS = cors_config.get("allow_methods", ["*"])
CORS_ALLOW_HEADERS = cors_config.get("allow_headers", ["*"])

files_config = get_files_config()
SALT_EXTENSION = files_config.get("salt_extension", ".slt")
PASSWORD_EXTENSION = files_config.get("password_extension", ".psw")
TOKEN_EXTENSION = files_config.get("token_extension", ".tkn")
TASK_EXTENSION = files_config.get("task_extension", ".json")
INIT_EXTENSION = files_config.get("init_extension", ".init")

security_config = get_security_config()
TOKEN_LENGTH = get_token_length()
PASSWORD_HASH_ALGORITHM = security_config.get("password_hash_algorithm", "md5")

TASK_TIMESTAMP_FORMAT = get_task_timestamp_format()

THREAD_POOL_MAX_WORKERS = get_thread_pool_workers()

print("Backend configuration loaded successfully:")
print(f"  S3 Bucket: {BUCKETNAME}")
print(f"  Authn Folder: {AUTHN_FOLDER}")
print(f"  Tasks Folder: {TASKS_FOLDER}")
print(f"  CORS Origins: {CORS_ALLOW_ORIGINS}")
print(f"  Token Length: {TOKEN_LENGTH}")
print(f"  Thread Pool Workers: {THREAD_POOL_MAX_WORKERS}")

# Middleware: CORS
app = FastAPI()
app.add_middleware(
    CORSMiddleware,
    allow_origins=CORS_ALLOW_ORIGINS,
    allow_credentials=CORS_ALLOW_CREDENTIALS,
    allow_methods=CORS_ALLOW_METHODS,
    allow_headers=CORS_ALLOW_HEADERS,
)

s3 = boto3.resource("s3")
s3_client = boto3.client("s3")


class LoginRequest(BaseModel):
    username: str
    password: str


@app.post("/login")
async def login(request: LoginRequest, response: Response):
    # --- Exchange Password for Token --- #
    # check if password matches salted + hashed version
    username = request.username
    password = request.password

    # File paths use extensions from config.yaml
    SALT_FILEPATH = f"{AUTHN_FOLDER}/{username}{SALT_EXTENSION}"
    PASSWORD_FILEPATH = f"{AUTHN_FOLDER}/{username}{PASSWORD_EXTENSION}"

    try:
        saltS3File = s3.Object(BUCKETNAME, SALT_FILEPATH)
        passwordS3File = s3.Object(BUCKETNAME, PASSWORD_FILEPATH)
        salt = saltS3File.get()["Body"].read().decode("utf-8")  # Decode salt from bytes to string
        expected_encryp_password = passwordS3File.get()["Body"].read().decode("utf-8")  # Decode password bytes > string
    except Exception as e:
        print(f"Error accessing S3 data: {e}")
        response.status_code = status.HTTP_403_FORBIDDEN
        return "Username or password incorrect."

    provided_encryp_password = hashlib.md5((password + salt).encode()).hexdigest()
    if provided_encryp_password != expected_encryp_password:
        print(f"{username} failed password login.")
        response.status_code = status.HTTP_403_FORBIDDEN
        return "Username or password incorrect."

    # -- Successfully logged in, generate a token file for user
    token = generate_token(TOKEN_LENGTH)
    TOKEN_FILEPATH = f"{AUTHN_FOLDER}/{username}{TOKEN_EXTENSION}"

    try:
        tokenS3Object = s3.Object(BUCKETNAME, TOKEN_FILEPATH)
        tokenS3Object.put(Body=(bytes(token.encode("utf-8"))))
    except Exception as e:
        response.status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
        return f"Failed to upload token file for username {username}: {e}"

    return {"token": token}


class Task(BaseModel):
    title: str
    labels: List[str]
    description: str | None = None
    due_date: datetime | None = None
    repeats: Dict[str, Any]
    completed: bool | None = None
    owner: str | None = None
    id: str | None = None  # Unique ID generated server-side


class TaskRequest(BaseModel):
    task: Task
    board: str
    column: str


@app.post("/tasks")
async def create_task(
    request: TaskRequest, response: Response, username: str = Header(None), token: str = Header(None)
):
    # --- Authentication / Token checking --- #
    if username is None or token is None:
        response.status_code = status.HTTP_400_BAD_REQUEST
        return "Username and token must be provided."
    if not token_authn(s3, token, username, BUCKETNAME, AUTHN_FOLDER):
        response.status_code = status.HTTP_403_FORBIDDEN
        return "Username or token incorrect."

    # --- Writing Task to S3 --- #
    # Sanitise task title into timestamped-URL, then upload into s3
    task = request.task
    board = request.board
    column = request.column

    # Generate unique ID for the task
    creation_timestamp = datetime.now()
    task_id = generate_task_id(task.title, task.description, creation_timestamp)

    # Add the ID to the task data
    task_dict = jsonable_encoder(task)
    task_dict["id"] = task_id

    # lowercase all chars, then use urllib to sanitise special chars and spaces for s3 file upload
    FILEPATH = f"{TASKS_FOLDER}/{board}/{column}"
    FILENAME = (
        f"{FILEPATH}/{quote(task.title.lower())}_{creation_timestamp.strftime(TASK_TIMESTAMP_FORMAT)}{TASK_EXTENSION}"
    )
    s3object = s3.Object(BUCKETNAME, FILENAME)

    SUCCESS_MSG = f"Task '{request.task.title}' uploaded to s3://{BUCKETNAME}/{FILENAME} successfully."
    try:
        # Convert dict to JSONified string and upload
        s3object.put(Body=(bytes(json.dumps(task_dict).encode("UTF-8"))))
        print(SUCCESS_MSG)
        return SUCCESS_MSG
    except Exception as e:
        response.status_code = status.HTTP_403_FORBIDDEN
        return (f"Failed to upload file: {e}",)


@app.get("/tasks")
async def get_tasks(
    response: Response, username: str = Header(None), token: str = Header(None), board: str = Header(None)
):
    """
    Returns complete board structure with columns and tasks
    Example response:
    {
        "columns": {
            "Backlog": [{task1}, {task2}],
            "In Progress": [{task3}]
        }
    }

    NOTE: Each task in the above example represents a TASK JSON object containing numerous data fields.
    """
    # --- Authentication / Token checking --- #
    if board is None:
        response.status_code = status.HTTP_400_BAD_REQUEST
        return "board must be provided!"
    if username is None or token is None:
        response.status_code = status.HTTP_400_BAD_REQUEST
        return "Username and token must be provided."
    if not token_authn(s3, token, username, BUCKETNAME, AUTHN_FOLDER):
        response.status_code = status.HTTP_403_FORBIDDEN
        return "Username or token incorrect."

    try:
        result = get_board_structure(BUCKETNAME, board)
        if not result["columns"]:
            raise HTTPException(status_code=404, detail="Board not found")
        print(result)
        return JSONResponse(content=result)
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e)) from e


class TaskUpdateRequest(BaseModel):
    board_name: str
    column_name: str
    old_task: Task
    new_task: Task


class TaskDeleteRequest(BaseModel):
    board_name: str
    column_name: str
    task_id: str


@app.put("/tasks")
async def update_task(
    request: TaskUpdateRequest, response: Response, username: str = Header(None), token: str = Header(None)
):
    """
    Update a task in a board's column, including renaming the file if the title changes.
    """
    # --- Authentication / Token checking --- #
    if username is None or token is None:
        response.status_code = status.HTTP_400_BAD_REQUEST
        return "Username and token must be provided."
    if not token_authn(s3, token, username, BUCKETNAME, AUTHN_FOLDER):
        response.status_code = status.HTTP_403_FORBIDDEN
        return "Username or token incorrect."

    old_title = request.old_task.title
    old_desc = request.old_task.description
    new_title = request.new_task.title
    new_desc = request.new_task.description

    try:
        task_key = find_task_file(BUCKETNAME, request.board_name, request.column_name, old_title, old_desc)

        if not task_key:
            response.status_code = status.HTTP_404_NOT_FOUND
            return {"message": f"Task titled '{old_title}' with matching description not found."}

        # Step 1: Load the existing task data
        s3_object = s3.Object(BUCKETNAME, task_key)
        content = s3_object.get()["Body"].read().decode("utf-8")
        task_data = json.loads(content)

        # Step 2: Update the task fields
        task_data.update({"title": new_title, "description": new_desc})

        # Step 3: Build new filename based on new title
        new_filename = f"{new_title}_{datetime.now().strftime(TASK_TIMESTAMP_FORMAT)}{TASK_EXTENSION}"

        # Where to put it
        column_prefix = f"{TASKS_FOLDER}/{request.board_name}/{request.column_name}/"
        new_key = f"{column_prefix}{new_filename}"

        # Step 4: Upload the updated file under new key
        s3_client.put_object(
            Bucket=BUCKETNAME, Key=new_key, Body=json.dumps(task_data).encode("utf-8"), ContentType="application/json"
        )

        # Step 5: Delete the old file
        s3_client.delete_object(Bucket=BUCKETNAME, Key=task_key)

        return {"message": f"Task '{old_title}' updated successfully and renamed to '{new_title}'."}

    except Exception as e:
        response.status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
        return {"message": f"Error updating task: {str(e)}"}


@app.delete("/tasks")
async def delete_task(
    request: TaskDeleteRequest, response: Response, username: str = Header(None), token: str = Header(None)
):
    """
    Delete a task from a board's column using its unique ID.
    """
    # --- Authentication / Token checking --- #
    if username is None or token is None:
        response.status_code = status.HTTP_400_BAD_REQUEST
        return "Username and token must be provided."
    if not token_authn(s3, token, username, BUCKETNAME, AUTHN_FOLDER):
        response.status_code = status.HTTP_403_FORBIDDEN
        return "Username or token incorrect."

    try:
        task_key = find_task_file_by_id(BUCKETNAME, request.board_name, request.column_name, request.task_id)

        if not task_key:
            response.status_code = status.HTTP_404_NOT_FOUND
            return {"message": f"Task with ID '{request.task_id}' not found."}

        s3_client.delete_object(Bucket=BUCKETNAME, Key=task_key)

        return {"message": "Task deleted successfully"}

    except Exception as e:
        response.status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
        return {"message": f"Error deleting task: {str(e)}"}


@app.get("/tasks/boards")
async def get_boards(response: Response, username: str = Header(None), token: str = Header(None)):
    """
    List top-level directories (partitions) under the `tasks/` prefix in an S3 bucket.
    Described as Boards, tasks are stored under boards.
    :return: List of top-level directories (e.g., ["home", "test"])
    """
    # --- Authentication / Token checking --- #
    if username is None or token is None:
        response.status_code = status.HTTP_400_BAD_REQUEST
        return "Username and token must be provided."
    if not token_authn(s3, token, username, BUCKETNAME, AUTHN_FOLDER):
        response.status_code = status.HTTP_403_FORBIDDEN
        return "Username or token incorrect."

    FOLDER = f"{TASKS_FOLDER}/" if not TASKS_FOLDER.endswith("/") else TASKS_FOLDER
    try:
        data = {"boards": get_directories_in_level(BUCKETNAME, FOLDER)}
        return JSONResponse(content=data)
    except Exception as e:
        response.status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
        print(f"Error listing dirs: {e}")
        return f"Error listing dirs: {e}"


class CreateBoardRequest(BaseModel):
    board: str


@app.post("/tasks/boards")
async def create_board(
    request: CreateBoardRequest, response: Response, username: str = Header(None), token: str = Header(None)
):
    board = request.board
    board_prefix = f"{TASKS_FOLDER}/{board}/"
    init_file_key = f"{board_prefix}{INIT_EXTENSION}"

    # --- Authentication / Token checking --- #
    if username is None or token is None:
        response.status_code = status.HTTP_400_BAD_REQUEST
        return "Username and token must be provided."
    if not token_authn(s3, token, username, BUCKETNAME, AUTHN_FOLDER):
        response.status_code = status.HTTP_403_FORBIDDEN
        return "Username or token incorrect."

    # --- Check if board already exists --- #
    try:
        existing = s3_client.list_objects_v2(Bucket=BUCKETNAME, Prefix=board_prefix, MaxKeys=1)
        if "Contents" in existing:
            print(f"Board '{board}' already exists.")
            response.status_code = status.HTTP_409_CONFLICT
            return f"Board '{board}' already exists."
    except Exception as e:
        response.status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
        return f"Error checking board existence: {e}"

    # --- Create empty .init file to simulate directory --- #
    try:
        s3.Object(BUCKETNAME, init_file_key).put(Body=b"")
        return f"Board '{board}' created successfully at s3://{BUCKETNAME}/{init_file_key}"
    except Exception as e:
        response.status_code = status.HTTP_500_INTERNAL_SERVER_ERROR
        return f"Error creating board: {e}"


class BoardRenameRequest(BaseModel):
    old_name: str
    new_name: str


@app.put("/tasks/boards")
async def rename_board(
    request: BoardRenameRequest, response: Response, username: str = Header(None), token: str = Header(None)
):
    # --- Authentication / Token checking --- #
    if username is None or token is None:
        response.status_code = status.HTTP_400_BAD_REQUEST
        return "Username and token must be provided."
    if not token_authn(s3, token, username, BUCKETNAME, AUTHN_FOLDER):
        response.status_code = status.HTTP_403_FORBIDDEN
        return "Username or token incorrect."
    
    try:
        existing_boards = get_directories_in_level(BUCKETNAME, TASKS_FOLDER)

        if request.old_name not in existing_boards:
            return JSONResponse(
                status_code=status.HTTP_404_NOT_FOUND, content={"message": f"Board '{request.old_name}' does not exist"}
            )

        if request.new_name in existing_boards:
            return JSONResponse(
                status_code=status.HTTP_400_BAD_REQUEST,
                content={"message": f"Board '{request.new_name}' already exists"},
            )

        # Construct old and new prefixes
        old_prefix = f"{TASKS_FOLDER}/{request.old_name}/"
        new_prefix = f"{TASKS_FOLDER}/{request.new_name}/"

        # Rename the directory
        success = rename_s3_directory(BUCKETNAME, old_prefix, new_prefix)

        if success:
            return JSONResponse(content={"message": f"Board '{request.old_name}' renamed to '{request.new_name}'"})
        else:
            return JSONResponse(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, content={"message": "Failed to rename board"}
            )

    except Exception as e:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, content={"message": f"Error renaming board: {str(e)}"}
        )


class BoardDeleteRequest(BaseModel):
    board_name: str


@app.delete("/tasks/boards")
async def delete_board(
    request: BoardDeleteRequest, response: Response, username: str = Header(None), token: str = Header(None)
):
    """Delete a board and all its contents from S3.

    Args:
        request (BoardDeleteRequest): Request containing the board name to delete
        username (str): Username from header
        token (str): Authentication token from header

    Returns:
        JSONResponse: Success or error message
    """
    # --- Authentication / Token checking --- #
    if username is None or token is None:
        response.status_code = status.HTTP_400_BAD_REQUEST
        return "Username and token must be provided."
    if not token_authn(s3, token, username, BUCKETNAME, AUTHN_FOLDER):
        response.status_code = status.HTTP_403_FORBIDDEN
        return "Username or token incorrect."

    try:
        existing_boards = get_directories_in_level(BUCKETNAME, TASKS_FOLDER)

        if request.board_name not in existing_boards:
            return JSONResponse(
                status_code=status.HTTP_404_NOT_FOUND,
                content={"message": f"Board '{request.board_name}' does not exist"},
            )

        # Construct the board prefix
        board_prefix = f"{TASKS_FOLDER}/{request.board_name}/"

        # Get all files in the board
        files = list_all_objects(BUCKETNAME, board_prefix)

        if not files:
            return JSONResponse(
                status_code=status.HTTP_404_NOT_FOUND,
                content={"message": f"No files found in board '{request.board_name}'"},
            )

        # Delete all files in the board
        s3 = boto3.resource("s3")
        for file_key in files:
            s3.Object(BUCKETNAME, file_key).delete()

        return JSONResponse(
            content={"message": f"Board '{request.board_name}' and all its contents deleted successfully"}
        )

    except Exception as e:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, content={"message": f"Error deleting board: {str(e)}"}
        )


class ColumnRenameRequest(BaseModel):
    board_name: str
    old_name: str
    new_name: str


class ColumnDeleteRequest(BaseModel):
    board_name: str
    column_name: str


@app.put("/tasks/boards/columns")
async def rename_column(
    request: ColumnRenameRequest, response: Response, username: str = Header(None), token: str = Header(None)
):
    # --- Authentication / Token checking --- #
    if username is None or token is None:
        response.status_code = status.HTTP_400_BAD_REQUEST
        return "Username and token must be provided."
    if not token_authn(s3, token, username, BUCKETNAME, AUTHN_FOLDER):
        response.status_code = status.HTTP_403_FORBIDDEN
        return "Username or token incorrect."
    
    try:
        # Verify board exists
        existing_boards = get_directories_in_level(BUCKETNAME, TASKS_FOLDER)
        print(existing_boards)
        if request.board_name not in existing_boards:
            return JSONResponse(
                status_code=status.HTTP_404_NOT_FOUND,
                content={"message": f"Board '{request.board_name}' does not exist"},
            )

        # Construct old and new prefixes
        old_prefix = f"{TASKS_FOLDER}/{request.board_name}/{request.old_name}/"
        new_prefix = f"{TASKS_FOLDER}/{request.board_name}/{request.new_name}/"

        # Rename the column directory
        success = rename_s3_directory(BUCKETNAME, old_prefix, new_prefix)

        if success:
            return JSONResponse(content={"message": f"Column '{request.old_name}' renamed to '{request.new_name}'"})
        else:
            return JSONResponse(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, content={"message": "Failed to rename column"}
            )

    except Exception as e:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, content={"message": f"Error renaming column: {str(e)}"}
        )


@app.delete("/tasks/boards/columns")
async def delete_column(
    request: ColumnDeleteRequest, response: Response, username: str = Header(None), token: str = Header(None)
):
    # --- Authentication / Token checking --- #
    if username is None or token is None:
        response.status_code = status.HTTP_400_BAD_REQUEST
        return "Username and token must be provided."
    if not token_authn(s3, token, username, BUCKETNAME, AUTHN_FOLDER):
        response.status_code = status.HTTP_403_FORBIDDEN
        return "Username or token incorrect."
    
    try:
        # Verify board exists
        existing_boards = get_directories_in_level(BUCKETNAME, TASKS_FOLDER)
        if request.board_name not in existing_boards:
            return JSONResponse(
                status_code=status.HTTP_404_NOT_FOUND,
                content={"message": f"Board '{request.board_name}' does not exist"},
            )

        # Construct the column prefix
        column_prefix = f"{TASKS_FOLDER}/{request.board_name}/{request.column_name}/"

        # Get all files in the column
        files = list_all_objects(BUCKETNAME, column_prefix)

        if not files:
            return JSONResponse(
                status_code=status.HTTP_404_NOT_FOUND,
                content={"message": f"No files found in column '{request.column_name}'"},
            )

        # Delete all files in the column
        s3 = boto3.resource("s3")
        for file_key in files:
            s3.Object(BUCKETNAME, file_key).delete()

        return JSONResponse(
            content={"message": f"Column '{request.column_name}' and all its contents deleted successfully"}
        )

    except Exception as e:
        return JSONResponse(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, content={"message": f"Error deleting column: {str(e)}"}
        )

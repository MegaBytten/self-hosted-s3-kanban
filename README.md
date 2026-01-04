# Self-Hosted S3-Backed Kanban Board

A self-hosted, authentication-gated kanban board application that stores all data in AWS S3. This application provides a simple, file-based kanban board system with user authentication, multiple boards, columns, and tasks.

## Overview

This is a full-stack kanban board application designed for self-hosting. It consists of:

- **Frontend**: A React-based single-page application (SPA) that provides the user interface for managing boards, columns, and tasks
- **Backend**: A FastAPI server that handles authentication and manages data storage in AWS S3

All data is stored directly in S3 buckets, making it easy to back up, migrate, and manage. The application uses a file-based authentication system where user credentials and tokens are stored as files in S3.

## Features

- **User Authentication**: Token-based authentication with password hashing
- **Multiple Boards**: Create, edit, rename, and delete multiple kanban boards
- **Columns**: Organize tasks into columns within each board (e.g., "To Do", "In Progress", "Done")
- **Tasks**: Full CRUD operations on tasks including:
  - Create tasks with title, description, labels, due dates, and repeat settings
  - Edit task details
  - Mark tasks as complete/incomplete
  - Delete tasks
- **Configuration System**: All hard-coded values are externalized to YAML configuration files
- **S3 Storage**: All data (authentication files, tasks, boards) stored in AWS S3

## Architecture

### Frontend

The frontend is a React application built with Vite. It consists of:

- **Main Components**:
  - `App.jsx`: Root component that handles authentication state and routes between login and board views
  - `Login.jsx`: Login form component that authenticates users
  - `Board.jsx`: Main board management component that handles boards, columns, and tasks
  - `Tasks.jsx`: Component for displaying and managing individual task cards
  - `AddTaskOverlay.jsx`: Modal overlay for creating new tasks

- **Utilities**:
  - `utils/config.js`: Configuration loader that fetches and parses `config.yaml` from the public directory
  - `utils/requests.js`: API client functions for all backend communication

- **Configuration**: The frontend loads its configuration from `frontend/public/config.yaml` at runtime, allowing configuration changes without rebuilding the application.

### Backend

The backend is a FastAPI application that provides RESTful API endpoints for:

- **Authentication**: `/login` - User login endpoint
- **Boards**: `/tasks/boards` - CRUD operations for boards
- **Columns**: `/tasks/boards/columns` - Rename and delete columns
- **Tasks**: `/tasks` - CRUD operations for tasks

The backend uses:
- **Boto3**: For AWS S3 operations
- **FastAPI**: Web framework for the API
- **Middleware**: CORS middleware and custom authentication middleware

## Configuration System

Both the frontend and backend use YAML configuration files to externalize all hard-coded values. This makes the application easily configurable for different environments without code changes.

### Frontend Configuration

**Location**: `frontend/public/config.yaml`

The frontend configuration is loaded at runtime from the public directory, allowing configuration changes without rebuilding the application.

```yaml
api:
  base_url: http://localhost:8000
  endpoints:
    login: /login
    boards: /tasks/boards
    tasks: /tasks

cookies:
  token_name: token
  username_name: username
```

**Configuration Loader**: The frontend uses `src/utils/config.js` to:
1. Fetch `config.yaml` from the public directory
2. Parse YAML using the `js-yaml` library
3. Cache the configuration for subsequent access
4. Provide helper functions to access config values

### Backend Configuration

**Location**: `backend/config.yaml`

The backend configuration is loaded at application startup. The config file path can be overridden using the `CONFIG_PATH` environment variable.

```yaml
s3:
  bucket_name: bucketname
  authn_folder: secrets
  tasks_folder: tasks

cors:
  allow_origins: ["*"]
  allow_credentials: true
  allow_methods: ["*"]
  allow_headers: ["*"]

files:
  salt_extension: .slt
  password_extension: .psw
  token_extension: .tkn
  task_extension: .json
  init_extension: .init

security:
  token_length: 25
  password_hash_algorithm: md5

performance:
  thread_pool_max_workers: 10

date_format:
  task_timestamp_format: '%Y%m%d%H%M%S'
```

**Configuration Loader**: The backend uses `backend/config_loader.py` to:
1. Load and parse `config.yaml` (or path specified by `CONFIG_PATH` environment variable)
2. Cache the configuration for subsequent access
3. Provide helper functions for accessing config sections

### Configuration Benefits

- **No Code Changes**: Modify configuration without touching source code
- **Environment-Specific**: Use different config files for dev/staging/production
- **Easy Deployment**: Adjust settings for different deployment environments
- **Security**: Keep sensitive values out of code

## Data Storage

All data is stored in AWS S3 using a structured file-based approach.

### S3 Bucket Structure

```
s3://{bucket_name}/
├── {authn_folder}/          # Authentication files (default: "secrets")
│   ├── {username}.slt       # Salt file for password hashing
│   ├── {username}.psw       # Hashed password file
│   └── {username}.tkn       # Authentication token file
└── {tasks_folder}/          # Task data (default: "tasks")
    └── {board_name}/        # Board directory
        └── {column_name}/   # Column directory
            ├── {task_title}_{timestamp}.json  # Task files
            └── ...
```

### Authentication Files

User authentication is handled through three file types stored in the `{authn_folder}` directory:

1. **Salt File** (`{username}.slt`): A random salt string used for password hashing
2. **Password File** (`{username}.psw`): The hashed password (currently MD5 of `password + salt`)
3. **Token File** (`{username}.tkn`): The current authentication token for the user

**Authentication Flow**:
1. User submits username and password via `/login` endpoint
2. Backend retrieves salt and password hash from S3
3. Backend hashes the provided password with the salt and compares to stored hash
4. If valid, backend generates a new token and stores it in S3
5. Token is returned to frontend and stored in a cookie
6. Subsequent API requests include the token in headers for authentication

**Note**: The current implementation uses MD5 for password hashing, which is cryptographically insecure. The configuration system supports changing this to bcrypt or argon2, but the code would need to be updated to support these algorithms.

### Task Files

Tasks are stored as JSON files in S3 with the following structure:

**File Path**: `{tasks_folder}/{board_name}/{column_name}/{task_title}_{timestamp}.json`

**File Naming**:
- Task title is lowercased and URL-encoded (using `urllib.parse.quote`)
- Timestamp is formatted using the `task_timestamp_format` from config (default: `'%Y%m%d%H%M%S'`)
- Example: `my%20task_20240115143025.json`

**Task JSON Structure**:
```json
{
  "title": "Task Title",
  "description": "Task description",
  "labels": ["label1", "label2"],
  "due_date": "2024-01-15T14:30:25",
  "repeats": {},
  "completed": false,
  "owner": "username",
  "id": "sha256_hash_of_timestamp_title_description"
}
```

**Task ID Generation**:
Task IDs are generated server-side using SHA-256 hashing. The ID is created by:
1. Combining the creation timestamp (ISO format), title, and description: `"{timestamp}|{title}|{description}"`
2. Hashing the combined string using SHA-256
3. Returning the hexadecimal hash as the task ID

This ensures unique IDs even if tasks have the same title and description, as the timestamp is always unique.

### Board Structure

Boards are represented as directories in S3. A board is created by:
1. Creating a directory at `{tasks_folder}/{board_name}/`
2. Creating an empty `.init` file to mark the directory as a board

Columns within a board are subdirectories: `{tasks_folder}/{board_name}/{column_name}/`

**Board Operations**:
- **Create**: Creates the board directory with an `.init` marker file
- **Rename**: Renames all files in the board directory by copying to new prefix and deleting old files
- **Delete**: Deletes all files in the board directory
- **List**: Lists all top-level directories under `{tasks_folder}/`

**Column Operations**:
- **Rename**: Renames the column directory (same process as board rename)
- **Delete**: Deletes all task files in the column directory
- **List**: Columns are discovered by listing subdirectories of a board

### Data Loading

When loading a board's data:
1. Backend lists all columns (subdirectories) in the board
2. For each column, backend loads all `.json` files in parallel using a thread pool
3. Each task file is parsed as JSON and added to the column's task list
4. Returns structured data: `{ "columns": [{ "name": "column1", "tasks": [...] }, ...] }`

The parallel loading uses a configurable thread pool (default: 10 workers) for performance.

## Setup and Installation

### Prerequisites

- **Python 3.11+** (for backend)
- **Node.js** (for frontend)
- **AWS Account** with S3 bucket and credentials configured
- **AWS Credentials** configured (via `~/.aws/credentials`, environment variables, or IAM role)

### Backend Setup

1. Navigate to the backend directory:
   ```bash
   cd backend
   ```

2. Install dependencies:
   ```bash
   pip install -e .
   ```

3. Configure AWS credentials (if not already configured):
   ```bash
   aws configure
   ```

4. Edit `backend/config.yaml`:
   - Set `s3.bucket_name` to your S3 bucket name
   - Adjust other settings as needed
   - **Important**: For production, change `cors.allow_origins` from `["*"]` to specific domains

5. Create initial user files in S3:
   - Create salt file: `s3://{bucket}/{authn_folder}/{username}.slt` with a random string
   - Create password file: `s3://{bucket}/{authn_folder}/{username}.psw` with MD5 hash of `{password}{salt}`
   - Note: Token files are created and handled by the FastAPI backend

6. Start the backend server:
   ```bash
   uvicorn server:app --reload
   ```

   The server will start on `http://localhost:8000` by default.

### Frontend Setup

1. Navigate to the frontend directory:
   ```bash
   cd frontend
   ```

2. Install dependencies:
   ```bash
   npm install
   ```

3. Edit `frontend/public/config.yaml`:
   - Set `api.base_url` to your backend URL (e.g., `http://localhost:8000`)

4. Start the development server:
   ```bash
   npm run dev
   ```

   The frontend will start on `http://localhost:5173` by default (Vite default port).

5. Build for production:
   ```bash
   npm run build
   ```

   The built files will be in `frontend/dist/` and can be served by any static file server.

## Usage

### Creating a User

To create a new user, you need to manually create the authentication files in S3:

1. Generate a random salt (e.g., using Python):
   ```python
   import random
   import string
   salt = ''.join(random.choice(string.ascii_letters + string.digits) for _ in range(16))
   ```

2. Hash the password with the salt (MD5):
   ```python
   import hashlib
   password_hash = hashlib.md5((password + salt).encode()).hexdigest()
   ```

3. Upload files to S3:
   - `s3://{bucket}/{authn_folder}/{username}.slt` → salt string
   - `s3://{bucket}/{authn_folder}/{username}.psw` → password hash

The token file (`{username}.tkn`) will be created automatically on first login.

### Using the Application

1. **Login**: Enter your username and password on the login page
2. **Create Board**: Click "+ Add New Board" and enter a board name
3. **Add Column**: Click "+ Add New Column" within a board
4. **Add Task**: Click "+ Add Card" in a column to create a new task
5. **Edit Task**: Click the edit button (✎) on a task card
6. **Complete Task**: Click the complete button (○/✓) to toggle completion. Deletes the task
7. **Delete Task**: Click the delete button (×) on a task card
8. **Edit/Delete Board/Column**: Use the edit (✎) and delete (×) buttons next to board/column names

### API Endpoints

#### Authentication
- `POST /login` - Authenticate user and receive token
  - Request: `{ "username": "user", "password": "pass" }`
  - Response: `{ "token": "..." }`

#### Boards
- `GET /tasks/boards` - List all boards
- `POST /tasks/boards` - Create a new board
- `PUT /tasks/boards` - Rename a board
- `DELETE /tasks/boards` - Delete a board

#### Columns
- `PUT /tasks/boards/columns` - Rename a column
- `DELETE /tasks/boards/columns` - Delete a column

#### Tasks
- `GET /tasks?board={board_name}` - Get all tasks for a board
- `POST /tasks` - Create a new task
- `PUT /tasks` - Update a task
- `DELETE /tasks` - Delete a task

All endpoints (except `/login`) require authentication headers:
- `token: {token}`
- `username: {username}`

## How It Works

### Authentication Flow

1. **Login Process**:
   - User submits username and password
   - Frontend sends POST request to `/login` endpoint
   - Backend retrieves salt and password hash from S3
   - Backend hashes provided password with salt and compares to stored hash
   - If valid, backend generates a random token (configurable length, default 25 characters)
   - Token is stored in S3 at `{authn_folder}/{username}.tkn`
   - Token is returned to frontend and stored in a cookie (expires in 3 minutes)

2. **Authenticated Requests**:
   - Frontend includes token and username in request headers
   - Backend middleware (`middleware/authn.py`) validates the token by:
     - Reading token file from S3: `{authn_folder}/{username}.tkn`
     - Comparing provided token with stored token
     - Returning `True` if tokens match, `False` otherwise
   - If authentication fails, request is rejected with 403 Forbidden

### Task Management Flow

1. **Creating a Task**:
   - User fills out task form (title, description, labels, due date, repeats)
   - Frontend sends POST to `/tasks` with task data, board name, and column name
   - Backend generates unique task ID using SHA-256 hash of timestamp, title, and description
   - Backend creates filename: `{task_title_lowercase_urlencoded}_{timestamp}.json`
   - Task JSON (including generated ID) is uploaded to S3 at `{tasks_folder}/{board}/{column}/{filename}`
   - Frontend updates local state with new task

2. **Loading Board Data**:
   - Frontend sends GET request to `/tasks?board={board_name}`
   - Backend lists all columns (subdirectories) in the board directory
   - For each column, backend loads all `.json` files in parallel using ThreadPoolExecutor
   - Each task file is parsed as JSON
   - Backend returns structured response: `{ "columns": [{ "name": "...", "tasks": [...] }] }`
   - Frontend renders columns and tasks

3. **Updating a Task**:
   - User edits task details in the frontend
   - Frontend sends PUT request to `/tasks` with old and new task data
   - Backend finds the task file by matching title and description
   - Backend updates task data and creates new filename if title changed
   - Backend uploads updated file to S3 (new location if renamed)
   - Backend deletes old file from S3
   - Frontend updates local state

4. **Deleting a Task**:
   - User clicks delete button on a task
   - Frontend sends DELETE request to `/tasks` with task ID
   - Backend searches for task file by ID (reads all task files in column and matches ID field)
   - Backend deletes the task file from S3
   - Frontend removes task from local state

### Board and Column Management

1. **Creating a Board**:
   - Frontend sends POST to `/tasks/boards` with board name
   - Backend creates directory structure: `{tasks_folder}/{board_name}/`
   - Backend creates empty `.init` file to mark the directory as a board
   - Frontend adds board to local state

2. **Renaming a Board/Column**:
   - Frontend sends PUT request with old and new names
   - Backend lists all files in the old directory
   - Backend copies each file to new location (replacing prefix)
   - Backend deletes old files
   - Frontend updates local state

3. **Deleting a Board/Column**:
   - Frontend sends DELETE request
   - Backend lists all files in the directory
   - Backend deletes all files
   - Frontend removes from local state

### Configuration Loading

**Frontend**:
1. On application startup, `main.jsx` calls `loadConfig()` from `utils/config.js`
2. `loadConfig()` fetches `/config.yaml` from the public directory
3. YAML is parsed using `js-yaml` library
4. Configuration is cached for subsequent access
5. Cookie names are exported for backward compatibility

**Backend**:
1. On module import, `server.py` calls `get_config()` from `config_loader.py`
2. `config_loader.py` reads `config.yaml` (or path from `CONFIG_PATH` environment variable)
3. YAML is parsed using `pyyaml` library
4. Configuration is cached globally
5. All config values are extracted into module-level constants
6. Configuration values are logged on startup

## Security Considerations

### Current Security Status

⚠️ **Important Security Notes**:

1. **Password Hashing**: Currently uses MD5, which is cryptographically insecure. Should be migrated to bcrypt or argon2.

2. **CORS Configuration**: Default configuration allows all origins (`["*"]`). For production:
   ```yaml
   cors:
     allow_origins:
       - "https://yourdomain.com"
       - "https://www.yourdomain.com"
   ```

3. **Token Storage**: Tokens are stored in S3 files. Consider:
   - Token expiration (currently tokens don't expire until manually deleted)
   - Token rotation on each login
   - Secure token generation

4. **S3 Permissions**: Ensure S3 bucket has appropriate IAM policies:
   - Read/write access for the application
   - Consider using IAM roles instead of access keys when possible

5. **HTTPS**: Always use HTTPS in production to protect credentials and tokens in transit.

## Development

### Backend Development
```sh
python -m pip install -e ".[dev]"
python -m ruff format
```
### Project Structure

```
kanban/
├── backend/
│   ├── config.yaml              # Backend configuration
│   ├── config_loader.py         # Configuration loading module
│   ├── server.py                # FastAPI application
│   ├── utils.py                 # Utility functions (token generation, S3 operations)
│   ├── middleware/
│   │   └── authn.py             # Authentication middleware
│   └── pyproject.toml           # Python dependencies
└── frontend/
    ├── public/
    │   └── config.yaml          # Frontend configuration
    ├── src/
    │   ├── App.jsx              # Root component
    │   ├── Login.jsx            # Login component
    │   ├── main.jsx             # Entry point
    │   ├── board/
    │   │   ├── Board.jsx        # Main board component
    │   │   ├── Tasks.jsx        # Task display component
    │   │   └── AddTaskOverlay.jsx  # Task creation overlay
    │   └── utils/
    │       ├── config.js        # Configuration loader
    │       └── requests.js      # API client
    └── package.json             # Node.js dependencies
```

### Dependencies

**Backend**:
- `fastapi` - Web framework
- `uvicorn` - ASGI server
- `boto3` - AWS SDK for Python
- `pyyaml` - YAML parser
- `python-dotenv` - Environment variable loading

**Frontend**:
- `react` - UI framework
- `react-dom` - React DOM bindings
- `js-cookie` - Cookie management
- `js-yaml` - YAML parser
- `vite` - Build tool and dev server

## Troubleshooting

### Frontend Issues

**Config not loading**:
- Ensure `config.yaml` is in `frontend/public/` directory
- Check browser console for fetch errors
- Verify `js-yaml` is installed: `npm list js-yaml`

**API requests failing**:
- Check `api.base_url` in `frontend/public/config.yaml`
- Verify backend is running and accessible
- Check CORS configuration in backend config

### Backend Issues

**Config not loading**:
- Ensure `config.yaml` is in `backend/` directory
- Check file permissions
- Verify YAML syntax is valid
- Check for `CONFIG_PATH` environment variable override

**S3 access errors**:
- Verify AWS credentials are configured
- Check S3 bucket name in config matches your bucket
- Verify IAM permissions allow read/write access
- Check bucket exists and is accessible

**Authentication failures**:
- Verify user files exist in S3: `{username}.slt`, `{username}.psw`
- Check password hash matches expected format (MD5 of `password + salt`)
- Verify token file is created after login

### Common Issues

**Tasks not appearing**:
- Check task files exist in S3 at correct path: `{tasks_folder}/{board}/{column}/`
- Verify task files have `.json` extension
- Check task files are valid JSON

**Board/Column operations failing**:
- Verify S3 permissions allow directory operations
- Check for special characters in names (frontend validates, but backend may have issues)
- Ensure `.init` file exists for boards

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

**Commercial Use**: Commercial use is permitted, but attribution is required. Any commercial use of this software must include proper credit to the original author and include the full license text.

The MIT License allows:
- Commercial use (with attribution)
- Modification
- Distribution
- Private use
- Patent use

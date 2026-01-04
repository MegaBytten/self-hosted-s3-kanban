/**
 * API Request Utilities
 * 
 * This module provides functions for making API requests to the backend server.
 * All API endpoints and configuration values are loaded from config.yaml.
 * 
 * Configuration:
 * - API base URL is loaded from config.yaml (api.base_url)
 * - API endpoint paths are loaded from config.yaml (api.endpoints)
 * - Cookie names are loaded from config.yaml (cookies.token_name, cookies.username_name)
 */

import Cookies from 'js-cookie';
import { TOKENCOOKIENAME, USERCOOKIENAME } from '../main';
import { getApiBaseUrl, getApiEndpointUrl } from './config.js';

/**
 * Gets the API base URL from configuration
 * Falls back to 'http://localhost:8000' if config is not loaded
 * 
 * @returns {string} The API base URL
 */
const getBaseUrl = () => {
    try {
        return getApiBaseUrl();
    } catch (error) {
        console.warn('Config not loaded, using default API URL:', error);
        return 'http://localhost:8000';
    }
};

/**
 * Gets the full URL for the boards endpoint
 * 
 * @returns {string} The full URL for boards endpoint
 */
const getBoardsUrl = () => {
    try {
        return getApiEndpointUrl('boards');
    } catch (error) {
        // Fallback to default if config not loaded
        return `${getBaseUrl()}/tasks/boards`;
    }
};

/**
 * Gets the full URL for the tasks endpoint
 * 
 * @returns {string} The full URL for tasks endpoint
 */
const getTasksUrl = () => {
    try {
        return getApiEndpointUrl('tasks');
    } catch (error) {
        // Fallback to default if config not loaded
        return `${getBaseUrl()}/tasks`;
    }
};

/**
 * Creates default headers with authentication tokens
 * @returns {Headers} Headers object with authentication tokens
 */
const createAuthHeaders = () => {
    const token = Cookies.get(TOKENCOOKIENAME);
    const username = Cookies.get(USERCOOKIENAME);

    const headers = new Headers();
    headers.append(TOKENCOOKIENAME, token);
    headers.append(USERCOOKIENAME, username);
    return headers;
};

/**
 * Creates headers with authentication and content type
 * @returns {Headers} Headers object with authentication and content type
 */
const createJsonHeaders = () => {
    const headers = createAuthHeaders();
    headers.append('Content-Type', 'application/json');
    return headers;
};

/**
 * Handles API response and throws appropriate errors
 * @param {Response} response - The fetch response object
 * @returns {Promise<any>} The parsed JSON response
 */
const handleResponse = async (response) => {
    if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.message || `HTTP error! status: ${response.status}`);
    }
    return response.json();
};

// Board Management Functions

/**
 * Fetch all boards from the backend
 * @returns {Promise<Array<string>>} A list of board names
 */
export const fetchDirectories = async () => {
    const headers = createAuthHeaders();
    const requestOptions = {
        method: 'GET',
        headers: headers,
        redirect: 'follow',
    };

    try {
        const response = await fetch(getBoardsUrl(), requestOptions);
        const data = await handleResponse(response);
        return data.boards;
    } catch (error) {
        console.error('Error fetching directories:', error);
        throw error;
    }
};

/**
 * Create a new board
 * @param {string} board - The name of the board to create
 * @returns {Promise<Object>} The created board data
 */
export const createBoard = async (board) => {
    const headers = createJsonHeaders();
    const body = JSON.stringify({ board });

    const requestOptions = {
        method: 'POST',
        headers: headers,
        body: body,
        redirect: 'follow'
    };

    try {
        const response = await fetch(getBoardsUrl(), requestOptions);
        return handleResponse(response);
    } catch (error) {
        console.error('Error creating board:', error);
        throw error;
    }
};

/**
 * Update an existing board's name
 * @param {string} oldName - The current name of the board
 * @param {string} newName - The new name for the board
 * @returns {Promise<Object>} The updated board data
 */
export const updateBoard = async (oldName, newName) => {
    const token = Cookies.get(TOKENCOOKIENAME);
    const username = Cookies.get(USERCOOKIENAME);

    const headers = new Headers();
    headers.append('Content-Type', 'application/json');
    headers.append(TOKENCOOKIENAME, token);
    headers.append(USERCOOKIENAME, username);

    const body = JSON.stringify({ 
        old_name: oldName,
        new_name: newName 
    });

    const requestOptions = {
        method: 'PUT',
        headers: headers,
        body: body,
        redirect: 'follow'
    };

    try {
        const response = await fetch(getBoardsUrl(), requestOptions);
        return handleResponse(response);
    } catch (error) {
        console.error('Error updating board:', error);
        throw error;
    }
};

/**
 * Delete a board
 * @param {string} boardName - The name of the board to delete
 * @returns {Promise<Object>} The deletion confirmation
 */
export const deleteBoard = async (boardName) => {
    const token = Cookies.get(TOKENCOOKIENAME);
    const username = Cookies.get(USERCOOKIENAME);

    const headers = new Headers();
    headers.append('Content-Type', 'application/json');
    headers.append(TOKENCOOKIENAME, token);
    headers.append(USERCOOKIENAME, username);

    const body = JSON.stringify({ board_name: boardName });

    const requestOptions = {
        method: 'DELETE',
        headers: headers,
        body: body,
        redirect: 'follow'
    };

    try {
        const response = await fetch(getBoardsUrl(), requestOptions);
        return handleResponse(response);
    } catch (error) {
        console.error('Error deleting board:', error);
        throw error;
    }
};

// Task Management Functions

/**
 * Fetch tasks for a specific board
 * @param {string} board - The board to fetch tasks for
 * @returns {Promise<Object>} The board's task data
 */
export const fetchBoardData = async (board) => {
    const headers = createAuthHeaders();
    headers.append("board", board);

    const requestOptions = {
        method: 'GET',
        headers: headers,
        redirect: 'follow',
    };

    try {
        const response = await fetch(getTasksUrl(), requestOptions);
        if (!response.ok) {
            if (response.status === 404) {
                console.error('404 Not Found: The requested board does not exist.');
                return {};
            }
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        return response.json();
    } catch (error) {
        console.error('Error fetching tasks:', error);
        throw error;
    }
};

/**
 * Create a new task
 * @param {Object} task - The task object to create
 * @param {string} board - The board to add the task to
 * @param {string} column - The column to add the task to
 * @returns {Promise<Object>} The created task data
 */
export const createTask = async (task, board, column) => {
    const headers = createJsonHeaders();
    const body = JSON.stringify({
        board: board,
        column: column,
        task: task
    });

    const requestOptions = {
        method: 'POST',
        headers: headers,
        body: body,
        redirect: 'follow'
    };

    try {
        const response = await fetch(getTasksUrl(), requestOptions);
        return handleResponse(response);
    } catch (error) {
        console.error('Error creating task:', error);
        throw error;
    }
};

/**
 * Rename a column in a board
 * @param {string} boardName - The name of the board
 * @param {string} oldName - The current name of the column
 * @param {string} newName - The new name for the column
 * @returns {Promise<Object>} The API response
 */
export const renameColumn = async (boardName, oldName, newName) => {
    const token = Cookies.get(TOKENCOOKIENAME);
    const username = Cookies.get(USERCOOKIENAME);

    const headers = new Headers();
    headers.append('Content-Type', 'application/json');
    headers.append(TOKENCOOKIENAME, token);
    headers.append(USERCOOKIENAME, username);

    const body = JSON.stringify({ 
        board_name: boardName,
        old_name: oldName,
        new_name: newName
    });

    const requestOptions = {
        method: 'PUT',
        headers: headers,
        body: body,
        redirect: 'follow'
    };

    try {
        const response = await fetch(`${getBoardsUrl()}/columns`, requestOptions);
        return handleResponse(response);
    } catch (error) {
        console.error('Error renaming column:', error);
        throw error;
    }
};

/**
 * Delete a column from a board
 * @param {string} boardName - The name of the board
 * @param {string} columnName - The name of the column to delete
 * @returns {Promise<Object>} The API response
 */
export const deleteColumn = async (boardName, columnName) => {
    const token = Cookies.get(TOKENCOOKIENAME);
    const username = Cookies.get(USERCOOKIENAME);

    const headers = new Headers();
    headers.append('Content-Type', 'application/json');
    headers.append(TOKENCOOKIENAME, token);
    headers.append(USERCOOKIENAME, username);

    const body = JSON.stringify({ 
        board_name: boardName,
        column_name: columnName
    });

    const requestOptions = {
        method: 'DELETE',
        headers: headers,
        body: body,
        redirect: 'follow'
    };

    try {
        const response = await fetch(`${getBoardsUrl()}/columns`, requestOptions);
        return handleResponse(response);
    } catch (error) {
        console.error('Error deleting column:', error);
        throw error;
    }
};

/**
 * Update an existing task
 * @param {Object} oldTask - The current task object
 * @param {Object} newTask - The updated task object
 * @param {string} board - The board containing the task
 * @param {string} column - The column containing the task
 * @returns {Promise<Object>} The updated task data
 */
export const updateTask = async (oldTask, newTask, board, column) => {
    const headers = createJsonHeaders();
    const body = JSON.stringify({
        board_name: board,
        column_name: column,
        old_task: oldTask,
        new_task: newTask
    });

    const requestOptions = {
        method: 'PUT',
        headers: headers,
        body: body,
        redirect: 'follow'
    };

    try {
        const response = await fetch(getTasksUrl(), requestOptions);
        return handleResponse(response);
    } catch (error) {
        console.error('Error updating task:', error);
        throw error;
    }
};

/**
 * Delete a task
 * @param {Object} task - The task object to delete (must have an id field)
 * @param {string} board - The board containing the task
 * @param {string} column - The column containing the task
 * @returns {Promise<Object>} The deletion result
 */
export const deleteTask = async (task, board, column) => {
    // Ensure task has an ID
    if (!task.id) {
        throw new Error('Task must have an id field to be deleted');
    }

    const headers = createJsonHeaders();
    const body = JSON.stringify({
        board_name: board,
        column_name: column,
        task_id: task.id
    });

    const requestOptions = {
        method: 'DELETE',
        headers: headers,
        body: body,
        redirect: 'follow'
    };

    try {
        const response = await fetch(getTasksUrl(), requestOptions);
        return handleResponse(response);
    } catch (error) {
        console.error('Error deleting task:', error);
        throw error;
    }
}; 
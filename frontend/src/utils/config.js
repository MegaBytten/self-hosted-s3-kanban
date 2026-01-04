/**
 * Configuration Loader Utility
 * 
 * This module loads and parses the frontend configuration from config.yaml.
 * The config file is located in the public directory and is fetched at runtime.
 * 
 * Usage:
 *   import { loadConfig, getConfig } from './utils/config';
 *   
 *   // Load config (call once at app startup)
 *   await loadConfig();
 *   
 *   // Get config values
 *   const apiUrl = getConfig().api.base_url;
 *   const tokenCookieName = getConfig().cookies.token_name;
 */

import * as yaml from 'js-yaml';

/**
 * Cached configuration object
 * This is populated after loadConfig() is called
 * @type {Object|null}
 */
let config = null;

/**
 * Configuration loading error
 * Set if loadConfig() fails
 * @type {Error|null}
 */
let configError = null;

/**
 * Loads the configuration file from the public directory
 * 
 * The config.yaml file is expected to be in the public directory
 * so it can be fetched at runtime without requiring a rebuild.
 * 
 * @returns {Promise<Object>} The parsed configuration object
 * @throws {Error} If the config file cannot be loaded or parsed
 * 
 * @example
 * try {
 *   const config = await loadConfig();
 *   console.log('Config loaded:', config);
 * } catch (error) {
 *   console.error('Failed to load config:', error);
 * }
 */
export const loadConfig = async () => {
    try {
        // Fetch the config file from the public directory
        // In Vite, files in the public directory are served at the root
        const response = await fetch('/config.yaml');
        
        if (!response.ok) {
            throw new Error(`Failed to fetch config.yaml: ${response.status} ${response.statusText}`);
        }
        
        // Read the YAML content as text
        const yamlText = await response.text();
        
        // Parse the YAML content into a JavaScript object
        const parsedConfig = yaml.load(yamlText);
        
        if (!parsedConfig) {
            throw new Error('Config file is empty or invalid');
        }
        
        // Cache the parsed configuration
        config = parsedConfig;
        configError = null;
        
        console.log('Frontend configuration loaded successfully');
        return config;
        
    } catch (error) {
        configError = error;
        console.error('Failed to load frontend configuration:', error);
        throw new Error(`Configuration loading failed: ${error.message}`);
    }
};

/**
 * Gets the loaded configuration object
 * 
 * This function returns the cached configuration that was loaded
 * by loadConfig(). If the config hasn't been loaded yet, it will
 * throw an error.
 * 
 * @returns {Object} The configuration object
 * @throws {Error} If the config hasn't been loaded yet or if loading failed
 * 
 * @example
 * const config = getConfig();
 * const apiUrl = config.api.base_url;
 * const tokenName = config.cookies.token_name;
 */
export const getConfig = () => {
    if (configError) {
        throw new Error(`Configuration not available: ${configError.message}`);
    }
    
    if (config === null) {
        throw new Error('Configuration not loaded. Call loadConfig() first.');
    }
    
    return config;
};

/**
 * Gets a specific configuration value using a dot-notation path
 * 
 * This is a convenience function for accessing nested config values.
 * 
 * @param {string} path - Dot-notation path to the config value (e.g., 'api.base_url')
 * @param {*} defaultValue - Default value to return if the path doesn't exist
 * @returns {*} The configuration value at the specified path, or the default value
 * 
 * @example
 * const apiUrl = getConfigValue('api.base_url', 'http://localhost:8000');
 * const tokenName = getConfigValue('cookies.token_name', 'token');
 */
export const getConfigValue = (path, defaultValue = undefined) => {
    try {
        const config = getConfig();
        const keys = path.split('.');
        let value = config;
        
        for (const key of keys) {
            if (value === null || value === undefined) {
                return defaultValue;
            }
            value = value[key];
        }
        
        return value !== undefined ? value : defaultValue;
    } catch (error) {
        return defaultValue;
    }
};

/**
 * Checks if the configuration has been loaded
 * 
 * @returns {boolean} True if config is loaded, false otherwise
 */
export const isConfigLoaded = () => {
    return config !== null && configError === null;
};

/**
 * Gets the API base URL from configuration
 * 
 * This is a convenience function for getting the API base URL.
 * Falls back to 'http://localhost:8000' if not configured.
 * 
 * @returns {string} The API base URL
 */
export const getApiBaseUrl = () => {
    return getConfigValue('api.base_url', 'http://localhost:8000');
};

/**
 * Gets the API endpoint URL by combining base URL and endpoint path
 * 
 * @param {string} endpointPath - The endpoint path (e.g., 'boards', 'tasks')
 * @returns {string} The full URL for the endpoint
 * 
 * @example
 * const boardsUrl = getApiEndpointUrl('boards'); // Returns: http://localhost:8000/tasks/boards
 */
export const getApiEndpointUrl = (endpointPath) => {
    const baseUrl = getApiBaseUrl();
    const endpoints = getConfigValue('api.endpoints', {});
    const path = endpoints[endpointPath] || `/${endpointPath}`;
    
    // Remove leading slash from path if baseUrl already ends with one
    const cleanPath = path.startsWith('/') ? path : `/${path}`;
    return `${baseUrl}${cleanPath}`;
};

/**
 * Gets the token cookie name from configuration
 * 
 * @returns {string} The token cookie name (default: 'token')
 */
export const getTokenCookieName = () => {
    return getConfigValue('cookies.token_name', 'token');
};

/**
 * Gets the username cookie name from configuration
 * 
 * @returns {string} The username cookie name (default: 'username')
 */
export const getUsernameCookieName = () => {
    return getConfigValue('cookies.username_name', 'username');
};


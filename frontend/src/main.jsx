/**
 * Main Entry Point for the Frontend Application
 * 
 * This file:
 * 1. Loads the configuration from config.yaml
 * 2. Exports configuration values (cookie names) for use throughout the app
 * 3. Renders the React application
 */

import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import { loadConfig, getTokenCookieName, getUsernameCookieName } from './utils/config.js'

export let TOKENCOOKIENAME = '';
export let USERCOOKIENAME = '';

const initializeApp = async () => {
  await loadConfig();
  
  // Update exported cookie names from config
  TOKENCOOKIENAME = getTokenCookieName();
  USERCOOKIENAME = getUsernameCookieName();
  
  console.log('Application initialized with configuration:');
  console.log(`  Token cookie name: ${TOKENCOOKIENAME}`);
  console.log(`  Username cookie name: ${USERCOOKIENAME}`);
  
  createRoot(document.getElementById('root')).render(
    <App />
  );
}

initializeApp();

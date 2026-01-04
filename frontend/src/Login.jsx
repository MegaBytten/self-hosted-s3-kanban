import { useState } from 'react';
import Cookies from "js-cookie";
import { getTokenCookieName, getUsernameCookieName, getApiEndpointUrl } from './utils/config';

const Login = ({ setAuthenticated }) => {
    const [loginError, setLoginError] = useState(false);
    
    // func which executes when user clicks sign in button to submit data to server and receive token
    function onClick() {
        // Clear any previous errors
        setLoginError(false);
        
        const username = document.getElementById('usernameInput').value;
        const password = document.getElementById('passwordInput').value;
        const body = JSON.stringify({ username, password });
        
        const headers = new Headers();
        headers.append("Content-Type", "application/json");

        const requestOptions = {
            method: 'POST',
            body: body,
            headers: headers,
            redirect: 'follow'
        };
    
        // Use config to get login endpoint URL
        const loginUrl = getApiEndpointUrl('login');
        
        fetch(loginUrl, requestOptions)
            .then(response => {
                // Check if response is 403 (Forbidden)
                if (response.status === 403) {
                    setLoginError(true);
                    return null;
                }
                
                // If not 403, try to parse JSON
                if (!response.ok) {
                    setLoginError(true);
                    return null;
                }
                
                return response.json();
            })
            .then(data => {
                if (data && data.token) {
                    // Use config to get cookie names
                    const tokenCookieName = getTokenCookieName();
                    const usernameCookieName = getUsernameCookieName();
                    
                    Cookies.set(tokenCookieName, data.token, {expires: 0.00208}); // 3 minutes
                    Cookies.set(usernameCookieName, username, {expires: 0.00208}); // 3 minutes
                    setAuthenticated(true);
                } else if (data === null) {
                    // Error already handled in response check
                    return;
                } else {
                    console.error('Token was not provided in the response');
                    setLoginError(true);
                }
            })
            .catch(error => {
                console.error('Error:', error);
                setLoginError(true);
            });
    }
    
    return(
        <div>
            <h2>Login</h2>
            {loginError && (
                <div style={{ 
                    padding: '10px', 
                    margin: '10px 0', 
                    backgroundColor: '#ffebee', 
                    color: '#c62828', 
                    border: '1px solid #c62828',
                    borderRadius: '4px'
                }}>
                    Failed to login
                </div>
            )}
            <input type="text" id="usernameInput" placeholder="username"/>
            <input type="password" id="passwordInput" placeholder="password"/>
            <button onClick={onClick}>Sign In</button>
        </div>
    );
}
 
export default Login;


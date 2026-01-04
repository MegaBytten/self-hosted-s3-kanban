import React, { useState } from 'react';
import Cookies from 'js-cookie';
import './App.css';
import Login from './Login';
import Board from './board/Board';
import { getTokenCookieName } from './utils/config';

function App() {
  // Check if user has token cookie to determine authentication status
  const [authenticated, setAuthenticated] = useState(Cookies.get(getTokenCookieName()) !== undefined);

  return (
    <div className="App">
      {authenticated ? (
        /* IF AUTHN: render the Board component */
        <Board />
      ) : (
        /* IF NOT AUTHN: render <Login /> component */
        <Login setAuthenticated={setAuthenticated} />
      )}
    </div>
  );
}

export default App;

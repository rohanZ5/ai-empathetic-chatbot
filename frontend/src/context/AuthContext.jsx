import React, { useState } from 'react';
import { AuthContext } from './useAuth';

// Restore a saved session (both token and user must be present), as before.
const readSavedSession = () => {
  const savedToken = localStorage.getItem('token');
  const savedUser = localStorage.getItem('serenemind_user');
  return savedToken && savedUser
    ? { token: savedToken, user: JSON.parse(savedUser) }
    : { token: null, user: null };
};

export const AuthProvider = ({ children }) => {
  // Read localStorage once, synchronously, as the initial state instead of in an effect.
  const [initialSession] = useState(readSavedSession);
  const [user, setUser] = useState(initialSession.user);
  const [token, setToken] = useState(initialSession.token);
  const loading = false; // the session is restored before the first render

  const login = (userData, authToken) => {
    setUser(userData);
    setToken(authToken);
    localStorage.setItem('serenemind_user', JSON.stringify(userData));
    localStorage.setItem('token', authToken);
  };

  const updateUser = (partial) => {
    setUser((prev) => {
      if (!prev) return prev;
      const next = { ...prev, ...partial };
      localStorage.setItem('serenemind_user', JSON.stringify(next));
      return next;
    });
  };

  const logout = () => {
    setUser(null);
    setToken(null);
    localStorage.removeItem('serenemind_user');
    localStorage.removeItem('token');
    localStorage.removeItem('serenemind_active_session');
  };

  const value = {
    user,
    token,
    login,
    updateUser,
    logout,
    loading
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};

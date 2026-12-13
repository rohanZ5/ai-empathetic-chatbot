import { createContext, useContext } from 'react';

// Kept separate from AuthContext.jsx so that file only exports a component (React Fast Refresh).
export const AuthContext = createContext();

export const useAuth = () => useContext(AuthContext);

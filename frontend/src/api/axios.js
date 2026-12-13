import axios from 'axios';

// Set VITE_API_URL in frontend/.env (see .env.example); read at build/dev-server start.
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5002/api';

const api = axios.create({
  baseURL: API_URL,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Request Interceptor
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers['Authorization'] = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Response Interceptor
api.interceptors.response.use(
  (response) => {
    return response;
  },
  (error) => {
    if (error.response && error.response.status === 401) {
      // Clear auth state on 401
      localStorage.removeItem('token');
      localStorage.removeItem('serenemind_user');
      window.location.href = '/signin';
    }
    return Promise.reject(error);
  }
);

export default api;

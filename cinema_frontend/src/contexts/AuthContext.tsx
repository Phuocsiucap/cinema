import { createContext, useContext, useEffect, useReducer, useRef, type ReactNode } from 'react';
import type { AuthAction, AuthState, LoginCredentials, RegisterCredentials } from '../types/auth';
import authService from '../services/authService';

const initialState: AuthState = {
  user: null,
  token: null,
  isLoading: true,
  error: null,
  isAuthenticated: false,
};

function authReducer(state: AuthState, action: AuthAction): AuthState {
  switch (action.type) {
    case 'AUTH_START':
      return { ...state, isLoading: true, error: null };
    case 'AUTH_SUCCESS':
      return {
        ...state,
        isLoading: false,
        user: action.payload.user,
        token: action.payload.token,
        isAuthenticated: true,
        error: null,
      };
    case 'AUTH_FAILURE':
      return { ...state, isLoading: false, error: action.payload, isAuthenticated: false };
    case 'LOGOUT':
      return { ...initialState, isLoading: false };
    case 'CLEAR_ERROR':
      return { ...state, error: null };
    default:
      return state;
  }
}

interface AuthContextType extends AuthState {
  login: (credentials: LoginCredentials) => Promise<void>;
  register: (credentials: RegisterCredentials) => Promise<void>;
  logout: () => Promise<void>;
  refreshUser: () => Promise<void>;
  clearError: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, dispatch] = useReducer(authReducer, initialState);
  const initRef = useRef(false);

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;

    const init = async () => {
      dispatch({ type: 'AUTH_START' });
      try {
        const token = authService.getToken();
        if (token && authService.isAuthenticated()) {
          const user = await authService.getInfoUserByToken();
          if (user && user.is_active !== false) {
            dispatch({ type: 'AUTH_SUCCESS', payload: { user, token } });
            return;
          }
        }
        authService.removeToken();
        dispatch({ type: 'LOGOUT' });
      } catch {
        authService.removeToken();
        dispatch({ type: 'LOGOUT' });
      }
    };
    init();
  }, []);

  const login = async (credentials: LoginCredentials) => {
    dispatch({ type: 'AUTH_START' });
    try {
      const response = await authService.login(credentials);
      authService.setToken(response.access_token);
      dispatch({
        type: 'AUTH_SUCCESS',
        payload: { user: response.user, token: response.access_token },
      });
    } catch (error) {
      dispatch({ type: 'AUTH_FAILURE', payload: (error as Error).message });
      throw error;
    }
  };

  const register = async (credentials: RegisterCredentials) => {
    dispatch({ type: 'AUTH_START' });
    try {
      const response = await authService.register(credentials);
      if (response.access_token && response.user) {
        authService.setToken(response.access_token);
        dispatch({
          type: 'AUTH_SUCCESS',
          payload: { user: response.user, token: response.access_token },
        });
      } else {
        await login({ email: credentials.email, password: credentials.password });
      }
    } catch (error) {
      dispatch({ type: 'AUTH_FAILURE', payload: (error as Error).message });
      throw error;
    }
  };

  const logout = async () => {
    if (state.token) {
      await authService.logout(state.token).catch(() => {});
    }
    authService.removeToken();
    dispatch({ type: 'LOGOUT' });
  };

  const refreshUser = async () => {
    try {
      if (state.token) {
        const user = await authService.getInfoUserByToken();
        if (user) {
          dispatch({ type: 'AUTH_SUCCESS', payload: { user, token: state.token } });
        }
      }
    } catch {
      // Ignore transient errors
    }
  };

  const clearError = () => dispatch({ type: 'CLEAR_ERROR' });

  return (
    <AuthContext.Provider value={{ ...state, login, register, logout, refreshUser, clearError }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
}

export default AuthContext;

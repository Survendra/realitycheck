import { createContext } from "react";

// Defined in its own file so react-refresh doesn't complain about
// mixing a non-component export with the AuthProvider component.
export const AuthContext = createContext(null);

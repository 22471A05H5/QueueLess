import { NavLink } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";

function Navbar() {
  const { user, logout } = useAuth();

  return (
    <header className="site-header">
      <nav className="navbar" aria-label="Main navigation">
        <NavLink className="brand" to="/">
          QueueLess
        </NavLink>
        <div className="nav-links">
          <NavLink to="/">Home</NavLink>
          {user ? (
            <>
              <NavLink to={user.role === "admin" ? "/admin" : "/dashboard"}>
                Dashboard
              </NavLink>
              <span className="nav-user">{user.name}</span>
              <button className="nav-logout" onClick={logout} type="button">
                Logout
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login">Login</NavLink>
              <NavLink className="nav-register" to="/register">
                Register
              </NavLink>
            </>
          )}
        </div>
      </nav>
    </header>
  );
}

export default Navbar;

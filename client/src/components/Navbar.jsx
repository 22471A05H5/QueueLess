import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { useAuth } from "../auth/AuthContext.jsx";

function Navbar() {
  const { user, loading, logout } = useAuth();
  const [menuOpen, setMenuOpen] = useState(false);
  const dashboardPath = user?.role === "admin" ? "/admin" : "/dashboard";

  useEffect(() => {
    setMenuOpen(false);
  }, [user]);

  useEffect(() => {
    function closeOnWideScreen() {
      if (window.innerWidth > 700) setMenuOpen(false);
    }
    window.addEventListener("resize", closeOnWideScreen);
    return () => window.removeEventListener("resize", closeOnWideScreen);
  }, []);

  function closeMenu() {
    setMenuOpen(false);
  }

  return (
    <header className="site-header">
      <nav className="navbar" aria-label="Main navigation">
        <NavLink className="brand" to={user ? dashboardPath : "/"} onClick={closeMenu}>
          QueueLess
        </NavLink>
        <button
          className="nav-menu-toggle"
          type="button"
          aria-label={menuOpen ? "Close navigation menu" : "Open navigation menu"}
          aria-expanded={menuOpen}
          aria-controls="main-navigation"
          onClick={() => setMenuOpen((open) => !open)}
        >
          <span />
          <span />
          <span />
        </button>
        <div className={`nav-links ${menuOpen ? "nav-links-open" : ""}`} id="main-navigation">
          {user ? (
            <>
              <NavLink to={dashboardPath} onClick={closeMenu}>Dashboard</NavLink>
              <span className="nav-user">{user.name}</span>
              <span className="nav-role">
                {user.role === "admin" ? "Admin" : "Patient"}
              </span>
              <button
                className="nav-logout"
                onClick={() => {
                  closeMenu();
                  logout();
                }}
                type="button"
              >
                Logout
              </button>
            </>
          ) : !loading ? (
            <>
              <NavLink to="/" onClick={closeMenu}>Home</NavLink>
              <NavLink to="/login" onClick={closeMenu}>Login</NavLink>
              <NavLink className="nav-register" to="/register" onClick={closeMenu}>
                Register
              </NavLink>
            </>
          ) : null}
        </div>
      </nav>
    </header>
  );
}

export default Navbar;

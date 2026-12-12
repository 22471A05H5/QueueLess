import { NavLink, Outlet } from "react-router-dom";

function AdminLayout() {
  return (
    <main className="admin-layout-page">
      <aside className="admin-sidebar" aria-label="Admin sections">
        <p className="admin-sidebar-title">Admin</p>
        <nav className="admin-sidebar-nav">
          <NavLink end to="/admin">
            Overview
          </NavLink>
          <NavLink to="/admin/services">
            Services
          </NavLink>
          <NavLink to="/admin/queues">
            Live Queues
          </NavLink>
        </nav>
      </aside>
      <section className="admin-content">
        <Outlet />
      </section>
    </main>
  );
}

export default AdminLayout;

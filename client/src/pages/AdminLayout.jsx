import { useEffect, useState } from "react";
import { NavLink, Outlet } from "react-router-dom";

const adminItems = [
  { label: "Overview", to: "/admin", end: true },
  { label: "Services", to: "/admin/services" },
  { label: "Live Queues", to: "/admin/queues" },
];

function AdminLayout({ title = "Admin", items = adminItems }) {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  useEffect(() => {
    function closeOnWideScreen() {
      if (window.innerWidth > 820) setSidebarOpen(false);
    }
    window.addEventListener("resize", closeOnWideScreen);
    return () => window.removeEventListener("resize", closeOnWideScreen);
  }, []);

  return (
    <main className="admin-layout-page">
      <button
        className="sidebar-menu-toggle"
        type="button"
        aria-label={sidebarOpen ? "Close sidebar navigation" : "Open sidebar navigation"}
        aria-expanded={sidebarOpen}
        onClick={() => setSidebarOpen((open) => !open)}
      >
        <span aria-hidden="true">☰</span>
        <span>{title} menu</span>
      </button>
      {sidebarOpen && (
        <button
          className="sidebar-backdrop"
          type="button"
          aria-label="Close sidebar navigation"
          onClick={() => setSidebarOpen(false)}
        />
      )}
      <aside
        className={`admin-sidebar ${sidebarOpen ? "admin-sidebar-open" : ""}`}
        aria-label={`${title} sections`}
      >
        <p className="admin-sidebar-title">{title}</p>
        <nav className="admin-sidebar-nav">
          {items.map((item) => (
            <NavLink
              end={item.end}
              key={item.to}
              to={item.to}
              onClick={() => setSidebarOpen(false)}
            >
              {item.label}
            </NavLink>
          ))}
        </nav>
      </aside>
      <section className="admin-content">
        <Outlet />
      </section>
    </main>
  );
}

export default AdminLayout;

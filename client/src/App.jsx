import { Navigate, Route, Routes } from "react-router-dom";
import Navbar from "./components/Navbar.jsx";
import Home from "./pages/Home.jsx";
import Login from "./pages/Login.jsx";
import Register from "./pages/Register.jsx";
import CustomerDashboard from "./pages/CustomerDashboard.jsx";
import CustomerLayout from "./pages/CustomerLayout.jsx";
import CustomerServices from "./pages/CustomerServices.jsx";
import CustomerToken from "./pages/CustomerToken.jsx";
import CustomerHistory from "./pages/CustomerHistory.jsx";
import AdminDashboard from "./pages/AdminDashboard.jsx";
import AdminLayout from "./pages/AdminLayout.jsx";
import AdminServices from "./pages/AdminServices.jsx";
import AdminQueues from "./pages/AdminQueues.jsx";
import ProtectedRoute from "./components/ProtectedRoute.jsx";
import { useAuth } from "./auth/AuthContext.jsx";

function App() {
  const { user, loading } = useAuth();
  const dashboardPath = user?.role === "admin" ? "/admin" : "/dashboard";

  return (
    <>
      <Navbar />
      <Routes>
        <Route
          path="/"
          element={loading
            ? <main className="form-page" role="status">Checking your session...</main>
            : user
              ? <Navigate to={dashboardPath} replace />
              : <Home />}
        />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />
        <Route
          path="/dashboard"
          element={(
            <ProtectedRoute role="customer">
              <CustomerLayout />
            </ProtectedRoute>
          )}
        >
          <Route index element={<CustomerDashboard />} />
          <Route path="services" element={<CustomerServices />} />
          <Route path="token" element={<CustomerToken />} />
          <Route path="history" element={<CustomerHistory />} />
        </Route>
        <Route
          path="/admin"
          element={(
            <ProtectedRoute role="admin">
              <AdminLayout />
            </ProtectedRoute>
          )}
        >
          <Route index element={<AdminDashboard />} />
          <Route path="services" element={<AdminServices />} />
          <Route path="queues" element={<AdminQueues />} />
        </Route>
      </Routes>
    </>
  );
}

export default App;

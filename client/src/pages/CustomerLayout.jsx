import AdminLayout from "./AdminLayout.jsx";

const customerItems = [
  { label: "Overview", to: "/dashboard", end: true },
  { label: "Services", to: "/dashboard/services" },
  { label: "My Token", to: "/dashboard/token" },
  { label: "History", to: "/dashboard/history" },
];

function CustomerLayout() {
  return <AdminLayout title="Patient" items={customerItems} />;
}

export default CustomerLayout;

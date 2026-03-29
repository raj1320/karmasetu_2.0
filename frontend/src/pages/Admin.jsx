import React, { useState } from "react";
import Sidebar from "../assets/commponents/Sidebar";
import Dashboard from "../assets/commponents/Dashboard";
import Revenue from "../assets/commponents/Revenue";
import Reports from "../assets/commponents/Reports";
import Users from "../assets/commponents/Users";
import Notifications from "../assets/commponents/Notifications";
import Settings from "../assets/commponents/Settings";

const Admin = () => {
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);
  const [activeSection, setActiveSection] = useState("dashboard");

  const toggleSidebar = () => setIsSidebarOpen(!isSidebarOpen);

  const sections = {
    dashboard: <Dashboard />,
    revenue: <Revenue />,
    reports: <Reports />,
    users: <Users />,
    notifications: <Notifications />,
    settings: <Settings />,
  };

  return (
    <div className="flex min-h-screen bg-gray-100">
      <Sidebar isSidebarOpen={isSidebarOpen} toggleSidebar={toggleSidebar} setActiveSection={setActiveSection} />
      <div className="flex-1 p-6">{sections[activeSection]}</div>
    </div>
  );
};

export default Admin;

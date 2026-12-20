import { lazy, Suspense } from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import LoadingScreen from "./components/LoadingScreen";
import ProtectedRoute from "./components/ProtectedRoute";
import AppShell from "./layouts/AppShell";
import Login from "./pages/Login";
import Register from "./pages/Register";
import ForgotPassword from "./pages/ForgotPassword";
import ResetPassword from "./pages/ResetPassword";
import VerifyEmail from "./pages/VerifyEmail";
import NotFound from "./pages/NotFound";

const Dashboard = lazy(() => import("./pages/Dashboard"));
const Expenses = lazy(() => import("./pages/Expenses"));
const Approvals = lazy(() => import("./pages/Approvals"));
const CreateExpense = lazy(() => import("./pages/CreateExpense"));
const EditExpense = lazy(() => import("./pages/EditExpense"));
const ExpenseDetails = lazy(() => import("./pages/ExpenseDetails"));
const Reports = lazy(() => import("./pages/Reports"));
const Profile = lazy(() => import("./pages/Profile"));
const MyEmployees = lazy(() => import("./pages/MyEmployees"));
const AdminUserManagement = lazy(() => import("./pages/AdminUserManagement"));
const TeamAssignments = lazy(() => import("./pages/TeamAssignments"));
const AuditLogs = lazy(() => import("./pages/AuditLogs"));
const Budgets = lazy(() => import("./pages/Budgets"));
const Payments = lazy(() => import("./pages/Payments"));
const ExpenseReports = lazy(() => import("./pages/ExpenseReports"));
const ExpenseReportDetail = lazy(() => import("./pages/ExpenseReportDetail"));
const Settings = lazy(() => import("./pages/Settings"));
const Trash = lazy(() => import("./pages/Trash"));

const ADMIN = ["ADMIN"];
const APPROVERS = ["ADMIN", "MANAGER"];

export default function App() {
  return (
    <BrowserRouter>
      <Suspense fallback={<LoadingScreen label="Loading…" />}>
        <Routes>
          <Route path="/" element={<Navigate to="/dashboard" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/forgot-password" element={<ForgotPassword />} />
          <Route path="/reset-password/:token" element={<ResetPassword />} />
          <Route path="/verify-email/:token" element={<VerifyEmail />} />

          <Route element={<ProtectedRoute><AppShell /></ProtectedRoute>}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/expenses" element={<Expenses />} />
            <Route path="/create-expense" element={<CreateExpense />} />
            <Route path="/expense/:id" element={<ExpenseDetails />} />
            <Route path="/expense/edit/:id" element={<EditExpense />} />
            <Route path="/reports" element={<Reports />} />
            <Route path="/budgets" element={<Budgets />} />
            <Route path="/expense-reports" element={<ExpenseReports />} />
            <Route path="/expense-reports/:id" element={<ExpenseReportDetail />} />
            <Route path="/profile" element={<Profile />} />
            <Route path="/approvals" element={<ProtectedRoute allowedRoles={APPROVERS}><Approvals /></ProtectedRoute>} />
            <Route path="/my-employees" element={<ProtectedRoute allowedRoles={["MANAGER"]}><MyEmployees /></ProtectedRoute>} />
            <Route path="/user-management" element={<ProtectedRoute allowedRoles={ADMIN}><AdminUserManagement /></ProtectedRoute>} />
            <Route path="/team-assignments" element={<ProtectedRoute allowedRoles={ADMIN}><TeamAssignments /></ProtectedRoute>} />
            <Route path="/payments" element={<ProtectedRoute allowedRoles={ADMIN}><Payments /></ProtectedRoute>} />
            <Route path="/settings" element={<ProtectedRoute allowedRoles={ADMIN}><Settings /></ProtectedRoute>} />
            <Route path="/trash" element={<ProtectedRoute allowedRoles={ADMIN}><Trash /></ProtectedRoute>} />
            <Route path="/audit-logs" element={<ProtectedRoute allowedRoles={ADMIN}><AuditLogs /></ProtectedRoute>} />
          </Route>
          <Route path="*" element={<NotFound />} />
        </Routes>
      </Suspense>
    </BrowserRouter>
  );
}

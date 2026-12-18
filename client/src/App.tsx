import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import Home from "./pages/Home";
import Login from "./pages/Login";
import Layout from "./components/Layout";
import Dashboard from "./pages/Dashboard";
import Accounts from "./pages/Accounts";
import Scheduler from "./pages/Scheduler";
import AIComposer from "./pages/AIComposer";
import Settings from "./pages/Settings";
import Calendar from "./pages/Calendar";
import Campaigns from "./pages/Campaigns";
import CampaignDetail from "./pages/CampaignDetail";
import Welcome from "./pages/Welcome";
import { Toaster } from "react-hot-toast";
import PrivacyPolicy from "./pages/legal/PrivacyPolicy";
import TermsOfService from "./pages/legal/TermsOfService";
import DataDeletion from "./pages/legal/DataDeletion";
import { LEGAL_ROUTES } from "./config/brand";

// Loaded on demand: the chart library stays out of the main bundle
const Analyses = lazy(() => import("./pages/Analyses"));
const VeilleTab = lazy(() => import("./components/veille/VeilleTab"));
const Stats = lazy(() => import("./pages/Stats"));

export default function App() {
  return (
    <>
      <Toaster position="top-right" />

      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/login" element={<Login />} />
        <Route path="/welcome" element={<Welcome />} />
        <Route path={LEGAL_ROUTES.privacy} element={<PrivacyPolicy />} />
        <Route path={LEGAL_ROUTES.terms} element={<TermsOfService />} />
        <Route path={LEGAL_ROUTES.dataDeletion} element={<DataDeletion />} />

        <Route element={<Layout />}>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/accounts" element={<Accounts />} />
          <Route path="/schedule" element={<Scheduler />} />
          <Route path="/calendar" element={<Calendar />} />
          <Route
            path="/analyses"
            element={
              <Suspense fallback={null}>
                <Analyses />
              </Suspense>
            }
          >
            <Route
              index
              element={
                <Suspense fallback={null}>
                  <VeilleTab />
                </Suspense>
              }
            />
            <Route
              path="statistiques"
              element={
                <Suspense fallback={null}>
                  <Stats />
                </Suspense>
              }
            />
          </Route>
          {/* The former address of the statistics */}
          <Route path="/stats" element={<Navigate to="/analyses/statistiques" replace />} />
          <Route path="/campaigns" element={<Campaigns />} />
          <Route path="/campaigns/:id" element={<CampaignDetail />} />
          <Route path="/ai-composer" element={<AIComposer />} />
          <Route path="/settings" element={<Settings />} />
        </Route>
      </Routes>
    </>
  );
}

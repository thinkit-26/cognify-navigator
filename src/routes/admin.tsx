import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { LayoutDashboard, Users, BookOpen, ClipboardList, FileQuestion, Sigma, PlayCircle } from "lucide-react";
import { DashboardSidebar } from "@/components/dashboard/Sidebar";
import { OverviewPanel, StudentsPanel } from "@/components/dashboard/RosterPanels";
import { PyqUploadPanel } from "@/components/dashboard/PyqUploadPanel";
import { VivaResultsPanel } from "@/components/dashboard/VivaResultsPanel";
import { VivaQuestionsPanel } from "@/components/dashboard/VivaQuestionsPanel";
import { DerivationsUploadPanel } from "@/components/dashboard/DerivationsUploadPanel";
import { NarratedSolutionsPanel } from "@/components/dashboard/NarratedSolutionsPanel";
import { useAuth } from "@/lib/auth-context";
import { useRoster } from "@/lib/useRoster";

export const Route = createFileRoute("/admin")({
  component: AdminDashboard,
  head: () => ({ meta: [{ title: "Admin, Cognify" }] }),
});

type Tab = "overview" | "students" | "pyqs" | "viva" | "vivaq" | "derivations" | "narrated";

function AdminDashboard() {
  const navigate = useNavigate();
  const [tab, setTab] = useState<Tab>("overview");
  // A student picked on the roster or overview opens in the Viva Results tab.
  const [reportStudent, setReportStudent] = useState<string | null>(null);
  const roster = useRoster();

  const { isAdmin, loading, signOut, profile } = useAuth();

  useEffect(() => {
    if (!loading && !isAdmin) navigate({ to: "/login" });
  }, [loading, isAdmin, navigate]);

  const logout = async () => {
    await signOut();
    navigate({ to: "/" });
  };

  const openReport = (id: string) => {
    setReportStudent(id);
    setTab("viva");
  };

  const first = profile?.full_name?.trim().split(" ")[0];
  const list = roster.students;
  const vivas = list ? list.reduce((t, s) => t + s.vivas, 0) : 0;

  return (
    <div className="flex min-h-screen bg-[#F9F8F6] dark:bg-[#070d1c]">
      <DashboardSidebar
        subtitle="ADMIN"
        onLogout={logout}
        items={[
          {
            label: "Overview",
            icon: LayoutDashboard,
            onClick: () => setTab("overview"),
            active: tab === "overview",
          },
          {
            label: "Students",
            icon: Users,
            onClick: () => setTab("students"),
            active: tab === "students",
          },
          {
            label: "Viva Results",
            icon: ClipboardList,
            onClick: () => {
              setReportStudent(null);
              setTab("viva");
            },
            active: tab === "viva",
          },
          {
            label: "Viva Questions",
            icon: FileQuestion,
            onClick: () => setTab("vivaq"),
            active: tab === "vivaq",
          },
          {
            label: "Previous Year Papers",
            icon: BookOpen,
            onClick: () => setTab("pyqs"),
            active: tab === "pyqs",
          },
          {
            label: "Derivations",
            icon: Sigma,
            onClick: () => setTab("derivations"),
            active: tab === "derivations",
          },
          {
            label: "Narrated Solutions",
            icon: PlayCircle,
            onClick: () => setTab("narrated"),
            active: tab === "narrated",
          },
        ]}
      />
      <main className="min-w-0 flex-1 px-4 py-5 md:px-8 md:py-7">
        <div className="mb-5">
          <div className="text-[10px] font-black tracking-[0.32em] text-orange">ADMIN CONSOLE</div>
          <h1 className="mt-1 text-2xl font-black leading-tight text-navy dark:text-cream sm:text-3xl md:text-4xl">
            {tab === "overview" && (first ? `Good to see you, ${first}.` : "Good to see you.")}
            {tab === "students" && "Class Roster"}
            {tab === "viva" && "Viva Results"}
            {tab === "vivaq" && "Viva Questions"}
            {tab === "pyqs" && "Previous Year Papers"}
            {tab === "derivations" && "Derivations"}
            {tab === "narrated" && "Narrated Solutions"}
          </h1>
          {(tab === "overview" || tab === "students") && list && (
            <p className="mt-1 text-xs text-navy/60 dark:text-cream/60 sm:text-sm">
              {list.length} student{list.length === 1 ? "" : "s"} · {vivas} viva
              {vivas === 1 ? "" : "s"} finished
            </p>
          )}
        </div>

        {tab === "overview" && (
          <OverviewPanel
            roster={roster}
            openReport={openReport}
            goToStudents={() => setTab("students")}
          />
        )}
        {tab === "students" && <StudentsPanel roster={roster} openReport={openReport} />}
        {tab === "viva" && <VivaResultsPanel studentId={reportStudent} />}
        {tab === "vivaq" && <VivaQuestionsPanel />}
        {tab === "pyqs" && <PyqUploadPanel />}
        {tab === "derivations" && <DerivationsUploadPanel />}
        {tab === "narrated" && <NarratedSolutionsPanel />}
      </main>
    </div>
  );
}

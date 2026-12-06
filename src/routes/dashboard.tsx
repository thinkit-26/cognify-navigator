import { createFileRoute, redirect } from "@tanstack/react-router";

// The student dashboard is the viva report: the student's own results, from the database. This page
// used to show made-up sample data; old links and bookmarks land on the real one.
export const Route = createFileRoute("/dashboard")({
  beforeLoad: () => {
    throw redirect({ to: "/viva/history" });
  },
});

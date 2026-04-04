import { useState, useEffect } from "react";
import { api } from "../lib/api";
import type { Project } from "../lib/types";

/** Hook for listing all projects for the current user. */
export function useProjects() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api.getProjects()
      .then(r => setProjects(r.data.projects))
      .catch(e => setError(e.message))
      .finally(() => setIsLoading(false));
  }, []);

  return { projects, isLoading, error };
}

/** Hook for a single project, with auto-refresh while building. */
export function useProject(id: string) {
  const [project, setProject] = useState<Project | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    if (!id) return;
    const load = () =>
      api.getProject(id)
        .then(r => setProject(r.data.project))
        .finally(() => setIsLoading(false));

    load();
    const interval = setInterval(load, 5000);
    return () => clearInterval(interval);
  }, [id]);

  return { project, isLoading };
}

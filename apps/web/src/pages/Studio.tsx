import { useState } from "react";
import { useParams } from "react-router-dom";
import { Wand2, ChevronRight, CheckCircle2, Circle, Loader2 } from "lucide-react";
import { AppShell } from "../components/layout/AppShell";
import { Button } from "../components/ui/Button";
import { Card } from "../components/ui/Card";
import { usePipeline } from "../hooks/usePipeline";
import { useProject } from "../hooks/useProject";

function PipelineView({ projectId }: { projectId: string }) {
  const { project } = useProject(projectId);
  const { pipelineStatus, startPipeline } = usePipeline();
  const [started, setStarted] = useState(false);

  const handleStart = async () => {
    setStarted(true);
    await startPipeline(project?.description || "");
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      {/* Stage tracker */}
      <Card>
        <h2 className="font-semibold text-gray-100 mb-4">Pipeline Stages</h2>
        <div className="flex flex-col gap-3">
          {pipelineStatus.stages.map((stage) => (
            <div key={stage.id} className="flex items-center gap-3">
              {stage.status === "complete" ? (
                <CheckCircle2 className="w-5 h-5 text-green-400 flex-shrink-0" />
              ) : stage.status === "running" ? (
                <Loader2 className="w-5 h-5 text-violet-400 animate-spin flex-shrink-0" />
              ) : (
                <Circle className="w-5 h-5 text-gray-700 flex-shrink-0" />
              )}
              <span className={`text-sm ${stage.status === "running" ? "text-violet-300 font-medium" : stage.status === "complete" ? "text-gray-300" : "text-gray-600"}`}>
                {stage.name}
              </span>
            </div>
          ))}
        </div>

        {/* Progress bar */}
        <div className="mt-6">
          <div className="flex justify-between text-xs text-gray-500 mb-1">
            <span>{pipelineStatus.stageName}</span>
            <span>{pipelineStatus.progress}%</span>
          </div>
          <div className="h-1.5 bg-gray-800 rounded-full overflow-hidden">
            <div
              className="h-full bg-violet-500 rounded-full transition-all duration-500"
              style={{ width: `${pipelineStatus.progress}%` }}
            />
          </div>
        </div>
      </Card>

      {/* Live logs */}
      <Card className="lg:col-span-2">
        <h2 className="font-semibold text-gray-100 mb-4">Live Build Log</h2>
        <div className="bg-gray-950 rounded-xl p-4 font-mono text-xs h-64 overflow-y-auto flex flex-col gap-1">
          {pipelineStatus.logs.length === 0 ? (
            <span className="text-gray-600">Waiting to start...</span>
          ) : (
            pipelineStatus.logs.map((log, i) => (
              <div key={i} className="text-gray-400">{log}</div>
            ))
          )}
        </div>

        {!started && (
          <Button className="mt-4 w-full" size="lg" onClick={handleStart}>
            <Wand2 className="w-4 h-4 mr-2" /> Start Building
          </Button>
        )}
      </Card>
    </div>
  );
}

function NewGameForm() {
  const [description, setDescription] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const { startPipeline, project } = usePipeline();
  const [started, setStarted] = useState(false);

  const handleSubmit = async () => {
    if (description.trim().length < 20) return;
    setIsLoading(true);
    setStarted(true);
    await startPipeline(description.trim());
    setIsLoading(false);
  };

  if (started && project) {
    return <PipelineView projectId={project.id} />;
  }

  return (
    <Card className="max-w-2xl mx-auto">
      <h2 className="text-xl font-bold text-gray-100 mb-2">Describe Your Game</h2>
      <p className="text-sm text-gray-400 mb-6">
        Tell Forge what kind of game you want to build. Be creative — include genre, theme, mechanics.
      </p>
      <textarea
        className="w-full bg-gray-950 border border-gray-700 rounded-xl px-4 py-3 text-gray-100 placeholder-gray-600 text-sm resize-none focus:outline-none focus:border-violet-500 transition-colors"
        rows={5}
        placeholder="e.g. A fast-paced endless runner where you play as a fox sprinting through a magical forest, collecting glowing runes while dodging roots and logs. Pixel art style. Mobile-friendly."
        value={description}
        onChange={e => setDescription(e.target.value)}
      />
      <div className="flex items-center justify-between mt-4">
        <span className="text-xs text-gray-500">{description.length} / 1000</span>
        <Button
          onClick={handleSubmit}
          isLoading={isLoading}
          disabled={description.trim().length < 20}
        >
          <Wand2 className="w-4 h-4 mr-2" /> Build Game
          <ChevronRight className="w-4 h-4 ml-1" />
        </Button>
      </div>
    </Card>
  );
}

export function Studio() {
  const { id } = useParams();

  return (
    <AppShell>
      <div className="p-8 max-w-6xl mx-auto">
        <div className="mb-8">
          <h1 className="text-2xl font-bold text-gray-100">Game Studio</h1>
          <p className="text-gray-400 text-sm mt-1">
            {id ? "Monitoring your game build" : "Describe your game and let AI do the rest"}
          </p>
        </div>
        {id ? <PipelineView projectId={id} /> : <NewGameForm />}
      </div>
    </AppShell>
  );
}

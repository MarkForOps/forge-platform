import React, { useState } from "react";
import { motion } from "framer-motion";
import {
  Sparkles,
  LayoutGrid,
  Image,
  Type,
  Palette,
  Settings,
  Search,
  Play,
  Link,
  Layers3,
  SlidersHorizontal,
  Upload,
  CheckCircle2,
  Wand2,
  Monitor,
} from "lucide-react";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const sections = [
  { name: "Overview", icon: LayoutGrid, active: true },
  { name: "Visual Assets", icon: Image },
  { name: "Typography", icon: Type },
  { name: "Color & Style", icon: Palette },
  { name: "Settings", icon: Settings },
];

const assets = {
  artwork: ["Cover image", "Environment background", "Card illustrations", "Reward screen"],
  ui: ["Button icons", "HUD elements", "Dialog frames", "Store tiles"],
  polish: ["Hover states", "Motion accents", "Glow pass", "Transition overlays"],
};

function ToolRailButton({ icon: Icon, active = false }: { icon: any; active?: boolean }) {
  return (
    <button
      className={`flex h-11 w-11 items-center justify-center rounded-2xl border transition ${
        active
          ? "border-[#3b82f6]/40 bg-[#3b82f6]/14 text-white"
          : "border-white/6 bg-white/[0.03] text-slate-400 hover:border-white/10 hover:bg-white/[0.05] hover:text-white"
      }`}
    >
      <Icon className="h-4.5 w-4.5" />
    </button>
  );
}

function NavItem({ icon: Icon, label, active = false }: { icon: any; label: string; active?: boolean }) {
  return (
    <button
      className={`flex w-full items-center gap-3 rounded-2xl border px-3 py-2.5 text-sm transition ${
        active
          ? "border-[#3b82f6]/30 bg-[#3b82f6]/12 text-white"
          : "border-transparent text-slate-400 hover:border-white/6 hover:bg-white/[0.03] hover:text-slate-200"
      }`}
    >
      <Icon className="h-4 w-4" />
      <span className="font-medium">{label}</span>
    </button>
  );
}

function MetricCard({ label, value, note, accent }: { label: string; value: string; note: string; accent: string }) {
  return (
    <Card className="rounded-[26px] border-white/8 bg-[#17191d] shadow-none">
      <CardContent className="p-5">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] uppercase tracking-[0.22em] text-slate-500">{label}</div>
            <div className="mt-3 text-3xl font-semibold tracking-tight text-white">{value}</div>
            <div className="mt-1 text-sm text-slate-400">{note}</div>
          </div>
          <div className={`h-3 w-3 rounded-full ${accent}`} />
        </div>
      </CardContent>
    </Card>
  );
}

function AssetRow({ title, subtitle, done = false }: { title: string; subtitle: string; done?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 rounded-2xl border border-white/8 bg-[#181b20] px-4 py-3 transition hover:border-white/12 hover:bg-[#1b1f25]">
      <div className="flex items-center gap-3">
        <div className={`rounded-xl border p-2.5 ${done ? "border-[#14b8a6]/30 bg-[#14b8a6]/12 text-[#99f6e4]" : "border-white/8 bg-white/[0.03] text-slate-500"}`}>
          {done ? <CheckCircle2 className="h-4 w-4" /> : <Upload className="h-4 w-4" />}
        </div>
        <div>
          <div className="text-sm font-medium text-slate-100">{title}</div>
          <div className="text-xs text-slate-500">{subtitle}</div>
        </div>
      </div>
      <Button variant="outline" className="rounded-xl border-white/10 bg-transparent text-slate-200 hover:bg-white/[0.04] hover:text-white">
        {done ? "Replace" : "Upload"}
      </Button>
    </div>
  );
}

export default function GameBuilderAdobeStyleVariation() {
  const [tab, setTab] = useState("artwork");

  return (
    <div className="min-h-screen bg-[#0f1115] text-white">
      <div className="mx-auto grid min-h-screen max-w-[1680px] grid-cols-[84px_280px_1fr_330px] gap-0">
        <aside className="border-r border-white/6 bg-[#0c0e12] p-4">
          <div className="flex h-full flex-col items-center justify-between">
            <div className="space-y-4">
              <div className="flex h-12 w-12 items-center justify-center rounded-2xl border border-white/8 bg-white/[0.03] text-white">
                <Sparkles className="h-5 w-5" />
              </div>
              <div className="space-y-2 pt-4">
                <ToolRailButton icon={LayoutGrid} active />
                <ToolRailButton icon={Image} />
                <ToolRailButton icon={Type} />
                <ToolRailButton icon={Palette} />
                <ToolRailButton icon={Settings} />
              </div>
            </div>
            <ToolRailButton icon={Monitor} />
          </div>
        </aside>

        <aside className="border-r border-white/6 bg-[#121419] p-5">
          <div className="mb-6 flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-[#3b82f6]/90 to-[#14b8a6]/90 text-white shadow-lg shadow-[#3b82f6]/10">
              <Wand2 className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-semibold tracking-tight text-white">Forge Studio</div>
              <div className="text-xs uppercase tracking-[0.2em] text-slate-500">Creative workspace</div>
            </div>
          </div>

          <div>
            <div className="text-[11px] uppercase tracking-[0.22em] text-slate-500">Project</div>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-white">Pixel Garden</h1>
            <p className="mt-1 text-sm leading-6 text-slate-400">
              A more professional designer-facing workspace with tighter hierarchy, quieter chrome, and selective color accents.
            </p>
          </div>

          <div className="mt-7 space-y-1.5">
            {sections.map((item) => (
              <NavItem key={item.name} icon={item.icon} label={item.name} active={item.active} />
            ))}
          </div>

          <Card className="mt-7 rounded-[26px] border-white/8 bg-[#17191d] shadow-none">
            <CardHeader className="pb-3">
              <CardTitle className="text-base text-white">Build readiness</CardTitle>
              <CardDescription className="text-slate-500">Professional, compact, and easy to scan.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3 text-sm">
              <div className="flex items-center justify-between rounded-2xl border border-white/8 bg-[#111318] px-3 py-2.5">
                <span className="text-slate-400">Art direction</span>
                <span className="font-medium text-white">Approved</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-white/8 bg-[#111318] px-3 py-2.5">
                <span className="text-slate-400">Asset pass</span>
                <span className="font-medium text-white">28 linked</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-white/8 bg-[#111318] px-3 py-2.5">
                <span className="text-slate-400">Preview status</span>
                <span className="font-medium text-white">Stable</span>
              </div>
              <div className="flex items-center justify-between rounded-2xl border border-white/8 bg-[#111318] px-3 py-2.5">
                <span className="text-slate-400">Publish target</span>
                <span className="font-medium text-white">Private</span>
              </div>
            </CardContent>
          </Card>

          <div className="mt-7 rounded-[26px] border border-[#14b8a6]/20 bg-[#14b8a6]/10 p-4">
            <div className="text-[11px] uppercase tracking-[0.22em] text-[#99f6e4]">Accent use</div>
            <div className="mt-2 text-lg font-semibold tracking-tight text-white">Blue for action. Teal for polish.</div>
            <p className="mt-2 text-sm leading-6 text-slate-300">
              The color system stays restrained so the interface reads as premium and professional, not playful or loud.
            </p>
          </div>
        </aside>

        <main className="bg-[#14171c] p-6">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35 }}
            className="mx-auto max-w-[1180px]"
          >
            <div className="mb-6 flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-3xl">
                <div className="flex flex-wrap items-center gap-2">
                  <Badge className="rounded-full border border-[#3b82f6]/20 bg-[#3b82f6]/12 text-[#93c5fd] hover:bg-[#3b82f6]/12">Creative Pro</Badge>
                  <Badge className="rounded-full border border-white/8 bg-white/[0.03] text-slate-300 hover:bg-white/[0.03]">Desktop build</Badge>
                  <Badge className="rounded-full border border-[#14b8a6]/20 bg-[#14b8a6]/12 text-[#99f6e4] hover:bg-[#14b8a6]/12">Adobe-inspired</Badge>
                </div>
                <h2 className="mt-4 text-4xl font-semibold tracking-tight text-white">Designer workspace</h2>
                <p className="mt-2 text-base leading-7 text-slate-400">
                  This variation focuses on a professional creative-tool feel: structured panels, stronger material contrast, and only two controlled accents for clarity and energy.
                </p>
              </div>
              <div className="flex flex-wrap gap-3">
                <Button variant="outline" className="rounded-2xl border-white/10 bg-transparent text-slate-200 hover:bg-white/[0.04] hover:text-white">
                  <Link className="mr-2 h-4 w-4" /> Share preview
                </Button>
                <Button className="rounded-2xl bg-[#3b82f6] text-white hover:bg-[#2563eb]">
                  <Play className="mr-2 h-4 w-4" /> Launch preview
                </Button>
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-3">
              <MetricCard label="Asset coverage" value="28/34" note="Most key files are already linked" accent="bg-[#3b82f6]" />
              <MetricCard label="Visual polish" value="82%" note="Strong visual system with room to refine" accent="bg-[#14b8a6]" />
              <MetricCard label="Release state" value="Stable" note="Ready for internal review and handoff" accent="bg-slate-500" />
            </div>

            <div className="mt-6 grid gap-6 xl:grid-cols-[1.35fr_0.65fr]">
              <Card className="overflow-hidden rounded-[30px] border-white/8 bg-[#17191d] shadow-none">
                <CardHeader className="flex flex-row items-center justify-between border-b border-white/6 pb-4">
                  <div>
                    <CardTitle className="text-xl text-white">Preview canvas</CardTitle>
                    <CardDescription className="text-slate-500">Large, central, and visually quiet so the work stands out.</CardDescription>
                  </div>
                  <Button variant="outline" className="rounded-2xl border-white/10 bg-transparent text-slate-200 hover:bg-white/[0.04] hover:text-white">
                    <SlidersHorizontal className="mr-2 h-4 w-4" /> Display options
                  </Button>
                </CardHeader>
                <CardContent className="p-5">
                  <div className="overflow-hidden rounded-[24px] border border-white/8 bg-[#0f1115]">
                    <div className="flex items-center justify-between border-b border-white/6 px-4 py-3 text-sm text-slate-500">
                      <div className="flex items-center gap-2">
                        <div className="h-2.5 w-2.5 rounded-full bg-[#ef4444]/80" />
                        <div className="h-2.5 w-2.5 rounded-full bg-[#f59e0b]/80" />
                        <div className="h-2.5 w-2.5 rounded-full bg-[#10b981]/80" />
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge className="rounded-full border border-white/8 bg-white/[0.03] text-slate-300 hover:bg-white/[0.03]">1920 × 1080</Badge>
                        <Badge className="rounded-full border border-white/8 bg-white/[0.03] text-slate-300 hover:bg-white/[0.03]">Live preview</Badge>
                      </div>
                    </div>
                    <div className="relative aspect-video bg-[radial-gradient(circle_at_22%_20%,rgba(59,130,246,0.16),transparent_22%),radial-gradient(circle_at_80%_26%,rgba(139,92,246,0.13),transparent_24%),linear-gradient(180deg,#11141a_0%,#0b0d12_100%)]">
                      <div className="absolute inset-0 p-8">
                        <div className="grid h-full grid-cols-6 gap-4 opacity-35">
                          {Array.from({ length: 18 }).map((_, i) => (
                            <div key={i} className="rounded-[20px] border border-white/6 bg-white/[0.03]" />
                          ))}
                        </div>
                      </div>
                      <div className="absolute inset-0 flex items-center justify-center">
                        <button className="rounded-full border border-white/10 bg-white/[0.05] p-6 text-white backdrop-blur transition hover:bg-white/[0.08]">
                          <Play className="h-7 w-7 fill-current" />
                        </button>
                      </div>
                      <div className="absolute bottom-5 left-5 flex items-end gap-3">
                        <div className="rounded-2xl border border-white/8 bg-[#151920]/85 px-4 py-3 backdrop-blur">
                          <div className="text-[11px] uppercase tracking-[0.2em] text-slate-500">Current scene</div>
                          <div className="mt-1 text-sm font-medium text-white">Candy Garden Lobby</div>
                        </div>
                        <div className="rounded-2xl border border-[#14b8a6]/20 bg-[#14b8a6]/10 px-3 py-2 text-sm text-[#99f6e4]">
                          Visual pass enabled
                        </div>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              <Card className="rounded-[30px] border-white/8 bg-[#17191d] shadow-none">
                <CardHeader className="pb-3">
                  <CardTitle className="text-xl text-white">Creative notes</CardTitle>
                  <CardDescription className="text-slate-500">A professional look with design-led details.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="rounded-[22px] border border-white/8 bg-[#14171c] p-4">
                    <div className="text-sm font-medium text-white">Material hierarchy</div>
                    <p className="mt-2 text-sm leading-6 text-slate-400">
                      Use three dark surface levels so the interface feels layered and polished without relying on too much decoration.
                    </p>
                  </div>
                  <div className="rounded-[22px] border border-white/8 bg-[#14171c] p-4">
                    <div className="text-sm font-medium text-white">Controlled accents</div>
                    <p className="mt-2 text-sm leading-6 text-slate-400">
                      Blue drives primary actions and focus. Teal highlights polish, premium touches, and secondary emphasis.
                    </p>
                  </div>
                  <div className="rounded-[22px] border border-white/8 bg-[#14171c] p-4">
                    <div className="text-sm font-medium text-white">Creative-tool posture</div>
                    <p className="mt-2 text-sm leading-6 text-slate-400">
                      The interface should feel like software for designers, not a general admin dashboard or a casual game site.
                    </p>
                  </div>
                </CardContent>
              </Card>
            </div>

            <Card className="mt-6 rounded-[30px] border-white/8 bg-[#17191d] shadow-none">
              <CardHeader className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div>
                  <CardTitle className="text-xl text-white">Asset manager</CardTitle>
                  <CardDescription className="text-slate-500">Organized like a creative app, not a long upload form.</CardDescription>
                </div>
                <div className="relative w-full md:w-80">
                  <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-500" />
                  <Input
                    className="rounded-2xl border-white/8 bg-[#14171c] pl-9 text-slate-100 placeholder:text-slate-500"
                    placeholder="Search assets or collections"
                  />
                </div>
              </CardHeader>
              <CardContent>
                <Tabs value={tab} onValueChange={setTab}>
                  <TabsList className="grid w-full grid-cols-3 rounded-2xl bg-[#14171c] p-1">
                    <TabsTrigger value="artwork" className="rounded-xl">Artwork</TabsTrigger>
                    <TabsTrigger value="ui" className="rounded-xl">UI</TabsTrigger>
                    <TabsTrigger value="polish" className="rounded-xl">Polish</TabsTrigger>
                  </TabsList>

                  <TabsContent value="artwork" className="mt-5 space-y-3">
                    {assets.artwork.map((item, index) => (
                      <AssetRow
                        key={item}
                        title={item}
                        subtitle={index % 2 === 0 ? "Linked to current build and preview" : "Optional alternate still available"}
                        done={index % 2 === 0}
                      />
                    ))}
                  </TabsContent>

                  <TabsContent value="ui" className="mt-5 space-y-3">
                    {assets.ui.map((item, index) => (
                      <AssetRow
                        key={item}
                        title={item}
                        subtitle={index % 2 === 0 ? "Approved for interface usage" : "Needs final asset pass"}
                        done={index % 2 === 0}
                      />
                    ))}
                  </TabsContent>

                  <TabsContent value="polish" className="mt-5 space-y-3">
                    {assets.polish.map((item, index) => (
                      <AssetRow
                        key={item}
                        title={item}
                        subtitle={index % 2 === 0 ? "Ready to apply in the current theme" : "Available as refinement layer"}
                        done={index % 2 === 0}
                      />
                    ))}
                  </TabsContent>
                </Tabs>
              </CardContent>
            </Card>
          </motion.div>
        </main>

        <aside className="border-l border-white/6 bg-[#121419] p-5">
          <div>
            <div className="text-[11px] uppercase tracking-[0.22em] text-slate-500">Inspector</div>
            <h3 className="mt-2 text-xl font-semibold tracking-tight text-white">Properties</h3>
            <p className="mt-1 text-sm leading-6 text-slate-400">
              A right-side panel for contextual controls keeps the main workspace clean and focused.
            </p>
          </div>

          <div className="mt-6 space-y-4">
            <div className="rounded-[24px] border border-white/8 bg-[#17191d] p-4">
              <div className="text-sm font-medium text-white">Selected asset</div>
              <div className="mt-3 rounded-[18px] border border-white/8 bg-[#101216] p-4">
                <div className="flex items-center gap-3">
                  <div className="rounded-xl border border-[#3b82f6]/20 bg-[#3b82f6]/12 p-2.5 text-[#93c5fd]">
                    <Image className="h-4 w-4" />
                  </div>
                  <div>
                    <div className="text-sm font-medium text-slate-100">Cover image</div>
                    <div className="text-xs text-slate-500">Hero art • PNG • 2048px</div>
                  </div>
                </div>
              </div>
            </div>

            <div className="rounded-[24px] border border-white/8 bg-[#17191d] p-4">
              <div className="text-sm font-medium text-white">Style tokens</div>
              <div className="mt-4 space-y-3">
                <div className="flex items-center justify-between rounded-2xl border border-white/8 bg-[#101216] px-3 py-2.5">
                  <span className="text-slate-400">Primary accent</span>
                  <span className="font-medium text-[#93c5fd]">Blue</span>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-white/8 bg-[#101216] px-3 py-2.5">
                  <span className="text-slate-400">Secondary accent</span>
                  <span className="font-medium text-[#99f6e4]">Teal</span>
                </div>
                <div className="flex items-center justify-between rounded-2xl border border-white/8 bg-[#101216] px-3 py-2.5">
                  <span className="text-slate-400">Surface mode</span>
                  <span className="font-medium text-white">Graphite</span>
                </div>
              </div>
            </div>

            <div className="rounded-[24px] border border-[#3b82f6]/20 bg-[#3b82f6]/10 p-4">
              <div className="text-sm font-medium text-white">Professional direction</div>
              <p className="mt-2 text-sm leading-6 text-slate-300">
                Keep the layout disciplined, let typography and spacing do most of the work, and reserve stronger color for key focus points.
              </p>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
